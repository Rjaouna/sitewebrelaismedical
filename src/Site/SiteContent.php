<?php

declare(strict_types=1);

namespace App\Site;

use App\Commerce\Settings;
use App\Commerce\Store;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class SiteContent
{
    private readonly array $content;
    private array $records = [];

    public function __construct(
        #[Autowire('%kernel.project_dir%/config/site-content.json')] string $filename,
        private readonly Store $store,
        private readonly Settings $settings,
    ) {
        $this->content = json_decode(file_get_contents($filename), true, flags: JSON_THROW_ON_ERROR);
    }

    public function business(): array
    {
        $business = $this->content['business'];
        $settings = $this->settings->values();
        foreach (['email', 'phone', 'address'] as $field) {
            $business[$field] = $settings['business_'.$field];
        }
        $business['services'] = array_values(array_filter(array_map('trim', preg_split('/\R/u', $settings['support_page_services']))));

        return $business;
    }

    public function menu(): array
    {
        $menu = $this->content['menu'];
        $settings = $this->settings->values();
        $names = [];
        foreach ($menu['desktop'] as $index => $item) {
            $names[$item['path']] = $settings['menu_'.$index];
            foreach ($item['children'] as $childIndex => $child) {
                $names[$child['path']] = $settings['menu_'.$index.'_'.$childIndex];
            }
        }
        foreach ($menu as &$items) {
            foreach ($items as &$item) {
                $item['name'] = $names[$item['path']] ?? $item['name'];
                foreach ($item['children'] as &$child) {
                    $child['name'] = $names[$child['path']] ?? $child['name'];
                }
                unset($child);
            }
            unset($item);
        }

        return $menu;
    }

    public function newsPath(): string
    {
        return $this->content['newsPath'];
    }

    public function category(string $path): ?array
    {
        return $this->content['categories'][$path] ?? null;
    }

    public function specialties(): array
    {
        foreach ($this->menu()['desktop'] as $item) {
            if ($item['path'] === '/nos-specialites/') {
                return array_map(fn (array $child): array => $this->category($child['path']), $item['children']);
            }
        }

        return [];
    }

    public function subcategories(string $path): array
    {
        return array_values(array_filter(
            $this->content['categories'],
            static fn (array $category): bool => $category['parent'] === $path,
        ));
    }

    public function categoryTrail(string $path): array
    {
        $trail = [];
        while ($category = $this->category($path)) {
            if (isset($trail[$path])) {
                break;
            }
            $trail[$path] = $category;
            $path = $category['parent'] ?? '';
        }

        return array_values(array_reverse($trail));
    }

    public function product(string $path): ?array
    {
        $product = $this->records('products')[$path] ?? null;

        return $product && ($product['published'] ?? true) ? $product : null;
    }

    public function productCategory(array $product): ?array
    {
        foreach ($product['categories'] as $path) {
            $category = $this->category($path);
            if ($category && $category['parent']) {
                return $category;
            }
        }

        return isset($product['categories'][0]) ? $this->category($product['categories'][0]) : null;
    }

    public function products(?string $category = null, string $query = ''): array
    {
        $query = $this->normalize($query);
        $paths = $category === null ? [] : $this->subtree($category);
        $products = [];
        foreach ($this->records('products') as $product) {
            if (!$product['listed'] || !($product['published'] ?? true) || ($paths !== [] && !array_intersect($product['categories'], $paths))) {
                continue;
            }
            if ($query !== '' && !str_contains($this->normalize($product['name'].' '.$product['sku'].' '.$product['excerpt']), $query)) {
                continue;
            }
            $products[] = $product;
        }
        usort($products, fn (array $left, array $right): int => $this->normalize($left['name']) <=> $this->normalize($right['name']));

        return $products;
    }

    public function document(string $path): ?array
    {
        $document = $this->records('documents')[$path] ?? null;

        return $document && ($document['published'] ?? true) ? $document : null;
    }

    public function documents(string $kind): array
    {
        $documents = array_values(array_filter(
            $this->records('documents'),
            static fn (array $document): bool => $document['kind'] === $kind && ($document['published'] ?? true),
        ));
        usort($documents, static fn (array $left, array $right): int => $right['date'] <=> $left['date']);

        return $documents;
    }

    public function records(string $collection): array
    {
        return $this->records[$collection] ??= array_filter(array_replace(
            $this->content[$collection] ?? [], $this->store->entries($collection),
        ), 'is_array');
    }

    public function categories(): array
    {
        return $this->content['categories'];
    }

    private function subtree(string $path): array
    {
        $paths = [$path];
        for ($index = 0; $index < count($paths); ++$index) {
            foreach ($this->subcategories($paths[$index]) as $child) {
                if (!in_array($child['path'], $paths, true)) {
                    $paths[] = $child['path'];
                }
            }
        }

        return $paths;
    }

    private function normalize(string $text): string
    {
        return mb_strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $text) ?: $text);
    }
}
