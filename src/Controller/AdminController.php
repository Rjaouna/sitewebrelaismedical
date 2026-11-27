<?php

declare(strict_types=1);

namespace App\Controller;

use App\Commerce\Accounts;
use App\Commerce\Basket;
use App\Commerce\CatalogEditor;
use App\Commerce\Fields;
use App\Commerce\Media;
use App\Commerce\Presentation;
use App\Commerce\Settings;
use App\Commerce\Store;
use App\Site\SiteContent;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class AdminController extends AbstractController
{
    public function __construct(
        private readonly Accounts $accounts,
        private readonly SiteContent $site,
        private readonly CatalogEditor $editor,
        private readonly Settings $settings,
        private readonly Store $store,
        private readonly Media $media,
        private readonly Basket $basket,
        private readonly Presentation $presentation,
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

        return $this->render('admin/index.html.twig', ['name' => $account['name'], 'token' => $this->accounts->csrf($request)], new Response(headers: ['Cache-Control' => 'private, no-store']));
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

    #[Route('/admin/api/{resource}', name: 'back_office_api', requirements: ['resource' => 'overview|products|documents|clients|settings|media|quotes'], methods: ['GET', 'POST'])]
    public function api(Request $request, string $resource): JsonResponse
    {
        $account = $this->accounts->current($request);
        if (!$account || $account['role'] !== 'admin') {
            return $this->answer(['error' => 'Accès réservé à l’administration.'], 403);
        }
        if ($request->isMethod('GET')) {
            return $this->answer($this->read($resource));
        }
        if (!$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->answer(['error' => 'Session expirée. Rechargez la page.'], 403);
        }
        try {
            if ($resource === 'media') {
                return $this->answer(['item' => $this->media->upload($request->files->get('file'))], 201);
            }
            if (strlen($request->getContent()) > 250_000) {
                return $this->answer(['error' => 'Les données dépassent la taille autorisée.'], 413);
            }
            $data = $request->toArray();
            match ($resource) {
                'products', 'documents' => ($data['action'] ?? '') === 'delete'
                    ? $this->editor->delete($resource, Fields::text($data['path'] ?? ''))
                    : $this->editor->save($resource, $data),
                'clients' => $this->accounts->saveClient($data, isset($data['id']) && is_int($data['id']) ? $data['id'] : null),
                'settings' => $this->settings->update(Fields::text($data['group'] ?? ''), is_array($data['values'] ?? null) ? $data['values'] : []),
                'quotes' => $this->updateQuote($data),
                default => throw new \InvalidArgumentException('Cette action est indisponible.'),
            };

            return $this->answer(['saved' => true]);
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException $error) {
            return $this->answer(['error' => $error->getMessage()], 422);
        } catch (\PDOException $error) {
            if ((string) $error->getCode() !== '23000') {
                throw $error;
            }

            return $this->answer(['error' => 'Un élément utilise déjà cette valeur.'], 409);
        }
    }

    private function read(string $resource): array
    {
        return match ($resource) {
            'overview' => [
                'products' => count($this->site->records('products')),
                'clients' => count($this->accounts->listClients()),
                'documents' => count($this->site->records('documents')),
                'requests' => (int) $this->store->query("SELECT COUNT(*) FROM quote WHERE status = 'new'")->fetchColumn(),
            ],
            'products' => [
                'items' => array_values(array_map($this->editor->editView(...), $this->site->records('products'))),
                'categories' => array_values(array_map(static fn (array $category): array => array_intersect_key($category, ['path' => true, 'name' => true]), $this->site->categories())),
                'currency' => $this->settings->values()['currency'],
            ],
            'documents' => ['items' => array_values(array_map($this->editor->editView(...), $this->site->records('documents')))],
            'clients' => ['items' => $this->accounts->listClients()],
            'settings' => ['groups' => $this->settings->groups(), 'values' => $this->settings->values(), 'fonts' => Settings::FONTS, 'currencies' => Settings::CURRENCIES],
            'media' => ['items' => array_reverse(array_values($this->store->entries('media')))],
            'quotes' => ['items' => $this->basket->quotes()],
        };
    }

    private function updateQuote(array $data): void
    {
        $status = $data['status'] ?? '';
        if (!is_int($data['id'] ?? null) || !in_array($status, ['new', 'processing', 'closed'], true)) {
            throw new \InvalidArgumentException('Choisissez un statut valide.');
        }
        $this->store->query('UPDATE quote SET status = ? WHERE id = ?', [$status, $data['id']]);
    }

    private function answer(array $payload, int $status = 200): JsonResponse
    {
        return new JsonResponse($payload, $status, ['Cache-Control' => 'private, no-store']);
    }
}
