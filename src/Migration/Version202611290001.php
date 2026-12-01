<?php

declare(strict_types=1);

namespace App\Migration;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version202611290001 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute une ville repère facultative aux zones commerciales.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE commercial_zone ADD COLUMN map_city VARCHAR(32) DEFAULT NULL');
        $this->addSql('PRAGMA user_version = 5');
    }

    public function down(Schema $schema): void
    {
        $this->throwIrreversibleMigrationException('Restaurer la sauvegarde SQLite en cas de retour arrière.');
    }
}
