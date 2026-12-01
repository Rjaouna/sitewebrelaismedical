<?php

declare(strict_types=1);

namespace App\Command;

use App\Commerce\CommerceEntities;
use App\Commerce\Store;
use Doctrine\ORM\Tools\SchemaValidator;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'relais:commerce:migrate', description: 'Met à niveau le schéma commercial et vérifie les clés étrangères.')]
final class UpgradeCommerceCommand extends Command
{
    public function __construct(private readonly Store $store, private readonly CommerceEntities $entities)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $violations = $this->store->query('PRAGMA foreign_key_check')->fetchAll();
        $integrity = $this->store->query('PRAGMA integrity_check')->fetchColumn();
        if ($violations || $integrity !== 'ok') {
            $output->writeln('<error>Contrôles d’intégrité SQLite en échec.</error>');

            return Command::FAILURE;
        }
        $mappingErrors = (new SchemaValidator($this->entities->manager()))->validateMapping();
        if ($mappingErrors) {
            foreach ($mappingErrors as $messages) {
                $output->writeln($messages);
            }

            return Command::FAILURE;
        }
        $version = $this->store->query('PRAGMA user_version')->fetchColumn();
        $output->writeln('<info>Schéma SQLite '.$version.' · Intégrité, clés étrangères et mapping Doctrine vérifiés.</info>');

        return Command::SUCCESS;
    }
}
