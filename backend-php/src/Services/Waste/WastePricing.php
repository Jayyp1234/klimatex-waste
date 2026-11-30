<?php

namespace App\Services\Waste;

/** Price per kg per class from data/prices_v1.json. Kobo integers only. Prices are ILLUSTRATIVE. */
final class WastePricing
{
    /**
     * $items: [{material, kg, missorted_kg?}] -> {total_kobo, lines}. Missorted kilos are paid at the residual rate.
     * A well-sorted bag earns a small bonus. The total is whole naira, as the bank sandbox expects.
     */
    public static function price(array $items): array
    {
        $p = WasteParams::prices();
        $rate = $p['kobo_per_kg'];
        $lines = [];
        $total = 0;
        $kgAll = array_sum(array_column($items, 'kg')) ?: 1.0;
        $misAll = 0.0;
        foreach ($items as $i) {
            $mis = (float) ($i['missorted_kg'] ?? 0.0);
            $misAll += $mis;
            $good = max(0.0, $i['kg'] - $mis);
            $kobo = (int) round($good * ($rate[$i['material']] ?? 0) + $mis * $rate['residual']);
            $lines[] = ['material' => $i['material'], 'kobo' => $kobo];
            $total += $kobo;
        }
        $bonus = 1 - $misAll / $kgAll >= $p['well_sorted_threshold'];
        if ($bonus) {
            $total = (int) round($total * (1 + $p['well_sorted_bonus_pct'] / 100));
        }
        $total -= $total % 100;
        return ['total_kobo' => $total, 'lines' => $lines, 'well_sorted_bonus' => $bonus, 'prices_version' => $p['version'], 'illustrative' => true];
    }

    /** What a producer pays for a lot of one material. Illustrative. */
    public static function lotPrice(string $material, float $kg): int
    {
        $kobo = (int) round($kg * WasteParams::koboPerKg($material) * (100 + WasteParams::LOT_MARKUP_PCT) / 100);
        return $kobo - $kobo % 100;
    }
}
