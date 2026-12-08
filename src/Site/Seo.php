<?php

declare(strict_types=1);

namespace App\Site;

use Symfony\Component\Asset\Packages;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;

final class Seo
{
    public function __construct(
        private readonly SiteContent $site,
        private readonly Packages $assets,
        #[Autowire('%env(default::RELAIS_PUBLIC_ORIGIN)%')] private readonly ?string $publicOrigin,
    ) {
    }

    public function metadata(Request $request, string $template, string $path, array $context, array $shared, int $status): array
    {
        $settings = $shared['settings'];
        $site = $settings['site_name'];
        $product = $context['product'] ?? [];
        $document = $context['document'] ?? [];
        $category = $context['category'] ?? null;
        $page = $context['page'] ?? 1;
        [$heading, $description] = match ($template) {
            'home' => [$settings['seo_title'], $settings['seo_description']],
            'about' => [$settings['about_title'], $settings['about_intro']],
            'support' => [$settings['support_page_title'], $settings['support_page_intro']],
            'contact' => [$settings['contact_page_title'], $settings['contact_page_intro'].' '.$shared['business']['address'].'.'],
            'specialties' => [$settings['specialties_page_title'], $settings['specialties_page_intro']],
            'portfolio' => [$settings['portfolio_title'], $settings['portfolio_intro']],
            'documents' => [$settings['news_page_title'], $settings['news_page_intro']],
            'document' => [$document['name'], ($document['excerpt'] ?? '') ?: ($document['description'] ?? '')],
            'project' => [$document['name'], ($document['excerpt'] ?? '') ?: ($document['description'] ?: $document['name'].' · '.$settings['portfolio_project_intro'])],
            'product' => [$product['name'], ($product['excerpt'] ?? '') ?: ($product['description'] ?? '')],
            'catalog' => [
                $category['name'] ?? $settings['catalog_page_title'],
                ($category['description'] ?? '') ?: ($category ? 'Consultez les fiches et les références de la spécialité '.$category['name'].' chez '.$site.'.'
                    : $settings['catalog_page_intro']),
            ],
            'universe' => [$category['name'], ($category['description'] ?? '') ?: 'Découvrez les catégories de '.$category['name'].' chez '.$site.'.'],
            default => ['Page introuvable', 'Retrouvez le catalogue et les coordonnées de '.$site.'.'],
        };
        $heading = $this->plain($heading);
        $description = $this->plain($description) ?: $heading.' · '.$site.'.';
        $indexable = $status === 200 && ($template !== 'catalog' || (empty($context['universe_products']) && $this->indexableCatalog($category, $context['query'], $context['count'], $context['children'])));
        $canonical = $indexable ? $this->absolute($request, $this->listingUrl($path, '', $page)) : null;
        $breadcrumbs = $this->breadcrumbs($template, $heading, $context);
        $suffix = $page > 1 ? ' — page '.$page : '';
        if ($suffix !== '') {
            $description = rtrim($description, '.').'. Page '.$page.' du catalogue.';
        }
        if ($template === 'product' && !empty($product['sku']) && $this->sharesProductName($product)) {
            $suffix = ' — '.$product['sku'];
            $description = 'Réf. '.$product['sku'].' · '.$description;
        }

        return [
            'title' => $template === 'home' ? $heading : $heading.$suffix.' | '.$site,
            'description' => mb_strimwidth($description, 0, 170, '…'),
            'canonical' => $canonical,
            'indexable' => $indexable,
            'breadcrumbs' => $breadcrumbs,
            'structured' => $canonical === null ? null : $this->structured($request, $template, $canonical, $breadcrumbs, $context, $shared),
        ];
    }

    public function indexableCatalog(?array $category, string $query, int $count, array $children): bool
    {
        return $query === '' && ($category === null || $count > 0 || $children !== [] || trim($category['description'] ?? '') !== '');
    }

    public function listingUrl(string $path, string $query, int $page): string
    {
        $params = $query !== '' ? ['q' => $query] : [];
        if ($page > 1) {
            $params['page'] = $page;
        }

        return $path.($params ? '?'.http_build_query($params, '', '&', PHP_QUERY_RFC3986) : '');
    }

    public function sitemapPaths(): array
    {
        $paths = ['/', '/a-propos/', '/nos-specialites/', '/boutique/', $this->site->newsPath(), '/realisations/', '/service-apres-vente/', '/contact/'];
        foreach ($this->site->categories() as $path => $category) {
            if (($category['published'] ?? true) && $this->indexableCatalog($category, '', count($this->site->products($path)), $this->site->subcategories($path))) {
                $paths[] = $path;
            }
        }
        foreach (['products', 'documents', 'pages', 'brands'] as $collection) {
            foreach ($this->site->records($collection) as $path => $record) {
                if ($record['published'] ?? true) {
                    $paths[] = $path;
                }
            }
        }

        return array_values(array_unique($paths));
    }

