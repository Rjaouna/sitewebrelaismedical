<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\PasswordHasher\Hasher\NativePasswordHasher;

final class Accounts
{
    private const MAX_CLIENT_DISCOUNT = 100;

    public function __construct(
        private readonly Store $store,
        private readonly NativePasswordHasher $hasher = new NativePasswordHasher(cost: 12),
    ) {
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
        $account = $this->store->query('SELECT id, email, name, company, role, margin, version, zone_id, access_profile FROM account WHERE id = ? AND version = ? AND enabled = 1 AND archived_at IS NULL', [$identity['id'], $identity['version']])->fetch();

        return $account ?: null;
    }

    public static function clientDiscount(?array $account): ?int
    {
        $rate = $account['margin'] ?? null;

        return is_int($rate) && $rate >= 0 && $rate <= self::MAX_CLIENT_DISCOUNT * 100 ? $rate : null;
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
        $id = hash('sha256', ($request->getClientIp() ?? '').'|'.strtolower($email));
        if (!$this->store->allowAttempt($id, 8, 900)) {
            return false;
        }
        $account = $this->store->query('SELECT id, secret, version FROM account WHERE email = ? AND enabled = 1 AND archived_at IS NULL', [$email])->fetch();
        $dummy = '$2y$12$0aTddqydxXmMQpKya3p7U.y9f6v4IUaWtOwyaDfS0d47zyfQFZShi';
        if (!$this->hasher->verify($account['secret'] ?? $dummy, substr($password, 0, 72)) || !$account || strlen($password) > 72 || str_contains($password, "\0")) {
            return false;
        }
        if ($this->hasher->needsRehash($account['secret'])) {
            $this->store->query('UPDATE account SET secret = ? WHERE id = ? AND secret = ?', [$this->hasher->hash($password), $account['id'], $account['secret']]);
        }
        $this->store->query('DELETE FROM login_limit WHERE identifier = ?', [$id]);
        $session = $request->getSession();
        $session->invalidate();
        $session->set('commerce_account', ['id' => $account['id'], 'version' => $account['version'], 'scope' => $this->store->scope()]);

        return true;
    }

    public function listClients(): array
    {
        $clients = $this->store->query(<<<'SQL'
            SELECT a.id, a.email, a.name, a.company, a.margin, a.enabled, a.created_at, a.zone_id,
                a.archived_at, a.image, a.contact, z.name AS zone, z.colour AS zone_colour,
                r.ice, r.details, r.submitted_at,
                CASE WHEN r.account_id IS NOT NULL AND r.approved_at IS NULL THEN 1 ELSE 0 END AS pending
            FROM account a LEFT JOIN account_registration r ON r.account_id = a.id
            LEFT JOIN commercial_zone z ON z.id = a.zone_id
            WHERE a.role = 'client' ORDER BY COALESCE(a.created_at, 0) DESC, a.id DESC
            SQL)->fetchAll();
        foreach ($clients as &$client) {
            $client['details'] = $client['details'] === null ? null : json_decode($client['details'], true, flags: JSON_THROW_ON_ERROR);
            $client['contact'] = json_decode($client['contact'], true, flags: JSON_THROW_ON_ERROR);
            $client['recent'] = $client['created_at'] !== null && $client['created_at'] > time() - 7 * 86400;
        }

        return $clients;
    }

    public function hasRegistrationForIce(string $ice): bool
    {
        return (bool) $this->store->query('SELECT 1 FROM account_registration WHERE ice = ? LIMIT 1', [$ice])->fetchColumn();
    }

