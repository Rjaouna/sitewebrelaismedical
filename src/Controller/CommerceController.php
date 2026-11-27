<?php

declare(strict_types=1);

namespace App\Controller;

use App\Commerce\Accounts;
use App\Commerce\Basket;
use App\Commerce\Fields;
use App\Commerce\Media;
use App\Commerce\Presentation;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class CommerceController extends AbstractController
{
    public function __construct(private readonly Accounts $accounts, private readonly Basket $basket, private readonly Presentation $presentation, private readonly Media $media)
    {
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

        return $this->render('commerce/account.html.twig', [
            ...$this->presentation->context($request, '/compte/'),
            'login_token' => $this->accounts->csrf($request),
            'return' => $return,
            'error' => $error,
            'quotes' => $account ? $this->basket->quotes($account['id']) : [],
        ], new Response(status: $error ? 401 : 200, headers: ['Cache-Control' => 'private, no-store']));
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

        return $this->render('commerce/basket.html.twig', [
            ...$this->presentation->context($request, '/panier/'),
            'basket' => $this->basket->summary($request, $account),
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
                return $this->privateJson(['quote' => $this->basket->quote($request, $account, Fields::text($data['message'] ?? '', 3000))]);
            }
            $action = $data['action'] ?? '';
            $quantity = $data['quantity'] ?? null;
            if (!in_array($action, ['add', 'set'], true) || !is_int($quantity)) {
                throw new \InvalidArgumentException('Quantité ou action invalide.');
            }
            $this->basket->update($request, Fields::text($data['path'] ?? ''), $quantity, $action === 'add');
            $summary = $this->basket->summary($request, $account);

            return $this->privateJson($summary + ['count' => array_sum(array_column($summary['lines'], 'quantity'))]);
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
}
