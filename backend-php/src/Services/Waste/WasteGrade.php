<?php

namespace App\Services\Waste;

/**
 * Waste Climate Grade, ported from app/core/grade.py. Factors are kg CO2e per kg of waste from IPCC 2006 Vol. 5
 * with AR5 GWPs, read from data/emission_params_v1.json. The result is "CO2e avoided", never credits.
 */
final class WasteGrade
{
    public const BANDS = [92 => 'A', 81 => 'B', 69 => 'C', 55 => 'D', 39 => 'E', 21 => 'F', 0 => 'G'];

    /** What a kilo of this class emits if it all goes in one bag. */
    public static function baselineFactor(string $class, ?float $burnShare = null): float
    {
        $f = WasteParams::factors();
        if ($class === 'plastic') {
            $burn = $burnShare ?? WasteParams::burnShare();
            return $burn * $f['plastic']['burned'] + (1 - $burn) * $f['plastic']['dumped'];
        }
        return (float) $f[$class]['dumped'];
    }

    /** kg CO2e a sorted kilo keeps out of the air, against the one-bag baseline. */
    public static function avoidedPerKg(string $class): float
    {
        return self::baselineFactor($class) - (float) WasteParams::factors()[$class][WasteParams::ROUTE[$class]];
    }

    public static function band(float $score): string
    {
        foreach (self::BANDS as $cut => $letter) {
            if ($score >= $cut) {
                return $letter;
            }
        }
        return 'G';
    }

    /**
     * $kilos: [class => kg]. $routes: [class => route actually taken]; a class without a route was dumped.
     * Kilos marked as wrongly sorted move to residual before scoring.
     */
    public static function grade(array $kilos, array $routes, float $missortedKg = 0.0, ?float $burnShare = null): array
    {
        $kg = [];
        foreach (WasteParams::CLASSES as $c) {
            $kg[$c] = (float) ($kilos[$c] ?? 0.0);
        }
        $sorted = fn (string $c) => $c !== 'residual' && ($routes[$c] ?? 'dumped') !== 'dumped';
        if ($missortedKg > 0) {
            $sortedTotal = array_sum(array_map(fn ($c) => $sorted($c) ? $kg[$c] : 0.0, WasteParams::CLASSES));
            if ($sortedTotal > 0) {
                foreach (WasteParams::CLASSES as $c) {
                    if ($sorted($c)) {
                        $kg[$c] -= $missortedKg * $kg[$c] / $sortedTotal;
                    }
                }
                $kg['residual'] += $missortedKg;
            }
        }
        $entries = [];
        foreach (WasteParams::CLASSES as $c) {
            $entries[] = [$c, $kg[$c], $routes[$c] ?? 'dumped'];
        }
        return self::gradeEntries($entries, $burnShare);
    }

    /** General form: entries = [[class, kg, route]], so one class can be part sorted, part binned. */
    public static function gradeEntries(array $entries, ?float $burnShare = null): array
    {
        $f = WasteParams::factors();
        $base = $act = $best = $plastic = 0.0;
        foreach ($entries as [$class, $kg, $route]) {
            $kg = (float) $kg;
            $b = self::baselineFactor($class, $burnShare);
            $base += $kg * $b;
            $best += $kg * $f[$class][WasteParams::ROUTE[$class]];
            $act += $kg * ($route === 'dumped' ? $b : $f[$class][$route]);
            if ($class === 'plastic' && $route === 'recycle') {
                $plastic += $kg;
            }
        }
        $span = $base - $best;
        $score = $span <= 0 ? 100.0 : max(0.0, min(100.0, 100 * ($base - $act) / $span));
        return ['e_baseline' => round($base, 2), 'e_actual' => round($act, 2), 'e_best' => round($best, 2),
            'score' => round($score, 1), 'grade' => self::band(round($score)), 'potential_grade' => 'A',
            'plastic_kept_out_kg' => round($plastic, 2), 'co2e_avoided_kg' => round($base - $act, 2),
            'params_version' => WasteParams::version()];
    }

    /**
     * A household's grade for one month: what it sorted (verified pickups) against its monthly mix.
     * $sorted: [class => good kg sorted]; anything in the mix that was not sorted went in the bin.
     * $missortedKg is counted as residual in the bin.
     */
    public static function forMonth(array $monthlyMix, array $sorted, float $missortedKg = 0.0): array
    {
        $entries = [];
        foreach (WasteParams::CLASSES as $c) {
            $done = $c === 'residual' ? 0.0 : (float) ($sorted[$c] ?? 0.0);
            $total = max((float) ($monthlyMix[$c] ?? 0.0), $done);
            if ($done > 0) {
                $entries[] = [$c, $done, WasteParams::ROUTE[$c]];
            }
            if ($total - $done > 0) {
                $entries[] = [$c, $total - $done, 'dumped'];
            }
        }
        if ($missortedKg > 0) {
            $entries[] = ['residual', $missortedKg, 'dumped'];
        }
        return self::gradeEntries($entries);
    }
}
