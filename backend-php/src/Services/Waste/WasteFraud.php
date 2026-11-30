<?php

namespace App\Services\Waste;

/** Checks that run before any payout, ported from app/core/fraud.py. Each returns a list of flags; empty = pass. */
final class WasteFraud
{
    /** Max plausible kg for one bag photo, per class (rough; tune with Lagos data). Catches water or stones. */
    public const MAX_KG_PER_BAG = ['plastic' => 8, 'paper' => 15, 'metal' => 25, 'glass' => 25, 'organic_food' => 30,
        'organic_garden' => 30, 'ewaste' => 20, 'residual' => 30];
    /** Below this the photo check is not sure, and the collector has to confirm what is in the bag. */
    public const MIN_PHOTO_CONFIDENCE = 0.60;

    public static function duplicatePhoto(?string $hash, bool $seenBefore): array
    {
        return $hash && $seenBefore ? [['check' => 'duplicate_photo', 'evidence' => ['photo_hash' => $hash]]] : [];
    }

    /** @param array<array{material:string,kg:float}> $items */
    public static function weightPlausibility(array $items): array
    {
        $out = [];
        foreach ($items as $i) {
            $cap = self::MAX_KG_PER_BAG[$i['material']] ?? 30;
            if ($i['kg'] > $cap) {
                $out[] = ['check' => 'weight_vs_photo', 'evidence' => ['material' => $i['material'], 'kg' => $i['kg'], 'max' => $cap]];
            }
        }
        return $out;
    }

    /** @param float[] $historyKg earlier verified pickup totals for this household */
    public static function spike(array $historyKg, float $newKg, float $z = 3.0, int $minHistory = 4): array
    {
        if (count($historyKg) < $minHistory) {
            return [];
        }
        $mean = array_sum($historyKg) / count($historyKg);
        $sd = sqrt(array_sum(array_map(fn ($v) => ($v - $mean) ** 2, $historyKg)) / count($historyKg)) ?: 1.0;
        $score = ($newKg - $mean) / $sd;
        return $score > $z ? [['check' => 'spike', 'evidence' => ['new_kg' => $newKg, 'mean' => round($mean, 1), 'z' => round($score, 1)]]] : [];
    }

    public static function gps(?float $lat, ?float $lng, ?float $homeLat, ?float $homeLng, float $maxKm = 1.0): array
    {
        if ($lat === null || $lng === null || $homeLat === null || $homeLng === null) {
            return [];
        }
        $km = self::km($lat, $lng, $homeLat, $homeLng);
        return $km > $maxKm ? [['check' => 'gps_mismatch', 'evidence' => ['km' => round($km, 2)]]] : [];
    }

    /** Flag when a collector sells much less than they collected (inflated collection). */
    public static function massBalance(float $collectedKg, float $soldKg, float $tolerance = 0.15): array
    {
        if ($collectedKg <= 0) {
            return [];
        }
        return ($collectedKg - $soldKg) / $collectedKg > $tolerance
            ? [['check' => 'mass_balance', 'evidence' => ['collected' => $collectedKg, 'sold' => $soldKg]]] : [];
    }

    /** True when the photo check cannot stand on its own: low confidence, or it saw a class that is not in the bag. */
    public static function needsConfirmation(?string $photoClass, ?float $confidence, array $materials): bool
    {
        if ($confidence !== null && $confidence < self::MIN_PHOTO_CONFIDENCE) {
            return true;
        }
        return $photoClass !== null && $photoClass !== '' && !in_array($photoClass, $materials, true);
    }

    public static function km(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        [$a, $b, $c, $d] = array_map('deg2rad', [$lat1, $lng1, $lat2, $lng2]);
        return 2 * 6371 * asin(sqrt(sin(($c - $a) / 2) ** 2 + cos($a) * cos($c) * sin(($d - $b) / 2) ** 2));
    }
}
