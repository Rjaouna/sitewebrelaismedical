<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;

final class Fields
{
    public static function text(mixed $value, int $max = 250): string
    {
        if (!is_string($value) || mb_strlen($value) > $max) {
            throw new InvalidArgumentException('Une valeur est trop longue ou invalide.');
        }

        return trim($value);
    }

    public static function amount(mixed $value, int $max, string $label): int
    {
        $value = is_int($value) || is_float($value) || is_string($value) ? str_replace(',', '.', trim((string) $value)) : '';
        if (!preg_match('/^\d{1,9}(?:\.\d{1,2})?$/D', $value) || (float) $value > $max) {
            throw new InvalidArgumentException($label.' invalide. Saisissez un montant positif avec deux décimales au maximum.');
        }
        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');

        return (int) $whole * 100 + (int) str_pad($fraction, 2, '0');
    }

    public static function ice(mixed $value): string
    {
        $value = preg_replace('/[\s\p{Zs}]+/u', '', self::text($value, 30));
        if (!is_string($value) || !preg_match('/^[0-9]{15}$/D', $value)) {
            throw new InvalidArgumentException('Saisissez un ICE de 15 chiffres.');
        }

        return $value;
    }

    public static function slug(string $value): string
    {
        $latin = iconv('UTF-8', 'ASCII//TRANSLIT', $value) ?: $value;
        $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($latin)), '-');
        if ($slug === '' || strlen($slug) > 160) {
            throw new InvalidArgumentException('Identifiant d’URL invalide.');
        }

        return $slug;
    }

    public static function media(mixed $value): string
    {
        $path = self::text($value, 240);
        if ($path !== '' && !preg_match('~^(?:images/[a-z0-9/_-]+\.(?:webp|png|jpe?g)|videos/[a-z0-9/_-]+\.mp4|/medias/[0-9a-f]{32}\.(?:webp|png|jpg|pdf|mp4))$~iD', $path)) {
            throw new InvalidArgumentException('Ajoutez le fichier dans la médiathèque ou choisissez un média existant.');
        }

        return $path;
    }

    public static function plainHtml(string $text): string
    {
        if ($text === '') {
            return '';
        }

        return '<p>'.nl2br(htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'), false).'</p>';
    }
}
