<?php

declare(strict_types=1);

namespace App\Controller;

use App\Commerce\Accounts;
use App\Commerce\Basket;
use App\Commerce\DuplicateIce;
use App\Commerce\Fields;
use App\Commerce\IceDirectory;
use App\Commerce\Media;
use App\Commerce\Presentation;
use App\Commerce\Quotes;
use App\Commerce\Sales;
use App\Commerce\Settings;
use App\Commerce\Store;
use App\Site\SiteContent;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class CommerceController extends AbstractController
{
    public function __construct(
        private readonly Accounts $accounts,
        private readonly Basket $basket,
        private readonly Presentation $presentation,
        private readonly Media $media,
        private readonly IceDirectory $iceDirectory,
        private readonly Store $store,
        private readonly Sales $sales,
        private readonly Quotes $quotes,
        private readonly Settings $settings,
        private readonly SiteContent $site,
    ) {
    }

    #[Route('/compte/inscription/', name: 'commerce_register', methods: ['GET', 'POST'])]
    public function register(Request $request): Response
    {
        if ($this->accounts->current($request)) {
            return $this->redirectToRoute('commerce_account');
        }
        if ($this->settings->values()['registration_open'] !== '1') {
            if ($request->isXmlHttpRequest()) {
                return $this->privateJson(['error' => 'Les inscriptions sont fermées pour le moment.'], 403);
            }

            return $this->redirectToRoute('commerce_account');
        }
        $error = null;
        $status = 200;
        if ($request->isMethod('POST')) {
            $data = $request->request->all();
            if (!$this->accounts->validCsrf($request, $this->submittedToken($data))) {
                $error = 'Votre session a expiré. Rechargez la page et réessayez.';
                $status = 403;
            } elseif (!$this->store->allowAttempt($this->guestIdentifier($request, 'registration'), 8, 900)) {
                $error = 'Trop de tentatives. Réessayez dans quelques minutes.';
                $status = 429;
            } else {
                try {
                    $ice = Fields::ice($data['ice'] ?? '');
                    if ($this->accounts->hasRegistrationForIce($ice)) {
                        throw new DuplicateIce();
                    }
                    $profile = $this->cachedProfile($request, $ice);
                    if ($profile === null) {
                        $error = 'Relancez la recherche par ICE pour confirmer votre établissement.';
                        $status = 409;
                    } else {
                        $this->accounts->registerClient($data, $profile);
                        $request->getSession()->remove('commerce_ice_profile');
                        $this->addFlash('registration', 'Votre demande de compte professionnel a été reçue. Vous pourrez vous connecter dès sa validation par Relais Médical.');

                        return $request->isXmlHttpRequest()
                            ? $this->privateJson(['redirect' => $this->generateUrl('commerce_account')], 201)
                            : $this->redirectToRoute('commerce_account', status: Response::HTTP_SEE_OTHER);
                    }
                } catch (DuplicateIce $exception) {
                    $request->getSession()->remove('commerce_ice_profile');
                    $error = $exception->getMessage();
                    $status = 409;
                } catch (\InvalidArgumentException $exception) {
                    $error = $exception->getMessage();
                    $status = 422;
                }
            }
            if ($request->isXmlHttpRequest()) {
                return $this->privateJson(['error' => $error], $status);
            }
        }

        return $this->render('commerce/register.html.twig', [
            ...$this->presentation->context($request, '/compte/inscription/'),
            'register_token' => $this->accounts->csrf($request),
            'error' => $error,
        ], new Response(status: $status, headers: ['Cache-Control' => 'private, no-store']));
    }

    #[Route('/compte/inscription/entreprise/', name: 'commerce_ice_lookup', methods: ['POST'])]
    public function companyLookup(Request $request): JsonResponse
    {
        if ($this->settings->values()['registration_open'] !== '1' || !$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->privateJson(['error' => 'Votre session a expiré. Rechargez la page.'], 403);
        }
        try {
            $data = $request->toArray();
            $ice = Fields::ice($data['ice'] ?? '');
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException) {
            return $this->privateJson(['error' => 'Saisissez un ICE de 15 chiffres.'], 422);
        }

        $profile = $this->cachedProfile($request, $ice);
        $details = ($data['action'] ?? '') === 'details';
        if ($details && $profile === null) {
            return $this->privateJson(['error' => 'Relancez la recherche pour afficher la fiche.'], 409);
        }
        if ($profile === null && !$this->store->allowAttempt($this->guestIdentifier($request, 'ice'), 10, 900)) {
            return $this->privateJson(['error' => 'Trop de recherches. Réessayez dans quelques minutes.'], 429);
        }
        if ($this->accounts->hasRegistrationForIce($ice)) {
            $request->getSession()->remove('commerce_ice_profile');

            return $this->privateJson(['error' => DuplicateIce::MESSAGE], 409);
        }
        if ($profile !== null) {
            return $this->privateJson($details ? ['company' => $profile] : ['found' => true]);
        }

        try {
            $profile = $this->iceDirectory->find($ice);
        } catch (\RuntimeException) {
            return $this->privateJson(['error' => 'Impossible de récupérer la fiche depuis Annuaire Sociétés. Réessayez dans quelques minutes.'], 503);
        }
        if ($profile === null) {
            return $this->privateJson(['error' => 'Cet ICE ne figure pas dans Annuaire Sociétés. Vérifiez les 15 chiffres saisis.'], 404);
        }
        $request->getSession()->set('commerce_ice_profile', ['ice' => $ice, 'profile' => $profile, 'expires' => time() + 1800]);

        return $this->privateJson(['found' => true]);
    }

    private function cachedProfile(Request $request, string $ice): ?array
    {
        $entry = $request->getSession()->get('commerce_ice_profile', []);

        return ($entry['ice'] ?? null) === $ice && ($entry['expires'] ?? 0) > time() ? $entry['profile'] : null;
    }

    #[Route('/compte/', name: 'commerce_account', methods: ['GET', 'POST'])]
    public function account(Request $request): Response
    {
        $return = $request->isMethod('POST') ? $request->request->getString('return') : $request->query->getString('retour');
        $return = preg_match('~^/(?!/)[a-z0-9/_-]*(?:\?[a-z0-9_=&%+.-]*)?$~iD', $return) ? $return : '/compte/';
        $error = null;
        if ($request->isMethod('POST')) {
            $valid = $this->accounts->validCsrf($request, $request->request->getString('token'));
            if ($valid && $this->accounts->signIn($request, $request->request->getString('email'), $request->request->getString('password'))) {
                return $this->redirect($return, Response::HTTP_SEE_OTHER);
            }
            $error = 'Connexion impossible. Vérifiez vos identifiants ou réessayez dans quelques minutes.';
        }
        $account = $this->accounts->current($request);
        $quotes = $account ? $this->quotes->list($account['id']) : [];
        foreach ($quotes as &$quote) {
            foreach ($quote['offer']['lines'] ?? [] as $line) {
                $image = $this->site->product($line['path'] ?? '')['image'] ?? null;
                if ($image) {
                    $quote['image'] = $image;
                    break;
                }
            }
        }
        unset($quote);

        return $this->render('commerce/account.html.twig', [
            ...$this->presentation->context($request, '/compte/'),
            'login_token' => $this->accounts->csrf($request),
            'return' => $return,
            'error' => $error,
            'quotes' => $quotes,
            'profile' => $account ? $this->accounts->profile($account['id']) : null,
            'orders' => $account ? $this->sales->list($account['id']) : [],
            'client_discount' => Accounts::clientDiscount($account),
            'opened_order' => filter_var($this->requestQuery($request, 'commande'), FILTER_VALIDATE_INT),
            'opened_quote' => filter_var($this->requestQuery($request, 'devis'), FILTER_VALIDATE_INT),
        ], new Response(status: $error ? 401 : 200, headers: ['Cache-Control' => 'private, no-store']));
    }

    #[Route('/api/compte/coordonnees/', name: 'commerce_profile_api', methods: ['POST'])]
    public function updateProfile(Request $request): JsonResponse
    {
        $account = $this->accounts->current($request);
        if (($account['role'] ?? null) !== 'client' || !$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->privateJson(['error' => 'Connectez-vous à votre compte professionnel.'], 403);
        }
        try {
            $profile = $this->accounts->saveProfile($account['id'], $request->toArray());

            return $this->privateJson(['profile' => $profile]);
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException $error) {
            return $this->privateJson(['error' => $error->getMessage()], 422);
        }
    }

    #[Route('/api/compte/devis/{id}/commande/', name: 'commerce_accept_quote', requirements: ['id' => '[1-9]\\d*'], methods: ['POST'])]
    public function acceptQuote(Request $request, int $id): JsonResponse
    {
        $account = $this->accounts->current($request);
        if (($account['role'] ?? null) !== 'client' || !$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->privateJson(['error' => 'Connectez-vous à votre compte professionnel.'], 403);
        }
        try {
            $version = $request->toArray()['offer_version'] ?? null;
            if (!is_int($version) || $version < 1) {
                throw new \InvalidArgumentException('Actualisez le devis avant de le confirmer.');
            }
            $order = $this->sales->acceptQuote($account, $id, $version);

            return $this->privateJson(['order' => $order, 'url' => $this->accountLink('commande', $order)], 201);
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException $error) {
            return $this->privateJson(['error' => $error->getMessage()], 422);
        }
    }

    #[Route('/compte/deconnexion/', name: 'commerce_logout', methods: ['POST'])]
    public function logout(Request $request): Response
    {
        if (!$this->accounts->validCsrf($request, $request->request->getString('token'))) {
            throw new \Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException();
        }
        $request->getSession()->invalidate();

        return $this->redirectToRoute('commerce_account', status: Response::HTTP_SEE_OTHER);
    }

    #[Route('/panier/', name: 'commerce_basket', methods: ['GET'])]
    public function basket(Request $request): Response
    {
        $account = $this->accounts->current($request);
        if (!$account) {
            return $this->redirectToRoute('commerce_account', ['retour' => '/panier/']);
        }
        $basket = $this->basket->summary($request, $account);
        foreach ($basket['lines'] as &$line) {
            $line['image'] = $this->site->product($line['path'])['image'] ?? null;
        }
        unset($line);

        return $this->render('commerce/basket.html.twig', [
            ...$this->presentation->context($request, '/panier/'),
            'basket' => $basket,
        ], new Response(headers: ['Cache-Control' => 'private, no-store']));
    }

    #[Route('/api/panier/', name: 'commerce_basket_api', methods: ['POST'])]
    public function updateBasket(Request $request): JsonResponse
    {
        $account = $this->accounts->current($request);
        if (!$account || !$this->accounts->validCsrf($request, $request->headers->get('X-CSRF-Token'))) {
            return $this->privateJson(['error' => 'Connectez-vous à nouveau pour poursuivre.'], 403);
        }
        try {
            $data = $request->toArray();
            if (($data['action'] ?? '') === 'quote') {
                $quote = $this->quotes->submit($request, $account, Fields::text($data['message'] ?? '', 3000));

                return $this->privateJson(['quote' => $quote, 'url' => $this->accountLink('devis', $quote)] + $this->basket->summary($request, $account));
            }
            if (($data['action'] ?? '') === 'order') {
                $revision = isset($data['order_revision']) ? Fields::text($data['order_revision'], 64) : null;
                $order = $this->sales->place($request, $account, $revision);

                return $this->privateJson(['order' => $order, 'url' => $this->accountLink('commande', $order)] + $this->basket->summary($request, $account), 201);
            }
            $action = $data['action'] ?? '';
            $quantity = $data['quantity'] ?? null;
            if (!in_array($action, ['add', 'set'], true) || !is_int($quantity)) {
                throw new \InvalidArgumentException('Quantité ou action invalide.');
            }
            $this->basket->update($request, Fields::text($data['path'] ?? ''), $quantity, $action === 'add');
            return $this->privateJson($this->basket->summary($request, $account));
        } catch (\InvalidArgumentException|\Symfony\Component\HttpFoundation\Exception\JsonException $error) {
            return $this->privateJson(['error' => $error->getMessage()], 422);
        }
    }

    #[Route('/medias/{name}', name: 'commerce_media', requirements: ['name' => '[a-f0-9]{32}\.(webp|png|jpg|pdf|mp4)'], methods: ['GET'])]
    public function media(string $name): BinaryFileResponse
    {
        $entry = $this->media->info($name) ?? throw $this->createNotFoundException();

        return new BinaryFileResponse($entry['file'], headers: ['Content-Type' => $entry['type'], 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "sandbox; default-src 'none'", 'Cache-Control' => 'public, max-age=31536000, immutable']);
    }

    private function privateJson(array $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, ['Cache-Control' => 'private, no-store']);
    }

    private function submittedToken(array $data): ?string
    {
        return is_string($data['token'] ?? null) ? $data['token'] : null;
    }

    private function accountLink(string $type, int $id): string
    {
        return $this->generateUrl('commerce_account', [$type => $id]).'#'.$type.'-'.$id;
    }

    private function requestQuery(Request $request, string $key): string
    {
        $value = $request->query->all()[$key] ?? '';

        return is_string($value) ? $value : '';
    }

    private function guestIdentifier(Request $request, string $action): string
    {
        return hash('sha256', 'guest|'.$action.'|'.$request->getClientIp());
    }
}
