<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;

final class Partners
{
    public function __construct(private readonly SiteContent $site, private readonly Store $store, private readonly Media $media)
    {
    }

    public function list(): array
    {
        return array_values(array_map(function (array $partner): array {
            $logo = $this->media->describe($partner['image']['src'], $partner['name']);

            return $partner + ['logo' => $logo];
        }, $this->site->partners()));
    }

    public function save(string $path, array $data): string
    {
        if ($path !== '' && !isset($this->site->partners()[$path])) {
            throw new InvalidArgumentException('Partenaire introuvable.');
        }

        $name = Fields::text($data['name'] ?? '', 140);
        $position = filter_var($data['position'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 9999]]);
        if ($name === '' || $position === false) {
            throw new InvalidArgumentException('Indiquez un nom et une position entre 0 et 9 999.');
        }

        $pathName = Fields::media($data['logo'] ?? '');
        $logo = $this->media->describe($pathName);
        if (!$logo || !str_starts_with($logo['type'], 'image/')) {
            throw new InvalidArgumentException('Choisissez un logo au format JPEG, PNG ou WebP.');
        }

        $path = $path ?: 'partner-'.bin2hex(random_bytes(8));
        $this->store->save('partners', $path, [
            'path' => $path, 'name' => $name, 'position' => $position,
            'image' => ['src' => $logo['path'], 'alt' => $name],
        ]);

        return $path;
    }

    public function delete(string $path): string
    {
        if (!isset($this->site->partners()[$path])) {
            throw new InvalidArgumentException('Partenaire introuvable.');
        }

        $this->store->save('partners', $path, null);

        return $path;
    }
}
