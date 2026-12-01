<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use DateTimeImmutable;
use DateTimeZone;
use InvalidArgumentException;

final class SalesStatistics
{
    public function __construct(private readonly Store $store, private readonly SiteContent $site)
    {
    }

    public function report(array $filters): array
    {
        $timezone = new DateTimeZone('Africa/Casablanca');
        $today = new DateTimeImmutable('today', $timezone);
        [$from, $to] = match ($filters['period'] ?? '') {
            'today' => [$today, $today],
            'week' => [$today->modify('monday this week'), $today],
            'month' => [$today->modify('first day of this month'), $today],
            'year' => [$today->setDate((int) $today->format('Y'), 1, 1), $today],
            'last30' => [$today->modify('-29 days'), $today],
            'last12' => [$today->modify('first day of this month')->modify('-11 months'), $today],
            'custom' => [$this->date($filters['from'] ?? '', $timezone), $this->date($filters['to'] ?? '', $timezone)],
            '' => [null, null],
            default => throw new InvalidArgumentException('Période non reconnue.'),
        };
        if ($from && $from > $to) {
            throw new InvalidArgumentException('La date de début doit précéder la date de fin.');
        }
        $condition = "status IN ('new', 'confirmed', 'preparing', 'shipped', 'fulfilled')";
        $values = [];
        if ($from) {
            $condition .= ' AND created_at >= ? AND created_at < ?';
            $values = [$from->getTimestamp(), $to->modify('+1 day')->getTimestamp()];
        }
        foreach (['client' => 'account_id', 'zone' => 'zone_id'] as $key => $column) {
            if (!isset($filters[$key]) || $filters[$key] === '') {
                continue;
            }
            $id = filter_var($filters[$key], FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
            if ($id === false) {
                throw new InvalidArgumentException('Filtre commercial invalide.');
            }
            if ($id === 0 && $key === 'zone') {
                $condition .= " AND zone_label = ''";
            } else {
                $condition .= ' AND '.$column.' = ?';
                $values[] = $id;
            }
        }
        $product = Fields::text($filters['product'] ?? '');
        $category = Fields::text($filters['category'] ?? '');
        $categories = $category === '' ? [] : $this->categoryPaths($category);
        $currencies = [];
        $pendingOrders = [];
        $sold = [];
        $rows = $this->store->query('SELECT account_id, zone_id, zone_label, status, created_at, currency, snapshot FROM sales_order WHERE '.$condition.' ORDER BY created_at', $values);
        while ($order = $rows->fetch()) {
            $snapshot = json_decode($order['snapshot'], true, flags: JSON_THROW_ON_ERROR);
            $date = (new DateTimeImmutable('@'.$order['created_at']))->setTimezone($timezone)->format('Y-m-d');
            $awaitsConfirmation = $order['status'] === 'new';
            $total = 0;
            $quantity = 0;
            foreach ($snapshot['lines'] as $line) {
                if (($product !== '' && $product !== $line['path']) || ($categories && !isset($categories[$line['category'] ?? '']))) {
                    continue;
                }
                $lineTotal = $line['unit'] * $line['quantity'];
                $total += $lineTotal;
                $quantity += $line['quantity'];
                if ($awaitsConfirmation) {
                    continue;
                }
                $result = &$currencies[$order['currency']];
                $sold[$line['path']] = true;
                $this->tally($result['products'][$line['path']], $line['name'], $lineTotal, $line['quantity']);
                $result['product_daily'][$line['path']][$date] = ($result['product_daily'][$line['path']][$date] ?? 0) + $lineTotal;
                $this->tally($result['categories'][$line['category'] ?? ''], ($line['category_name'] ?? '') ?: 'Sans catégorie', $lineTotal, $line['quantity']);
                unset($result);
            }
            if ($quantity === 0) {
                continue;
            }
            if ($awaitsConfirmation) {
                $currency = $order['currency'];
                $pendingOrders[$currency] ??= ['orders' => 0, 'revenue' => 0];
                ++$pendingOrders[$currency]['orders'];
                $pendingOrders[$currency]['revenue'] += $total;
                continue;
            }
            $result = &$currencies[$order['currency']];
            $this->tally($result['totals'], $order['currency'], $total, $quantity, $date);
            $this->tally($result['timeline'][$date], $date, $total, $quantity, $date);
            $this->tally($result['clients'][$order['account_id']], $snapshot['company'], $total, $quantity, $date);
            $zone = $order['zone_id'] === null ? 'label:'.$order['zone_label'] : 'id:'.$order['zone_id'];
            $this->tally($result['zones'][$zone], $order['zone_label'] ?: 'Sans zone', $total, $quantity, $date);
            $result['zones'][$zone]['zone_id'] = $order['zone_id'];
            unset($result);
        }
        foreach ($currencies as &$result) {
            foreach (['clients', 'zones', 'categories', 'products'] as $dimension) {
                uasort($result[$dimension], static fn (array $a, array $b): int => $b['revenue'] <=> $a['revenue']);
            }
            foreach (array_keys(array_slice($result['products'], 0, 5, true)) as $path) {
                $series = [];
                foreach ($result['product_daily'][$path] as $date => $revenue) {
                    $series[] = ['label' => $date, 'revenue' => $revenue];
                }
                $result['products'][$path]['timeline'] = $series;
            }
            unset($result['product_daily']);
            foreach (['clients', 'zones', 'categories', 'products'] as $dimension) {
                $result[$dimension] = array_values($result[$dimension]);
            }
            $result['timeline'] = array_values($result['timeline']);
        }
        $clients = $this->store->query(<<<'SQL'
            SELECT COUNT(*) AS total,
                COUNT(CASE WHEN enabled = 1 AND archived_at IS NULL THEN 1 END) AS active,
                COUNT(CASE WHEN created_at > ? THEN 1 END) AS recent,
                COUNT(CASE WHEN zone_id IS NULL AND archived_at IS NULL THEN 1 END) AS unassigned
            FROM account WHERE role = 'client'
            SQL, [time() - 7 * 86400])->fetch();

        $productScope = null;
        if ($product !== '' || $categories) {
            $productScope = array_keys(array_filter(
                $this->site->records('products'),
                static fn (array $record): bool => ($product === '' || $record['path'] === $product)
                    && (!$categories || array_intersect_key($categories, array_flip($record['categories'] ?? []))),
            ));
        }

        return [
            'sales' => $currencies, 'clients' => $clients, 'sold' => array_keys($sold),
            'pending_orders' => $pendingOrders,
            'range' => ['from' => $from?->format('Y-m-d'), 'to' => $to?->format('Y-m-d'), 'today' => $today->format('Y-m-d')],
            'product_scope' => $productScope,
        ];
    }

    private function categoryPaths(string $root): array
    {
        $children = [];
        foreach ($this->site->categories() as $path => $category) {
            $children[$category['parent'] ?? ''][] = $path;
        }
        $pending = [$root];
        $paths = [$root => true];
        while ($pending) {
            $path = array_pop($pending);
            foreach ($children[$path] ?? [] as $child) {
                if (!isset($paths[$child])) {
                    $paths[$child] = true;
                    $pending[] = $child;
                }
            }
        }

        return $paths;
    }

    private function date(mixed $value, DateTimeZone $timezone): DateTimeImmutable
    {
        $text = Fields::text($value, 10);
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $text, $timezone);
        if (!$date || $date->format('Y-m-d') !== $text) {
            throw new InvalidArgumentException('Saisissez une date valide.');
        }

        return $date;
    }

    private function tally(?array &$bucket, string $label, int $total, int $quantity, ?string $date = null): void
    {
        $bucket ??= ['label' => $label, 'revenue' => 0, 'quantity' => 0, 'orders' => 0, 'latest' => null];
        $bucket['revenue'] += $total;
        $bucket['quantity'] += $quantity;
        if ($date !== null) {
            ++$bucket['orders'];
            $bucket['latest'] = $date;
        }
    }
}
