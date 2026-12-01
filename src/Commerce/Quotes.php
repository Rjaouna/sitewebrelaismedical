<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;

final class Quotes
{
    public const STATUS_LABELS = [
        'new' => 'Reçue', 'processing' => 'En cours', 'offered' => 'Offre envoyée',
        'closed' => 'Clôturée', 'accepted' => 'Convertie en commande',
    ];

    private const TRANSITIONS = [
        'new' => ['processing', 'offered', 'closed'],
        'processing' => ['offered', 'closed'],
        'offered' => ['offered', 'closed'],
        'closed' => ['processing', 'offered'],
    ];

    public function __construct(private readonly Store $store, private readonly Basket $basket, private readonly Settings $settings)
    {
    }

    public function submit(Request $request, array $account, string $message): int
    {
        if (($account['role'] ?? null) !== 'client' || $this->settings->values()['quotes_enabled'] !== '1') {
            throw new InvalidArgumentException('Les demandes de devis sont indisponibles.');
        }
        $token = $request->getSession()->get('commerce_quote_token');
        if (!$token) {
            throw new InvalidArgumentException('Ajoutez un article sur devis à votre panier.');
        }
        $existing = $this->findByToken($token, $account['id']);
        if ($existing !== null) {
            $this->basket->removeLines($request, $existing['lines']);

            return $existing['id'];
        }
        $summary = $this->basket->summary($request, $account);
        $lines = array_values(array_filter($summary['lines'], static fn (array $line): bool => $line['unit'] === null));
        if (!$lines) {
            throw new InvalidArgumentException('Les articles tarifés peuvent être commandés depuis le panier.');
        }
        $snapshot = [
            'lines' => $lines, 'total' => 0, 'pending' => true, 'currency' => $summary['currency'], 'message' => $message,
            'company' => $account['company'], 'name' => $account['name'], 'email' => $account['email'],
        ];
        $id = $this->store->query(<<<'SQL'
            INSERT INTO quote (token, account_id, created, value)
            VALUES (?, ?, ?, ?) ON CONFLICT(token) DO NOTHING RETURNING id
            SQL, [$token, $account['id'], gmdate(DATE_ATOM), $this->encode($snapshot)])->fetchColumn();
        if ($id !== false) {
            $this->event((int) $id, 'new');
        }
        $saved = $id === false ? $this->findByToken($token, $account['id']) : ['id' => (int) $id, 'lines' => $lines];
        if ($saved === null) {
            throw new InvalidArgumentException('Actualisez votre panier avant de demander un devis.');
        }
        $this->basket->removeLines($request, $saved['lines']);

        return $saved['id'];
    }

    public function list(?int $accountId = null): array
    {
        $sql = <<<'SQL'
            SELECT q.id, q.status, q.created, q.value, q.offer, q.offer_version, o.id AS order_id,
                (SELECT json_group_object(status, occurred_at) FROM (
                    SELECT status, MAX(occurred_at) AS occurred_at FROM quote_event WHERE quote_id = q.id GROUP BY status
                )) AS events
            FROM quote q LEFT JOIN sales_order o ON o.quote_id = q.id
            SQL;
        $rows = $accountId === null
            ? $this->store->query($sql.' ORDER BY q.id DESC')->fetchAll()
            : $this->store->query($sql.' WHERE q.account_id = ? ORDER BY q.id DESC', [$accountId])->fetchAll();

        return array_map($this->view(...), $rows);
    }

