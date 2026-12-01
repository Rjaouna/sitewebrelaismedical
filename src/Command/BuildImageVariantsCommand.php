<?php

declare(strict_types=1);

namespace App\Command;

use App\Site\ImageVariants;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

#[AsCommand(name: 'relais:images:build', description: 'Prépare les tailles WebP des images publiques du catalogue et de la vitrine.')]
final class BuildImageVariantsCommand extends Command
{
    public function __construct(#[Autowire('%kernel.project_dir%/assets')] private readonly string $directory)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $pattern = $this->directory.'/images/{wordpress/*,catalog/*,bed-assembled,logo-relais-medical,room,homepage-video-poster}.{webp,png,jpg,jpeg}';
        $created = 0;
        foreach (glob($pattern, GLOB_BRACE) ?: [] as $file) {
            $size = getimagesize($file);
            if (!$size) {
                continue;
            }
            $image = null;
            $logical = substr($file, strlen($this->directory) + 1);
            foreach (ImageVariants::WIDTHS as $width) {
                if ($width >= $size[0]) {
                    continue;
                }
                $target = $this->directory.'/'.ImageVariants::derivative($logical, $width);
                if (is_file($target) && filemtime($target) >= filemtime($file)) {
                    continue;
                }
                $folder = dirname($target);
                if (!is_dir($folder) && !mkdir($folder, 0775, true) && !is_dir($folder)) {
                    throw new \RuntimeException('Création du répertoire des images impossible.');
                }
                $image ??= imagecreatefromstring(file_get_contents($file));
                $height = (int) round($size[1] * $width / $size[0]);
                $scaled = $image ? imagescale($image, $width, max(1, $height), IMG_BICUBIC) : false;
                $temporary = $target.'.'.bin2hex(random_bytes(4));
                if (!$scaled || !imagesavealpha($scaled, true) || !imagewebp($scaled, $temporary, 83) || !rename($temporary, $target)) {
                    throw new \RuntimeException('Optimisation impossible pour '.$logical);
                }
                ++$created;
            }
        }
        $output->writeln(sprintf('%d variante(s) WebP générée(s).', $created));

        return Command::SUCCESS;
    }
}
