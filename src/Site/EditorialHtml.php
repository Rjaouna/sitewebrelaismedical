<?php

declare(strict_types=1);

namespace App\Site;

final class EditorialHtml
{
    public function structure(string $html, int $firstLevel, string $imageLabel): string
    {
        if (!preg_match('~<(?:h[1-6]|img)\b~i', $html)) {
            return $html;
        }

        $document = new \DOMDocument('1.0', 'UTF-8');
        $document->loadHTML('<!doctype html><html><head><meta charset="utf-8"></head><body>'.$html.'</body></html>',
            LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        $body = $document->getElementsByTagName('body')->item(0);
        if (!$body) {
            return $html;
        }

        $xpath = new \DOMXPath($document);
        $previous = $firstLevel - 1;
        foreach ($xpath->query('.//h1 | .//h2 | .//h3 | .//h4 | .//h5 | .//h6', $body) as $heading) {
            $level = max($firstLevel, min((int) substr($heading->tagName, 1), $previous + 1));
            $previous = $level;
            if ($heading->tagName === 'h'.$level) {
                continue;
            }
            $replacement = $document->createElement('h'.$level);
            foreach ($heading->attributes as $attribute) {
                $replacement->setAttribute($attribute->name, $attribute->value);
            }
            while ($heading->firstChild) {
                $replacement->appendChild($heading->firstChild);
            }
            $heading->parentNode->replaceChild($replacement, $heading);
        }
        foreach ($body->getElementsByTagName('img') as $image) {
            if (!$image->hasAttribute('alt')) {
                $image->setAttribute('alt', $imageLabel);
            }
        }
        $output = '';
        foreach ($body->childNodes as $node) {
            $output .= $document->saveHTML($node);
        }

        return $output;
    }
}
