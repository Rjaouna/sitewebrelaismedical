<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\RichText;
use App\Site\SiteContent;
use InvalidArgumentException;

final class CatalogEditor
{
    public function __construct(private readonly SiteContent $site, private readonly Store $store, private readonly Media $media, private readonly RichText $richText)
    {
    }

    public function editView(array $record): array
    {
        foreach (['description', 'features'] as $key) {
            if (isset($record[$key])) {
                $record[$key.'_html'] = $this->richText->sanitize($record[$key]);
                $record[$key] = RichText::text($record[$key]);
            }
        }
        $gallery = $record['gallery'] ?? [];
        if (!$gallery && !empty($record['image'])) {
            $gallery = [$record['image']];
        }
        $record['media'] = [
            'images' => array_values(array_filter(array_map(fn (array $image): ?array => $this->media->describe($image['src'], $image['alt'] ?? ''), $gallery))),
            'files' => array_values(array_filter(array_map(fn (array $file): ?array => $this->media->describe($file['path'], $file['name']), $record['files'] ?? []))),
            'video' => $this->media->describe($record['video'] ?? ''),
        ];

        return $record;
    }

    public function save(string $collection, array $input): string
    {
        if (!in_array($collection, ['products', 'documents', 'pages', 'brands'], true)) {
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
        $publication = $collection === 'documents';
        $kind = $publication ? Fields::text($input['kind'] ?? 'news') : $collection;
        if ($publication && !in_array($kind, ['news', 'project'], true)) {
            throw new InvalidArgumentException('Choisissez un type de publication.');
        }
        if ($existing && $publication) {
            $kind = $existing['kind'];
        }
        if ($path === '') {
            $prefix = match ($collection) {
                'products' => '/produit/',
                'pages' => '/pages/',
                'brands' => '/marques/',
                default => $kind === 'project' ? '/portfolio/' : '/',
            };
            $slug = Fields::slug(Fields::text($input['slug'] ?? '') ?: $name);
            $path = $prefix.$slug.'/';
            if (isset($records[$path]) || ($prefix === '/' && in_array($slug, ['accueil', 'boutique', 'shop', 'compte', 'panier', 'admin', 'contact', 'a-propos', 'actualites', 'realisations', 'nos-specialites', 'service-apres-vente', 'medias', 'api'], true))) {
                throw new InvalidArgumentException('Cette adresse publique existe déjà.');
            }
        }

        $gallery = [];
        $paths = $input['gallery_paths'] ?? $this->lines($input['gallery_text'] ?? '', 25);
        if (!is_array($paths) || !array_is_list($paths) || count($paths) > 25) {
            throw new InvalidArgumentException('La galerie accepte jusqu’à 25 images.');
        }
        $previousImages = array_column($existing['gallery'] ?? [], 'alt', 'src');
        foreach ($paths as $pathValue) {
            $src = Fields::media($pathValue);
            $media = $this->media->describe($src);
            if (!$media || !str_starts_with($media['type'], 'image/')) {
                throw new InvalidArgumentException('Sélectionnez des images déjà importées dans la médiathèque.');
            }
            $gallery[$src] = ['src' => $src, 'alt' => $previousImages[$src] ?? $name];
        }
        $shared = [
            'name' => $name,
            'path' => $path,
            'published' => !empty($input['published']),
            'excerpt' => Fields::text($input['excerpt'] ?? '', 1200),
            'description' => $this->editedHtml($existing['description'] ?? '', $input, 'description'),
            'image' => reset($gallery) ?: null,
            'gallery' => array_values($gallery),
        ];
        if (isset($input['rich_text']['excerpt'])) {
            $shared['excerpt_html'] = $this->richText->sanitize($input['rich_text']['excerpt'], inline: true);
            $shared['excerpt'] = Fields::text(RichText::text($shared['excerpt_html']), 1200);
        } elseif ($shared['excerpt'] !== ($existing['excerpt'] ?? '')) {
            $shared['excerpt_html'] = '';
        }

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
            $brand = Fields::text($input['brand'] ?? '');
            if ($brand !== '' && !isset($this->site->records('brands')[$brand])) {
                throw new InvalidArgumentException('Choisissez une marque existante.');
            }
            $fields = [
                'sku' => Fields::text($input['sku'] ?? '', 100),
                'listed' => !empty($input['listed']),
                'categories' => array_values(array_unique($categoryPaths)),
                'features' => $this->editedHtml($existing['features'] ?? '', $input, 'features'),
                'availability' => $availability,
                'cost_cents' => $cost === '' ? null : Fields::amount($cost, 10000000, 'Coût de base HT'),
                'discount_bps' => $this->discount($input, $existing),
                'provisional_price' => $cost !== '' && !empty($input['provisional_price']),
                'brand' => $brand,
                'highlights' => $this->lines($input['highlights_text'] ?? '', 4),
                'files' => $this->files($input['documents'] ?? $input['files_text'] ?? ''),
                'video' => Fields::media($input['video'] ?? ''),
            ];
            if ($fields['video'] !== '' && ($this->media->describe($fields['video'])['type'] ?? '') !== 'video/mp4') {
                throw new InvalidArgumentException('La vidéo doit être un MP4 de la médiathèque.');
            }
        } elseif ($publication) {
            $date = Fields::text($input['date'] ?? '', 10);
            $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
            if (!$parsed || $parsed->format('Y-m-d') !== $date) {
                throw new InvalidArgumentException('Indiquez une date de publication valide.');
            }
            $fields = ['kind' => $kind, 'date' => $date];
        } else {
            $fields = ['kind' => $collection];
        }

        $this->store->save($collection, $path, array_replace($existing, $shared, $fields));

        return $path;
    }

