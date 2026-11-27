<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\File\UploadedFile;

final class Media
{
    private const FORMATS = ['image/webp' => 'webp', 'image/png' => 'png', 'image/jpeg' => 'jpg', 'application/pdf' => 'pdf', 'video/mp4' => 'mp4'];

    public function __construct(private readonly Store $store, #[Autowire('%kernel.project_dir%/var/media')] private readonly string $folder)
    {
    }

    public function upload(?UploadedFile $file): array
    {
        if (!$file || !$file->isValid() || $file->getSize() > 35_000_000) {
            throw new InvalidArgumentException('Sélectionnez un fichier valide de 35 Mo maximum, dans la limite du serveur.');
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file->getPathname());
        $extension = self::FORMATS[$mime] ?? null;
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
        $file->move($this->folder, $name);
        $media = ['name' => mb_substr($file->getClientOriginalName(), 0, 180), 'path' => '/medias/'.$name, 'type' => $mime, 'created' => gmdate(DATE_ATOM)];
        $this->store->save('media', $name, $media);

        return $media;
    }

    public function info(string $name): ?array
    {
        $entry = $this->store->entries('media')[$name] ?? null;
        $filename = $this->folder.'/'.$name;

        return $entry && is_file($filename) ? $entry + ['file' => $filename] : null;
    }
}
