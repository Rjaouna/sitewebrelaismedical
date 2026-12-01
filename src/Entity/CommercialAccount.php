<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Existing account fields unrelated to zone assignments remain managed by Accounts. */
#[ORM\Entity]
#[ORM\Table(name: 'account')]
class CommercialAccount
{
    #[ORM\Id, ORM\Column]
    private int $id;

    #[ORM\Column]
    private string $role;

    #[ORM\Column(name: 'archived_at', nullable: true)]
    private ?int $archivedAt;

    #[ORM\ManyToOne(targetEntity: Zone::class)]
    #[ORM\JoinColumn(name: 'zone_id', nullable: true, onDelete: 'RESTRICT')]
    private ?Zone $zone;

    public function assignZone(?Zone $zone): void
    {
        if ($this->role !== 'client' || $this->archivedAt !== null) {
            throw new \InvalidArgumentException('Compte client introuvable.');
        }
        $this->zone = $zone;
    }
}
