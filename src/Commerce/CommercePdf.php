<?php

declare(strict_types=1);

namespace App\Commerce;

use DateTimeImmutable;
use DateTimeZone;

/** Génère un PDF léger, sans dépendance externe, pour les documents commerciaux. */
final class CommercePdf
{
    private const PAGE_WIDTH = 595;
    private const PAGE_HEIGHT = 842;
    private const MARGIN = 42;
    private const BOTTOM = 52;

    /** @return non-empty-string */
    public function document(string $type, array $record): string
    {
        $isOrder = $type === 'orders';
        $title = $isOrder ? 'BON DE COMMANDE' : 'DEVIS';
        $number = (int) $record['id'];
        $createdAt = $isOrder ? (int) $record['created_at'] : (int) strtotime((string) $record['created']);
        $currency = (string) ($record['currency'] ?? 'MAD');
        $lines = $record['offer']['lines'] ?? $record['lines'] ?? [];
        $priced = $isOrder || isset($record['offer']);
        $totals = $isOrder ? $record : ($record['offer'] ?? null);

        $pages = [[]];
        $cursor = self::PAGE_HEIGHT - self::MARGIN;
        $page = 0;
        $add = function (string $text, float $size = 9, string $colour = '0.059 0.09 0.16', int $gap = 15) use (&$pages, &$cursor, &$page): void {
            foreach ($this->wrap($text, $size) as $line) {
                if ($cursor < self::BOTTOM + $gap) {
                    ++$page;
                    $pages[$page] = [];
                    $cursor = self::PAGE_HEIGHT - self::MARGIN;
                }
                $pages[$page][] = [$line, $size, $colour, $cursor];
                $cursor -= $gap;
            }
        };

        $add('RELAIS MÉDICAL', 17, '0.059 0.463 0.431', 24);
        $add('Expertise pour les professionnels de la santé', 8, '0.39 0.45 0.55', 26);
        $add($title.' N°'.$number, 15, '0.059 0.09 0.16', 23);
        $add('Statut : '.($record['status_label'] ?? '—'), 9, '0.059 0.463 0.431', 18);
        $add('Émis le '.$this->date($createdAt), 9, '0.39 0.45 0.55', 22);
        $add('CLIENT', 8, '0.39 0.45 0.55', 15);
        $add((string) ($record['company'] ?? $record['name'] ?? '—'), 11, '0.059 0.09 0.16', 16);
        $add((string) ($record['name'] ?? ''), 9, '0.059 0.09 0.16', 14);
        $add((string) ($record['email'] ?? ''), 9, '0.39 0.45 0.55', 24);
        $add('ARTICLES', 8, '0.39 0.45 0.55', 17);

        foreach ($lines as $line) {
            $quantity = (int) ($line['quantity'] ?? 0);
            $unit = $line['unit'] ?? null;
            $add((string) ($line['name'] ?? 'Article'), 10, '0.059 0.09 0.16', 15);
            $detail = 'Quantité : '.$quantity;
            if ($priced && is_int($unit)) {
                $detail .= '   ·   Prix unitaire HT : '.$this->money($unit, $currency).'   ·   Total HT : '.$this->money($unit * $quantity, $currency);
            } else {
                $detail .= '   ·   Tarif à confirmer';
            }
            $add($detail, 8, '0.39 0.45 0.55', 18);
        }

        if ($totals && isset($totals['total'], $totals['tax'])) {
            $add('RÉCAPITULATIF', 8, '0.39 0.45 0.55', 17);
            $add('Total HT : '.$this->money((int) $totals['total'], $currency), 10, '0.059 0.09 0.16', 15);
            $add('TVA '.number_format(((int) ($totals['tax_rate'] ?? 0)) / 100, 2, ',', ' ').' % : '.$this->money((int) $totals['tax'], $currency), 9, '0.39 0.45 0.55', 15);
            $add('Total TTC : '.$this->money((int) $totals['total'] + (int) $totals['tax'], $currency), 12, '0.059 0.463 0.431', 22);
        } else {
            $add('Cette demande est en attente de chiffrage par Relais Médical.', 9, '0.39 0.45 0.55', 20);
        }

        if (!empty($record['message'])) {
            $add('MESSAGE DU CLIENT', 8, '0.39 0.45 0.55', 17);
            $add((string) $record['message'], 9, '0.059 0.09 0.16', 15);
        }
        if (!empty($record['offer']['message'])) {
            $add('NOTE RELAIS MÉDICAL', 8, '0.39 0.45 0.55', 17);
            $add((string) $record['offer']['message'], 9, '0.059 0.09 0.16', 15);
        }

        return $this->encode($pages, $title.' '.$number);
    }

