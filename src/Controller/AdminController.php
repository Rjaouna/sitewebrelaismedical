<?php

declare(strict_types=1);

namespace App\Controller;

use App\Commerce\Accounts;
use App\Commerce\AdminAccess;
use App\Commerce\CatalogEditor;
use App\Commerce\CommercePdf;
use App\Commerce\Fields;
use App\Commerce\Media;
use App\Commerce\Partners;
use App\Commerce\Presentation;
use App\Commerce\Quotes;
use App\Commerce\Sales;
use App\Commerce\SalesStatistics;
use App\Commerce\Settings;
use App\Commerce\SitePageEditor;
use App\Commerce\Store;
use App\Commerce\Zones;
use App\Site\SiteContent;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class AdminController extends AbstractController
{
    private const WRITE_ACTIONS = [
        'products' => ['save', 'delete', 'price', 'estimate'],
        'documents' => ['save', 'delete'],
        'pages' => ['save', 'delete'],
        'brands' => ['save', 'delete'],
        'categories' => ['save', 'delete'],
        'universes' => ['save', 'delete'],
        'partners' => ['save', 'delete'],
        'clients' => ['save', 'zone', 'password', 'archive', 'restore', 'image', 'access'],
        'zones' => ['save', 'delete'],
        'admins' => ['save'],
        'orders' => ['save'],
        'settings' => ['save'],
        'site-content' => ['save'],
        'media' => ['save', 'delete'],
        'quotes' => ['save'],
    ];

    public function __construct(
        private readonly Accounts $accounts,
        private readonly CommercePdf $commercePdf,
        private readonly SiteContent $site,
        private readonly CatalogEditor $editor,
        private readonly Settings $settings,
        private readonly SitePageEditor $pageEditor,
        private readonly Store $store,
        private readonly Media $media,
        private readonly Partners $partners,
        private readonly Quotes $quotes,
        private readonly Presentation $presentation,
        private readonly Zones $zones,
        private readonly Sales $sales,
        private readonly SalesStatistics $statistics,
        #[Autowire('%kernel.project_dir%/var/installation-admin.txt')] private readonly string $setupFile,
    ) {
    }

    #[Route('/admin/', name: 'back_office', methods: ['GET'])]
    public function dashboard(Request $request): Response
    {
        $account = $this->accounts->current($request);
        if (!$account) {
            if (is_file($this->setupFile) && !$this->accounts->hasAdmin()) {
                return $this->redirectToRoute('back_office_setup');
            }
            return $this->redirectToRoute('commerce_account', ['retour' => '/admin/']);
        }
        if ($account['role'] !== 'admin') {
            throw new AccessDeniedHttpException('Cet espace est réservé à l’administration.');
        }

        return $this->render('admin/index.html.twig', [
            'name' => $account['name'], 'token' => $this->accounts->csrf($request), 'modules' => AdminAccess::modules($account),
        ], new Response(headers: ['Cache-Control' => 'private, no-store']));
    }

    #[Route('/admin/installation/', name: 'back_office_setup', methods: ['GET', 'POST'])]
    public function setup(Request $request): Response
    {
        if ($this->accounts->hasAdmin() || !is_file($this->setupFile)) {
            return $this->redirectToRoute('back_office');
        }
        $error = null;
        if ($request->isMethod('POST')) {
            try {
                $code = trim((string) file_get_contents($this->setupFile));
                if (strlen($code) < 48 || !hash_equals($code, trim($request->request->getString('code'))) || !$this->accounts->validCsrf($request, $request->request->getString('token'))) {
                    throw new \InvalidArgumentException('Vérifiez le code d’installation et réessayez.');
                }
                $password = $request->request->getString('password');
                if (!hash_equals($password, $request->request->getString('confirm'))) {
                    throw new \InvalidArgumentException('Les mots de passe diffèrent.');
                }
                $this->accounts->addAdmin($request->request->getString('email'), $request->request->getString('name'), $password, firstOnly: true);
                if (is_file($this->setupFile)) {
                    unlink($this->setupFile);
                }

                return $this->redirectToRoute('commerce_account', ['retour' => '/admin/'], Response::HTTP_SEE_OTHER);
            } catch (\InvalidArgumentException $exception) {
                $error = $exception->getMessage();
            }
        }

        return $this->render('admin/setup.html.twig', [
            ...$this->presentation->context($request, '/admin/installation/'),
            'token' => $this->accounts->csrf($request),
            'error' => $error,
        ], new Response(status: $error ? 422 : 200, headers: ['Cache-Control' => 'private, no-store']));
    }

    #[Route('/admin/images-clients/{name}', name: 'back_office_client_image', requirements: ['name' => '[a-f0-9]{32}\.webp'], methods: ['GET'])]
    public function clientImage(Request $request, string $name): BinaryFileResponse
    {
        if (!AdminAccess::permits($this->accounts->current($request) ?? [], 'clients')) {
            throw new AccessDeniedHttpException('Accès réservé à l’administration.');
        }
        $file = $this->media->clientImage($name) ?? throw $this->createNotFoundException();

        return new BinaryFileResponse($file, headers: ['Content-Type' => 'image/webp', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    #[Route('/admin/export/{resource}/{id}.pdf', name: 'back_office_sales_pdf', requirements: ['resource' => 'orders|quotes', 'id' => '[1-9]\d*'], methods: ['GET'])]
    public function salesPdf(Request $request, string $resource, int $id): Response
    {
        $account = $this->accounts->current($request);
        if (!AdminAccess::permits($account ?? [], $resource)) {
            throw new AccessDeniedHttpException('Accès réservé à l’administration.');
        }
        $records = $resource === 'orders' ? $this->sales->list() : $this->quotes->list();
        $record = null;
        foreach ($records as $item) {
            if ($item['id'] === $id) {
                $record = $item;
                break;
            }
        }
        if ($record === null) {
            throw $this->createNotFoundException();
        }
        $this->log($account['id'], $resource, 'export', (string) $id);
        $label = $resource === 'orders' ? 'commande' : 'devis';

        return new Response($this->commercePdf->document($resource, $record), headers: [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$label.'-'.$id.'.pdf"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    #[Route('/admin/api/{resource}', name: 'back_office_api', requirements: ['resource' => 'overview|products|categories|universes|documents|pages|site-content|brands|partners|clients|settings|media|quotes|zones|client-image|client-history|orders|stats|admins|activity'], methods: ['GET', 'POST'])]
    public function api(Request $request, string $resource): JsonResponse
    {
        $account = $this->accounts->current($request);
        if (!AdminAccess::permits($account ?? [], $resource)) {
            return $this->answer(['error' => 'Accès réservé à l’administration.'], 403);
        }
        if ($request->isMethod('GET')) {
            try {
                $filters = $request->query->all();
                $result = $this->read($resource, $filters, $account);
                if (isset($filters['page'], $result['items'])) {
                    $result = $this->paginate($result, $resource, $filters);
                }
                if (in_array($resource, ['products', 'categories', 'universes', 'documents', 'pages', 'brands'], true)) {
                    $result['items'] = array_map($this->editor->editView(...), $result['items']);
                }

                return $this->answer($result);
            } catch (\InvalidArgumentException $error) {
                return $this->answer(['error' => $error->getMessage()], 422);
            }
        }
        if (!$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->answer(['error' => 'Session expirée. Rechargez la page.'], 403);
        }
        try {
            if ($resource === 'media' && $request->getContentTypeFormat() === 'form') {
                $item = $this->store->transaction(function () use ($request, $account): array {
                    $kind = Fields::text($request->request->all()['kind'] ?? '', 10);
                    $item = $this->media->upload($this->uploadedFile($request), $kind);
                    $this->log($account['id'], 'media', 'upload', $item['path']);

                    return $item;
                });

                return $this->answer(['item' => $item], 201);
            }
            if ($resource === 'client-image') {
                $id = filter_var($request->request->all()['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                if (!$id) {
                    throw new \InvalidArgumentException('Identifiant client invalide.');
                }
                $this->store->transaction(function () use ($request, $account, $id): void {
                    if (!$this->store->query("SELECT 1 FROM account WHERE id = ? AND role = 'client' AND archived_at IS NULL", [$id])->fetchColumn()) {
                        throw new \InvalidArgumentException('Compte client introuvable.');
                    }
                    $name = $this->media->uploadClientImage($this->uploadedFile($request));
                    $this->accounts->clientAction(['action' => 'image', 'id' => $id, 'image' => $name]);
                    $this->log($account['id'], 'clients', 'image', (string) $id);
                });

                return $this->answer(['saved' => true], 201);
            }
            if (strlen($request->getContent()) > 250_000) {
                return $this->answer(['error' => 'Les données dépassent la taille autorisée.'], 413);
            }
            $data = $request->toArray();
            $result = $this->store->transaction(function () use ($resource, $data, $account): mixed {
                $action = $data['action'] ?? 'save';
                if (!is_string($action) || !in_array($action, self::WRITE_ACTIONS[$resource] ?? [], true)) {
                    throw new \InvalidArgumentException('Cette action est indisponible dans cette rubrique.');
                }
                $path = Fields::text($data['path'] ?? '');
                $id = $data['id'] ?? null;
                if ($id !== null && (!is_int($id) || $id < 1)) {
                    throw new \InvalidArgumentException('Identifiant invalide.');
                }
                $subject = match ($resource) {
                    'products' => match ($action) {
                        'price' => $this->editor->updatePrice($data),
                        'estimate' => $this->editor->estimateMissingPrices($this->settings->values()['currency']),
                        default => $this->savePublication($resource, $action, $path, $data),
                    },
                    'documents', 'pages', 'brands' => $this->savePublication($resource, $action, $path, $data),
                    'categories' => $action === 'delete' ? $this->editor->deleteCategory($path) : $this->editor->saveCategory($data),
                    'universes' => $action === 'delete' ? $this->editor->deleteCategory($path, true) : $this->editor->saveCategory($data, true),
                    'partners' => $action === 'delete' ? $this->partners->delete($path) : $this->partners->save($path, $data),
                    'clients' => $this->saveClient($action, $data, $id),
                    'zones' => $action === 'delete' ? $this->zones->delete($id) : $this->zones->save($data),
                    'admins' => $this->accounts->saveAdmin($data, $account['id']),
                    'orders' => $this->sales->status($data),
                    'settings' => $this->saveSettings($data),
                    'site-content' => $this->pageEditor->save($data),
                    'media' => $this->media->edit($data, $action),
                    'quotes' => $this->quotes->respond($data),
                    default => throw new \InvalidArgumentException('Cette action est indisponible.'),
                };
                $this->log($account['id'], $resource, $action, (string) $subject);

                return $subject;
            });

            return $this->answer(['saved' => true, 'result' => $result]);
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException $error) {
            return $this->answer(['error' => $error->getMessage()], 422);
        } catch (\Doctrine\DBAL\Exception\ConstraintViolationException) {
            return $this->answer(['error' => 'Un élément utilise déjà cette valeur ou référence cet enregistrement.'], 409);
        } catch (\PDOException $error) {
            if ((string) $error->getCode() !== '23000') {
                throw $error;
            }

            return $this->answer(['error' => 'Un élément utilise déjà cette valeur.'], 409);
        }
    }

    private function read(string $resource, array $filters, array $account): array
    {
        return match ($resource) {
            'overview' => [
                'products' => AdminAccess::permits($account, 'products') ? count($this->site->records('products')) : null,
                'clients' => AdminAccess::permits($account, 'clients') ? (int) $this->store->query("SELECT COUNT(*) FROM account WHERE role = 'client' AND archived_at IS NULL")->fetchColumn() : null,
                'pending' => AdminAccess::permits($account, 'clients') ? (int) $this->store->query('SELECT COUNT(*) FROM account_registration r JOIN account a ON a.id = r.account_id WHERE r.approved_at IS NULL AND a.archived_at IS NULL')->fetchColumn() : null,
                'documents' => AdminAccess::permits($account, 'documents') ? count($this->site->records('documents')) : null,
                'requests' => AdminAccess::permits($account, 'quotes') ? (int) $this->store->query("SELECT COUNT(*) FROM quote WHERE status = 'new'")->fetchColumn() : null,
            ],
            'products' => [
                'items' => array_values($this->site->records('products')),
                'categories' => array_values(array_map(static fn (array $category): array => array_intersect_key($category, ['path' => true, 'name' => true]), $this->site->categories())),
                'brands' => array_values(array_map(function (array $brand): array {
                    $image = $brand['image'] ?? $brand['gallery'][0] ?? null;
                    $logo = $image ? $this->media->describe($image['src']) : null;

                    return ['path' => $brand['path'], 'name' => $brand['name'], 'logo' => $logo['url'] ?? null];
                }, $this->site->records('brands'))),
                'currency' => $this->settings->values()['currency'],
            ],
            'documents', 'pages', 'brands' => ['items' => array_values($this->site->records($resource))],
            'partners' => [
                'items' => $this->partners->list(),
                'logos' => array_values(array_filter($this->store->entries('media'), static fn (?array $entry): bool => str_starts_with($entry['type'] ?? '', 'image/'))),
            ],
            'clients' => ['items' => $this->accounts->listClients(), 'zones' => $this->zones->all()],
            'client-history' => $this->clientHistory($filters),
            'zones' => ['items' => $this->zones->all(), 'map_cities' => Zones::MAP_CITIES],
            'categories' => [
                'items' => array_values(array_filter($this->site->categories(), fn (array $entry): bool => !$this->site->isUniverse($entry['path']))),
                'universes' => $this->site->universes(),
                'legacy_parents' => array_values(array_map(static fn (array $entry): array => ['path' => $entry['path'], 'name' => $entry['name']], $this->site->categories())),
            ],
            'universes' => ['items' => $this->site->universes()],
            'orders' => ['items' => $this->sales->list(), 'statuses' => Sales::STATUS_LABELS],
            'stats' => $this->statistics->report($filters) + [
                'currency' => $this->settings->values()['currency'],
                'accounts' => $this->store->query("SELECT id, company AS name FROM account WHERE role = 'client' ORDER BY company")->fetchAll(),
                'zones' => $this->zones->all(),
                'map_cities' => Zones::MAP_CITIES,
                'categories' => array_values(array_map(static fn (array $entry): array => ['path' => $entry['path'], 'name' => $entry['name']], $this->site->categories())),
                'products' => array_values(array_map(static fn (array $entry): array => ['path' => $entry['path'], 'name' => $entry['name']], $this->site->records('products'))),
            ],
            'admins' => ['items' => $this->accounts->admins(), 'profiles' => AdminAccess::PROFILES, 'current' => $account['id']],
            'activity' => ['items' => $this->store->query('SELECT l.id, a.name, l.resource, l.operation, l.subject, l.created_at FROM activity_log l JOIN account a ON a.id = l.actor_id ORDER BY l.id DESC LIMIT 500')->fetchAll()],
            'settings' => ['groups' => $this->settings->groups(), 'general_groups' => $this->pageEditor->generalGroups(), 'values' => $this->settings->values(), 'currencies' => Settings::CURRENCIES, 'media_fields' => $this->pageEditor->mediaFields()],
            'site-content' => ['pages' => $this->pageEditor->pages(), 'values' => $this->settings->values(), 'media_fields' => $this->pageEditor->mediaFields(), 'destinations' => $this->pageEditor->destinations()],
            'media' => ['items' => array_reverse(array_values(array_filter($this->store->entries('media'))))],
            'quotes' => ['items' => $this->quotes->list(), 'statuses' => Quotes::STATUS_LABELS],
            default => throw new \InvalidArgumentException('Cette ressource ne peut pas être consultée.'),
        };
    }

    private function uploadedFile(Request $request): ?UploadedFile
    {
        $file = $request->files->get('file');

        return $file instanceof UploadedFile ? $file : null;
    }

    private function clientHistory(array $filters): array
    {
        $id = filter_var($filters['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if (!$id || !$this->store->query("SELECT 1 FROM account WHERE id = ? AND role = 'client'", [$id])->fetchColumn()) {
            throw new \InvalidArgumentException('Compte client introuvable.');
        }

        return ['orders' => $this->sales->list($id), 'sales' => $this->statistics->report(['client' => $id])['sales']];
    }

    private function paginate(array $result, string $resource, array $filters): array
    {
        $normalise = static fn (string $value): string => mb_strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $value) ?: $value);
        $q = $normalise(Fields::text($filters['q'] ?? '', 140));
        $filter = Fields::text($filters['filter'] ?? '', 25);
        $zone = Fields::text($filters['zone'] ?? '', 25);
        $items = array_values(array_filter($result['items'], static function (array $item) use ($resource, $q, $filter, $zone, $normalise): bool {
            $lookup = implode(' ', array_intersect_key($item, array_flip(['name', 'sku', 'company', 'email', 'ice', 'path', 'id', 'code', 'subject', 'resource'])));
            if ($resource === 'orders') {
                $lookup .= ' Commande n°'.$item['id'];
            } elseif ($resource === 'quotes') {
                $lookup .= ' Demande n°'.$item['id'].' Devis n°'.$item['id'];
            }
            if (!str_contains($normalise($lookup), $q)) {
                return false;
            }
            if ($resource === 'clients') {
                if ($zone !== '' && (string) ($item['zone_id'] ?? '0') !== $zone) {
                    return false;
                }

                return match ($filter) {
                    'pending' => $item['pending'] && !$item['archived_at'],
                    'active' => $item['enabled'] && !$item['archived_at'],
                    'archived' => (bool) $item['archived_at'],
                    'suspended' => !$item['enabled'] && !$item['pending'] && !$item['archived_at'],
                    default => true,
                };
            }
            if ($resource === 'products') {
                return match ($filter) {
                    'missing' => !isset($item['cost_cents']),
                    'provisional' => !empty($item['provisional_price']),
                    'unpublished' => !($item['published'] ?? true),
                    default => true,
                };
            }

            return $filter === '' || ($item[$resource === 'documents' ? 'kind' : 'status'] ?? '') === $filter;
        }));
        $sort = Fields::text($filters['sort'] ?? '', 10);
        if (in_array($sort, ['asc', 'desc'], true)) {
            usort($items, static function (array $a, array $b) use ($sort, $normalise): int {
                $label = static fn (array $entry): string => $normalise((string) ($entry['company'] ?? $entry['name'] ?? $entry['subject'] ?? $entry['id']));

                return ($label($a) <=> $label($b)) * ($sort === 'asc' ? 1 : -1);
            });
        } elseif (in_array($resource, ['orders', 'quotes'], true) && in_array($sort, ['', 'oldest'], true)) {
            $date = $resource === 'orders' ? static fn (array $item): int => $item['created_at'] : static fn (array $item): int => (int) strtotime($item['created']);
            usort($items, static fn (array $a, array $b): int => ([$date($a), $a['id']] <=> [$date($b), $b['id']]) * ($sort === 'oldest' ? 1 : -1));
        }
        $total = count($items);
        $pages = max(1, (int) ceil($total / 12));
        $page = min($pages, max(1, filter_var($filters['page'], FILTER_VALIDATE_INT) ?: 1));
        $result['items'] = array_slice($items, ($page - 1) * 12, 12);
        $result['page'] = ['number' => $page, 'count' => $pages, 'total' => $total];

        return $result;
    }

    private function savePublication(string $resource, string $action, string $path, array $data): string
    {
        if ($action === 'delete') {
            $this->editor->delete($resource, $path);

            return $path;
        }

        return $this->editor->save($resource, $data);
    }

    private function saveClient(string $action, array $data, ?int $id): int
    {
        if ($action !== 'save') {
            if ($action === 'zone' && $id !== null) {
                $this->zones->assign($id, $data['zone_id'] ?? null);

                return $id;
            }
            $this->accounts->clientAction($data);

            return $id;
        }
        $this->accounts->saveClient($data, $id);

        return $id ?? (int) $this->store->db()->lastInsertId();
    }

    private function saveSettings(array $data): string
    {
        $group = Fields::text($data['group'] ?? '');
        $this->settings->update(
            $group,
            is_array($data['values'] ?? null) ? $data['values'] : [],
            is_array($data['rich_text'] ?? null) ? $data['rich_text'] : [],
        );

        return $group;
    }

    private function log(int $actor, string $resource, string $operation, string $subject): void
    {
        $this->store->query('INSERT INTO activity_log(actor_id, resource, operation, subject, created_at) VALUES (?, ?, ?, ?, ?)',
            [$actor, $resource, $operation, $subject, time()]);
    }

    private function answer(array $payload, int $status = 200): JsonResponse
    {
        return new JsonResponse($payload, $status, ['Cache-Control' => 'private, no-store']);
    }
}
