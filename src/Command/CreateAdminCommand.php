<?php

declare(strict_types=1);

namespace App\Command;

use App\Commerce\Accounts;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(name: 'app:admin:create', description: 'Créer un compte administrateur Relais Médical')]
final class CreateAdminCommand extends Command
{
    public function __construct(private readonly Accounts $accounts)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        if (!$input->isInteractive()) {
            $io->error('Lancez la commande en mode interactif pour saisir le mot de passe de manière masquée.');

            return self::FAILURE;
        }
        try {
            $email = $io->ask('E-mail de connexion');
            $name = $io->ask('Nom');
            $password = $io->askHidden('Mot de passe, 12 caractères minimum');
            $confirm = $io->askHidden('Confirmez le mot de passe');
            if (!is_string($password) || !hash_equals($password, (string) $confirm)) {
                throw new \InvalidArgumentException('Les mots de passe diffèrent.');
            }
            $this->accounts->addAdmin((string) $email, (string) $name, $password);
        } catch (\InvalidArgumentException|\PDOException $error) {
            $io->error($error instanceof \InvalidArgumentException ? $error->getMessage() : 'Impossible de créer le compte. Vérifiez que l’e-mail n’est pas déjà utilisé.');

            return self::FAILURE;
        }
        $io->success('Compte créé. Connectez-vous via /admin/.');

        return self::SUCCESS;
    }
}