    public function absolute(Request $request, string $path): string
    {
        $origin = rtrim(trim($this->publicOrigin ?? ''), '/');
        if ($origin === '') {
            $origin = $request->getSchemeAndHttpHost().$request->getBasePath();
        } elseif (!preg_match('~^https://[a-z0-9.-]+(?::[0-9]+)?$~iD', $origin)) {
            throw new \LogicException('RELAIS_PUBLIC_ORIGIN doit contenir une origine HTTPS, sans chemin.');
        }

        return $origin.$path;
    }

    private function breadcrumbs(string $template, string $heading, array $context): array
    {
        $section = match ($template) {
            'catalog' => !empty($context['category']) ? array_merge([['name' => 'Nos spécialités', 'path' => '/nos-specialites/']], $context['trail']) : [],
            'universe' => [['name' => 'Nos spécialités', 'path' => '/nos-specialites/']],
            'product' => $context['trail'],
            'project' => [['name' => 'Réalisations', 'path' => '/realisations/']],
            'document' => match ($context['document']['kind']) {
                'news' => [['name' => 'Actualités et événements', 'path' => $this->site->newsPath()]],
                default => [],
            },
            default => [],
        };
        if ($template === 'home') {
            return [];
        }
        if ($template === 'catalog' && !empty($context['category'])) {
            array_pop($section);
        }
        $section[] = ['name' => $heading];

        return $section;
    }

    private function structured(Request $request, string $template, string $url, array $breadcrumbs, array $context, array $shared): ?array
    {
        $graph = [];
        $settings = $shared['settings'];
        $business = $shared['business'];
        $home = $this->absolute($request, '/');
        if ($template === 'home') {
            $graph[] = [
                '@type' => 'Organization', '@id' => $home.'#organisation', 'name' => $settings['site_name'], 'url' => $home,
                'logo' => $this->absolute($request, $this->assets->getUrl($settings['logo'])),
                'telephone' => $business['phone'], 'email' => $business['email'],
                'address' => ['@type' => 'PostalAddress', 'streetAddress' => $business['address']],
                ...($links = array_values(array_filter([$settings['business_linkedin'], $settings['business_facebook']], static fn (string $link): bool => str_starts_with($link, 'https://'))) ? ['sameAs' => $links] : []),
            ];
            $graph[] = ['@type' => 'WebSite', '@id' => $home.'#site', 'url' => $home, 'name' => $settings['site_name'], 'inLanguage' => 'fr', 'publisher' => ['@id' => $home.'#organisation']];
        }
        if ($breadcrumbs) {
            $list = [];
            foreach ([['name' => 'Accueil', 'path' => '/'], ...$breadcrumbs] as $index => $entry) {
                $list[] = ['@type' => 'ListItem', 'position' => $index + 1, 'name' => $this->plain($entry['name']),
                    'item' => isset($entry['path']) ? $this->absolute($request, $entry['path']) : $url];
            }
            $graph[] = ['@type' => 'BreadcrumbList', 'itemListElement' => $list];
        }
        if ($template === 'product') {
            $product = $context['product'];
            $fields = ['@type' => 'Product', 'name' => $this->plain($product['name']), 'url' => $url];
            if (!empty($product['sku'])) {
                $fields['sku'] = $product['sku'];
            }
            if ($description = $this->plain(($product['excerpt'] ?? '') ?: ($product['description'] ?? ''))) {
                $fields['description'] = $description;
            }
            $images = $product['gallery'] ?: ($product['image'] ? [$product['image']] : []);
            if ($images) {
                $fields['image'] = array_values(array_unique(array_map(fn (array $image): string => $this->absolute($request, $this->assets->getUrl($image['src'])), $images)));
            }
            $graph[] = $fields;
        }
        if ($template === 'document' && $context['document']['kind'] === 'news') {
            $article = $context['document'];
            $fields = ['@type' => 'Article', 'headline' => $this->plain($article['name']), 'datePublished' => $article['date'], 'url' => $url, 'mainEntityOfPage' => $url, 'inLanguage' => 'fr'];
            if (!empty($article['image'])) {
                $fields['image'] = $this->absolute($request, $this->assets->getUrl($article['image']['src']));
            }
            $graph[] = $fields;
        }

        return $graph ? ['@context' => 'https://schema.org', '@graph' => $graph] : null;
    }

    private function plain(string $value): string
    {
        $value = preg_replace('~</(?:p|h[1-6]|li|div)>|<br\s*/?>~i', ' ', $value);

        return trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    }

    private function sharesProductName(array $product): bool
    {
        $name = mb_strtolower($this->plain($product['name']));
        foreach ($this->site->records('products') as $other) {
            if ($other['path'] !== $product['path'] && ($other['published'] ?? true) && mb_strtolower($this->plain($other['name'])) === $name) {
                return true;
            }
        }

        return false;
    }
}
