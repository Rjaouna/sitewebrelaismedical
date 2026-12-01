<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Entity\CommercialAccount;
use App\Entity\Zone;
use InvalidArgumentException;

final class Zones
{
    // GeoNames, https://www.geonames.org/MA/largest-cities-in-morocco.html
    public const MAP_CITIES = [
        'agadir' => ['Agadir', 30.420, -9.598],
        'casablanca' => ['Casablanca', 33.588, -7.611],
        'fes' => ['Fès', 34.033, -5.000],
        'kenitra' => ['Kénitra', 34.261, -6.580],
        'marrakech' => ['Marrakech', 31.634, -8.000],
        'meknes' => ['Meknès', 33.894, -5.547],
        'oujda' => ['Oujda', 34.681, -1.909],
        'rabat' => ['Rabat', 34.013, -6.833],
        'sale' => ['Salé', 34.053, -6.798],
        'tanger' => ['Tanger', 35.767, -5.800],
    ];

    public function __construct(private readonly Store $store, private readonly CommerceEntities $entities)
    {
    }

    public function all(): array
    {
        return $this->store->query(<<<'SQL'
            SELECT z.*, COUNT(a.id) AS clients FROM commercial_zone z
            LEFT JOIN account a ON a.zone_id = z.id GROUP BY z.id ORDER BY z.name COLLATE NOCASE, z.id
            SQL)->fetchAll();
    }

    public function save(array $data): int
    {
        $id = $data['id'] ?? null;
        $name = Fields::text($data['name'] ?? '', 100);
        $code = strtoupper(Fields::text($data['code'] ?? '', 24));
        $colour = Fields::text($data['colour'] ?? '#146b77', 7) ?: '#146b77';
        if ($name === '' || !preg_match('/^[A-Z0-9][A-Z0-9_-]{0,23}$/D', $code) || !preg_match('/^#[a-f\d]{6}$/iD', $colour)) {
            throw new InvalidArgumentException('Saisissez un nom, un code et une couleur valides.');
        }
        $city = $data['map_city'] ?? '';
        if ($city !== '' && (!is_string($city) || !isset(self::MAP_CITIES[$city]))) {
            throw new InvalidArgumentException('Sélectionnez une ville repère disponible.');
        }
        $values = [$name, $code, Fields::text($data['description'] ?? '', 1000), $colour, !empty($data['active'])];
        $manager = $this->entities->manager();
        if ($id === null) {
            $zone = new Zone(...$values);
            $manager->persist($zone);
        } else {
            $zone = is_int($id) ? $manager->find(Zone::class, $id) : null;
            if (!$zone) {
                throw new InvalidArgumentException('Zone introuvable.');
            }
            $zone->edit(...$values);
        }
        if (array_key_exists('map_city', $data)) {
            $zone->setMapCity($city === '' ? null : $city);
        }
        $manager->flush();

        return $zone->id();
    }

    public function delete(mixed $id): int
    {
        if (!is_int($id)) {
            throw new InvalidArgumentException('Zone introuvable.');
        }
        if ($this->store->query('SELECT 1 FROM account WHERE zone_id = ? LIMIT 1', [$id])->fetchColumn()) {
            throw new InvalidArgumentException('Réaffectez les clients avant de supprimer cette zone.');
        }
        $manager = $this->entities->manager();
        $zone = $manager->find(Zone::class, $id);
        if (!$zone) {
            throw new InvalidArgumentException('Zone introuvable.');
        }
        $manager->remove($zone);
        $manager->flush();

        return $id;
    }

    public function assign(int $accountId, mixed $zoneId): void
    {
        $manager = $this->entities->manager();
        $zone = is_int($zoneId) ? $manager->find(Zone::class, $zoneId) : null;
        if ($zoneId !== null && (!$zone || !$zone->isActive())) {
            throw new InvalidArgumentException('Sélectionnez une zone active.');
        }
        $account = $manager->find(CommercialAccount::class, $accountId) ?? throw new InvalidArgumentException('Compte client introuvable.');
        $account->assignZone($zone);
        $manager->flush();
    }
}
