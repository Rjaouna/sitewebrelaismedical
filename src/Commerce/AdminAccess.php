<?php

declare(strict_types=1);

namespace App\Commerce;

final class AdminAccess
{
    public const PROFILES = [
        'full' => 'Administration complète',
        'commercial' => 'Commercial',
        'catalogue' => 'Catalogue',
        'editorial' => 'Éditorial',
    ];
    private const MODULES = [
        'full' => ['stats', 'clients', 'pending', 'orders', 'quotes', 'zones', 'products', 'categories', 'universes', 'brands', 'media', 'pages', 'site-content', 'documents', 'partners', 'admins', 'activity', 'settings'],
        'commercial' => ['stats', 'clients', 'pending', 'orders', 'quotes', 'zones'],
        'catalogue' => ['products', 'categories', 'universes', 'brands', 'media'],
        'editorial' => ['pages', 'documents', 'partners', 'media'],
    ];

    public static function modules(array $account): array
    {
        if (($account['role'] ?? null) !== 'admin') {
            return [];
        }

        return ['overview', ...(self::MODULES[$account['access_profile'] ?? ''] ?? [])];
    }

    public static function permits(array $account, string $resource): bool
    {
        $module = in_array($resource, ['client-image', 'client-history'], true) ? 'clients' : $resource;

        return in_array($module, self::modules($account), true);
    }
}