    public function saveCategory(array $input, bool $universe = false): string
    {
        $categories = $this->site->categories();
        $name = Fields::text($input['name'] ?? '');
        $parent = $universe ? null : (Fields::text($input['parent'] ?? '') ?: null);
        $path = Fields::text($input['path'] ?? '');
        if ($name === '' || $name === '?' || ($parent !== null && !isset($categories[$parent]))) {
            throw new InvalidArgumentException('Indiquez un nom et une catégorie parente valides.');
        }
        if ($path === '') {
            $path = ($parent ?? '/categorie-produit/').Fields::slug(Fields::text($input['slug'] ?? '') ?: $name).'/';
            if (isset($categories[$path])) {
                throw new InvalidArgumentException('Cette adresse publique existe déjà.');
            }
        } elseif (!isset($categories[$path])) {
            throw new InvalidArgumentException('Catégorie introuvable.');
        }
        if ($path !== '' && isset($categories[$path]) && $universe !== $this->site->isUniverse($path)) {
            throw new InvalidArgumentException('Cet élément doit être modifié dans sa rubrique.');
        }
        if (!$universe && ($parent === null || (!$this->site->isUniverse($parent) && $parent !== ($categories[$path]['parent'] ?? null)))) {
            throw new InvalidArgumentException('Choisissez un univers pour cette catégorie.');
        }
        $seen = [$path => true];
        for ($ancestor = $parent; $ancestor !== null; $ancestor = $categories[$ancestor]['parent'] ?? null) {
            if (isset($seen[$ancestor])) {
                throw new InvalidArgumentException('Une catégorie ne peut pas dépendre d’elle-même.');
            }
            $seen[$ancestor] = true;
        }
        $published = !empty($input['published']);
        if (!$published) {
            $this->requireUnusedCategory($path);
        }
        if ($published && $parent !== null && !($categories[$parent]['published'] ?? true)) {
            throw new InvalidArgumentException('Publiez d’abord la catégorie parente.');
        }
        $position = filter_var($input['position'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 9999]]);
        if ($position === false) {
            throw new InvalidArgumentException('La position doit être un entier entre 0 et 9 999.');
        }
        $image = Fields::media($input['image'] ?? '');
        if ($image !== '' && $image !== ($categories[$path]['image']['src'] ?? '') && !str_starts_with($this->media->describe($image)['type'] ?? '', 'image/')) {
            throw new InvalidArgumentException('Sélectionnez une image de la médiathèque.');
        }
        $this->store->save('categories', $path, array_replace($categories[$path] ?? [], [
            'path' => $path, 'name' => $name, 'parent' => $parent, 'published' => $published, 'position' => $position, 'is_universe' => $universe,
            'description' => $this->editedHtml($categories[$path]['description'] ?? '', $input, 'description'),
            'image' => $image === '' ? null : ['src' => $image, 'alt' => $name],
        ]));

