<?php

declare(strict_types=1);

namespace App\Controller;

use App\Commerce\Accounts;
use App\Commerce\Basket;
use App\Commerce\Presentation;
use App\Site\EditorialHtml;
use App\Site\Seo;
use App\Site\SiteContent;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class SiteController extends AbstractController
{
    private const PAGE_SIZE = 12;

    public function __construct(
        private readonly SiteContent $site,
        private readonly Accounts $accounts,
        private readonly Basket $basket,
        private readonly Presentation $presentation,
        private readonly Seo $seo,
        private readonly EditorialHtml $editorial,
        private readonly RequestStack $requests,
        #[Autowire('%kernel.project_dir%/config/bed-pieces.json')] private readonly string $bedManifest,
    ) {
    }

    #[Route('/', name: 'site_home', methods: ['GET'])]
    public function home(): Response
    {
        $pieces = json_decode(file_get_contents($this->bedManifest), true, flags: JSON_THROW_ON_ERROR);

        return $this->show('home', '/', [
            'bed_pieces' => $pieces,
            'projects' => array_slice($this->site->documents('project'), 0, 3),
            'news' => $this->site->documents('news'),
        ]);
    }

    #[Route('/{path}', name: 'site_page', requirements: ['path' => '.+'], methods: ['GET'], priority: -10)]
    public function page(Request $request, string $path): Response
    {
        $path = '/'.trim($path, '/').'/';
        if ($path === $this->site->newsPath() || $path === '/actualites/') {
            return $this->show('documents', $this->site->newsPath(), [
                'documents' => $this->site->documents('news'),
            ]);
        }

        return match ($path) {
            '/accueil/' => $this->redirectToRoute('site_home', status: 301),
            '/contact-us/' => new RedirectResponse($request->getBaseUrl().'/contact/'.($request->getQueryString() !== null ? '?'.$request->getQueryString() : ''), 301),
            '/marque/comen/' => new RedirectResponse($request->getBaseUrl().'/a-propos/'.($this->site->partners() ? '#partners-title' : ''), 301),
            '/a-propos/' => $this->show('about', $path),
            '/nos-specialites/' => $this->show('specialties', $path, ['specialties' => $this->site->specialties()]),
            '/boutique/', '/shop/' => $this->catalog($request, '/boutique/'),
            '/realisations/' => $this->portfolio($path),
            '/service-apres-vente/' => $this->show('support', $path, ['subject' => 'Assistance technique']),
            '/contact/' => $this->show('contact', $path, [
                'subject' => trim(mb_substr($this->query($request, 'objet'), 0, 180)),
            ]),
            default => $this->contentPage($request, $path),
        };
    }

    private function contentPage(Request $request, string $path): Response
    {
        if ($category = $this->site->category($path)) {
            if ($this->site->isUniverse($path) && $this->query($request, 'produits') !== '1' && $this->query($request, 'q') === '') {
                $children = $this->site->subcategories($path);
                foreach ($children as &$child) {
                    if (empty($child['image'])) {
                        foreach ($this->site->products($child['path']) as $product) {
                            if (!empty($product['image']['src'])) {
                                $child['image'] = $product['image'];
                                break;
                            }
                        }
                    }
                }
                unset($child);
                return $this->show('universe', $path, [
                    'category' => $category,
                    'children' => $children,
                    'product_count' => count($this->site->products($path)),
                ]);
            }
            return $this->catalog($request, $path, $category);
        }
        if ($product = $this->site->product($path)) {
            foreach (['description', 'features'] as $field) {
                $product[$field] = $this->editorial->structure($product[$field] ?? '', 3, 'Illustration de '.$product['name']);
            }
            $category = $this->site->productCategory($product);
            $trail = $category ? $this->site->categoryTrail($category['path']) : [];
            $related = array_filter(
                $category ? $this->site->products($category['path']) : [],
                static fn (array $candidate): bool => $candidate['path'] !== $path,
            );
            $related = array_slice($related, 0, 4);
            $account = $this->accounts->current($request);
            return $this->show('product', $path, [
                'product' => $product,
                'product_brands' => $this->publishedProductBrands(),
                'trail' => $trail,
                'related' => $related,
                'pricing' => $this->basket->priceDetails($product, $account),
                'product_prices' => $this->basket->prices($related, $account),
            ]);
        }
        if ($document = $this->site->document($path)) {
            return $this->showDocument($path, $document);
        }
        $page = $this->site->records('pages')[$path] ?? $this->site->records('brands')[$path] ?? null;
        if ($page && $page['published']) {
            return $this->showDocument($path, $page);
        }

        return $this->show('not-found', $path, status: 404);
    }

    private function showDocument(string $path, array $document): Response
    {
        $document['description'] = $this->editorial->structure($document['description'] ?? '', 2, 'Illustration de '.$document['name']);
        if ($document['kind'] === 'project') {
            $related = array_filter($this->site->documents('project'), static fn (array $project): bool => $project['path'] !== $path);

            return $this->show('project', $path, [
                'document' => $document,
                'related' => array_slice($related, 0, 3),
            ]);
        }

        return $this->show('document', $path, ['document' => $document]);
    }

    private function portfolio(string $path): Response
    {
        $projects = array_column($this->site->documents('project'), null, 'path');
        $featured = $projects['/portfolio/clinique-lhermitage-casablanca/'] ?? null;
        if (empty($featured['image'])) {
            $withPhotos = array_filter($projects, static fn (array $project): bool => !empty($project['image']));
            $featured = reset($withPhotos) ?: null;
        }
        if ($featured) {
            unset($projects[$featured['path']]);
        }

        return $this->show('portfolio', $path, ['featured' => $featured, 'projects' => $projects]);
    }

    private function catalog(Request $request, string $path, ?array $category = null): Response
    {
        if (!empty($category['description'])) {
            $category['description'] = $this->editorial->structure($category['description'], 2, $category['name']);
        }
        $query = trim(mb_substr($this->query($request, 'q'), 0, 120));
        $results = $this->site->products($category['path'] ?? null, $query);
        $totalPages = max(1, (int) ceil(count($results) / self::PAGE_SIZE));
        $rawPage = $this->query($request, 'page');
        $page = $rawPage === '' ? 1 : filter_var($rawPage, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => $totalPages]]);
        if ($page === false) {
            return $this->show('not-found', $path, status: 404);
        }
        $children = $category ? $this->site->subcategories($category['path']) : $this->site->specialties();
        $trail = $category ? $this->site->categoryTrail($category['path']) : [];
        $listed = array_slice($results, ($page - 1) * self::PAGE_SIZE, self::PAGE_SIZE);

        return $this->show('catalog', $path, [
            'category' => $category,
            'path' => $path,
            'children' => $children,
            'trail' => $trail,
            'query' => $query,
            'count' => count($results),
            'products' => $listed,
            'product_brands' => $this->publishedProductBrands(),
            'product_prices' => $this->basket->prices($listed, $this->accounts->current($request)),
            'page' => $page,
            'totalPages' => $totalPages,
            'pagination' => array_map(function (int $number) use ($path, $query, $category): string {
                $url = $this->seo->listingUrl($path, $query, $number);
                return $category && $this->site->isUniverse($path) && $query === '' ? $url.($number > 1 ? '&' : '?').'produits=1' : $url;
            }, range(1, $totalPages)),
            'universe_products' => $category && $this->site->isUniverse($path),
        ]);
    }

    private function publishedProductBrands(): array
    {
        return array_filter($this->site->records('brands'), static fn (array $brand): bool => !empty($brand['published']));
    }

    private function query(Request $request, string $key): string
    {
        $value = $request->query->all()[$key] ?? '';

        return is_string($value) ? $value : '';
    }

    private function show(string $template, string $activePath, array $context = [], int $status = 200): Response
    {
        $request = $this->requests->getCurrentRequest();
        if ($status === 200 && $request->getPathInfo() !== $activePath) {
            $query = $request->getQueryString();

            return new RedirectResponse($request->getBaseUrl().$activePath.($query !== null ? '?'.$query : ''), 301);
        }
        $shared = $this->presentation->context($request, $activePath);
        $headers = $shared['account'] || $template === 'product' || $template === 'catalog' ? ['Cache-Control' => 'private, no-store'] : [];
        $seo = $this->seo->metadata($request, $template, $activePath, $context, $shared, $status);
        if (!$seo['indexable']) {
            $headers['X-Robots-Tag'] = 'noindex, follow';
        }

        return $this->render('site/'.$template.'.html.twig', [...$shared, ...$context, 'seo' => $seo], new Response(status: $status, headers: $headers));
    }
}
