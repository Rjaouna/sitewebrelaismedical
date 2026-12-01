<?php

declare(strict_types=1);

namespace App\Migration;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version202611290002 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Conserve les horodatages successifs des demandes de devis pour le suivi commercial.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            CREATE TABLE quote_event (
                id INTEGER PRIMARY KEY,
                quote_id INTEGER NOT NULL REFERENCES quote(id) ON DELETE CASCADE,
                status TEXT NOT NULL,
                occurred_at INTEGER NOT NULL
            )
            SQL);
        $this->addSql('CREATE INDEX quote_event_quote ON quote_event(quote_id, occurred_at)');
        $this->addSql('PRAGMA user_version = 6');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Restaurer la sauvegarde SQLite en cas de retour arrière.');
    }
}
