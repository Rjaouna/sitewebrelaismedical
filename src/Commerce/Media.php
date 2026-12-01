<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\Asset\Packages;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\File\UploadedFile;

final class Media
{
    private const FORMATS = ['image/webp' => 'webp', 'image/png' => 'png', 'image/jpeg' => 'jpg', 'application/pdf' => 'pdf', 'video/mp4' => 'mp4'];

    public function __construct(
        private readonly Store $store,
        private readonly Packages $assets,
        #[Autowire('%kernel.project_dir%/var/media')] private readonly string $folder,
        #[Autowire('%kernel.project_dir%/assets')] private readonly string $staticFolder,
    ) {
    }

    public function upload(?UploadedFile $file, string $kind = ''): array
    {
        if (!$file || !$file->isValid() || $file->getSize() > 35_000_000) {
            throw new InvalidArgumentException('Sélectionnez un fichier valide de 35 Mo maximum, dans la limite du serveur.');
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file->getPathname());
        $extension = self::FORMATS[$mime] ?? null;
        if ($kind === 'image' && !str_starts_with($mime ?: '', 'image/')) {
            throw new InvalidArgumentException('Choisissez une image JPEG, PNG ou WebP.');
        }
        if ($kind === 'video' && $mime !== 'video/mp4') {
            throw new InvalidArgumentException('Choisissez une vidéo MP4.');
        }
        if ($extension === null) {
            throw new InvalidArgumentException('Les formats acceptés sont WebP, PNG, JPEG, PDF et MP4.');
        }
        if (str_starts_with($mime, 'image/')) {
            $size = getimagesize($file->getPathname());
            if (!$size || $size[0] * $size[1] > 30_000_000) {
                throw new InvalidArgumentException('Choisissez une image de moins de 30 mégapixels.');
            }
        }
        $name = bin2hex(random_bytes(16)).'.'.$extension;
        $bytes = $file->getSize();
        $file->move($this->directory(), $name);
        $media = ['name' => mb_substr($file->getClientOriginalName(), 0, 180), 'path' => '/medias/'.$name, 'type' => $mime, 'bytes' => $bytes, 'created' => gmdate(DATE_ATOM)];
        $this->store->save('media', $name, $media);

        return $media;
    }

    public function info(string $name): ?array
    {
        $entry = $this->store->entry('media', $name);
        $filename = $this->directory().'/'.$name;

        return $entry && is_file($filename) ? $entry + ['file' => $filename] : null;
    }

    public function describe(string $path, string $label = ''): ?array
    {
        $path = Fields::media($path);
        if ($path === '') {
            return null;
        }
        if (str_starts_with($path, '/medias/')) {
            $entry = $this->info(basename($path));
            if (!$entry) {
                return null;
            }
            $size = $entry['bytes'] ?? filesize($entry['file']);
            $type = $entry['type'];
            $name = $entry['name'];
            $url = $path;
        } else {
            $file = $this->staticFolder.'/'.$path;
            if (!is_file($file)) {
                return null;
            }
            $size = filesize($file);
            $type = array_search(strtolower(pathinfo($path, PATHINFO_EXTENSION)), self::FORMATS, true) ?: 'image/jpeg';
            $name = basename($path);
            $url = $this->assets->getUrl($path);
        }

        return ['path' => $path, 'url' => $url, 'name' => $name, 'label' => $label, 'type' => $type, 'bytes' => $size === false ? null : $size];
    }

    public function edit(array $data, string $action): string
    {
        $path = Fields::text($data['path'] ?? '');
        if (!preg_match('~^/medias/([a-f0-9]{32}\.(?:webp|png|jpg|pdf|mp4))$~D', $path, $match)) {
            throw new InvalidArgumentException('Média introuvable.');
        }
        $entry = $this->store->entry('media', $match[1]) ?? throw new InvalidArgumentException('Média introuvable.');
        if ($action === 'delete') {
            if ($this->store->query(<<<'SQL'
                SELECT 1 FROM content, json_tree(content.value) AS ref
                WHERE collection <> 'media' AND ref.type = 'text' AND instr(ref.atom, ?) > 0 LIMIT 1
                SQL, [$path])->fetchColumn()) {
                throw new InvalidArgumentException('Retirez les références à ce média avant de le supprimer.');
            }
            $this->store->save('media', $match[1], null);
        } else {
            $entry['name'] = Fields::text($data['name'] ?? '', 180);
            if ($entry['name'] === '') {
                throw new InvalidArgumentException('Renseignez un nom de fichier.');
            }
            $this->store->save('media', $match[1], $entry);
        }

        return $path;
    }

    public function uploadClientImage(?UploadedFile $file): string
    {
        if (!$file || !$file->isValid() || $file->getSize() > 5_000_000) {
            throw new InvalidArgumentException('Choisissez une image de 5 Mo maximum.');
        }
        $size = @getimagesize($file->getPathname());
        if (!$size || !in_array($size['mime'], ['image/webp', 'image/png', 'image/jpeg'], true) || $size[0] * $size[1] > 12_000_000) {
            throw new InvalidArgumentException('Choisissez une image JPEG, PNG ou WebP de 12 mégapixels maximum.');
        }
        $source = @imagecreatefromstring(file_get_contents($file->getPathname()));
        if (!$source) {
            throw new InvalidArgumentException('Cette image est illisible.');
        }
        $scale = min(1, 1000 / max($size[0], $size[1]));
        $image = imagescale($source, max(1, (int) round($size[0] * $scale)), max(1, (int) round($size[1] * $scale)));
        $name = bin2hex(random_bytes(16)).'.webp';
        $folder = $this->directory().'/clients';
        if (!is_dir($folder) && !@mkdir($folder, 0700, true) && !is_dir($folder)) {
            throw new \RuntimeException('Le dossier des images clients est indisponible.');
        }
        if (!$image || !imagewebp($image, $folder.'/'.$name, 85) || !is_file($folder.'/'.$name)) {
            throw new \RuntimeException('Impossible d’optimiser cette image.');
        }
        $this->store->save('client_image', $name, ['created_at' => time()]);

        return $name;
    }

    public function clientImage(string $name): ?string
    {
        $filename = $this->directory().'/clients/'.$name;

        return $this->store->query('SELECT 1 FROM account WHERE image = ? LIMIT 1', [$name])->fetchColumn() && is_file($filename) ? $filename : null;
    }

    private function directory(): string
    {
        return getenv('RELAIS_MEDIA_DIR') ?: $this->folder;
    }
}
