<?php

declare(strict_types=1);

namespace App\Migration;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version202611270002 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les profils administratifs. Les administrateurs existants conservent leur accès.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE account ADD COLUMN access_profile TEXT NOT NULL DEFAULT 'full'
                CHECK (access_profile IN ('full', 'commercial', 'catalogue', 'editorial'))
            SQL);
        $this->addSql('PRAGMA user_version = 3');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Restaurer la sauvegarde SQLite en cas de retour arrière.');
    }
}
