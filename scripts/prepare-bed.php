<?php

declare(strict_types=1);

// Coordinates in the supplied 1448 × 1086 exploded view.
$origins = [
    'barre-droite' => [1008, 1023],
    'barre-gauche' => [127, 1023],
    'barriere-droite' => [740, 230],
    'barriere-gauche' => [289, 234],
    'boitier-electrique' => [72, 641],
    'cache-central' => [551, 993],
    'cache-droit' => [914, 985],
    'cache-gauche' => [458, 985],
    'chassis' => [209, 750],
    'levage-droit-verin' => [771, 600],
    'levage-gauche-verin' => [333, 601],
    'matelas-dossier-assise' => [264, 21],
    'matelas-jambes-pieds' => [741, 91],
    'pied-lit' => [1174, 312],
    'potence' => [1165, 25],
    'roue-droite-exterieure' => [1293, 887],
    'roue-droite-interieure' => [1026, 904],
    'roue-gauche-exterieure' => [96, 889],
    'roue-gauche-interieure' => [326, 905],
    'sommier-articule' => [294, 385],
    'support-perfusion' => [82, 77],
    'telecommande' => [1231, 594],
    'tete-lit' => [34, 295],
];

// Each entry gives its scroll interval and either a position, scale and angle,
// or corresponding landmarks in the two views. List far-side parts first.
$poses = [
    'roue-gauche-interieure' => [[.155, .33], [307, 785, .93, 5]],
    'roue-droite-interieure' => [[.17, .35], [1145, 815, 1.09, 2]],
    'roue-gauche-exterieure' => [[.15, .32], [128, 840, 1.08, 3]],
    'roue-droite-exterieure' => [[.175, .35], [1037, 896, 1.13, 3]],
    'potence' => [[.777, .948], [[1176, 35, 1068, 94], [1350, 282, 1299, 410], [1227, 206, 1129, 305]]],
    'barriere-arriere-gauche' => [[.506, .665], [[302, 263, 492, 376], [608, 246, 740, 372], [700, 357, 815, 483]], 'barriere-gauche'],
    'barriere-arriere-droite' => [[.518, .68], [[758, 271, 824, 386], [1127, 247, 1177, 377], [1071, 374, 1136, 489]], 'barriere-droite'],
    'chassis-dessus' => [[.155, .35], [[229, 858, 140, 803], [1218, 858, 1076, 861], [1148, 774, 1215, 794], [299, 774, 217, 763]], 'chassis'],
    'chassis-face' => [[.155, .35], [[229, 858, 140, 803], [1218, 858, 1076, 861], [1218, 900, 1078, 906]], 'chassis'],
    'cache-droit' => [[.382, .53], [1181, 778, .79, 2]],
    'cache-central' => [[.427, .571], [609, 791, .56, 5]],
    'levage-gauche-verin' => [[.34, .53], [[352, 737, 286, 811], [539, 623, 468, 648], [636, 665, 593, 734]]],
    'levage-droit-verin' => [[.35, .54], [[792, 668, 750, 744], [861, 622, 825, 689], [1068, 737, 1004, 826]]],
    'boitier-electrique' => [[.68, .83], [181, 686, .94, 3]],
    'sommier-dessus' => [[.366, .553], [[301, 551, 120, 550], [1133, 551, 1255, 604], [392, 390, 241, 319]], 'sommier-articule'],
    'sommier-face' => [[.366, .553], [[301, 551, 111, 580], [1133, 551, 1285, 650], [1133, 581, 1285, 681]], 'sommier-articule'],
    'barre-gauche' => [[.41, .55], [115, 599, .98, 5]],
    'barre-droite' => [[.435, .58], [773, 655, 1.11, 4]],
    'tete-lit' => [[.56, .73], [56, 253, 1.12, 0]],
    'matelas-dossier' => [[.55, .717], [[270, 85, 191, 354], [361, 26, 352, 290], [519, 132, 550, 432]], 'matelas-dossier-assise'],
    'matelas-assise' => [[.566, .735], [[535, 130, 538, 436], [731, 130, 768, 447], [735, 215, 675, 555]], 'matelas-dossier-assise'],
    'matelas-jambes' => [[.583, .743], [[748, 146, 680, 492], [872, 94, 912, 416], [963, 175, 1011, 510]], 'matelas-jambes-pieds'],
    'matelas-pieds' => [[.60, .756], [[930, 112, 1001, 467], [1092, 110, 1189, 471], [1143, 205, 1150, 584], [974, 206, 918, 573]], 'matelas-jambes-pieds'],
    'barriere-gauche' => [[.649, .812], [[302, 263, 172, 479], [608, 246, 525, 472], [700, 357, 634, 608]]],
    'barriere-droite' => [[.675, .834], [[758, 271, 717, 574], [1127, 247, 1115, 554], [1071, 374, 1073, 707]]],
    'support-perfusion' => [[.758, .914], [[141, 88, 183, 49], [190, 87, 246, 52], [141, 302, 183, 429]]],
    'pied-lit' => [[.704, .88], [[1182, 337, 1379, 381], [1393, 378, 1168, 407], [1398, 615, 1162, 710], [1185, 548, 1388, 630]]],
    'cache-gauche' => [[.719, .857], [55, 579, .86, 0]],
    'telecommande' => [[.858, .98], [1043, 551, 1.07, -5]],
];

