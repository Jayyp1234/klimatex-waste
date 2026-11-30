<?php

namespace App\Services\Waste;

use RuntimeException;

/** Versioned emission factors and ILLUSTRATIVE prices, read from data/*.json (copied from params/). */
final class WasteParams
{
    public const EMISSIONS_FILE = 'emission_params_v1.json';
    public const PRICES_FILE = 'prices_v1.json';

    /** The seven classes a household sorts. Residual is what stays in the bin. */
    public const MATERIALS = ['plastic', 'paper', 'metal', 'glass', 'organic_food', 'organic_garden', 'ewaste'];
    public const CLASSES = ['organic_food', 'organic_garden', 'plastic', 'paper', 'metal', 'glass', 'ewaste', 'residual'];
    public const LABELS = ['plastic' => 'Plastic', 'paper' => 'Paper and cartons', 'metal' => 'Metal and cans', 'glass' => 'Glass',
        'organic_food' => 'Food waste', 'organic_garden' => 'Garden waste', 'ewaste' => 'E-waste', 'residual' => 'Residual'];
    /** Where a sorted kilo goes; also the best route achievable today (biogas is lower but rarely available). */
    public const ROUTE = ['organic_food' => 'compost', 'organic_garden' => 'compost', 'plastic' => 'recycle', 'paper' => 'recycle',
        'metal' => 'recycle', 'glass' => 'recycle', 'ewaste' => 'certified', 'residual' => 'dumped'];
    /** What a producer pays for a traceable lot, over the household price. Illustrative. */
    public const LOT_MARKUP_PCT = 40;

    private static array $cache = [];

    private static function load(string $file): array
    {
        return self::$cache[$file] ??= json_decode((string) file_get_contents(dirname(__DIR__, 3) . '/data/' . $file), true)
            ?? throw new RuntimeException("data/$file is missing or not valid JSON");
    }

    public static function emissions(): array { return self::load(self::EMISSIONS_FILE); }
    public static function prices(): array { return self::load(self::PRICES_FILE); }
    public static function version(): string { return (string) self::emissions()['version']; }
    public static function pricesVersion(): string { return (string) self::prices()['version']; }

    /** kg CO2e per kg, per class and route. */
    public static function factors(): array { return self::emissions()['factors_kgco2e_per_kg']; }
    public static function burnShare(): float { return (float) self::emissions()['burn_share']; }

    public static function koboPerKg(string $material): int
    {
        return (int) (self::prices()['kobo_per_kg'][$material] ?? 0);
    }
}
