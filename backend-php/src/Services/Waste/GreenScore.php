<?php

namespace App\Services\Waste;

/**
 * Two transparent 0-100 scores a loan officer can read, ported from app/core/green.py and credit_score.py,
 * plus the 2x2 lender decision. Built only from verified pickups (weighed, photographed, checked).
 */
final class GreenScore
{
    public const HOUSEHOLD_WEIGHTS = ['grade' => 0.40, 'sorting' => 0.20, 'consistency' => 0.20, 'trend' => 0.10, 'volume' => 0.10];
    public const HOUSEHOLD_VOLUME_BENCH_KG = 60.0;
    public const COLLECTOR_WEIGHTS = ['volume' => 0.30, 'consistency' => 0.20, 'payment_reliability' => 0.15,
        'sorting_quality' => 0.15, 'climate_impact' => 0.10, 'repayment' => 0.10];
    // Benchmarks for full marks. app/core/credit_score.py starts at 500 and 300 and says "tune in pilot";
    // these are set to the scale of the synthetic pilot (a collector on foot or with a cart).
    public const VOLUME_BENCH_KG_WEEK = 250.0;   // kg/week that earns full volume marks
    public const CLIMATE_BENCH_KG_WEEK = 150.0;  // kg CO2e avoided per week for full marks
    public const GREEN_HIGH = 60.0;
    /** The line for the fallback stand-in only. With the ML service up, the cut-off comes from the model itself. */
    public const ACCESS_HIGH = 0.1065;
    public const HOUSEHOLD_WEEKS = 13;
    public const COLLECTOR_WEEKS = 12;

    /** $weekly, oldest first: [{kg, missorted_kg, grade_score}] for the last 13 weeks. */
    public static function household(array $weekly): array
    {
        $w = array_slice($weekly, -self::HOUSEHOLD_WEEKS);
        $active = array_values(array_filter($w, fn ($x) => ($x['kg'] ?? 0) > 0));
        if (!$active) {
            return ['score' => 0.0, 'parts' => array_fill_keys(array_keys(self::HOUSEHOLD_WEIGHTS), 0.0), 'weeks_active' => 0, 'verified_kg' => 0.0];
        }
        $kg = array_sum(array_column($active, 'kg'));
        $mis = array_sum(array_map(fn ($x) => $x['missorted_kg'] ?? 0, $active));
        $scores = array_map(fn ($x) => (float) ($x['grade_score'] ?? 0), $active);
        $weighted = 0.0;
        foreach ($active as $i => $x) {
            $weighted += $scores[$i] * $x['kg'];
        }
        $parts = [
            'grade' => $weighted / $kg,
            'sorting' => 100 * max(0.0, 1 - $mis / $kg),
            'consistency' => 100 * count($active) / self::HOUSEHOLD_WEEKS,
            // slope of grade score per week: +3 points a week or better = 100, flat = 50, falling = lower
            'trend' => count($scores) >= 3 ? max(0.0, min(100.0, 50 + 50 * (self::slope($scores) / 3))) : 50.0,
            'volume' => 100 * min(1.0, $kg / self::HOUSEHOLD_VOLUME_BENCH_KG),
        ];
        return ['score' => round(self::weigh(self::HOUSEHOLD_WEIGHTS, $parts), 1), 'parts' => array_map(fn ($v) => round($v, 1), $parts),
            'weeks_active' => count($active), 'verified_kg' => round($kg, 1)];
    }

