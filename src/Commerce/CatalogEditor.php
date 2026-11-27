<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;

final class CatalogEditor
{
    public function __construct(private readonly SiteContent $site, private readonly Store $store)
    {
    }

    public function editView(array $record): array
    {
        $record['description'] = $this->htmlToText($record['description'] ?? '');
        if (array_key_exists('features', $record)) {
            $record['features'] = $this->htmlToText($record['features'] ?? '');
        }

        return $record;
    }

    public function save(string $collection, array $input): string
    {
        if (!in_array($collection, ['products', 'documents'], true)) {
            throw new InvalidArgumentException('Type de contenu non reconnu.');
        }
        $records = $this->site->records($collection);
        $name = Fields::text($input['name'] ?? '');
        if ($name === '') {
            throw new InvalidArgumentException('Indiquez un titre.');
        }
        $path = Fields::text($input['path'] ?? '');
        $existing = $path !== '' ? ($records[$path] ?? throw new InvalidArgumentException('Contenu introuvable.')) : [];
        $product = $collection === 'products';
        $kind = $product ? '' : Fields::text($input['kind'] ?? 'news');
        if (!$product && !in_array($kind, ['news', 'project'], true)) {
            throw new InvalidArgumentException('Choisissez un type de publication.');
        }
        if ($existing && !$product) {
            $kind = $existing['kind'];
        }
        if ($path === '') {
            $prefix = $product ? '/produit/' : ($kind === 'project' ? '/portfolio/' : '/');
            $slug = Fields::slug(Fields::text($input['slug'] ?? '') ?: $name);
            $path = $prefix.$slug.'/';
            if (isset($records[$path]) || ($prefix === '/' && in_array($slug, ['accueil', 'boutique', 'shop', 'compte', 'panier', 'admin', 'contact', 'a-propos', 'actualites', 'realisations', 'nos-specialites', 'service-apres-vente', 'medias', 'api'], true))) {
                throw new InvalidArgumentException('Cette adresse publique existe déjà.');
            }
        }

        $gallery = [];
        foreach ($this->lines($input['gallery_text'] ?? '', 25) as $line) {
            $src = Fields::media($line);
            if (!preg_match('~\.(webp|png|jpe?g)$~i', $src)) {
                throw new InvalidArgumentException('La galerie accepte uniquement des images.');
            }
            $gallery[$src] = ['src' => $src, 'alt' => $name];
        }
        $shared = [
            'name' => $name,
            'path' => $path,
            'published' => !empty($input['published']),
            'excerpt' => Fields::text($input['excerpt'] ?? '', 1200),
            'description' => $this->editedHtml($existing['description'] ?? '', $input['description'] ?? ''),
            'image' => reset($gallery) ?: null,
            'gallery' => array_values($gallery),
        ];

        if ($product) {
            $categoryPaths = $input['categories'] ?? [];
            if (!is_array($categoryPaths) || count(array_filter($categoryPaths, 'is_string')) !== count($categoryPaths)
                || array_diff($categoryPaths, array_keys($this->site->categories()))) {
                throw new InvalidArgumentException('Choisissez des catégories existantes.');
            }
            $availability = Fields::text($input['availability'] ?? 'request');
            if (!in_array($availability, ['request', 'available', 'unavailable'], true)) {
                throw new InvalidArgumentException('La disponibilité est invalide.');
            }
            $cost = $input['cost'] ?? '';
            $fields = [
                'sku' => Fields::text($input['sku'] ?? '', 100),
                'listed' => !empty($input['listed']),
                'categories' => array_values(array_unique($categoryPaths)),
                'features' => $this->editedHtml($existing['features'] ?? '', $input['features'] ?? ''),
                'availability' => $availability,
                'cost_cents' => $cost === '' ? null : Fields::amount($cost, 10000000, 'Coût de base HT'),
                'highlights' => $this->lines($input['highlights_text'] ?? '', 4),
                'files' => $this->files($input['files_text'] ?? ''),
                'video' => Fields::media($input['video'] ?? ''),
            ];
            if ($fields['video'] !== '' && !str_ends_with($fields['video'], '.mp4')) {
                throw new InvalidArgumentException('La vidéo doit être un MP4 de la médiathèque.');
            }
        } else {
            $date = Fields::text($input['date'] ?? '', 10);
            $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
            if (!$parsed || $parsed->format('Y-m-d') !== $date) {
                throw new InvalidArgumentException('Indiquez une date de publication valide.');
            }
            $fields = ['kind' => $kind, 'date' => $date];
        }

        $this->store->save($collection, $path, array_replace($existing, $shared, $fields));

        return $path;
    }

    public function delete(string $collection, string $path): void
    {
        if (!in_array($collection, ['products', 'documents'], true) || !isset($this->site->records($collection)[$path])) {
            throw new InvalidArgumentException('Contenu introuvable.');
        }
        $this->store->save($collection, $path, null);
    }

    private function lines(mixed $text, int $maxLines): array
    {
        $lines = array_values(array_filter(array_map('trim', preg_split('/\R/u', Fields::text($text, 9000))), 'strlen'));
        if (count($lines) > $maxLines) {
            throw new InvalidArgumentException('Le nombre maximal de lignes est '.$maxLines.'.');
        }

        return $lines;
    }

    private function files(mixed $text): array
    {
        $files = [];
        foreach ($this->lines($text, 15) as $line) {
            [$label, $path] = array_pad(explode('|', $line, 2), 2, '');
            $label = Fields::text($label, 140);
            $path = Fields::media($path);
            if ($label === '' || !str_ends_with($path, '.pdf')) {
                throw new InvalidArgumentException('Pour chaque document, saisissez un titre suivi de | puis d’un lien PDF de la médiathèque.');
            }
            $files[] = ['name' => $label, 'path' => $path];
        }

        return $files;
    }

    private function editedHtml(string $existing, mixed $value): string
    {
        $text = Fields::text($value, 50000);

        return $text === trim($this->htmlToText($existing)) ? $existing : Fields::plainHtml($text);
    }

    private function htmlToText(string $html): string
    {
        $html = preg_replace('~<br\s*/?>|</(?:p|li|h[1-6]|tr)>~i', "\n", $html);

        return trim(html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }
}
