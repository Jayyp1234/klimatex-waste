<?php

namespace App\Services\Waste;

use App\Config\Database;
use App\Core\HttpException;
use App\Models\WasteRepository;
use App\Services\Ledger\Ledger;

/** What each person sees: prices, public impact, a household's wallet and grade, a collector's record, pickup requests. */
final class WasteService
{
    /** The build spec's Lagos family of five, used until a household's own mix is surveyed. */
    public const DEFAULT_MIX = ['organic_food' => 27, 'plastic' => 7, 'paper' => 6, 'metal' => 2, 'glass' => 2, 'residual' => 16];

    public function __construct(
        private WasteRepository $waste = new WasteRepository(),
        private ScoreService $scores = new ScoreService(),
    ) {
    }

    public function prices(): array
    {
        return array_map(fn ($m) => ['material' => $m, 'label' => WasteParams::LABELS[$m], 'kobo_per_kg' => WasteParams::koboPerKg($m)], WasteParams::MATERIALS);
    }

    public function impact(): array
    {
        $totals = Database::one("SELECT COALESCE(SUM(p.total_kg), 0) AS kg, COUNT(DISTINCT p.household_id) AS households, COUNT(*) AS pickups
            FROM waste_pickups p WHERE p.status = 'verified'");
        $grades = array_fill_keys(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 0);
        foreach (Database::all('SELECT grade, COUNT(*) AS n FROM waste_households GROUP BY grade') as $row) {
            $grades[$row['grade']] = (int) $row['n'];
        }
        return [
            'verified_kg' => round((float) $totals['kg'], 1),
            'co2e_avoided_kg' => round((float) Database::val("SELECT COALESCE(SUM(i.co2e_avoided_kg), 0) FROM waste_pickup_items i
                JOIN waste_pickups p ON p.id = i.pickup_id WHERE p.status = 'verified'"), 1),
            'paid_kobo' => (int) Database::val("SELECT COALESCE(SUM(amount_kobo), 0) FROM waste_payouts WHERE status = 'paid'"),
            'households' => (int) Database::val('SELECT COUNT(*) FROM waste_households'),
            'collectors' => (int) Database::val("SELECT COUNT(*) FROM waste_collectors WHERE kind = 'collector'"),
            'lots_sold' => (int) Database::val("SELECT COUNT(*) FROM waste_lots WHERE status = 'sold'"),
            'grade_distribution' => $grades,
            'pickups' => (int) $totals['pickups'],
            'lots_open' => (int) Database::val("SELECT COUNT(*) FROM waste_lots WHERE status = 'open'"),
            'params_version' => WasteParams::version(),
            'synthetic' => true,
        ];
    }

    /** A household that has not sorted before starts on the default mix, at grade G. */
    public function enrol(int $householdId): array
    {
        $household = $this->waste->household($householdId);
        if ($household) {
            return $household;
        }
        if (!Database::val('SELECT 1 FROM households WHERE id = ?', [$householdId])) {
            throw new HttpException(404, 'Household not found.');
        }
        $site = Database::one('SELECT area, lat, lon FROM sites WHERE household_id = ? ORDER BY id LIMIT 1', [$householdId]);
        Database::insertIgnore('waste_households', ['household_id' => $householdId, 'area' => $site['area'] ?? null, 'lat' => $site['lat'] ?? null,
            'lng' => $site['lon'] ?? null, 'monthly_mix' => jenc(self::DEFAULT_MIX), 'synthetic' => 0, 'created_at' => now_iso()]);
        return $this->waste->household($householdId);
    }

    public function mine(int $householdId): array
    {
        $h = $this->enrol($householdId);
        $byMaterial = array_map(fn ($r) => ['material' => $r['material'], 'label' => WasteParams::LABELS[$r['material']] ?? $r['material'],
            'kg' => round((float) $r['kg'], 2), 'kobo' => (int) $r['kobo']],
            Database::all("SELECT i.material, SUM(i.kg) AS kg, SUM(i.kobo) AS kobo FROM waste_pickup_items i JOIN waste_pickups p ON p.id = i.pickup_id
                WHERE p.household_id = ? AND p.status = 'verified' GROUP BY i.material ORDER BY SUM(i.kg) DESC", [$householdId]));
        $facts = $this->waste->pickupFacts('household_id', $householdId, gmdate('Y-m-d\TH:i:s\Z', time() - 12 * 604800));
        $weekly = [];
        $now = time();
        for ($i = 11; $i >= 0; $i--) {
            $weekly[$i] = ['week' => gmdate('Y-m-d', $now - ($i + 1) * 604800 + 86400), 'kg' => 0.0, 'grade' => null];
        }
        $last = null;
        foreach ($facts as $p) {
            $age = intdiv(max(0, $now - strtotime($p['created_at'])), 604800);
            if ($p['status'] === 'verified' && isset($weekly[$age])) {
                $weekly[$age]['kg'] = round($weekly[$age]['kg'] + (float) $p['total_kg'], 2);
                $weekly[$age]['grade'] = $p['grade'] ?? $weekly[$age]['grade'];
            }
        }
        $weekly = array_values($weekly);
        foreach ($weekly as &$w) { // a week without a pickup keeps the grade the household already had
            $w['grade'] ??= $last;
            $last = $w['grade'];
        }
        unset($w);
        $snapshot = $this->waste->latestSnapshot($householdId);
        $green = $this->scores->household($householdId);
        return [
            'name' => $h['name'],
            'grade' => $h['grade'],
            'grade_score' => round((float) $h['grade_score'], 1),
            'grade_before' => $snapshot['grade_before'] ?? 'G',
            'potential_grade' => 'A',
            'co2e_avoided_kg' => round((float) Database::val("SELECT COALESCE(SUM(i.co2e_avoided_kg), 0) FROM waste_pickup_items i
                JOIN waste_pickups p ON p.id = i.pickup_id WHERE p.household_id = ? AND p.status = 'verified'", [$householdId]), 1),
            'verified_kg' => round((float) Database::val("SELECT COALESCE(SUM(total_kg), 0) FROM waste_pickups WHERE household_id = ? AND status = 'verified'", [$householdId]), 1),
            'earned_kobo' => (int) Database::val("SELECT COALESCE(SUM(amount_kobo), 0) FROM waste_payouts WHERE household_id = ? AND status = 'paid'", [$householdId]),
            'by_material' => $byMaterial,
            'weekly' => $weekly,
            'pickups' => $this->pickupList('p.household_id = ?', [$householdId]),
            'green_score' => $green['score'],
            'green_parts' => $green['parts'],
            'monthly_mix' => jdec($h['monthly_mix']),
            'tips' => $this->tips($h, $byMaterial),
            'params_version' => $snapshot['params_version'] ?? WasteParams::version(),
            'synthetic' => (bool) $h['synthetic'],
        ];
    }

    private function tips(array $h, array $byMaterial): array
    {
        $sorted = array_column($byMaterial, 'kg', 'material');
        $tips = [];
        if (empty($sorted['paper']) || empty($sorted['plastic'])) {
            $tips[] = 'Sort plastics, cans and cartons for pickup';
        }
        if (empty($sorted['organic_food'])) {
            $tips[] = 'Compost food waste: the biggest climate win in Lagos';
        }
        return $tips;
    }

    public function collectorMine(int $userId): array
    {
        $c = $this->collectorFor($userId);
        $score = $this->scores->collector((int) $c['id']);
        $loan = $this->waste->loanForCollector((int) $c['id']);
        $offerOpen = $loan && in_array($loan['status'], ['offered', 'approved'], true);
        return [
            'id' => (int) $c['id'],
            'name' => $c['name'],
            'area' => $c['area'],
            'score' => $score['score'],
            'band' => $score['band'],
            'parts' => $score['parts'],
            'explain' => $score['explain'],
            'verified_kg' => $score['verified_kg'],
            'weeks_active' => $score['weeks_active'],
            'pickups' => $this->pickupList('p.collector_id = ?', [(int) $c['id']]),
            'sales' => array_map(fn ($s) => ['id' => (int) $s['id'], 'at' => $s['created_at'], 'aggregator_name' => $s['aggregator_name'],
                'material' => $s['material'], 'kg' => round((float) $s['kg'], 1), 'price_kobo' => (int) $s['price_kobo']],
                Database::all('SELECT s.*, a.name AS aggregator_name FROM waste_sales s JOIN waste_collectors a ON a.id = s.aggregator_id
                    WHERE s.collector_id = ? ORDER BY s.created_at DESC, s.id DESC LIMIT 20', [(int) $c['id']])),
            'loan_offer' => $offerOpen ? ['amount_kobo' => (int) $loan['principal_kobo'], 'term_weeks' => (int) $loan['term_weeks'],
                'purpose' => $loan['purpose'], 'illustrative' => true] : null,
            'loan' => $loan && $loan['status'] !== 'offered' ? self::presentLoan($loan) : null,
            'synthetic' => (bool) $c['synthetic'],
        ];
    }

    public function acceptLoan(int $userId): array
    {
        $c = $this->collectorFor($userId);
        $loan = $this->waste->loanForCollector((int) $c['id']) ?? throw new HttpException(404, 'There is no loan offer yet. Keep building your verified record.');
        $next = ['offered' => 'accepted', 'approved' => 'active'][$loan['status']] ?? throw new HttpException(409, 'You have already accepted this loan.');
        Database::tx(function () use ($loan, $next, $c) {
            if (Database::run('UPDATE waste_loans SET status = ?, updated_at = ? WHERE id = ? AND status = ?', [$next, now_iso(), $loan['id'], $loan['status']])->rowCount() !== 1) {
                throw new HttpException(409, 'The loan changed while you were deciding. Refresh and try again.');
            }
            Ledger::append('waste.loan.accepted', ['loan' => (int) $loan['id'], 'collector' => (int) $c['id'], 'principal_kobo' => (int) $loan['principal_kobo'], 'status' => $next]);
        });
        return $this->collectorMine($userId);
    }

    public static function presentLoan(array $loan): array
    {
        return ['id' => (int) $loan['id'], 'status' => $loan['status'], 'principal_kobo' => (int) $loan['principal_kobo'],
            'repaid_kobo' => (int) $loan['repaid_kobo'], 'term_weeks' => (int) $loan['term_weeks'], 'purpose' => $loan['purpose'], 'illustrative' => true];
    }

    public function collectorFor(int $userId): array
    {
        return $this->waste->collectorForUser($userId) ?? throw new HttpException(404, 'This login has no collector profile yet.');
    }

    private function pickupList(string $where, array $params, int $limit = 25): array
    {
        $rows = Database::all("SELECT p.*, c.name AS collector_name, h.name AS household_name,
                (SELECT status FROM waste_payouts WHERE pickup_id = p.id) AS payout_status
            FROM waste_pickups p JOIN waste_collectors c ON c.id = p.collector_id JOIN households h ON h.id = p.household_id
            WHERE $where ORDER BY p.created_at DESC, p.id DESC LIMIT $limit", $params);
        if (!$rows) {
            return [];
        }
        $items = [];
        $marks = implode(',', array_fill(0, count($rows), '?'));
        foreach (Database::all("SELECT * FROM waste_pickup_items WHERE pickup_id IN ($marks) ORDER BY id", array_column($rows, 'id')) as $i) {
            $items[$i['pickup_id']][] = $i;
        }
        return array_map(fn ($p) => PickupService::present($p, $items[$p['id']] ?? []) + [
            'collector_name' => $p['collector_name'], 'household_name' => $p['household_name'], 'payout_kobo' => (int) $p['payout_kobo'],
            'payout_status' => $p['payout_status'] ?? ($p['status'] === 'flagged' ? 'held' : 'none'),
            'fraud_flags' => array_column(jdec($p['fraud_flags']) ?? [], 'check')], $rows);
    }

    // Pickup requests

    public function createRequest(int $householdId, array $in): array
    {
        $this->enrol($householdId);
        $materials = array_values(array_unique(array_filter((array) ($in['materials'] ?? []), 'is_string')));
        if (!$materials || array_diff($materials, WasteParams::MATERIALS)) {
            throw new HttpException(422, 'Choose at least one material you have sorted.', ['materials']);
        }
        $date = substr(trim((string) ($in['preferred_date'] ?? '')), 0, 20);
        if ($date !== '' && strtotime($date) === false) {
            throw new HttpException(422, 'Choose a day for the pickup.', ['preferred_date']);
        }
        $id = (int) Database::insert('waste_pickup_requests', ['household_id' => $householdId, 'materials' => jenc($materials),
            'preferred_date' => $date ?: null, 'note' => substr(trim((string) ($in['note'] ?? '')), 0, 240) ?: null, 'status' => 'open', 'created_at' => now_iso()]);
        return $this->requests('r.id = ?', [$id])[0];
    }

    public function requestsFor(array $user): array
    {
        if ($user['role'] === 'household') {
            return $this->requests('r.household_id = ?', [(int) ($user['household_id'] ?? 0)]);
        }
        $c = $this->collectorFor((int) $user['id']);
        return $this->requests("(r.status = 'open' OR r.collector_id = ?)", [(int) $c['id']], true);
    }

    public function acceptRequest(int $userId, int $id): array
    {
        $c = $this->collectorFor($userId);
        if (!Database::val('SELECT 1 FROM waste_pickup_requests WHERE id = ?', [$id])) {
            throw new HttpException(404, 'Pickup request not found.');
        }
        $won = Database::run("UPDATE waste_pickup_requests SET status = 'accepted', collector_id = ?, accepted_at = ? WHERE id = ? AND status = 'open'",
            [(int) $c['id'], now_iso(), $id])->rowCount() === 1;
        if (!$won) {
            throw new HttpException(409, 'Another collector has already taken this pickup.');
        }
        return $this->requests('r.id = ?', [$id], true)[0];
    }

    private function requests(string $where, array $params, bool $forCollector = false): array
    {
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'household_id' => (int) $r['household_id'], 'household_name' => $r['household_name'],
            'area' => $r['area'], 'materials' => jdec($r['materials']) ?? [], 'preferred_date' => $r['preferred_date'], 'note' => $r['note'],
            'status' => $r['status'], 'collector_id' => $r['collector_id'] !== null ? (int) $r['collector_id'] : null,
            'collector_name' => $r['collector_name'], 'created_at' => $r['created_at']]
            + ($forCollector ? ['household_phone' => $r['phone'], 'lat' => $r['lat'] !== null ? (float) $r['lat'] : null,
                'lng' => $r['lng'] !== null ? (float) $r['lng'] : null] : []),
            Database::all("SELECT r.*, h.name AS household_name, h.phone, w.area, w.lat, w.lng, c.name AS collector_name
                FROM waste_pickup_requests r JOIN households h ON h.id = r.household_id
                LEFT JOIN waste_households w ON w.household_id = r.household_id LEFT JOIN waste_collectors c ON c.id = r.collector_id
                WHERE $where ORDER BY r.created_at DESC, r.id DESC LIMIT 100", $params));
    }
}
