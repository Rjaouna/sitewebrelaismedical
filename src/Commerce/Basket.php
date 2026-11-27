<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;

final class Basket
{
    public function __construct(private readonly SiteContent $site, private readonly Settings $settings, private readonly Store $store)
    {
    }

    public function price(array $product, ?array $account): ?int
    {
        if (!$account || !isset($product['cost_cents'])) {
            return null;
        }

        return intdiv($product['cost_cents'] * (10000 + $account['margin']) + 5000, 10000);
    }

    public function prices(array $products, ?array $account): array
    {
        $prices = [];
        foreach ($products as $product) {
            $price = $this->price($product, $account);
            if ($price !== null) {
                $prices[$product['path']] = $price;
            }
        }

        return $prices;
    }

    public function update(Request $request, string $path, int $quantity, bool $add): void
    {
        $items = $request->getSession()->get('commerce_basket', []);
        if ($quantity === 0 && !$add) {
            unset($items[$path]);
        } else {
            if (!$this->site->product($path) || $quantity < 1 || $quantity > 999) {
                throw new InvalidArgumentException('Vérifiez le produit et la quantité demandée.');
            }
            $items[$path] = min(999, ($add ? ($items[$path] ?? 0) : 0) + $quantity);
            if (count($items) > 100) {
                throw new InvalidArgumentException('Le panier peut contenir jusqu’à 100 références.');
            }
        }
        $request->getSession()->set('commerce_basket', $items);
        $request->getSession()->set('commerce_quote_token', bin2hex(random_bytes(24)));
    }

    public function summary(Request $request, array $account): array
    {
        $items = $request->getSession()->get('commerce_basket', []);
        $lines = [];
        $total = 0;
        $pending = false;
        foreach ($items as $path => $quantity) {
            $product = $this->site->product($path);
            if (!$product) {
                continue;
            }
            $price = $this->price($product, $account);
            $lines[] = ['path' => $path, 'name' => $product['name'], 'sku' => $product['sku'], 'quantity' => $quantity, 'unit' => $price];
            $pending = $pending || $price === null;
            $total += ($price ?? 0) * $quantity;
        }

        return ['lines' => $lines, 'total' => $total, 'pending' => $pending, 'currency' => $this->settings->values()['currency']];
    }

    public function quote(Request $request, array $account, string $message): int
    {
        $summary = $this->summary($request, $account);
        $session = $request->getSession();
        $token = $session->get('commerce_quote_token');
        $id = $token ? $this->store->query('SELECT id FROM quote WHERE token = ? AND account_id = ?', [$token, $account['id']])->fetchColumn() : false;
        if ($id !== false) {
            return (int) $id;
        }
        if (!$token || !$summary['lines']) {
            throw new InvalidArgumentException('Ajoutez au moins un produit à votre demande.');
        }
        $snapshot = $summary + ['company' => $account['company'], 'name' => $account['name'], 'email' => $account['email'], 'message' => $message];
        $this->store->query('INSERT INTO quote (token, account_id, created, value) VALUES (?, ?, ?, ?)', [$token, $account['id'], gmdate(DATE_ATOM), json_encode($snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        $id = (int) $this->store->db()->lastInsertId();
        $session->remove('commerce_basket');

        return $id;
    }

    public function quotes(?int $accountId = null): array
    {
        $rows = $accountId === null
            ? $this->store->query('SELECT id, status, created, value FROM quote ORDER BY id DESC')->fetchAll()
            : $this->store->query('SELECT id, status, created, value FROM quote WHERE account_id = ? ORDER BY id DESC', [$accountId])->fetchAll();

        return array_map(static fn (array $row): array => ['id' => $row['id'], 'status' => $row['status'], 'created' => $row['created']] + json_decode($row['value'], true, flags: JSON_THROW_ON_ERROR), $rows);
    }
}
