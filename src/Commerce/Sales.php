<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;

final class Sales
{
    public const STATUS_LABELS = [
        'new' => 'Reçue', 'confirmed' => 'Confirmée', 'preparing' => 'En préparation',
        'shipped' => 'Expédiée', 'fulfilled' => 'Livrée', 'cancelled' => 'Annulée',
    ];

    private const TRANSITIONS = [
        'new' => ['confirmed', 'cancelled'],
        'confirmed' => ['preparing', 'cancelled'],
        'preparing' => ['shipped', 'cancelled'],
        'shipped' => ['fulfilled'],
    ];

    public function __construct(
        private readonly Store $store,
        private readonly Basket $basket,
        private readonly Accounts $accounts,
        private readonly Settings $settings,
        private readonly SiteContent $site,
        private readonly Quotes $quotes,
    ) {
    }

    public function place(Request $request, array $account, ?string $revision = null): int
    {
        $this->requireOrdering($account);
        $token = $request->getSession()->get('commerce_quote_token');
        if (!$token) {
            throw new InvalidArgumentException('Votre panier est vide.');
        }
        $existing = $this->findByToken($token, $account['id']);
        if ($existing) {
            $this->basket->removeLines($request, $existing['lines']);

            return $existing['id'];
        }
        $purchase = $this->basket->summary($request, $account);
        if ($revision !== null && !hash_equals($purchase['order_revision'], $revision)) {
            throw new InvalidArgumentException('Le panier ou les tarifs ont changé. Actualisez le panier avant de confirmer.');
        }
        if (!$purchase['has_order']) {
            throw new InvalidArgumentException('Demandez un devis pour les articles sans prix validé.');
        }
        $purchase['lines'] = array_values(array_filter($purchase['lines'], static fn (array $line): bool => $line['unit'] !== null));
        $id = $this->record($account, $purchase, $token);
        $this->basket->removeLines($request, $purchase['lines']);

        return $id;
    }

    public function acceptQuote(array $account, int $quoteId, int $version): int
    {
        $this->requireOrdering($account);

        return $this->store->transaction(function () use ($account, $quoteId, $version): int {
            $offer = $this->quotes->claimOffer($quoteId, $account['id'], $version);
            if ($offer === null) {
                $existing = $this->store->query('SELECT id FROM sales_order WHERE quote_id = ? AND account_id = ?', [$quoteId, $account['id']])->fetchColumn();
                if ($existing !== false) {
                    return (int) $existing;
                }

                throw new InvalidArgumentException('Ce devis a changé ou n’est plus disponible. Actualisez Mon compte.');
            }

            return $this->record($account, $offer, 'quote-'.$quoteId, $quoteId);
        });
    }

    public function list(?int $accountId = null): array
    {
        $sql = <<<'SQL'
            SELECT id, account_id, zone_label, status, created_at, currency, total, tax, snapshot, quote_id,
                (SELECT json_group_object(status, occurred_at) FROM sales_order_event WHERE order_id = sales_order.id) AS events
            FROM sales_order
            SQL;
        $rows = $accountId === null
            ? $this->store->query($sql.' ORDER BY id DESC')->fetchAll()
            : $this->store->query($sql.' WHERE account_id = ? ORDER BY id DESC', [$accountId])->fetchAll();

        return array_map($this->view(...), $rows);
    }

    public function status(array $data): int
    {
        $id = $data['id'] ?? null;
        $status = $data['status'] ?? null;
        if (!is_int($id) || !is_string($status)) {
            throw new InvalidArgumentException('Choisissez une étape valide pour la commande.');
        }
        $from = array_keys(array_filter(self::TRANSITIONS, static fn (array $next): bool => in_array($status, $next, true)));
        if (!$from) {
            throw new InvalidArgumentException('Cette transition n’est pas autorisée pour la commande.');
        }

        return $this->store->transaction(function () use ($id, $status, $from): int {
            $parameters = implode(', ', array_fill(0, count($from), '?'));
            if ($this->store->query("UPDATE sales_order SET status = ? WHERE id = ? AND status IN ($parameters)", [$status, $id, ...$from])->rowCount() !== 1) {
                throw new InvalidArgumentException('Cette transition n’est pas autorisée pour la commande.');
            }
            $this->store->query('INSERT INTO sales_order_event (order_id, status, occurred_at) VALUES (?, ?, ?)', [$id, $status, time()]);

            return $id;
        });
    }

