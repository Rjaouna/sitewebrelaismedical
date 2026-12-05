<?php

declare(strict_types=1);

use App\Kernel;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Tester\CommandTester;

require dirname(__DIR__).'/vendor/autoload.php';

$database = sys_get_temp_dir().DIRECTORY_SEPARATOR.'relais-admin-fixture-'.bin2hex(random_bytes(12)).'.sqlite';
$password = 'Fixture-'.bin2hex(random_bytes(12));
putenv('RELAIS_COMMERCE_DB='.$database);
putenv('RELAIS_ADMIN_FIXTURE_PASSWORD='.$password);
putenv('APP_SECRET='.bin2hex(random_bytes(32)));

try {
    $kernel = new Kernel('admin_fixture', true);
    $application = new Application($kernel);
    $tester = new CommandTester($application->find('app:fixtures:admin'));
    if ($tester->execute([], ['interactive' => false]) !== 0) {
        throw new RuntimeException('La création de la fixture a échoué.');
    }
    $db = new PDO('sqlite:'.$database, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $row = $db->query("SELECT email, role, enabled, secret, access_profile FROM account WHERE email = 'admin@relaismedical.com'")->fetch(PDO::FETCH_ASSOC);
    if (!$row || $row['role'] !== 'admin' || (int) $row['enabled'] !== 1 || $row['access_profile'] !== 'full' || !password_verify($password, $row['secret']) || $row['secret'] === $password) {
        throw new RuntimeException('Le compte ou le hachage du mot de passe est incorrect.');
    }
    putenv('RELAIS_ADMIN_FIXTURE_PASSWORD=Autre-mot-de-passe-pour-test');
    if ($tester->execute([], ['interactive' => false]) !== 0 || $db->query("SELECT secret FROM account WHERE email = 'admin@relaismedical.com'")->fetchColumn() !== $row['secret']) {
        throw new RuntimeException('La réexécution a modifié un compte existant.');
    }
    $db->exec("UPDATE account SET enabled = 0 WHERE email = 'admin@relaismedical.com'");
    if ($tester->execute([], ['interactive' => false]) === 0 || (int) $db->query("SELECT enabled FROM account WHERE email = 'admin@relaismedical.com'")->fetchColumn() !== 0) {
        throw new RuntimeException('Le compte désactivé a été réactivé.');
    }
    $db->exec("UPDATE account SET role = 'client' WHERE email = 'admin@relaismedical.com'");
    if ($tester->execute([], ['interactive' => false]) === 0 || $db->query("SELECT role FROM account WHERE email = 'admin@relaismedical.com'")->fetchColumn() !== 'client') {
        throw new RuntimeException('La collision avec un compte client n’a pas été refusée.');
    }
    $db->exec("DELETE FROM account WHERE email = 'admin@relaismedical.com'");
    putenv('RELAIS_ADMIN_FIXTURE_PASSWORD');
    if ($tester->execute([], ['interactive' => false]) === 0 || (int) $db->query('SELECT COUNT(*) FROM account')->fetchColumn() !== 0) {
        throw new RuntimeException('L’absence de mot de passe n’a pas été refusée.');
    }
    echo "Fixture administrateur vérifiée : création, hachage, réexécution, collision et secret manquant.\n";
} finally {
    $db = null;
    if (isset($kernel)) {
        $kernel->shutdown();
    }
    unset($tester, $application, $kernel);
    gc_collect_cycles();
    putenv('RELAIS_ADMIN_FIXTURE_PASSWORD');
    putenv('RELAIS_COMMERCE_DB');
    if (is_file($database)) {
        unlink($database);
    }
}
