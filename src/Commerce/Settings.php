<?php

declare(strict_types=1);

namespace App\Commerce;

use InvalidArgumentException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

final class Settings
{
    public const FONTS = ['Manrope' => 'Manrope', 'system-ui' => 'Police système', 'Arial' => 'Arial', 'Verdana' => 'Verdana'];
    public const CURRENCIES = ['MAD' => 'Dirham marocain (MAD)', 'EUR' => 'Euro (EUR)'];

    private ?array $groups = null;
    private ?array $values = null;

    public function __construct(private readonly Store $store, #[Autowire('%kernel.project_dir%')] private readonly string $root)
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
                $groups['Navigation']['menu_'.$index.'_'.$childIndex] = ['Sous-menu · '.$child['name'], $child['name']];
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
            foreach ($fields as $key => [, $value]) {
                $defaults[$key] = $value;
            }
        }
        $stored = array_merge([], ...array_values(array_filter($this->store->entries('settings'), 'is_array')));

        return $this->values = array_replace($defaults, array_intersect_key($stored, $defaults));
    }

    public function update(string $group, array $raw): void
    {
        $fields = $this->groups()[$group] ?? throw new InvalidArgumentException('Groupe non reconnu.');
        $values = $this->values();
        $changes = [];
        foreach ($fields as $key => $field) {
            [$label] = $field;
            $type = $field[2] ?? 'text';
            $limit = match (true) {
                str_starts_with($key, 'step_') && str_ends_with($key, '_label') => 28,
                str_starts_with($key, 'step_') && $type !== 'textarea' => 68,
                str_starts_with($key, 'step_') => 230,
                $type === 'textarea' => 3000,
                default => 250,
            };
            $value = Fields::text($raw[$key] ?? $values[$key], $limit);
            $valid = match ($type) {
                'color' => (bool) preg_match('/^#[\da-f]{6}$/iD', $value),
                'font' => isset(self::FONTS[$value]),
                'currency' => isset(self::CURRENCIES[$value]),
                'email' => filter_var($value, FILTER_VALIDATE_EMAIL) !== false,
                'media' => Fields::media($value) !== '' && (bool) preg_match('/\.(webp|png|jpe?g)$/i', $value),
                default => $value !== '',
            };
            if (!$valid) {
                throw new InvalidArgumentException('Vérifiez le champ « '.$label.' ».');
            }
            $changes[$key] = $value;
        }
        $this->store->save('settings', $group, $changes);
        $this->values = array_replace($values, $changes);
    }
}
