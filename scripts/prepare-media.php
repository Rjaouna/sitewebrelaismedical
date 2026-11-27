<?php

declare(strict_types=1);

// Receives only the public image files selected by the WordPress importer.
$jobs = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);

foreach ($jobs as $job) {
    $source = imagecreatefromstring(file_get_contents($job['source']));
    if (!$source instanceof GdImage) {
        throw new RuntimeException(sprintf('Cannot decode public image %s.', $job['id']));
    }

    $width = min(imagesx($source), $job['max_width']);
    $height = max(1, (int) round(imagesy($source) * $width / imagesx($source)));
    $output = imagecreatetruecolor($width, $height);
    imagealphablending($output, false);
    imagesavealpha($output, true);
    imagefill($output, 0, 0, 0x7f000000);
    imagecopyresampled($output, $source, 0, 0, 0, 0, $width, $height, imagesx($source), imagesy($source));
    if (!imagewebp($output, $job['destination'], 86)) {
        throw new RuntimeException(sprintf('Cannot write public image %s.', $job['id']));
    }
    unset($source, $output);
}
