<?php

declare(strict_types=1);

namespace App\Site;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class SiteContent
{
    private readonly array $content;

    public function __construct(#[Autowire('%kernel.project_dir%/config/site-content.json')] string $filename)
    {
        $this->content = json_decode(file_get_contents($filename), true, flags: JSON_THROW_ON_ERROR);
    }

    public function business(): array
    {
        return $this->content['business'];
    }

    public function menu(): array
    {
        return $this->content['menu'];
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
        return $this->content['products'][$path] ?? null;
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
        foreach ($this->content['products'] as $product) {
            if (!$product['listed'] || ($paths !== [] && !array_intersect($product['categories'], $paths))) {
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
        return $this->content['documents'][$path] ?? null;
    }

    public function documents(string $kind): array
    {
        $documents = array_values(array_filter(
            $this->content['documents'],
            static fn (array $document): bool => $document['kind'] === $kind,
        ));
        usort($documents, static fn (array $left, array $right): int => $right['date'] <=> $left['date']);

        return $documents;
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
