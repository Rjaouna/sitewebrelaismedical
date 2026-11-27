<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use Symfony\Component\HttpFoundation\Request;

final class Presentation
{
    public function __construct(private readonly SiteContent $site, private readonly Settings $settings, private readonly Accounts $accounts)
    {
    }

    public function context(Request $request, string $activePath): array
    {
        $account = $this->accounts->current($request);

        return [
            'business' => $this->site->business(),
            'menu' => $this->site->menu(),
            'active_path' => $activePath,
            'news_path' => $this->site->newsPath(),
            'settings' => $this->settings->values(),
            'account' => $account ? array_intersect_key($account, array_flip(['name', 'company', 'role', 'email'])) : null,
            'basket_count' => $account ? array_sum($request->getSession()->get('commerce_basket', [])) : 0,
            'commerce_token' => $account ? $this->accounts->csrf($request) : '',
        ];
    }
}
