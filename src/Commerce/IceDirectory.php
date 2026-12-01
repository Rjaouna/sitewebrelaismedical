<?php

declare(strict_types=1);

namespace App\Commerce;

use RuntimeException;

final class IceDirectory
{
    public function find(string $ice): ?array
    {
        if (!function_exists('curl_init')) {
            throw new RuntimeException('cURL est indisponible.');
        }
        $ice = Fields::ice($ice);
        // The public Markdown route resolves the profile by the ICE suffix.
        $request = curl_init('https://annuairesocietes.ma/entreprises/ice/entreprise-'.$ice.'.md');
        curl_setopt_array($request, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 9,
            CURLOPT_MAXFILESIZE => 128_000,
            CURLOPT_HTTPHEADER => ['Accept: text/markdown'],
            CURLOPT_USERAGENT => 'RelaisMedical/1.0 (consultation ICE)',
        ]);
        $body = curl_exec($request);
        $status = curl_getinfo($request, CURLINFO_RESPONSE_CODE);
        if ($status === 404) {
            return null;
        }
        if (!is_string($body) || $status !== 200 || !str_starts_with((string) curl_getinfo($request, CURLINFO_CONTENT_TYPE), 'text/markdown')) {
            throw new RuntimeException('Annuaire Sociétés est momentanément indisponible.');
        }

        return $this->profile($body, $ice);
    }

    private function profile(string $body, string $ice): array
    {
        preg_match('/^# (.+)$/m', $body, $title);
        preg_match_all('/^- \*\*([^:\r\n]+):\*\*\h+([^\r\n]+)$/m', str_replace("\r\n", "\n", $body), $matches, PREG_SET_ORDER);
        $fields = [];
        foreach ($matches as [, $label, $value]) {
            $fields[trim($label)] = trim($value);
        }
        $company = trim($title[1] ?? '');
        if ($company === '' || ($fields["ICE (Identifiant Commun de l'Entreprise)"] ?? null) !== $ice) {
            throw new RuntimeException('La fiche reçue ne correspond pas à l’ICE demandé.');
        }

        return [
            'company' => mb_substr($company, 0, 150),
            'address' => mb_substr($fields['Adresse'] ?? '', 0, 250),
            'city' => mb_substr($fields['Ville'] ?? '', 0, 100),
            'legal_form' => mb_substr($fields['Forme Juridique'] ?? '', 0, 150),
            'registration_number' => mb_substr($fields['Numéro RC (Registre du Commerce)'] ?? '', 0, 100),
            'registration_court' => mb_substr($fields["Tribunal d'Enregistrement"] ?? '', 0, 100),
            'tax_id' => mb_substr($fields['Identifiant Fiscal (IF)'] ?? '', 0, 60),
            'activity' => mb_substr($fields['Activité'] ?? $fields["Secteur d'Activité"] ?? '', 0, 250),
            'company_status' => mb_substr($fields['Statut'] ?? '', 0, 100),
        ];
    }
}
