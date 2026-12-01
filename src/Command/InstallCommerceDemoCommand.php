<?php

declare(strict_types=1);

namespace App\Command;

use App\Commerce\Accounts;
use App\Commerce\Settings;
use App\Commerce\Store;
use App\Site\SiteContent;
use DateInterval;
use DateTimeImmutable;
use DateTimeZone;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(
    name: 'app:fixtures:commerce-demo',
    description: 'Réinstalle 15 comptes professionnels, 5 zones et leurs commandes de démonstration.',
)]
final class InstallCommerceDemoCommand extends Command
{
    private const CLIENTS = [
        ['Clinique Al Andalous', 'Sofia El Mansouri', 'sofia.elmansouri'],
        ['Centre Médical Riad', 'Yassine Benali', 'yassine.benali'],
        ['Polyclinique Oasis', 'Salma Chraibi', 'salma.chraibi'],
        ['Hôpital Privé Al Wifaq', 'Amine Kabbaj', 'amine.kabbaj'],
        ['Institut Santé Plus', 'Khadija Ait Lahcen', 'khadija.aitlahcen'],
        ['Clinique Atlas', 'Nadia Bennis', 'nadia.bennis'],
        ['Centre Hospitalier Al Qods', 'Omar Tahiri', 'omar.tahiri'],
        ['Polyclinique Médina', 'Lina El Fassi', 'lina.elfassi'],
        ['Clinique Les Jasmins', 'Mehdi Amrani', 'mehdi.amrani'],
        ['Cabinet Médical Alia', 'Sara Bennani', 'sara.bennani'],
        ['Centre de Soins Al Amal', 'Rachid Idrissi', 'rachid.idrissi'],
        ['Clinique Ibn Sina', 'Meryem Boulahya', 'meryem.boulahya'],
        ['Pôle Santé du Nord', 'Hamza Rami', 'hamza.rami'],
        ['Clinique Anfa Care', 'Imane Azzouzi', 'imane.azzouzi'],
        ['Établissement Médico-Chirurgical Horizon', 'Anas Ziani', 'anas.ziani'],
    ];

    private const ZONES = [
        ['Casablanca Centre', 'CASA-CENTRE', 'casablanca', '#0F766E'],
        ['Rabat-Salé', 'RABAT-SALE', 'rabat', '#0E7490'],
        ['Marrakech Tensift', 'MARRAKECH', 'marrakech', '#B45309'],
        ['Tanger-Tétouan', 'TANGER', 'tanger', '#4F46E5'],
        ['Fès-Meknès', 'FES-MEKNES', 'fes', '#BE123C'],
    ];

    /** @var list<string> */
    private const PRODUCTS = [
        '/produit/modular-patient-monitor-2/',
        '/produit/station-danesthesie/',
        '/produit/lit-de-soins-intensifs-et-semi-intensifs/',
        '/produit/defibrillateur-biphasique-moniteur/',
        '/produit/table-doperation-electrique-pour-chirurgie-generale-c660/',
    ];

    /** Prix HT historiques en centimes, utilisés seulement si le catalogue ne possède pas encore de tarif. */
    private const FIXTURE_COSTS = [
        '/produit/modular-patient-monitor-2/' => 10000,
        '/produit/station-danesthesie/' => 1200000,
        '/produit/lit-de-soins-intensifs-et-semi-intensifs/' => 1800000,
        '/produit/defibrillateur-biphasique-moniteur/' => 1200000,
        '/produit/table-doperation-electrique-pour-chirurgie-generale-c660/' => 1800000,
    ];

    private int $state = 1;

