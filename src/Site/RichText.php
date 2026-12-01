<?php

declare(strict_types=1);

namespace App\Site;

use App\Commerce\Fields;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HtmlSanitizer\HtmlSanitizerInterface;
use Twig\Extension\AbstractExtension;
use Twig\TwigFilter;

final class RichText extends AbstractExtension
{
    public function __construct(
        #[Autowire(service: 'html_sanitizer.sanitizer.app.editorial_inline')] private readonly HtmlSanitizerInterface $inline,
        #[Autowire(service: 'html_sanitizer.sanitizer.app.editorial_block')] private readonly HtmlSanitizerInterface $block,
    ) {
    }

    public function getFilters(): array
    {
        return [
            new TwigFilter('editorial_inline', $this->renderInline(...), ['is_safe' => ['html']]),
            new TwigFilter('editorial_block', $this->sanitize(...), ['is_safe' => ['html']]),
        ];
    }

    public function renderInline(string $plain, ?string $html = null): string
    {
        return $html ? $this->sanitize($html, inline: true) : htmlspecialchars($plain, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public function sanitize(mixed $value, bool $inline = false): string
    {
        $html = ($inline ? $this->inline : $this->block)->sanitize(Fields::text($value, 200000));

        return self::text($html) === '' ? '' : $html;
    }

    public static function text(string $html): string
    {
        $html = preg_replace('~<br\s*/?>|</(?:p|li|h[1-6]|tr|div)>~i', "\n", $html);

        return trim(str_replace("\u{00a0}", ' ', html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    }
}
