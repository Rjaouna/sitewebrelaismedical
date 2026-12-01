<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use App\Site\TextColor;
use Symfony\Component\HttpFoundation\Request;

final class Presentation
{
    public function __construct(private readonly SiteContent $site, private readonly Settings $settings, private readonly Accounts $accounts)
    {
    }

    public function context(Request $request, string $activePath): array
    {
        $account = $this->accounts->current($request);
        $settings = $this->settings->values();
        $count = 0;
        if ($account) {
            foreach ($request->getSession()->get('commerce_basket', []) as $path => $quantity) {
                if ($this->site->product($path)) {
                    $count += $quantity;
                }
            }
        }

        return [
            'business' => $this->site->business(),
            'menu' => $this->site->menu(),
            'active_path' => $activePath,
            'news_path' => $this->site->newsPath(),
            'settings' => $settings,
            'theme' => [
                'primary' => TextColor::onPaleBackground($settings['primary']),
                'display_accent' => TextColor::onPaleBackground($settings['display_accent']),
            ],
            'account' => $account ? array_intersect_key($account, array_flip(['name', 'company', 'role', 'email'])) : null,
            'basket_count' => $count,
            'commerce_token' => $account ? $this->accounts->csrf($request) : '',
        ];
    }
}
