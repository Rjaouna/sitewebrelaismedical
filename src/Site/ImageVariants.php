<?php

declare(strict_types=1);

namespace App\Site;

use Symfony\Component\AssetMapper\AssetMapperInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Twig\Extension\AbstractExtension;
use Twig\TwigFunction;

final class ImageVariants extends AbstractExtension
{
    public const WIDTHS = [192, 384, 768, 1152];

    public function __construct(
        private readonly AssetMapperInterface $mapper,
        #[Autowire('%kernel.project_dir%/assets')] private readonly string $directory,
    ) {
    }

    public static function derivative(string $source, int $width): string
    {
        return 'images/variants/'.substr($source, strlen('images/')).'.'.$width.'.webp';
    }

    public function getFunctions(): array
    {
        return [
            new TwigFunction('image_srcset', $this->srcset(...)),
            new TwigFunction('image_preview', $this->preview(...)),
        ];
    }

    public function srcset(string $source): string
    {
        if (!preg_match('~^images/[a-z0-9/_-]+\.(webp|png|jpe?g)$~iD', $source)) {
            return '';
        }
        $size = @getimagesize($this->directory.'/'.$source);
        $variants = [];
        foreach (self::WIDTHS as $width) {
            if ($size && $width < $size[0] && $url = $this->mapper->getPublicPath(self::derivative($source, $width))) {
                $variants[] = $url.' '.$width.'w';
            }
        }
        if ($variants) {
            $variants[] = $this->mapper->getPublicPath($source).' '.$size[0].'w';
        }

        return implode(', ', $variants);
    }

    public function preview(string $source): ?string
    {
        if (!preg_match('~^images/[a-z0-9/_-]+\.(webp|png|jpe?g)$~iD', $source)) {
            return null;
        }

        return $this->mapper->getPublicPath(self::derivative($source, 192));
    }
}
