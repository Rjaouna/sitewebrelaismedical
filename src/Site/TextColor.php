<?php

declare(strict_types=1);

namespace App\Site;

final class TextColor
{
    public static function onPaleBackground(string $hex): string
    {
        if (!preg_match('/^#[0-9a-f]{6}$/iD', $hex)) {
            return '#186f7a';
        }
        $channels = array_map(hexdec(...), str_split(substr($hex, 1), 2));
        $background = self::luminance([215, 237, 245]);
        while (($background + .05) / (self::luminance($channels) + .05) < 4.5) {
            $channels = array_map(static fn (int $channel): int => (int) floor($channel * .9), $channels);
        }

        return sprintf('#%02x%02x%02x', ...$channels);
    }

    private static function luminance(array $channels): float
    {
        [$red, $green, $blue] = array_map(static function (int $channel): float {
            $srgb = $channel / 255;

            return $srgb <= .04045 ? $srgb / 12.92 : (($srgb + .055) / 1.055) ** 2.4;
        }, $channels);

        return .2126 * $red + .7152 * $green + .0722 * $blue;
    }
}
