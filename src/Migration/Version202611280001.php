<?php

declare(strict_types=1);

namespace App\Migration;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version202611280001 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les offres de devis, la conversion unique en commande et les étapes de livraison.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE quote ADD COLUMN offer TEXT');
        $this->addSql('ALTER TABLE quote ADD COLUMN offer_version INTEGER NOT NULL DEFAULT 0');
        $this->addSql(<<<'SQL'
            CREATE TABLE sales_order_next (
                id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, account_id INTEGER NOT NULL REFERENCES account(id),
                zone_id INTEGER REFERENCES commercial_zone(id) ON DELETE SET NULL, zone_label TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'preparing', 'shipped', 'fulfilled', 'cancelled')),
                created_at INTEGER NOT NULL, currency TEXT NOT NULL, total INTEGER NOT NULL CHECK(total >= 0),
                tax INTEGER NOT NULL CHECK(tax >= 0), snapshot TEXT NOT NULL, quote_id INTEGER UNIQUE REFERENCES quote(id)
            )
            SQL);
        $this->addSql(<<<'SQL'
            INSERT INTO sales_order_next (id, token, account_id, zone_id, zone_label, status, created_at, currency, total, tax, snapshot)
            SELECT id, token, account_id, zone_id, zone_label, status, created_at, currency, total, tax, snapshot FROM sales_order
            SQL);
        $this->addSql('DROP TABLE sales_order');
        $this->addSql('ALTER TABLE sales_order_next RENAME TO sales_order');
        $this->addSql('CREATE INDEX sales_order_account ON sales_order(account_id, id DESC)');
        $this->addSql('CREATE INDEX sales_order_statistics ON sales_order(status, created_at)');
        $this->addSql(<<<'SQL'
            CREATE TABLE sales_order_event (
                order_id INTEGER NOT NULL REFERENCES sales_order(id) ON DELETE CASCADE,
                status TEXT NOT NULL, occurred_at INTEGER NOT NULL,
                PRIMARY KEY (order_id, status)
            )
            SQL);
        $this->addSql('PRAGMA user_version = 4');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Restaurer la sauvegarde SQLite en cas de retour arrière.');
    }
}