// Fixed boundaries inside the source files let articulated surfaces move independently.
// The browser reads the same WebP for each region and keeps its original pixels.
$dossierJoint = [[542, 110], [522, 135], [517, 147], [505, 163], [497, 175], [490, 186], [484, 226]];
$jambesJoint = [[910, 91], [922, 108], [921, 121], [929, 135], [940, 149], [951, 163], [958, 176], [960, 192], [966, 207], [970, 226]];
$clips = [
    'chassis-dessus' => [[209, 750], [1240, 750], [1240, 860], [209, 860]],
    'chassis-face' => [[209, 858], [1240, 858], [1240, 913], [209, 913]],
    'sommier-dessus' => [[294, 385], [1162, 385], [1162, 552], [294, 552]],
    'sommier-face' => [[294, 550], [1162, 550], [1162, 597], [294, 597]],
    'matelas-dossier' => [[264, 21], [542, 21], ...$dossierJoint, [264, 226]],
    'matelas-assise' => [[542, 21], [742, 21], [742, 226], ...array_reverse($dossierJoint)],
    'matelas-jambes' => [[741, 91], ...$jambesJoint, [741, 226]],
    'matelas-pieds' => [[1150, 91], [1150, 226], ...array_reverse($jambesJoint)],
];


function projection(string $name, array $rect, array $landmarks): array
{
    [$left, $top, $width, $height] = $rect;
    if (!is_array($landmarks[0])) {
        [$x, $y, $scale, $angle] = $landmarks;
        $a = $scale * cos(deg2rad($angle));
        $b = $scale * sin(deg2rad($angle));
        return [$a, -$b, $x - $left, $b, $a, $y - $top, 0, 0];
    }

    $perspective = count($landmarks) === 4;
    $rows = [];
    foreach ($landmarks as [$sourceX, $sourceY, $targetX, $targetY]) {
        $x = $sourceX - $left;
        $y = $sourceY - $top;
        $u = $targetX - $left;
        $v = $targetY - $top;
        $rows[] = $perspective ? [$x, $y, 1, 0, 0, 0, -$u * $x, -$u * $y, $u] : [$x, $y, 1, 0, 0, 0, $u];
        $rows[] = $perspective ? [0, 0, 0, $x, $y, 1, -$v * $x, -$v * $y, $v] : [0, 0, 0, $x, $y, 1, $v];
    }

    $size = count($rows);
    for ($column = 0; $column < $size; ++$column) {
        $pivot = $column;
        for ($row = $column + 1; $row < $size; ++$row) {
            if (abs($rows[$row][$column]) > abs($rows[$pivot][$column])) {
                $pivot = $row;
            }
        }
        [$rows[$column], $rows[$pivot]] = [$rows[$pivot], $rows[$column]];
        $coefficient = $rows[$column][$column];
        if (abs($coefficient) < 1e-9) {
            throw new RuntimeException("Degenerate landmarks for $name.");
        }
        $rows[$column] = array_map(static fn ($value): float => $value / $coefficient, $rows[$column]);
        for ($row = 0; $row < $size; ++$row) {
            if ($row === $column) {
                continue;
            }
            $factor = $rows[$row][$column];
            for ($index = $column; $index <= $size; ++$index) {
                $rows[$row][$index] -= $factor * $rows[$column][$index];
            }
        }
    }

    $coefficients = array_pad(array_column($rows, $size), 8, 0);
    [$a, $b, $c, $d, $e, $f, $g, $h] = $coefficients;
    if (min(1, 1 + $g * $width, 1 + $h * $height, 1 + $g * $width + $h * $height) < .2) {
        throw new RuntimeException("The $name projection crosses the image plane.");
    }

    return array_map(static fn ($value): float => round($value, 10), $coefficients);
}

$rectangles = [];
foreach ($origins as $name => [$left, $top]) {
    $path = "assets/images/bed-pieces/$name.webp";
    $size = getimagesize($path);
    if (!$size || $size['mime'] !== 'image/webp') {
        throw new RuntimeException("Cannot read the cutout: $path");
    }

    [$width, $height] = $size;
    $rectangles[$name] = [$left, $top, $width, $height];
}

$manifest = [];
foreach ($poses as $name => [$motion, $landmarks]) {
    $asset = $poses[$name][2] ?? $name;
    $rect = $rectangles[$asset];
    [$left, $top, $width, $height] = $rect;
    $manifest[$name] = [
        'asset' => $asset,
        'x' => $left,
        'y' => $top,
        'width' => $width,
        'height' => $height,
        'layer' => count($manifest) + 1,
        'motion' => $motion,
        'projection' => projection($name, $rect, $landmarks),
    ];
    if (isset($clips[$name])) {
        $manifest[$name]['clip'] = array_map(
            static fn (array $point): array => [$point[0] - $left, $point[1] - $top],
            $clips[$name],
        );
    }
}
file_put_contents('config/bed-pieces.json', json_encode($manifest, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR).PHP_EOL);
