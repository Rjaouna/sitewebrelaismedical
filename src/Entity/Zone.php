<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'commercial_zone')]
class Zone
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    private ?int $id = null;

    #[ORM\Column]
    private string $name;

    #[ORM\Column(unique: true)]
    private string $code;

    #[ORM\Column(type: 'text')]
    private string $description;

    #[ORM\Column(length: 7)]
    private string $colour;

    #[ORM\Column]
    private bool $active;

    #[ORM\Column(name: 'map_city', length: 32, nullable: true)]
    private ?string $mapCity = null;

    #[ORM\Column(name: 'created_at')]
    private int $createdAt;

    #[ORM\Column(name: 'updated_at')]
    private int $updatedAt;

    public function __construct(string $name, string $code, string $description, string $colour, bool $active)
    {
        $this->createdAt = time();
        $this->edit($name, $code, $description, $colour, $active);
    }

    public function edit(string $name, string $code, string $description, string $colour, bool $active): void
    {
        $this->name = $name;
        $this->code = $code;
        $this->description = $description;
        $this->colour = $colour;
        $this->active = $active;
        $this->updatedAt = time();
    }

    public function id(): int
    {
        return $this->id ?? throw new \LogicException('La zone n’a pas encore été enregistrée.');
    }

    public function isActive(): bool
    {
        return $this->active;
    }

    public function setMapCity(?string $city): void
    {
        $this->mapCity = $city;
    }
}