    public function __construct(
        private readonly Store $store,
        private readonly Accounts $accounts,
        private readonly Settings $settings,
        private readonly SiteContent $site,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this
            ->addOption('force', null, InputOption::VALUE_NONE, 'Confirme la suppression des ventes, devis, clients et zones actuels.')
            ->addOption('password', null, InputOption::VALUE_REQUIRED, 'Mot de passe des comptes de démonstration (12 à 72 caractères).')
            ->addOption('seed', null, InputOption::VALUE_REQUIRED, 'Graine déterministe des quantités, tarifs et dates.', '20261129')
            ->addOption('dry-run', null, InputOption::VALUE_NONE, 'Contrôle la fixture sans modifier la base.');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $password = $input->getOption('password');
        $seed = filter_var($input->getOption('seed'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483646]]);
        if ($seed === false) {
            $io->error('La graine doit être un entier compris entre 1 et 2147483646.');

            return self::FAILURE;
        }
        if (!$input->getOption('force') && !$input->getOption('dry-run')) {
            $io->error('Ajoutez --force : cette fixture remplace les ventes, devis, clients professionnels et zones actuels.');

            return self::FAILURE;
        }
        if (!is_string($password) || strlen($password) < 12 || strlen($password) > 72 || str_contains($password, "\0")) {
            $io->error('Passez un mot de passe de 12 à 72 caractères avec --password.');

            return self::FAILURE;
        }

        $products = $this->products();
        if (count($products) < 5) {
            $io->error('Le catalogue ne contient pas les cinq références nécessaires à la fixture.');

            return self::FAILURE;
        }
        if ($input->getOption('dry-run')) {
            $io->note('Aucune donnée modifiée. La fixture créera 5 zones, 15 clients et entre 45 et 90 commandes.');

            return self::SUCCESS;
        }

        $this->state = $seed;
        try {
            $summary = $this->store->transaction(function () use ($password, $products): array {
                $this->resetCommercialData();
                $zones = $this->createZones();
                $summary = [
                    'zones' => count($zones),
                    'clients' => count(self::CLIENTS),
                    'orders' => $this->createClientsAndOrders($zones, $products, $password),
                    'quotes' => $this->createQuotes($products),
                ];
                $this->assertInstalled($summary);

                return $summary;
            });
        } catch (\Throwable) {
            $io->error('Installation interrompue : la transaction a été annulée. Vérifiez la base et les références du catalogue.');

            return self::FAILURE;
        }

        $io->success(sprintf('%d zones, %d clients professionnels, %d commandes et %d devis de démonstration installés.', $summary['zones'], $summary['clients'], $summary['orders'], $summary['quotes']));
        $io->writeln('Tous les comptes utilisent le mot de passe fourni. Changez-le ou supprimez les comptes de démonstration avant toute ouverture publique.');

