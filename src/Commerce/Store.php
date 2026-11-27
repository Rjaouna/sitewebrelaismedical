<?php

declare(strict_types=1);

namespace App\Commerce;

use PDO;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class Store
{
    private ?PDO $connection = null;

    public function __construct(#[Autowire('%kernel.project_dir%')] private readonly string $root)
    {
    }

    public function db(): PDO
    {
        if ($this->connection !== null) {
            return $this->connection;
        }

        $db = new PDO('sqlite:'.$this->path(), options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
        $db->exec('PRAGMA busy_timeout = 5000');
        $db->exec('PRAGMA foreign_keys = ON');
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
            CREATE TABLE IF NOT EXISTS quote (
                id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, account_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'new', created TEXT NOT NULL, value TEXT NOT NULL,
                FOREIGN KEY (account_id) REFERENCES account(id)
            );
            SQL);

        return $this->connection = $db;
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

    public function query(string $sql, array $parameters = []): \PDOStatement
    {
        $statement = $this->db()->prepare($sql);
        $statement->execute($parameters);

        return $statement;
    }
}
