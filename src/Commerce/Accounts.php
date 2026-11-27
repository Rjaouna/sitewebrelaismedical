<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;

final class Accounts
{
    public function __construct(private readonly Store $store)
    {
    }

    public function current(Request $request): ?array
    {
        if (!$request->hasPreviousSession()) {
            return null;
        }
        $identity = $request->getSession()->get('commerce_account');
        if (!is_array($identity) || ($identity['scope'] ?? '') !== $this->store->scope()) {
            return null;
        }
        $account = $this->store->query('SELECT id, email, name, company, role, margin, version FROM account WHERE id = ? AND version = ? AND enabled = 1', [$identity['id'], $identity['version']])->fetch();

        return $account ?: null;
    }

    public function csrf(Request $request): string
    {
        $session = $request->getSession();
        if (!$session->has('commerce_csrf')) {
            $session->set('commerce_csrf', bin2hex(random_bytes(32)));
        }

        return $session->get('commerce_csrf');
    }

    public function validCsrf(Request $request, ?string $token): bool
    {
        $expected = $request->getSession()->get('commerce_csrf');

        return is_string($expected) && is_string($token) && hash_equals($expected, $token);
    }

    public function signIn(Request $request, string $email, string $password): bool
    {
        $email = strtolower(trim($email));
        $now = time();
        $id = hash('sha256', ($request->getClientIp() ?? '').'|'.strtolower($email));
        $this->store->query('DELETE FROM login_limit WHERE expires <= ?', [$now]);
        $this->store->query(<<<'SQL'
            INSERT INTO login_limit VALUES (?, 1, ?) ON CONFLICT (identifier)
            DO UPDATE SET attempts = attempts + 1
            SQL, [$id, $now + 900]);
        $limit = $this->store->query('SELECT attempts FROM login_limit WHERE identifier = ?', [$id])->fetchColumn();
        if ($limit > 8) {
            return false;
        }
        $account = $this->store->query('SELECT id, secret, version FROM account WHERE email = ? AND enabled = 1', [$email])->fetch();
        $dummy = '$2y$12$0aTddqydxXmMQpKya3p7U.y9f6v4IUaWtOwyaDfS0d47zyfQFZShi';
        if (!password_verify(substr($password, 0, 73), $account['secret'] ?? $dummy) || !$account || strlen($password) > 72) {
            return false;
        }
        $this->store->query('DELETE FROM login_limit WHERE identifier = ?', [$id]);
        $session = $request->getSession();
        $session->invalidate();
        $session->set('commerce_account', ['id' => $account['id'], 'version' => $account['version'], 'scope' => $this->store->scope()]);

        return true;
    }

    public function listClients(): array
    {
        return $this->store->query("SELECT id, email, name, company, margin, enabled FROM account WHERE role = 'client' ORDER BY company, name")->fetchAll();
    }

    public function hasAdmin(): bool
    {
        return (bool) $this->store->query("SELECT 1 FROM account WHERE role = 'admin' LIMIT 1")->fetchColumn();
    }

    public function addAdmin(string $email, string $name, string $password, bool $firstOnly = false): void
    {
        $created = $this->store->query(<<<'SQL'
            INSERT INTO account (email, name, company, secret, role)
            SELECT ?, ?, 'Relais Médical', ?, 'admin'
            WHERE ? = '0' OR NOT EXISTS (SELECT 1 FROM account WHERE role = 'admin')
            SQL, [$this->email($email), $this->required($name, 'Nom', 150), $this->password($password), $firstOnly ? '1' : '0']);
        if ($created->rowCount() !== 1) {
            throw new InvalidArgumentException('L’installation a déjà été effectuée.');
        }
    }

    public function saveClient(array $data, ?int $id): void
    {
        $email = $this->email(Fields::text($data['email'] ?? '', 254));
        $name = $this->required($data['name'] ?? '', 'Nom', 150);
        $company = $this->required($data['company'] ?? '', 'Établissement', 150);
        $margin = Fields::amount($data['margin'] ?? null, 1000, 'Taux de marge');
        $enabled = !empty($data['enabled']) ? 1 : 0;
        $password = $data['password'] ?? '';
        $secret = $id === null || $password !== '' ? $this->password($password) : null;
        $owner = $this->store->query('SELECT id FROM account WHERE email = ?', [$email])->fetchColumn();
        if ($owner !== false && (int) $owner !== $id) {
            throw new InvalidArgumentException('Cette adresse est déjà utilisée.');
        }
        if ($id === null) {
            $this->store->query("INSERT INTO account (email, name, company, secret, role, margin, enabled) VALUES (?, ?, ?, ?, 'client', ?, ?)", [$email, $name, $company, $secret, $margin, $enabled]);
            return;
        }
        if (!$this->store->query("SELECT 1 FROM account WHERE id = ? AND role = 'client'", [$id])->fetchColumn()) {
            throw new InvalidArgumentException('Compte client introuvable.');
        }
        $this->store->query(<<<'SQL'
            UPDATE account SET email = ?, name = ?, company = ?, margin = ?,
                version = version + CASE WHEN enabled <> ? OR ? IS NOT NULL THEN 1 ELSE 0 END,
                enabled = ?, secret = COALESCE(?, secret)
            WHERE id = ? AND role = 'client'
            SQL, [$email, $name, $company, $margin, $enabled, $secret, $enabled, $secret, $id]);
    }

    private function email(string $value): string
    {
        $email = strtolower(trim($value));
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new InvalidArgumentException('Renseignez une adresse e-mail valide.');
        }

        return $email;
    }

    private function required(mixed $value, string $label, int $max): string
    {
        $text = Fields::text($value, $max);
        if ($text === '') {
            throw new InvalidArgumentException($label.' requis.');
        }

        return $text;
    }

    private function password(mixed $value): string
    {
        if (!is_string($value) || strlen($value) < 12 || strlen($value) > 72 || str_contains($value, "\0")) {
            throw new InvalidArgumentException('Le mot de passe doit contenir entre 12 et 72 octets.');
        }

        return password_hash($value, PASSWORD_DEFAULT);
    }
}