    private function record(array $account, array $purchase, string $token, ?int $quoteId = null): int
    {
        $contact = $this->accounts->profile($account['id'])['contact'] ?? [];
        if (empty($contact['phone']) || empty($contact['shipping_address']) || empty($contact['shipping_city']) || empty($contact['shipping_country'])) {
            throw new InvalidArgumentException('Complétez le téléphone et l’adresse de livraison dans Mon compte.');
        }
        $zone = $account['zone_id'] === null ? '' : ($this->store->query('SELECT name FROM commercial_zone WHERE id = ?', [$account['zone_id']])->fetchColumn() ?: '');
        foreach ($purchase['lines'] as &$line) {
            $product = $this->site->product($line['path']);
            $category = $product === null ? null : $this->site->productCategory($product);
            $line['category'] = $category['path'] ?? '';
            $line['category_name'] = $category['name'] ?? '';
        }
        unset($line);
        $snapshot = [
            'lines' => $purchase['lines'], 'contact' => $contact, 'name' => $account['name'],
            'company' => $account['company'], 'email' => $account['email'], 'tax_rate' => $purchase['tax_rate'],
        ];
        $id = $this->store->query(<<<'SQL'
            INSERT INTO sales_order(token, account_id, zone_id, zone_label, created_at, currency, total, tax, snapshot, quote_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(token) DO NOTHING RETURNING id
            SQL, [$token, $account['id'], $account['zone_id'], $zone, time(), $purchase['currency'], $purchase['total'], $purchase['tax'],
            json_encode($snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $quoteId])->fetchColumn();
        $id = $id === false ? $this->findByToken($token, $account['id'])['id'] ?? null : (int) $id;
        if ($id === null) {
            throw new InvalidArgumentException('Actualisez votre panier avant de commander.');
        }

        return $id;
    }

    private function requireOrdering(array $account): void
    {
        if (($account['role'] ?? null) !== 'client' || $this->settings->values()['orders_enabled'] !== '1') {
            throw new InvalidArgumentException('Les commandes sont indisponibles.');
        }
    }

    private function findByToken(string $token, int $accountId): ?array
    {
        $row = $this->store->query('SELECT id, snapshot FROM sales_order WHERE token = ? AND account_id = ?', [$token, $accountId])->fetch();

        return $row ? ['id' => $row['id']] + json_decode($row['snapshot'], true, flags: JSON_THROW_ON_ERROR) : null;
    }

    private function view(array $row): array
    {
        $snapshot = $row['snapshot'];
        $events = ['new' => $row['created_at']] + json_decode($row['events'], true, flags: JSON_THROW_ON_ERROR);
        unset($row['snapshot'], $row['events']);
        $row['status_label'] = self::STATUS_LABELS[$row['status']];
        $row['next_statuses'] = array_intersect_key(self::STATUS_LABELS, array_flip(self::TRANSITIONS[$row['status']] ?? []));
        $row['timeline'] = [];
        $complete = $row['status'] !== 'cancelled';
        foreach (self::STATUS_LABELS as $status => $label) {
            $current = $status === $row['status'];
            if ($status !== 'cancelled' || $current) {
                $row['timeline'][] = [
                    'status' => $status,
                    'label' => $label,
                    'at' => $events[$status] ?? null,
                    'state' => $current ? 'current' : ($complete || isset($events[$status]) ? 'done' : 'pending'),
                ];
            }
            if ($current) {
                $complete = false;
            }
        }

        return $row + json_decode($snapshot, true, flags: JSON_THROW_ON_ERROR);
    }
}
