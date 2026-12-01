<?php

declare(strict_types=1);

namespace App\Commerce;

use App\Site\RichText;
use InvalidArgumentException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class Settings
{
    public const CURRENCIES = ['MAD' => 'Dirham marocain (MAD)', 'EUR' => 'Euro (EUR)'];

    private ?array $groups = null;
    private ?array $values = null;

    public function __construct(private readonly Store $store, private readonly RichText $richText, private readonly Media $media, #[Autowire('%kernel.project_dir%')] private readonly string $root)
    {
    }

    public function groups(): array
    {
        if ($this->groups !== null) {
            return $this->groups;
        }
        $groups = require $this->root.'/config/managed-content.php';
        $site = json_decode(file_get_contents($this->root.'/config/site-content.json'), true, flags: JSON_THROW_ON_ERROR);
        foreach (['phone', 'email', 'address'] as $field) {
            $groups['Coordonnées']['business_'.$field][1] = $site['business'][$field];
        }
        $groups['Pages institutionnelles']['about_intro'][1] = 'Depuis '.$site['business']['since'].', nous équipons et accompagnons les professionnels de santé au Maroc.';
        $groups['Pages institutionnelles']['support_page_services'][1] = implode("\n", $site['business']['services']);
        foreach ($site['menu']['desktop'] as $index => $item) {
            $groups['Navigation']['menu_'.$index] = ['Libellé · '.$item['name'], $item['name']];
            foreach ($item['children'] as $childIndex => $child) {
                $key = 'menu_'.$index.'_'.$childIndex;
                $groups['Navigation'][$key] = ['Sous-menu · '.$child['name'], $child['name']];
                $image = $site['categories'][$child['path']]['image']['src'] ?? null;
                if ($child['path'] === '/categorie-produit/transplantation-cutane/') {
                    $image = $site['products']['/produit/dermatomes/']['image']['src'] ?? $image;
                }
                if ($image) {
                    $groups['Navigation'][$key.'_image'] = ['Photo · '.$child['name'], $image, 'media'];
                }
            }
        }

        return $this->groups = $groups;
    }

    public function values(): array
    {
        if ($this->values !== null) {
            return $this->values;
        }
        $defaults = [];
        foreach ($this->groups() as $fields) {
            foreach ($fields as $key => $field) {
                $defaults[$key] = $field[1];
                if (in_array($field[2] ?? '', ['richtext', 'richtext_optional'], true)) {
                    $defaults[$key.'_html'] = '';
                }
            }
        }
        $stored = array_merge([], ...array_values(array_filter($this->store->entries('settings'), 'is_array')));

        return $this->values = array_replace($defaults, array_intersect_key($stored, $defaults));
    }

    public function update(string $group, array $raw, array $rich = []): void
    {
        $fields = $this->groups()[$group] ?? throw new InvalidArgumentException('Groupe non reconnu.');
        $values = $this->values();
        $changes = [];
        if (!$raw || array_diff_key($raw, $fields)) {
            throw new InvalidArgumentException('Sélectionnez des paramètres de cette rubrique.');
        }
        if (array_diff_key($rich, array_filter($fields, static fn (array $field): bool => in_array($field[2] ?? '', ['richtext', 'richtext_optional'], true)))) {
            throw new InvalidArgumentException('La mise en forme est réservée aux textes éditoriaux.');
        }
        foreach ($fields as $key => $field) {
            [$label] = $field;
            $type = $field[2] ?? 'text';
            $formatted = in_array($type, ['richtext', 'richtext_optional'], true);
            $limit = match (true) {
                str_starts_with($key, 'step_') && str_ends_with($key, '_label') => 28,
                str_starts_with($key, 'step_') && !$formatted => 68,
                str_starts_with($key, 'step_') => 230,
                $formatted || $type === 'textarea' => 3000,
                default => 250,
            };
            $markup = array_key_exists($key, $rich) ? $this->richText->sanitize($rich[$key], inline: true) : null;
            $value = Fields::text($markup === null ? ($raw[$key] ?? $values[$key]) : RichText::text($markup), $limit);
            $valid = match ($type) {
                'color' => (bool) preg_match('/^#[\da-f]{6}$/iD', $value),
                'currency' => isset(self::CURRENCIES[$value]),
                'switch' => in_array($value, ['0', '1'], true),
                'tax' => is_numeric($value) && Fields::amount($value, 100, 'Taux de TVA') >= 0,
                'optional', 'richtext_optional' => true,
                'optional_link' => $value === '' || $this->isLink($value),
                'link' => $this->isLink($value),
                'email' => filter_var($value, FILTER_VALIDATE_EMAIL) !== false,
                'media' => $value !== '' && ($value === $values[$key] || str_starts_with($this->media->describe($value)['type'] ?? '', 'image/')),
                'video' => $value === '' || $value === $values[$key] || ($this->media->describe($value)['type'] ?? '') === 'video/mp4',
                default => $value !== '',
            };
            if (!$valid) {
                throw new InvalidArgumentException('Vérifiez le champ « '.$label.' ».');
            }
            $changes[$key] = $value;
            if ($formatted) {
                $htmlKey = $key.'_html';
                $changes[$htmlKey] = $markup ?? ($value === $values[$key] ? $values[$htmlKey] : '');
            }
        }
        $this->store->save('settings', $group, $changes);
        $this->values = array_replace($values, $changes);
    }

    public function taxRate(): int
    {
        return Fields::amount($this->values()['tax_rate'], 100, 'Taux de TVA');
    }

    public static function taxAmount(int $subtotal, int $rate): int
    {
        return intdiv($subtotal, 10000) * $rate + intdiv(($subtotal % 10000) * $rate + 5000, 10000);
    }

    private function isLink(string $value): bool
    {
        if (preg_match('~^(?:/(?!/)[a-z0-9/_-]*(?:\?[a-z0-9%._=+&-]+)?(?:#[a-z0-9_-]+)?|#[a-z0-9_-]+)$~iD', $value)) {
            return true;
        }

        return str_starts_with($value, 'https://') && !str_contains($value, '\\') && filter_var($value, FILTER_VALIDATE_URL) !== false;
    }
}