        return self::SUCCESS;
    }

    private function resetCommercialData(): void
    {
        // Ordre respectant toutes les clés étrangères : ventes → devis → journaux → clients → zones.
        $this->store->query('DELETE FROM sales_order');
        $this->store->query('DELETE FROM quote');
        $this->store->query("DELETE FROM activity_log WHERE actor_id IN (SELECT id FROM account WHERE role = 'client')");
        $this->store->query("DELETE FROM account WHERE role = 'client'");
        $this->store->query('DELETE FROM commercial_zone');
    }

    /** @return array<string, array{id: int, name: string, city: string}> */
    private function createZones(): array
    {
        $now = time();
        $zones = [];
        foreach (self::ZONES as [$name, $code, $city, $colour]) {
            $this->store->query(
                'INSERT INTO commercial_zone(name, code, description, colour, active, created_at, updated_at, map_city) VALUES (?, ?, ?, ?, 1, ?, ?, ?)',
                [$name, $code, 'Zone commerciale de démonstration', $colour, $now, $now, $city],
            );
            $zones[$code] = ['id' => (int) $this->store->db()->lastInsertId(), 'name' => $name, 'city' => $city];
        }

        return $zones;
    }

    /** @param array<string, array{id: int, name: string, city: string}> $zones
     *  @param list<array{path: string, name: string, sku: string, category: string, category_name: string, cost: int}> $products
     */
    private function createClientsAndOrders(array $zones, array $products, string $password): int
    {
        $orders = 0;
        $zoneList = array_values($zones);
        foreach (self::CLIENTS as $index => [$company, $name, $mailbox]) {
            $zone = $zoneList[$index % count($zoneList)];
            $discount = [0, 250, 500, 750, 1000, 1250][$index % 6];
            $email = $mailbox.'@demo.relaismedical.test';
            $ice = str_pad((string) (100000 + $index + 1), 15, '0', STR_PAD_LEFT);
            $details = [
                'company' => $company,
                'registration_number' => (string) (300000 + $index * 37),
                'tax_id' => 'IF-'.(70000 + $index),
                'legal_form' => $index % 3 === 0 ? 'SARL AU' : 'SARL',
                'address' => (12 + $index).' avenue de la Santé',
                'city' => $zone['name'],
                'activity' => 'Établissement de santé professionnel',
            ];
            $this->accounts->registerClient([
                'ice' => $ice,
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'confirmation' => $password,
            ], $details);
            $accountId = $this->store->query('SELECT id FROM account WHERE email = ?', [$email])->fetchColumn();
            if ($accountId === false) {
                throw new \RuntimeException('Création du compte professionnel impossible.');
            }
            $this->accounts->saveClient([
                'name' => $name,
                'company' => $company,
                'margin' => number_format($discount / 100, 2, '.', ''),
                'enabled' => true,
                'address' => $details['address'],
                'registration_number' => $details['registration_number'],
                'tax_id' => $details['tax_id'],
                'activity' => $details['activity'],
            ], (int) $accountId);

            $contact = [
                'phone' => '+212 5'.str_pad((string) (2000000 + $index * 791), 7, '0', STR_PAD_LEFT),
                'address' => $details['address'],
                'city' => $zone['name'],
                'postal' => (string) (10000 + $index * 97),
                'country' => 'Maroc',
                'shipping_address' => $details['address'],
                'shipping_city' => $zone['name'],
                'shipping_postal' => (string) (10000 + $index * 97),
                'shipping_country' => 'Maroc',
            ];
            $this->store->query('UPDATE account SET zone_id = ?, contact = ?, onboarding_at = ? WHERE id = ?', [
                $zone['id'], json_encode($contact, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), time() - 86400, $accountId,
            ]);

            $orderCount = $this->next(3, 6);
            for ($orderIndex = 0; $orderIndex < $orderCount; ++$orderIndex) {
                $this->createOrder((int) $accountId, $company, $name, $email, $contact, $discount, $zone, $products, $index, $orderIndex);
                ++$orders;
            }
        }

        return $orders;
    }

    /** @param list<array{path: string, name: string, sku: string, category: string, category_name: string, cost: int}> $products */
    private function createQuotes(array $products): int
    {
        $accounts = $this->store->query("SELECT id, company, name, email, margin FROM account WHERE role = 'client' ORDER BY id LIMIT 5")->fetchAll();
        $statuses = ['new', 'processing', 'offered', 'closed', 'new'];
        $taxRate = $this->settings->taxRate();
        $currency = $this->settings->values()['currency'];
        foreach ($accounts as $index => $account) {
            $product = $products[($index + 2) % count($products)];
            $quantity = $this->next(1, 3);
            $createdAt = $this->dateFor($index, 9);
            $status = $statuses[$index];
            $line = ['path' => $product['path'], 'name' => $product['name'], 'sku' => $product['sku'], 'quantity' => $quantity, 'unit' => null];
            $value = [
                'lines' => [$line], 'total' => 0, 'pending' => true, 'currency' => $currency,
                'message' => 'Demande de démonstration à traiter avec les conditions professionnelles du client.',
                'company' => $account['company'], 'name' => $account['name'], 'email' => $account['email'],
            ];
            $this->store->query('INSERT INTO quote(token, account_id, status, created, value) VALUES (?, ?, ?, ?, ?)', [
                sprintf('fixture-quote-%02d-%08x', $index + 1, $this->next(1, 0xffffffff)), $account['id'], $status,
                gmdate(DATE_ATOM, $createdAt), json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            ]);
            $quoteId = (int) $this->store->db()->lastInsertId();
            $this->store->query('INSERT INTO quote_event(quote_id, status, occurred_at) VALUES (?, ?, ?)', [$quoteId, 'new', $createdAt]);
            if ($status === 'processing') {
                $this->store->query('INSERT INTO quote_event(quote_id, status, occurred_at) VALUES (?, ?, ?)', [$quoteId, 'processing', $createdAt + 7200]);
            }
            if ($status === 'closed') {
                $this->store->query('INSERT INTO quote_event(quote_id, status, occurred_at) VALUES (?, ?, ?)', [$quoteId, 'closed', $createdAt + 7200]);
            }
            if ($status === 'offered') {
                $margin = (int) $account['margin'];
                $unit = intdiv($product['cost'] * (10000 - $margin) + 5000, 10000);
                $offerLine = $line;
                $offerLine['unit'] = $unit;
                $total = $unit * $quantity;
                $offer = [
                    'lines' => [$offerLine], 'currency' => $currency, 'total' => $total,
                    'tax' => Settings::taxAmount($total, $taxRate), 'tax_rate' => $taxRate,
                    'message' => 'Offre valable sous réserve de disponibilité.', 'issued_at' => $createdAt + 7200,
                ];
                $this->store->query('UPDATE quote SET offer = ?, offer_version = 1 WHERE id = ?', [json_encode($offer, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), $quoteId]);
                $this->store->query('INSERT INTO quote_event(quote_id, status, occurred_at) VALUES (?, ?, ?)', [$quoteId, 'offered', $createdAt + 7200]);
            }
        }

        return count($accounts);
    }

    /** @param array{id: int, name: string, city: string} $zone
     *  @param list<array{path: string, name: string, sku: string, category: string, category_name: string, cost: int}> $products
     */
    private function createOrder(int $accountId, string $company, string $name, string $email, array $contact, int $discount, array $zone, array $products, int $clientIndex, int $orderIndex): void
    {
        $taxRate = $this->settings->taxRate();
        $currency = $this->settings->values()['currency'];
        $product = $products[($clientIndex + $orderIndex + $this->next(0, count($products) - 1)) % count($products)];
        $quantity = $this->next(1, $product['cost'] >= 1000000 ? 2 : 6);
        $unit = intdiv($product['cost'] * (10000 - $discount) + 5000, 10000);
        $createdAt = $this->dateFor($clientIndex, $orderIndex);
        $statuses = ['confirmed', 'preparing', 'shipped', 'fulfilled', 'fulfilled', 'new'];
        $status = $statuses[($clientIndex * 3 + $orderIndex) % count($statuses)];
        $line = [
            'path' => $product['path'],
            'name' => $product['name'],
            'sku' => $product['sku'],
            'quantity' => $quantity,
            'unit' => $unit,
            'category' => $product['category'],
            'category_name' => $product['category_name'],
            'reference_ttc' => $product['cost'] === $unit ? null : $this->withTax($product['cost'], $taxRate),
            'current_ttc' => $this->withTax($unit, $taxRate),
            'client_discount' => $discount,
            'discount' => 0,
        ];
        $total = $unit * $quantity;
        $snapshot = [
            'lines' => [$line],
            'contact' => $contact,
            'name' => $name,
            'company' => $company,
            'email' => $email,
            'tax_rate' => $taxRate,
        ];
        $token = sprintf('fixture-%02d-%02d-%08x', $clientIndex + 1, $orderIndex + 1, $this->next(1, 0xffffffff));
        $this->store->query(
            'INSERT INTO sales_order(token, account_id, zone_id, zone_label, status, created_at, currency, total, tax, snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$token, $accountId, $zone['id'], $zone['name'], $status, $createdAt, $currency, $total, Settings::taxAmount($total, $taxRate), json_encode($snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)],
        );
        $orderId = (int) $this->store->db()->lastInsertId();
        $this->events($orderId, $status, $createdAt);
    }

    /** @return list<array{path: string, name: string, sku: string, category: string, category_name: string, cost: int}> */
    private function products(): array
    {
        $products = [];
        foreach (self::PRODUCTS as $path) {
            $product = $this->site->product($path);
            if (!$product) {
                continue;
            }
            $category = $this->site->productCategory($product);
            $products[] = [
                'path' => $path,
                'name' => $product['name'],
                'sku' => ($product['sku'] ?? '') ?: 'RM-'.strtoupper(dechex(crc32($path))),
                'category' => $category['path'] ?? '',
                'category_name' => $category['name'] ?? 'Sans catégorie',
                'cost' => is_int($product['cost_cents'] ?? null) ? $product['cost_cents'] : self::FIXTURE_COSTS[$path],
            ];
        }

        return $products;
    }

    private function events(int $orderId, string $status, int $createdAt): void
    {
        $timeline = match ($status) {
            'confirmed' => ['confirmed'],
            'preparing' => ['confirmed', 'preparing'],
            'shipped' => ['confirmed', 'preparing', 'shipped'],
            'fulfilled' => ['confirmed', 'preparing', 'shipped', 'fulfilled'],
            default => [],
        };
        foreach ($timeline as $index => $event) {
            $this->store->query('INSERT INTO sales_order_event(order_id, status, occurred_at) VALUES (?, ?, ?)', [$orderId, $event, $createdAt + (($index + 1) * 7200)]);
        }
    }

    private function dateFor(int $clientIndex, int $orderIndex): int
    {
        $timezone = new DateTimeZone('Africa/Casablanca');
        $start = new DateTimeImmutable('today', $timezone);
        $daysAgo = 6 + (($clientIndex * 11 + $orderIndex * 17 + $this->next(0, 18)) % 178);

        return $start->sub(new DateInterval('P'.$daysAgo.'D'))->setTime(9 + ($orderIndex % 7), 15)->getTimestamp();
    }

    private function withTax(int $amount, int $rate): int
    {
        return $amount + Settings::taxAmount($amount, $rate);
    }

    private function next(int $minimum, int $maximum): int
    {
        $this->state = (int) (($this->state * 48271) % 2147483647);

        return $minimum + ($this->state % ($maximum - $minimum + 1));
    }

    /** @param array{zones: int, clients: int, orders: int, quotes: int} $summary */
    private function assertInstalled(array $summary): void
    {
        $clients = (int) $this->store->query("SELECT COUNT(*) FROM account WHERE role = 'client' AND enabled = 1 AND archived_at IS NULL")->fetchColumn();
        $zones = (int) $this->store->query('SELECT COUNT(*) FROM commercial_zone WHERE active = 1')->fetchColumn();
        $orders = (int) $this->store->query('SELECT COUNT(*) FROM sales_order')->fetchColumn();
        $quotes = (int) $this->store->query('SELECT COUNT(*) FROM quote')->fetchColumn();
        $minimum = (int) $this->store->query('SELECT MIN(total) FROM (SELECT COUNT(*) AS total FROM sales_order GROUP BY account_id)')->fetchColumn();
        $maximum = (int) $this->store->query('SELECT MAX(total) FROM (SELECT COUNT(*) AS total FROM sales_order GROUP BY account_id)')->fetchColumn();
        if ($clients !== $summary['clients'] || $zones !== $summary['zones'] || $orders !== $summary['orders'] || $quotes !== $summary['quotes'] || $minimum < 3 || $maximum > 6) {
            throw new \RuntimeException('Contrôle de la fixture en échec.');
        }
    }
}
