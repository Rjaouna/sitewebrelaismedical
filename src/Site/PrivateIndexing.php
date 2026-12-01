<?php

declare(strict_types=1);

namespace App\Site;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\ResponseEvent;

#[AsEventListener]
final class PrivateIndexing
{
    public function __invoke(ResponseEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }
        $response = $event->getResponse();
        if ($response->getStatusCode() >= 400 || preg_match('~^/(?:admin|compte|panier|api)(?:/|$)~', $event->getRequest()->getPathInfo())) {
            $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        }
    }
}
