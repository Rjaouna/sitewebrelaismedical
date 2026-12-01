<?php

declare(strict_types=1);

namespace App\Migration;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version202611270001 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les zones, les coordonnées, les commandes et le journal en conservant les comptes existants.';
    }

    public function up(Schema $schema): void
    {
        if ((int) $this->connection->fetchOne('PRAGMA user_version') < 1) {
            $this->addSql(<<<'SQL'
                CREATE TABLE commercial_zone (
                    id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    description TEXT NOT NULL DEFAULT '', colour TEXT NOT NULL DEFAULT '#146b77',
                    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
                    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
                )
                SQL);
            $this->addSql('ALTER TABLE account ADD COLUMN created_at INTEGER');
            $this->addSql('ALTER TABLE account ADD COLUMN zone_id INTEGER REFERENCES commercial_zone(id) ON DELETE RESTRICT');
            $this->addSql('ALTER TABLE account ADD COLUMN archived_at INTEGER');
            $this->addSql('ALTER TABLE account ADD COLUMN onboarding_at INTEGER');
            $this->addSql("ALTER TABLE account ADD COLUMN contact TEXT NOT NULL DEFAULT '{}'");
            $this->addSql('ALTER TABLE account ADD COLUMN image TEXT');
            $this->addSql('UPDATE account SET created_at = (SELECT submitted_at FROM account_registration WHERE account_id = account.id)');
            $this->addSql('CREATE INDEX account_role_created ON account(role, created_at DESC, id DESC)');
            $this->addSql('CREATE INDEX account_zone ON account(zone_id)');
            $this->addSql('CREATE INDEX quote_account ON quote(account_id, id DESC)');
            $this->addSql('CREATE INDEX login_limit_expiry ON login_limit(expires)');
            $this->addSql(<<<'SQL'
                CREATE TABLE sales_order (
                    id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, account_id INTEGER NOT NULL REFERENCES account(id),
                    zone_id INTEGER REFERENCES commercial_zone(id) ON DELETE SET NULL, zone_label TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'fulfilled', 'cancelled')),
                    created_at INTEGER NOT NULL, currency TEXT NOT NULL, total INTEGER NOT NULL CHECK(total >= 0),
                    tax INTEGER NOT NULL CHECK(tax >= 0), snapshot TEXT NOT NULL
                )
                SQL);
            $this->addSql('CREATE INDEX sales_order_account ON sales_order(account_id, id DESC)');
            $this->addSql('CREATE INDEX sales_order_statistics ON sales_order(status, created_at)');
            $this->addSql(<<<'SQL'
                CREATE TABLE activity_log (
                    id INTEGER PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES account(id),
                    resource TEXT NOT NULL, operation TEXT NOT NULL, subject TEXT NOT NULL, created_at INTEGER NOT NULL
                )
                SQL);
        }
        $this->addSql('CREATE INDEX IF NOT EXISTS account_image ON account(image)');
        $this->addSql('PRAGMA user_version = 2');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Restaurer la sauvegarde SQLite en cas de retour arrière.');
    }
}