        return $path;
    }

    public function deleteCategory(string $path, bool $universe = false): string
    {
        if (!isset($this->site->categories()[$path])) {
            throw new InvalidArgumentException('Catégorie introuvable.');
        }
        if ($universe !== $this->site->isUniverse($path)) {
            throw new InvalidArgumentException('Cet élément doit être supprimé dans sa rubrique.');
        }
        $this->requireUnusedCategory($path);
        $this->store->save('categories', $path, null);

        return $path;
    }

    private function requireUnusedCategory(string $path): void
    {
        foreach ($this->site->menu() as $items) {
            foreach ($items as $item) {
                if ($item['path'] === $path || ($item['path'] !== '/nos-specialites/' && in_array($path, array_column($item['children'], 'path'), true))) {
                    throw new InvalidArgumentException('Cette catégorie est utilisée dans la navigation.');
                }
            }
        }
        if (in_array($path, array_column($this->site->categories(), 'parent'), true)) {
            throw new InvalidArgumentException('Réaffectez d’abord les sous-catégories.');
        }
        foreach ($this->site->records('products') as $product) {
            if (in_array($path, $product['categories'], true)) {
                throw new InvalidArgumentException('Réaffectez les articles avant de retirer cette catégorie.');
            }
        }
    }

    public function updatePrice(array $data): string
    {
        $path = Fields::text($data['path'] ?? '');
        $product = $this->site->records('products')[$path] ?? throw new InvalidArgumentException('Article introuvable.');
        $cost = $data['cost'] ?? '';
        $product['cost_cents'] = $cost === '' ? null : Fields::amount($cost, 10000000, 'Coût de base HT');
        $product['discount_bps'] = $this->discount($data, $product);
        $product['provisional_price'] = $product['cost_cents'] !== null && !empty($data['provisional_price']);
        $this->store->save('products', $path, $product);

        return $path;
    }

    private function discount(array $input, array $product): int
    {
        if (!array_key_exists('discount', $input)) {
            return $product['discount_bps'] ?? 0;
        }

        return $input['discount'] === '' ? 0 : Fields::amount($input['discount'], 100, 'Remise (%)');
    }

    public function estimateMissingPrices(string $currency): int
    {
        $count = 0;
        foreach ($this->site->records('products') as $path => $product) {
            if (isset($product['cost_cents'])) {
                continue;
            }
            $category = $this->site->productCategory($product);
            $rate = match ($category['path'] ?? '') {
                '/categorie-produit/mobilier-hospitalier/lits/' => 18000,
                '/categorie-produit/mobilier-hospitalier/berceaux/' => 3500,
                '/categorie-produit/mobilier-hospitalier/chevets/' => 2500,
                '/categorie-produit/mobilier-hospitalier/chariots-brancards/' => 8500,
                '/categorie-produit/gestion-de-la-douleur/aiguilles-prf-et-thermolesion/' => 450,
                default => match ($category['parent'] ?? $category['path'] ?? '') {
                    '/categorie-produit/bloc-operatoire/' => 18000,
                    '/categorie-produit/anesthesie/', '/categorie-produit/reanimation/' => 12000,
                    '/categorie-produit/transplantation-cutane/' => 9000,
                    '/categorie-produit/mere-et-enfant/' => 6500,
                    '/categorie-produit/mobilier-hospitalier/' => 5500,
                    default => 3500,
                },
            };
            // Internal category placeholders are never exposed as offers.
            $product['cost_cents'] = $currency === 'EUR' ? $rate * 10 : $rate * 100;
            $product['provisional_price'] = true;
            $this->store->save('products', $path, $product);
            ++$count;
        }

        return $count;
    }

    public function delete(string $collection, string $path): void
    {
        if (!in_array($collection, ['products', 'documents', 'pages', 'brands'], true) || !isset($this->site->records($collection)[$path])) {
            throw new InvalidArgumentException('Contenu introuvable.');
        }
        if ($collection === 'brands' && in_array($path, array_column($this->site->records('products'), 'brand'), true)) {
            throw new InvalidArgumentException('Réaffectez les articles associés à la marque.');
        }
        if ($collection === 'pages') {
            foreach ($this->store->entries('settings') as $settings) {
                if (is_array($settings) && in_array($path, $settings, true)) {
                    throw new InvalidArgumentException('Modifiez les liens de navigation vers cette page avant de la supprimer.');
                }
            }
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

    private function files(mixed $entries): array
    {
        if (is_string($entries)) {
            $entries = array_map(static function (string $line): array {
                [$title, $path] = array_pad(explode('|', $line, 2), 2, '');

                return ['name' => $title, 'path' => $path];
            }, $this->lines($entries, 15));
        }
        if (!is_array($entries) || !array_is_list($entries) || count($entries) > 15) {
            throw new InvalidArgumentException('Ajoutez jusqu’à 15 documents PDF.');
        }
        $files = [];
        foreach ($entries as $entry) {
            $label = Fields::text($entry['name'] ?? '', 140);
            $path = Fields::media($entry['path'] ?? '');
            if ($label === '' || ($this->media->describe($path)['type'] ?? '') !== 'application/pdf') {
                throw new InvalidArgumentException('Donnez un titre à chaque document PDF importé.');
            }
            $files[$path] = ['name' => $label, 'path' => $path];
        }

        return array_values($files);
    }

    private function editedHtml(string $existing, array $input, string $key): string
    {
        if (isset($input['rich_text'][$key])) {
            $html = $this->richText->sanitize($input['rich_text'][$key]);
            Fields::text(RichText::text($html), 50000);

            return $html;
        }
        $text = Fields::text($input[$key] ?? '', 50000);

        return $text === RichText::text($existing) ? $existing : Fields::plainHtml($text);
    }
}
