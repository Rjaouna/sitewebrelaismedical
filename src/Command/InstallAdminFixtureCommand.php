<?php

declare(strict_types=1);

namespace App\Command;

use App\Commerce\Accounts;
use App\Commerce\Store;
use PDOException;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(name: 'app:fixtures:admin', description: 'Crée le compte administrateur initial Relais Médical sans modifier les comptes existants.')]
final class InstallAdminFixtureCommand extends Command
{
    private const EMAIL = 'admin@relaismedical.com';

    public function __construct(private readonly Accounts $accounts, private readonly Store $store)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $existing = $this->store->query('SELECT role, enabled, archived_at FROM account WHERE email = ?', [self::EMAIL])->fetch();
        if ($existing) {
            if ($existing['role'] !== 'admin' || !(bool) $existing['enabled'] || $existing['archived_at'] !== null) {
                $io->error('Cette adresse est déjà utilisée par un compte non administrateur ou désactivé. Aucun compte n’a été modifié.');

                return self::FAILURE;
            }
            $io->note('Cet administrateur existe déjà. Son mot de passe et ses droits n’ont pas été modifiés.');

            return self::SUCCESS;
        }

        $password = getenv('RELAIS_ADMIN_FIXTURE_PASSWORD');
        if ($password === false) {
            if (!$input->isInteractive()) {
                $io->error('Utilisez la saisie interactive ou fournissez RELAIS_ADMIN_FIXTURE_PASSWORD dans l’environnement.');

                return self::FAILURE;
            }
            $password = $io->askHidden('Mot de passe administrateur (12 à 72 caractères)');
            $confirmation = $io->askHidden('Confirmez le mot de passe');
            if (!is_string($password) || !is_string($confirmation) || !hash_equals($password, $confirmation)) {
                $io->error('Les mots de passe ne correspondent pas.');

                return self::FAILURE;
            }
        }

        try {
            $this->accounts->addAdmin(self::EMAIL, 'Administrateur Relais Médical', $password);
        } catch (\InvalidArgumentException|PDOException $error) {
            $io->error($error instanceof \InvalidArgumentException ? $error->getMessage() : 'Création impossible : vérifiez que cette adresse n’est pas déjà utilisée.');

            return self::FAILURE;
        }
        $io->success('Administrateur créé : '.self::EMAIL.'. Connectez-vous via /admin/.');

        return self::SUCCESS;
    }
}
