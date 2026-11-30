<?php

namespace App\Services\Waste;

use App\Config\Database;
use App\Models\WasteRepository;

/** Turns the verified pickup record into the two scores, and makes the loan offer when a collector earns one. */
final class ScoreService
{
    /** Illustrative terms for the starter asset loan. */
    public const LOAN_KOBO = 85000000; // NGN 850,000
    public const LOAN_TERM_WEEKS = 52;
    public const LOAN_PURPOSE = 'Cargo tricycle for collection rounds';

    public function __construct(private WasteRepository $waste = new WasteRepository())
    {
    }

    /** Buckets pickups into rolling weeks ending now, oldest first. */
    private function weeks(array $facts, int $count, int $now): array
    {
        $weeks = array_fill(0, $count, ['kg' => 0.0, 'missorted_kg' => 0.0, 'co2e_avoided_kg' => 0.0, 'payouts' => 0,
            'payouts_late' => 0, 'disputes' => 0, 'grade_score' => null]);
        foreach ($facts as $p) {
            $age = intdiv(max(0, $now - strtotime($p['created_at'])), 604800);
            if ($age >= $count) {
                continue;
            }
            $i = $count - 1 - $age;
            if ($p['status'] !== 'verified') {
                $weeks[$i]['disputes']++;
                continue;
            }
            $weeks[$i]['kg'] += (float) $p['total_kg'];
            $weeks[$i]['missorted_kg'] += (float) $p['missorted_kg'];
            $weeks[$i]['co2e_avoided_kg'] += (float) $p['co2e_avoided_kg'];
            $weeks[$i]['payouts']++;
            $weeks[$i]['payouts_late'] += $p['payout_status'] === 'failed' ? 1 : 0;
            $weeks[$i]['grade_score'] = $p['grade_score'] !== null ? (float) $p['grade_score'] : $weeks[$i]['grade_score'];
        }
        return $weeks;
    }

    public function collector(int $collectorId): array
    {
        $now = time();
        $since = gmdate('Y-m-d\TH:i:s\Z', $now - GreenScore::COLLECTOR_WEEKS * 604800);
        $score = GreenScore::collector($this->weeks($this->waste->pickupFacts('collector_id', $collectorId, $since), GreenScore::COLLECTOR_WEEKS, $now));
        return $score + ['band' => GreenScore::band($score['score'])];
    }

    public function household(int $householdId): array
    {
        $now = time();
        $since = gmdate('Y-m-d\TH:i:s\Z', $now - GreenScore::HOUSEHOLD_WEEKS * 604800);
        return GreenScore::household($this->weeks($this->waste->pickupFacts('household_id', $householdId, $since), GreenScore::HOUSEHOLD_WEEKS, $now));
    }

    /** A collector whose verified record reaches the green line gets one loan offer. Never a second. */
    public function ensureOffer(int $collectorId, float $score): void
    {
        if ($score < GreenScore::GREEN_HIGH) {
            return;
        }
        Database::insertIgnore('waste_loans', ['collector_id' => $collectorId, 'principal_kobo' => self::LOAN_KOBO,
            'term_weeks' => self::LOAN_TERM_WEEKS, 'purpose' => self::LOAN_PURPOSE, 'status' => 'offered', 'repaid_kobo' => 0,
            'score_at_offer' => $score, 'created_at' => now_iso(), 'updated_at' => now_iso()]);
    }
}