    public function respond(array $data): int
    {
        $id = $data['id'] ?? null;
        $status = $data['status'] ?? null;
        $version = $data['offer_version'] ?? 0;
        if (!is_int($id) || !is_string($status) || !is_int($version)) {
            throw new InvalidArgumentException('Choisissez une action valide pour le devis.');
        }

        return $this->store->transaction(function () use ($data, $id, $status, $version): int {
            // Acquire the write lock before reading the offer that the client can accept.
            $this->store->query('UPDATE quote SET offer_version = offer_version WHERE id = ?', [$id]);
            $quote = $this->store->query('SELECT status, value, offer_version FROM quote WHERE id = ?', [$id])->fetch();
            if (!$quote || $quote['offer_version'] !== $version || !in_array($status, self::TRANSITIONS[$quote['status']] ?? [], true)) {
                throw new InvalidArgumentException('Le devis a changé ou cette action est indisponible. Rouvrez la demande.');
            }
            if ($status === 'offered') {
                $snapshot = json_decode($quote['value'], true, flags: JSON_THROW_ON_ERROR);
                $offer = $this->prepareOffer($snapshot, $data);
                $this->store->query('UPDATE quote SET status = ?, offer = ?, offer_version = offer_version + 1 WHERE id = ?', [$status, $this->encode($offer), $id]);
            } else {
                $this->store->query('UPDATE quote SET status = ? WHERE id = ?', [$status, $id]);
            }
            $this->event($id, $status);

            return $id;
        });
    }

    public function claimOffer(int $id, int $accountId, int $version): ?array
    {
        $offer = $this->store->query(<<<'SQL'
            UPDATE quote SET status = 'accepted'
            WHERE id = ? AND account_id = ? AND status = 'offered' AND offer_version = ? AND offer IS NOT NULL
            RETURNING offer
            SQL, [$id, $accountId, $version])->fetchColumn();

        if ($offer === false) {
            return null;
        }
        $this->event($id, 'accepted');

        return json_decode($offer, true, flags: JSON_THROW_ON_ERROR);
    }

    private function prepareOffer(array $request, array $data): array
    {
        $lines = $request['lines'];
        $units = $data['offer_units'] ?? null;
        if (!$lines || !is_array($units) || !array_is_list($units) || count($units) !== count($lines)) {
            throw new InvalidArgumentException('Indiquez un prix unitaire HT pour chaque article du devis.');
        }
        $total = 0;
        foreach ($lines as $index => &$line) {
            $line['unit'] = Fields::amount($units[$index], 110000000, 'Prix unitaire HT de la ligne '.($index + 1));
            $total += $line['unit'] * $line['quantity'];
        }
        unset($line);
        $rate = $this->settings->taxRate();

        return [
            'lines' => $lines, 'currency' => $request['currency'], 'total' => $total,
            'tax' => Settings::taxAmount($total, $rate), 'tax_rate' => $rate,
            'message' => Fields::text($data['offer_message'] ?? '', 3000), 'issued_at' => time(),
        ];
    }

    private function findByToken(string $token, int $accountId): ?array
    {
        $existing = $this->store->query('SELECT id, value FROM quote WHERE token = ? AND account_id = ?', [$token, $accountId])->fetch();

        return $existing ? ['id' => $existing['id']] + json_decode($existing['value'], true, flags: JSON_THROW_ON_ERROR) : null;
    }

    private function view(array $row): array
    {
        $value = json_decode($row['value'], true, flags: JSON_THROW_ON_ERROR);
        $offer = $row['offer'] === null ? null : json_decode($row['offer'], true, flags: JSON_THROW_ON_ERROR);
        $events = $row['events'] === null ? [] : json_decode($row['events'], true, flags: JSON_THROW_ON_ERROR);
        unset($row['value'], $row['events']);
        $row['offer'] = $offer;
        $row['status_label'] = self::STATUS_LABELS[$row['status']] ?? $row['status'];
        $row['next_statuses'] = array_intersect_key(self::STATUS_LABELS, array_flip(self::TRANSITIONS[$row['status']] ?? []));
        $row['events'] = $events;
        $row['status_at'] = $events[$row['status']] ?? ($offer['issued_at'] ?? strtotime($row['created']));

        return $row + $value;
    }

    private function event(int $quoteId, string $status): void
    {
        $this->store->query('INSERT INTO quote_event(quote_id, status, occurred_at) VALUES (?, ?, ?)', [$quoteId, $status, time()]);
    }

    private function encode(array $data): string
    {
        return json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
}
