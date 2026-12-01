<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Migration\Version202611270001;
use App\Migration\Version202611270002;
use App\Migration\Version202611280001;
use App\Migration\Version202611290001;
use App\Migration\Version202611290002;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\Migrations\Configuration\Connection\ExistingConnection;
use Doctrine\Migrations\Configuration\Migration\ConfigurationArray;
use Doctrine\Migrations\DependencyFactory;
use Doctrine\Migrations\MigratorConfiguration;
use PDO;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class Store
{
    private const SCHEMA_VERSION = 6;
    private ?Connection $connection = null;

    public function __construct(#[Autowire('%kernel.project_dir%')] private readonly string $root)
    {
    }

    public function db(): PDO
    {
        return $this->connection()->getNativeConnection();
    }

    public function connection(): Connection
    {
        if ($this->connection !== null) {
            return $this->connection;
        }

        $connection = DriverManager::getConnection(['driver' => 'pdo_sqlite', 'path' => $this->path()]);
        $db = $connection->getNativeConnection();
        $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $db->exec('PRAGMA busy_timeout = 5000');
        $db->exec('PRAGMA foreign_keys = ON');
        if ((int) $db->query('PRAGMA user_version')->fetchColumn() >= self::SCHEMA_VERSION) {
            return $this->connection = $connection;
        }
        $db->exec(<<<'SQL'
            CREATE TABLE IF NOT EXISTS content (
                collection TEXT NOT NULL, path TEXT NOT NULL, value TEXT,
                PRIMARY KEY (collection, path)
            );
            CREATE TABLE IF NOT EXISTS account (
                id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                name TEXT NOT NULL, company TEXT NOT NULL, secret TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('admin', 'client')),
                margin INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1,
                version INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS login_limit (
                identifier TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS account_registration (
                account_id INTEGER PRIMARY KEY, ice TEXT NOT NULL,
                details TEXT NOT NULL, submitted_at INTEGER NOT NULL, approved_at INTEGER,
                FOREIGN KEY (account_id) REFERENCES account(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS quote (
                id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, account_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'new', created TEXT NOT NULL, value TEXT NOT NULL,
                FOREIGN KEY (account_id) REFERENCES account(id)
            );
            SQL);

        $this->migrate($connection);

        return $this->connection = $connection;
    }

    private function migrate(Connection $connection): void
    {
        $connection->transactional(static function (Connection $db): void {
            // Serialize startup migrations across requests before checking the schema again.
            $db->executeStatement('UPDATE content SET value = value WHERE 0');
            if ((int) $db->fetchOne('PRAGMA user_version') >= self::SCHEMA_VERSION) {
                return;
            }
            $factory = DependencyFactory::fromConnection(
                new ConfigurationArray(['migrations' => [
                    Version202611270001::class,
                    Version202611270002::class,
                    Version202611280001::class,
                    Version202611290001::class,
                    Version202611290002::class,
                ]]),
                new ExistingConnection($db),
            );
            $factory->getMetadataStorage()->ensureInitialized();
            $target = $factory->getVersionAliasResolver()->resolveVersionAlias('latest');
            $plan = $factory->getMigrationPlanCalculator()->getPlanUntilVersion($target);
            $factory->getMigrator()->migrate($plan, new MigratorConfiguration());
        });
    }

    public function transaction(callable $operation): mixed
    {
        $db = $this->connection();
        if ($db->isTransactionActive()) {
            return $operation();
        }

        return $db->transactional(static fn () => $operation());
    }

    public function scope(): string
    {
        return hash('sha256', $this->path());
    }

    private function path(): string
    {
        return getenv('RELAIS_COMMERCE_DB') ?: $this->root.'/var/relais-commerce.sqlite';
    }

    public function entries(string $collection): array
    {
        $rows = $this->query('SELECT path, value FROM content WHERE collection = ?', [$collection])->fetchAll();
        $entries = [];
        foreach ($rows as $row) {
            $entries[$row['path']] = $row['value'] === null ? null : json_decode($row['value'], true, flags: JSON_THROW_ON_ERROR);
        }

        return $entries;
    }

    public function save(string $collection, string $path, ?array $value): void
    {
        $this->query(
            'INSERT INTO content (collection, path, value) VALUES (?, ?, ?) ON CONFLICT (collection, path) DO UPDATE SET value = excluded.value',
            [$collection, $path, $value === null ? null : json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)],
        );
    }

    public function entry(string $collection, string $path): ?array
    {
        $value = $this->query('SELECT value FROM content WHERE collection = ? AND path = ?', [$collection, $path])->fetchColumn();

        return is_string($value) ? json_decode($value, true, flags: JSON_THROW_ON_ERROR) : null;
    }

    public function allowAttempt(string $identifier, int $limit, int $seconds): bool
    {
        $now = time();
        $this->query('DELETE FROM login_limit WHERE expires <= ?', [$now]);
        $attempts = $this->query(<<<'SQL'
            INSERT INTO login_limit VALUES (?, 1, ?) ON CONFLICT (identifier)
            DO UPDATE SET attempts = attempts + 1
            RETURNING attempts
            SQL, [$identifier, $now + $seconds])->fetchColumn();

        return (int) $attempts <= $limit;
    }

    public function query(string $sql, array $parameters = []): \PDOStatement
    {
        $statement = $this->db()->prepare($sql);
        $statement->execute($parameters);

        return $statement;
    }
}