    public function registerClient(array $data, array $profile): void
    {
        $ice = Fields::ice($data['ice'] ?? '');
        $name = $this->required($data['name'] ?? '', 'Nom du contact', 150);
        $company = $this->required($profile['company'] ?? '', 'Raison sociale', 150);
        $email = $this->email(Fields::text($data['email'] ?? '', 254));
        $password = $data['password'] ?? '';
        if ($password !== ($data['confirmation'] ?? null)) {
            throw new InvalidArgumentException('Les deux mots de passe doivent être identiques.');
        }
        $secret = $this->password($password);
        unset($profile['company']);
        $details = json_encode($profile, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $this->store->transaction(function () use ($email, $name, $company, $secret, $ice, $details): void {
            $now = time();
            $created = $this->store->query(<<<'SQL'
                INSERT INTO account (email, name, company, secret, role, enabled, created_at)
                SELECT ?, ?, ?, ?, 'client', 0, ?
                WHERE NOT EXISTS (SELECT 1 FROM account_registration WHERE ice = ?)
                ON CONFLICT (email) DO NOTHING
                SQL, [$email, $name, $company, $secret, $now, $ice]);
            if ($created->rowCount() !== 1) {
                if ($this->hasRegistrationForIce($ice)) {
                    throw new DuplicateIce();
                }
                throw new InvalidArgumentException('Cette adresse est déjà utilisée. Connectez-vous ou contactez Relais Médical.');
            }
            $this->store->query(
                'INSERT INTO account_registration (account_id, ice, details, submitted_at) VALUES (?, ?, ?, ?)',
                [$this->store->db()->lastInsertId(), $ice, $details, $now],
            );
        });
    }

    public function hasAdmin(): bool
    {
        return (bool) $this->store->query("SELECT 1 FROM account WHERE role = 'admin' LIMIT 1")->fetchColumn();
    }

    public function addAdmin(string $email, string $name, string $password, bool $firstOnly = false, string $profile = 'full'): void
    {
        if (!isset(AdminAccess::PROFILES[$profile])) {
            throw new InvalidArgumentException('Sélectionnez un profil administrateur valide.');
        }
        $created = $this->store->query(<<<'SQL'
            INSERT INTO account (email, name, company, secret, role, created_at, access_profile)
            SELECT ?, ?, 'Relais Médical', ?, 'admin', ?, ?
            WHERE ? = '0' OR NOT EXISTS (SELECT 1 FROM account WHERE role = 'admin')
            SQL, [$this->email($email), $this->required($name, 'Nom', 150), $this->password($password), time(), $profile, $firstOnly ? '1' : '0']);
        if ($created->rowCount() !== 1) {
            throw new InvalidArgumentException('L’installation a déjà été effectuée.');
        }
    }

    public function admins(): array
    {
        return $this->store->query("SELECT id, name, email, enabled, created_at, access_profile FROM account WHERE role = 'admin' ORDER BY id")->fetchAll();
    }

    public function saveAdmin(array $data, int $actor): int
    {
        $id = $data['id'] ?? null;
        $profile = Fields::text($data['access_profile'] ?? 'full', 20);
        if (!isset(AdminAccess::PROFILES[$profile])) {
            throw new InvalidArgumentException('Sélectionnez un profil administrateur valide.');
        }
        if ($id === null) {
            $this->addAdmin(Fields::text($data['email'] ?? '', 254), Fields::text($data['name'] ?? '', 150), Fields::text($data['password'] ?? '', 72), profile: $profile);

            return (int) $this->store->db()->lastInsertId();
        }
        $name = $this->required($data['name'] ?? '', 'Nom', 150);
        $enabled = !empty($data['enabled']) ? 1 : 0;
        if (!is_int($id) || ($id === $actor && (!$enabled || $profile !== 'full'))) {
            throw new InvalidArgumentException('Vous devez conserver votre propre accès complet.');
        }
        $secret = ($data['password'] ?? '') !== '' ? $this->password($data['password']) : null;
        if ($this->store->query(<<<'SQL'
            UPDATE account SET name = ?, enabled = ?, secret = COALESCE(?, secret), access_profile = ?,
                version = version + CASE WHEN enabled <> ? OR ? IS NOT NULL OR access_profile <> ? THEN 1 ELSE 0 END
            WHERE id = ? AND role = 'admin'
            SQL, [$name, $enabled, $secret, $profile, $enabled, $secret, $profile, $id])->rowCount() !== 1) {
            throw new InvalidArgumentException('Administrateur introuvable.');
        }

        return $id;
    }

    public function saveClient(array $data, ?int $id): void
    {
        $name = $this->required($data['name'] ?? '', 'Nom', 150);
        $company = $this->required($data['company'] ?? '', 'Établissement', 150);
        $margin = Fields::amount($data['margin'] ?? null, self::MAX_CLIENT_DISCOUNT, 'Geste commercial');
        $enabled = !empty($data['enabled']) ? 1 : 0;
        if ($id === null) {
            $email = $this->email(Fields::text($data['email'] ?? '', 254));
            $secret = $this->password($data['password'] ?? '');
            $this->store->query("INSERT INTO account (email, name, company, secret, role, margin, enabled, created_at) VALUES (?, ?, ?, ?, 'client', ?, ?, ?)", [$email, $name, $company, $secret, $margin, $enabled, time()]);
            return;
        }
        $this->store->transaction(function () use ($id, $data, $name, $company, $margin, $enabled): void {
            $current = $this->store->query("SELECT email FROM account WHERE id = ? AND role = 'client' AND archived_at IS NULL", [$id])->fetchColumn();
            if ($current === false) {
                throw new InvalidArgumentException('Compte client introuvable.');
            }
            if (array_key_exists('email', $data) && $data['email'] !== $current) {
                throw new InvalidArgumentException('L’adresse e-mail professionnelle est en lecture seule.');
            }
            $updated = $this->store->query(<<<'SQL'
                UPDATE account SET name = ?, company = ?, margin = ?,
                    version = version + CASE WHEN enabled <> ? THEN 1 ELSE 0 END,
                    enabled = ?
                WHERE id = ? AND role = 'client' AND archived_at IS NULL
                SQL, [$name, $company, $margin, $enabled, $enabled, $id]);
            if ($updated->rowCount() !== 1) {
                throw new InvalidArgumentException('Compte client introuvable.');
            }
            if ($enabled) {
                $profile = $this->store->query('SELECT details FROM account_registration WHERE account_id = ? AND approved_at IS NULL', [$id])->fetchColumn();
                if ($profile !== false) {
                    $details = json_decode($profile, true, flags: JSON_THROW_ON_ERROR);
                    foreach (['address' => 250, 'registration_number' => 100, 'tax_id' => 60, 'activity' => 250] as $key => $max) {
                        if (isset($data[$key])) {
                            $details[$key] = Fields::text($data[$key], $max);
                        }
                    }
                    $this->store->query(
                        'UPDATE account_registration SET details = ?, approved_at = ? WHERE account_id = ? AND approved_at IS NULL',
                        [json_encode((object) $details, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), time(), $id],
                    );
                }
            }
        });
    }

    public function clientAction(array $data): void
    {
        $id = $data['id'] ?? null;
        if (!is_int($id)) {
            throw new InvalidArgumentException('Compte client introuvable.');
        }
        $action = $data['action'] ?? '';
        $condition = " WHERE id = ? AND role = 'client' AND archived_at IS NULL";
        if ($action === 'password') {
            $password = $data['password'] ?? '';
            if ($password !== ($data['confirmation'] ?? null)) {
                throw new InvalidArgumentException('Les deux mots de passe doivent être identiques.');
            }
            $updated = $this->store->query('UPDATE account SET secret = ?, version = version + 1'.$condition, [$this->password($password), $id]);
        } elseif ($action === 'archive') {
            $updated = $this->store->query('UPDATE account SET archived_at = ?, enabled = 0, zone_id = NULL, version = version + 1'.$condition, [time(), $id]);
        } elseif ($action === 'restore') {
            $updated = $this->store->query("UPDATE account SET archived_at = NULL WHERE id = ? AND role = 'client' AND archived_at IS NOT NULL", [$id]);
        } elseif ($action === 'access') {
            if (!is_bool($data['enabled'] ?? null)) {
                throw new InvalidArgumentException('Indiquez le nouvel état de l’accès.');
            }
            $updated = $this->store->query(
                'UPDATE account SET enabled = ?, version = version + 1'.$condition
                .' AND NOT EXISTS (SELECT 1 FROM account_registration WHERE account_id = account.id AND approved_at IS NULL)',
                [$data['enabled'] ? 1 : 0, $id],
            );
        } elseif ($action === 'image') {
            $image = $data['image'] ?? null;
            if ($image !== null && (!is_string($image) || !preg_match('/^[a-f0-9]{32}\.webp$/D', $image) || !$this->store->entry('client_image', $image))) {
                throw new InvalidArgumentException('Importez une image depuis la fiche client.');
            }
            $updated = $this->store->query('UPDATE account SET image = ?'.$condition, [$image, $id]);
        } else {
            throw new InvalidArgumentException('Cette action est indisponible.');
        }
        if ($updated->rowCount() !== 1) {
            throw new InvalidArgumentException('Compte client introuvable.');
        }
    }

    public function profile(int $id): ?array
    {
        $record = $this->store->query(<<<'SQL'
            SELECT a.name, a.email, a.company, a.contact, a.onboarding_at, r.ice, r.details
            FROM account a LEFT JOIN account_registration r ON r.account_id = a.id
            WHERE a.id = ? AND a.role = 'client' AND a.enabled = 1 AND a.archived_at IS NULL
            SQL, [$id])->fetch();
        if (!$record) {
            return null;
        }
        $record['contact'] = json_decode($record['contact'], true, flags: JSON_THROW_ON_ERROR);
        $legal = json_decode($record['details'] ?? '{}', true, flags: JSON_THROW_ON_ERROR);
        $record['details'] = array_intersect_key($legal, array_flip(['registration_number', 'legal_form', 'address', 'city']));

        return $record;
    }

    public function saveProfile(int $id, array $data): array
    {
        return $this->store->transaction(function () use ($id, $data): array {
            if (!$this->profile($id)) {
                throw new InvalidArgumentException('Compte client introuvable.');
            }
            if (($data['action'] ?? '') === 'skip') {
                $this->store->query('UPDATE account SET onboarding_at = COALESCE(onboarding_at, ?) WHERE id = ?', [time(), $id]);
            } else {
                $limits = ['name' => 150, 'phone' => 35, 'address' => 250, 'city' => 100, 'postal' => 20, 'country' => 100,
                    'shipping_address' => 250, 'shipping_city' => 100, 'shipping_postal' => 20, 'shipping_country' => 100];
                if (array_diff_key($data, $limits + ['same_address' => true])) {
                    throw new InvalidArgumentException('Seules les coordonnées du contact peuvent être modifiées.');
                }
                $name = $this->required($data['name'] ?? '', 'Nom du contact', 150);
                $contact = [];
                foreach (array_diff_key($limits, ['name' => true]) as $key => $limit) {
                    $contact[$key] = Fields::text($data[$key] ?? '', $limit);
                }
                if ($contact['phone'] !== '' && !preg_match('/^\+?[\d ().-]{6,35}$/D', $contact['phone'])) {
                    throw new InvalidArgumentException('Renseignez un numéro de téléphone valide.');
                }
                if (($data['same_address'] ?? false) === true) {
                    foreach (['address', 'city', 'postal', 'country'] as $key) {
                        $contact['shipping_'.$key] = $contact[$key];
                    }
                }
                $this->store->query('UPDATE account SET name = ?, contact = ?, onboarding_at = COALESCE(onboarding_at, ?) WHERE id = ?',
                    [$name, json_encode($contact, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), time(), $id]);
            }

            return $this->profile($id);
        });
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

        return $this->hasher->hash($value);
    }
}
