<?php

declare(strict_types=1);

namespace App\Controller;

use App\Site\SiteContent;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class SiteController extends AbstractController
{
    private const PAGE_SIZE = 12;

    public function __construct(
        private readonly SiteContent $site,
        #[Autowire('%kernel.project_dir%/config/bed-pieces.json')] private readonly string $bedManifest,
    ) {
    }

    #[Route('/', name: 'site_home', methods: ['GET'])]
    public function home(): Response
    {
        $pieces = json_decode(file_get_contents($this->bedManifest), true, flags: JSON_THROW_ON_ERROR);

        return $this->show('home', '/', [
            'bed_pieces' => $pieces,
            'specialties' => $this->site->specialties(),
            'projects' => array_slice($this->site->documents('project'), 0, 3),
            'news' => $this->site->documents('news'),
            'beds_path' => '/categorie-produit/mobilier-hospitalier/lits/',
        ]);
    }

    #[Route('/{path}', name: 'site_page', requirements: ['path' => '.+'], methods: ['GET'], priority: -10)]
    public function page(Request $request, string $path): Response
    {
        $path = '/'.trim($path, '/').'/';
        if ($path === $this->site->newsPath() || $path === '/actualites/') {
            return $this->show('documents', $this->site->newsPath(), [
                'title' => 'Actualités et événements',
                'intro' => 'Congrès, formations et rencontres avec les professionnels de santé.',
                'documents' => $this->site->documents('news'),
                'kind' => 'news',
            ]);
        }

        return match ($path) {
            '/accueil/' => $this->redirectToRoute('site_home', status: 301),
            '/a-propos/' => $this->show('about', $path),
            '/nos-specialites/' => $this->show('specialties', $path, ['specialties' => $this->site->specialties()]),
            '/boutique/', '/shop/' => $this->catalog($request, '/boutique/'),
            '/realisations/' => $this->show('documents', $path, [
                'title' => 'Réalisations',
                'intro' => 'Des installations et projets d’équipement menés auprès des établissements de santé au Maroc.',
                'documents' => $this->site->documents('project'),
                'kind' => 'project',
            ]),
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
            return $this->catalog($request, $path, $category);
        }
        if ($product = $this->site->product($path)) {
            $category = $this->site->productCategory($product);
            $trail = $category ? $this->site->categoryTrail($category['path']) : [];
            $related = array_filter(
                $category ? $this->site->products($category['path']) : [],
                static fn (array $candidate): bool => $candidate['path'] !== $path,
            );

            return $this->show('product', $path, [
                'product' => $product,
                'trail' => $trail,
                'related' => array_slice($related, 0, 3),
            ]);
        }
        if ($document = $this->site->document($path)) {
            return $this->show('document', $path, ['document' => $document]);
        }

        return $this->show('not-found', $path, status: 404);
    }

    private function catalog(Request $request, string $path, ?array $category = null): Response
    {
        $query = trim(mb_substr($this->query($request, 'q'), 0, 120));
        $results = $this->site->products($category['path'] ?? null, $query);
        $totalPages = max(1, (int) ceil(count($results) / self::PAGE_SIZE));
        $page = min($totalPages, max(1, (int) $this->query($request, 'page')));
        $children = $category ? $this->site->subcategories($category['path']) : $this->site->specialties();
        $trail = $category ? $this->site->categoryTrail($category['path']) : [];

        return $this->show('catalog', $path, [
            'category' => $category,
            'path' => $path,
            'children' => $children,
            'trail' => $trail,
            'query' => $query,
            'count' => count($results),
            'products' => array_slice($results, ($page - 1) * self::PAGE_SIZE, self::PAGE_SIZE),
            'page' => $page,
            'totalPages' => $totalPages,
        ]);
    }

    private function query(Request $request, string $key): string
    {
        $value = $request->query->all()[$key] ?? '';

        return is_string($value) ? $value : '';
    }

    private function show(string $template, string $activePath, array $context = [], int $status = 200): Response
    {
        return $this->render('site/'.$template.'.html.twig', [
            'business' => $this->site->business(),
            'menu' => $this->site->menu(),
            'active_path' => $activePath,
            'news_path' => $this->site->newsPath(),
            ...$context,
        ], new Response(status: $status));
    }
}
