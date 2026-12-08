<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class SitePageEditor
{
    private array $layout;

    public function __construct(
        private readonly Settings $settings,
        private readonly Media $media,
        private readonly SiteContent $site,
        #[Autowire('%kernel.project_dir%/config/content-pages.php')] string $file,
    ) {
        $this->layout = require $file;
    }

    public function pages(): array
    {
        $pages = [];
        foreach ($this->layout as $key => $page) {
            [$title, $path, $icon, $blocks] = $page;
            $sections = [];
            foreach ($blocks as $id => [$label, $group, $patterns]) {
                $sections[$id] = ['title' => $label, 'fields' => $this->fields($group, $patterns)];
            }
            $pages[$key] = ['title' => $title, 'path' => $path, 'icon' => $icon, 'blocks' => $sections, 'links' => $page[4] ?? []];
        }

        return $pages;
    }

    public function generalGroups(): array
    {
        $groups = $this->settings->groups();
        foreach ($this->layout as $page) {
            foreach ($page[3] as [, $group, $patterns]) {
                $groups[$group] = array_diff_key($groups[$group], $this->fields($group, $patterns));
            }
        }

        // Universe labels and images are edited in the dedicated catalogue module.
        $groups['Navigation'] = array_filter($groups['Navigation'], static fn (string $key): bool => !preg_match('/^menu_\d+_\d+(?:_image)?$/D', $key), ARRAY_FILTER_USE_KEY);

        return array_filter($groups);
    }

    public function save(array $data): string
    {
        $page = Fields::text($data['page'] ?? '');
        $block = Fields::text($data['block'] ?? '');
        [, $group, $patterns] = $this->layout[$page][3][$block] ?? throw new InvalidArgumentException('Bloc de page introuvable.');
        $fields = $this->fields($group, $patterns);
        $values = $data['values'] ?? [];
        $rich = $data['rich_text'] ?? [];
        if (!is_array($values) || !is_array($rich) || array_diff_key($values + $rich, $fields)) {
            throw new InvalidArgumentException('Sélectionnez les champs de ce bloc.');
        }
        $this->settings->update($group, $values, $rich);

        return $page.'/'.$block;
    }

    public function mediaFields(): array
    {
        $media = [];
        $values = $this->settings->values();
        foreach ($this->settings->groups() as $fields) {
            foreach ($fields as $key => $field) {
                if (!in_array($field[2] ?? '', ['media', 'video'], true)) {
                    continue;
                }
                $original = $this->media->describe($field[1]);
                try {
                    $current = $values[$key] === $field[1] ? $original : $this->media->describe($values[$key]);
                } catch (InvalidArgumentException) {
                    $current = null;
                }
                $media[$key] = [
                    'original' => $original,
                    'current' => $current,
                ];
            }
        }

        return $media;
    }

    public function destinations(): array
    {
        $pages = [];
        foreach ($this->layout as $key => [$title, $path]) {
            if ($path !== null) {
                $pages[$key === 'actualites' ? $this->site->newsPath() : $path] = $title;
            }
        }
        $destinations = [
            'Pages principales' => $pages,
            'Sections de l’accueil' => [
                '#experience' => 'Lit médicalisé sur l’accueil',
                '#equipements' => 'Nos spécialités sur l’accueil',
                '#services' => 'Service après-vente sur l’accueil',
            ],
        ];
        foreach (['categories' => 'Catégories', 'products' => 'Produits', 'documents' => 'Actualités et réalisations', 'pages' => 'Pages complémentaires', 'brands' => 'Marques'] as $collection => $label) {
            $items = [];
            foreach ($this->site->records($collection) as $path => $record) {
                if ($record['published'] ?? true) {
                    $items[$path] = $record['name'];
                }
            }
            if ($items) {
                asort($items, SORT_NATURAL | SORT_FLAG_CASE);
                $destinations[$label] = $items;
            }
        }

        return $destinations;
    }

    private function fields(string $group, array $patterns): array
    {
        return array_filter($this->settings->groups()[$group], static function (string $key) use ($patterns): bool {
            if (preg_match('/^menu_\d+_\d+(?:_image)?$/D', $key)) {
                return false;
            }
            foreach ($patterns as $pattern) {
                if (fnmatch($pattern, $key)) {
                    return true;
                }
            }

            return false;
        }, ARRAY_FILTER_USE_KEY);
    }
}