    /** @param list<list<array{string, float, string, float}>> $pages */
    private function encode(array $pages, string $subject): string
    {
        $objects = [];
        $pageCount = count($pages);
        $objects[] = '<< /Type /Catalog /Pages 2 0 R >>';
        $kids = implode(' ', array_map(static fn (int $index): string => (4 + $index * 2).' 0 R', range(0, $pageCount - 1)));
        $objects[] = '<< /Type /Pages /Kids ['.$kids.'] /Count '.$pageCount.' >>';
        $objects[] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        foreach ($pages as $index => $lines) {
            $pageObject = 4 + $index * 2;
            $contentObject = $pageObject + 1;
            $objects[] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '.self::PAGE_WIDTH.' '.self::PAGE_HEIGHT.'] /Resources << /Font << /F1 3 0 R >> >> /Contents '.$contentObject.' 0 R >>';
            $content = "0.88 0.91 0.94 RG 42 808 m 553 808 l S\n";
            foreach ($lines as [$text, $size, $colour, $y]) {
                $content .= sprintf("%s rg\nBT /F1 %.2F Tf 42 %.2F Td (%s) Tj ET\n", $colour, $size, $y, $this->escape($text));
            }
            $content .= sprintf("0.39 0.45 0.55 rg\nBT /F1 8 Tf 42 28 Td (Relais Medical - Document commercial) Tj ET\nBT /F1 8 Tf 514 28 Td (Page %d/%d) Tj ET\n", $index + 1, $pageCount);
            $objects[] = '<< /Length '.strlen($content).' >>' . "\nstream\n".$content."endstream";
        }
        $objects[] = '<< /Title ('.$this->escape($subject).') /Author (Relais Medical) /Subject (Document commercial) >>';
        $output = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [0];
        foreach ($objects as $index => $object) {
            $offsets[] = strlen($output);
            $output .= ($index + 1)." 0 obj\n".$object."\nendobj\n";
        }
        $xref = strlen($output);
        $output .= 'xref'."\n0 ".(count($objects) + 1)."\n0000000000 65535 f \n";
        foreach (array_slice($offsets, 1) as $offset) {
            $output .= sprintf("%010d 00000 n \n", $offset);
        }
        $output .= 'trailer << /Size '.(count($objects) + 1).' /Root 1 0 R /Info '.count($objects).' 0 R >>' . "\nstartxref\n".$xref."\n%%EOF";

        return $output;
    }

    /** @return list<string> */
    private function wrap(string $text, float $size): array
    {
        $width = max(52, (int) floor(94 / max(0.75, $size / 9)));
        $words = preg_split('/\s+/u', trim($text)) ?: [];
        $lines = [''];
        foreach ($words as $word) {
            $candidate = trim($lines[array_key_last($lines)].' '.$word);
            if (mb_strlen($candidate) > $width && $lines[array_key_last($lines)] !== '') {
                $lines[] = $word;
            } else {
                $lines[array_key_last($lines)] = $candidate;
            }
        }

        return $lines === [''] ? ['—'] : $lines;
    }

    private function escape(string $value): string
    {
        $encoded = iconv('UTF-8', 'Windows-1252//TRANSLIT', $value) ?: $value;

        return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', ' ', ' '], $encoded);
    }

    private function money(int $amount, string $currency): string
    {
        return number_format($amount / 100, 2, ',', ' ').' '.$currency;
    }

    private function date(int $timestamp): string
    {
        return (new DateTimeImmutable('@'.$timestamp))->setTimezone(new DateTimeZone('Africa/Casablanca'))->format('d/m/Y à H:i');
    }
}