    /** $weeks, oldest first: [{kg, missorted_kg, co2e_avoided_kg, payouts, payouts_late, disputes}] for the last 12 weeks. */
    public static function collector(array $weeks, ?float $repaymentOnTimeShare = null): array
    {
        $w = array_slice($weeks, -self::COLLECTOR_WEEKS);
        $kg = array_map(fn ($x) => (float) ($x['kg'] ?? 0), $w);
        $active = array_values(array_filter($kg, fn ($v) => $v > 0));
        if (!$active) {
            return ['score' => 0.0, 'parts' => array_fill_keys(array_keys(self::COLLECTOR_WEIGHTS), 0.0), 'weeks_active' => 0,
                'verified_kg' => 0.0, 'explain' => 'No verified pickups yet.'];
        }
        $mean = array_sum($active) / count($active);
        $sd = sqrt(array_sum(array_map(fn ($v) => ($v - $mean) ** 2, $active)) / count($active));
        $cv = $mean > 0 ? $sd / $mean : 1.0;
        $pay = array_sum(array_map(fn ($x) => $x['payouts'] ?? 0, $w));
        $bad = array_sum(array_map(fn ($x) => ($x['payouts_late'] ?? 0) + ($x['disputes'] ?? 0), $w));
        $mis = array_sum(array_map(fn ($x) => $x['missorted_kg'] ?? 0, $w));
        $co2 = array_sum(array_map(fn ($x) => $x['co2e_avoided_kg'] ?? 0, $w)) / count($w);
        $total = array_sum($kg);
        $parts = [
            'volume' => 100 * min(1.0, ($total / count($w)) / self::VOLUME_BENCH_KG_WEEK),
            'consistency' => 100 * (0.6 * count($active) / count($w) + 0.4 * max(0.0, 1 - $cv)),
            'payment_reliability' => $pay ? 100 * (1 - $bad / $pay) : 50.0,
            'sorting_quality' => 100 * max(0.0, 1 - $mis / $total),
            'climate_impact' => 100 * min(1.0, $co2 / self::CLIMATE_BENCH_KG_WEEK),
            'repayment' => $repaymentOnTimeShare === null ? 50.0 : 100 * $repaymentOnTimeShare, // neutral start
        ];
        $weighted = [];
        foreach ($parts as $k => $v) {
            $weighted[$k] = self::COLLECTOR_WEIGHTS[$k] * $v;
        }
        arsort($weighted);
        $best = array_key_first($weighted);
        $rest = $parts;
        unset($rest['repayment']);
        asort($rest);
        $weak = array_key_first($rest);
        return ['score' => round(array_sum($weighted), 1), 'parts' => array_map(fn ($v) => round($v, 1), $parts),
            'weeks_active' => count($active), 'verified_kg' => round($total, 1),
            'explain' => sprintf('Strongest: %s (%d/100). To improve: %s (%d/100). Active %d of %d weeks.',
                str_replace('_', ' ', $best), round($parts[$best]), str_replace('_', ' ', $weak), round($parts[$weak]), count($active), count($w))];
    }

    public static function band(float $score): string
    {
        return $score >= 75 ? 'Strong' : ($score >= self::GREEN_HIGH ? 'Good' : ($score >= 40 ? 'Building' : 'New'));
    }

    /** The 2x2: can the bank already see this person, and does their verified record show green potential? */
    public static function quadrant(float $accessProb, float $green, ?float $accessCutoff = null): string
    {
        $visible = $accessProb >= ($accessCutoff ?? self::ACCESS_HIGH);
        $isGreen = $green >= self::GREEN_HIGH;
        return ($isGreen ? 'green_' : 'not_green_') . ($visible ? 'visible' : 'invisible');
    }

    public const QUADRANT_ACTIONS = [
        'green_visible' => ['Bankable and green', 'Fast-track a green loan at a better rate'],
        'not_green_visible' => ['Bankable, not yet green', 'Lend, with a rate step-down tied to reaching grade C'],
        'green_invisible' => ['Green but invisible', 'Offer a starter asset loan backed by the verified waste record'],
        'not_green_invisible' => ['Building history', 'Wallet only; revisit after 8 more verified weeks'],
    ];

    private static function weigh(array $weights, array $parts): float
    {
        $t = 0.0;
        foreach ($weights as $k => $w) {
            $t += $w * $parts[$k];
        }
        return $t;
    }

    /** Least-squares slope of y against 0..n-1. */
    private static function slope(array $y): float
    {
        $n = count($y);
        $mx = ($n - 1) / 2;
        $my = array_sum($y) / $n;
        $num = $den = 0.0;
        foreach (array_values($y) as $i => $v) {
            $num += ($i - $mx) * ($v - $my);
            $den += ($i - $mx) ** 2;
        }
        return $den > 0 ? $num / $den : 0.0;
    }
}
