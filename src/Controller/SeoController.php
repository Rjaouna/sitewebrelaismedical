<?php

declare(strict_types=1);

namespace App\Controller;

use App\Site\Seo;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class SeoController
{
    public function __construct(
        private readonly Seo $seo,
        #[Autowire('%kernel.environment%')] private readonly string $environment,
    ) {
    }

    #[Route('/robots.txt', name: 'site_robots', methods: ['GET'])]
    public function robots(Request $request): Response
    {
        $sitemap = $this->seo->absolute($request, '/sitemap.xml');
        $directives = "User-agent: *\nDisallow: /admin/api/\nDisallow: /admin/images-clients/\nDisallow: /api/\nSitemap: ".$sitemap."\n";
        if ($this->environment !== 'prod') {
            $directives = "User-agent: *\nDisallow: /\n";
        }

        return new Response($directives, headers: ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    #[Route('/sitemap.xml', name: 'site_sitemap', methods: ['GET'])]
    public function sitemap(Request $request): Response
    {
        $xml = new \XMLWriter();
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElementNS(null, 'urlset', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        foreach ($this->seo->sitemapPaths() as $path) {
            $xml->startElement('url');
            $xml->writeElement('loc', $this->seo->absolute($request, $path));
            $xml->endElement();
        }
        $xml->endElement();
        $xml->endDocument();

        return new Response($xml->outputMemory(), headers: ['Content-Type' => 'application/xml; charset=UTF-8']);
    }
}
