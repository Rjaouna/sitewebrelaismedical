<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\SiteContent;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Request;

final class Basket
{
    public function __construct(private readonly SiteContent $site, private readonly Settings $settings)
    {
    }

    public function price(array $product, ?array $account): ?int
    {
        return $this->priceDetails($product, $account)['current'] ?? null;
    }

    /** @return array{base: int, current: int, reference_ttc: ?int, current_ttc: int, tax_rate: int, client_discount: int, discount: int}|null */
    public function priceDetails(array $product, ?array $account): ?array
    {
        $clientDiscount = Accounts::clientDiscount($account);
        if ($clientDiscount === null || !isset($product['cost_cents']) || !empty($product['provisional_price']) || $this->settings->values()['prices_visible'] !== '1') {
            return null;
        }

        $base = $product['cost_cents'];
        $clientPrice = intdiv($base * (10000 - $clientDiscount) + 5000, 10000);
        $discount = $product['discount_bps'] ?? 0;
        $current = intdiv($clientPrice * (10000 - $discount) + 5000, 10000);
        $rate = $this->settings->taxRate();

        return [
            'base' => $base,
            'current' => $current,
            'reference_ttc' => $base === $current ? null : $this->withTax($base, $rate),
            'current_ttc' => $this->withTax($current, $rate),
            'tax_rate' => $rate,
            'client_discount' => $clientPrice < $base ? $clientDiscount : 0,
            'discount' => $current < $clientPrice ? $discount : 0,
        ];
    }

    public function prices(array $products, ?array $account): array
    {
        $prices = [];
        foreach ($products as $product) {
            $price = $this->price($product, $account);
            if ($price !== null) {
                $prices[$product['path']] = $price;
            }
        }

        return $prices;
    }

    public function update(Request $request, string $path, int $quantity, bool $add): void
    {
        $session = $request->getSession();
        $items = $session->get('commerce_basket', []);
        if ($quantity === 0 && !$add) {
            unset($items[$path]);
        } else {
            if (!$this->site->product($path) || $quantity < 1 || $quantity > 999) {
                throw new InvalidArgumentException('Vérifiez le produit et la quantité demandée.');
            }
            $items[$path] = min(999, ($add ? ($items[$path] ?? 0) : 0) + $quantity);
            if (count($items) > 100) {
                throw new InvalidArgumentException('Le panier peut contenir jusqu’à 100 références.');
            }
        }
        $session->set('commerce_basket', $items);
        $session->set('commerce_quote_token', bin2hex(random_bytes(24)));
    }

    public function summary(Request $request, array $account): array
    {
        $session = $request->getSession();
        $items = $session->get('commerce_basket', []);
        $lines = [];
        $itemPricing = [];
        $total = 0;
        $baseTotal = 0;
        $priced = [];
        foreach ($items as $path => $quantity) {
            $product = $this->site->product($path);
            if (!$product) {
                continue;
            }
            $pricing = $this->priceDetails($product, $account);
            $price = $pricing['current'] ?? null;
            $line = ['path' => $path, 'name' => $product['name'], 'sku' => $product['sku'], 'quantity' => $quantity, 'unit' => $price];
            $lines[] = $line;
            if ($pricing !== null) {
                $priced[] = $line;
                $total += $price * $quantity;
                $baseTotal += $pricing['base'] * $quantity;
                $itemPricing[$path] = array_intersect_key($pricing, ['reference_ttc' => true, 'current_ttc' => true, 'client_discount' => true, 'discount' => true]);
            }
        }
        $currency = $this->settings->values()['currency'];
        $rate = $this->settings->taxRate();
        $tax = Settings::taxAmount($total, $rate);
        $totalTtc = $total + $tax;
        $baseTtc = $this->withTax($baseTotal, $rate);

        return [
            'lines' => $lines,
            'item_pricing' => $itemPricing,
            'total' => $total,
            'tax' => $tax,
            'tax_rate' => $rate,
            'reference_ttc' => $baseTotal === $total ? null : $baseTtc,
            'discount_ttc' => $baseTtc - $totalTtc,
            'pending' => count($priced) < count($lines),
            'has_order' => $priced !== [],
            'currency' => $currency,
            'count' => array_sum(array_column($lines, 'quantity')),
            'order_revision' => hash('sha256', json_encode([$session->get('commerce_quote_token'), $currency, $rate, $priced], JSON_THROW_ON_ERROR)),
        ];
    }

    public function removeLines(Request $request, array $lines): void
    {
        $session = $request->getSession();
        $items = $session->get('commerce_basket', []);
        $session->set('commerce_basket', array_diff_key($items, array_flip(array_column($lines, 'path'))));
    }

    private function withTax(int $amount, int $rate): int
    {
        return $amount + Settings::taxAmount($amount, $rate);
    }
}
