<?php

namespace App\Services\Waste;

use App\Config\Database;
use App\Config\Settings;
use App\Core\HttpException;
use App\Models\WasteRepository;
use App\Services\Auth\PhoneAuthService;
use App\Services\Bank\Bank;
use App\Services\Bank\BankError;
use App\Services\Ledger\Ledger;

/**
 * A collector weighs and photographs a bag. The scale sets the weight, never the model. The order is fixed:
 * fraud checks, then the record, then the payout. One idempotency key pays at most once.
 */
final class PickupService
{
    public const GRADE_WINDOW_DAYS = 30;

    public function __construct(
        private WasteRepository $waste = new WasteRepository(),
        private ScoreService $scores = new ScoreService(),
    ) {
    }

    public function record(array $collector, array $in): array
    {
        $key = trim((string) ($in['idempotency_key'] ?? ''));
        if ($key === '' || strlen($key) > 80) {
            throw new HttpException(422, 'Send an idempotency_key of up to 80 characters.', ['idempotency_key']);
        }
        if ($existing = $this->waste->pickupByKey($key)) {
            if ((int) $existing['collector_id'] !== (int) $collector['id']) {
                throw new HttpException(409, 'That idempotency key was used by another collector.', ['idempotency_key']);
            }
            return $this->result($existing) + ['replayed' => true];
        }
        $household = $this->findHousehold($in);
        $items = $this->cleanItems($in['items'] ?? null);
        $photoHash = trim((string) ($in['photo_hash'] ?? ''));
        if ($photoHash === '' || strlen($photoHash) > 80) {
            throw new HttpException(422, 'Take a photo of the bag first.', ['photo_hash']);
        }
        $photoClass = isset($in['photo_class']) && $in['photo_class'] !== '' ? (string) $in['photo_class'] : null;
        $confidence = isset($in['photo_confidence']) && is_numeric($in['photo_confidence']) ? (float) $in['photo_confidence'] : null;
        $confirmed = !empty($in['confirmed_by_collector']);
        if (!$confirmed && WasteFraud::needsConfirmation($photoClass, $confidence, array_column($items, 'material'))) {
            throw new HttpException(422, 'The photo check is not sure what is in the bag. Confirm the materials to continue.', ['confirmed_by_collector']);
        }
        $lat = isset($in['lat']) && is_numeric($in['lat']) ? (float) $in['lat'] : null;
        $lng = isset($in['lng']) && is_numeric($in['lng']) ? (float) $in['lng'] : null;
        $requestId = !empty($in['request_id']) ? (int) $in['request_id'] : null;
        if ($requestId && !Database::val('SELECT 1 FROM waste_pickup_requests WHERE id = ? AND household_id = ?', [$requestId, $household['id']])) {
            throw new HttpException(422, 'That pickup request belongs to another household.', ['request_id']);
        }

        // Every check runs before a kobo moves.
        $totalKg = round(array_sum(array_column($items, 'kg')), 3);
        $flags = [
            ...WasteFraud::duplicatePhoto($photoHash, $this->waste->photoSeen($photoHash)),
            ...WasteFraud::weightPlausibility($items),
            ...WasteFraud::spike($this->waste->householdHistoryKg((int) $household['id']), $totalKg),
            ...WasteFraud::gps($lat, $lng, self::num($household['lat']), self::num($household['lng'])),
        ];
        $before = $this->scores->collector((int) $collector['id'])['score'];
        try {
            $stored = Database::tx(fn () => $this->store($household, (int) $collector['id'], $items, [
                'request_id' => $requestId, 'photo_hash' => $photoHash, 'photo_class' => $photoClass, 'photo_confidence' => $confidence,
                'confirmed_by_collector' => $confirmed, 'lat' => $lat, 'lng' => $lng, 'flags' => $flags, 'idempotency_key' => $key,
                'collector_score_before' => $before, 'at' => now_iso(), 'synthetic' => 0]));
        } catch (\PDOException $e) {
            if ($raced = $this->waste->pickupByKey($key)) {
                return $this->result($raced) + ['replayed' => true];
            }
            throw $e;
        }
        $id = $stored['id'];
        if (!$flags) {
            $this->pay($id, $household, $stored['total_kobo'], $key);
            if ($requestId) {
                Database::run("UPDATE waste_pickup_requests SET status = 'done' WHERE id = ?", [$requestId]);
            }
        }
        $after = $this->scores->collector((int) $collector['id'])['score'];
        Database::run('UPDATE waste_pickups SET collector_score_after = ? WHERE id = ?', [$after, $id]);
        $this->scores->ensureOffer((int) $collector['id'], $after);
        Ledger::append($flags ? 'waste.pickup.flagged' : 'waste.pickup.verified', ['pickup' => $id, 'household' => (int) $household['id'],
            'collector' => (int) $collector['id'], 'kg' => $totalKg, 'payout_kobo' => $flags ? 0 : $stored['total_kobo'],
            'photo_hash' => $photoHash, 'flags' => array_column($flags, 'check'), 'grade' => $stored['grade']['grade'],
            'params_version' => WasteParams::version()]);
        return $this->result($this->waste->pickup($id));
    }

    /**
     * Writes the pickup, its items and, when it passed the checks, the grade snapshot. Shared with the demo seeder.
     * Must run inside a transaction. Returns ['id', 'total_kobo', 'grade' => snapshot].
     */
    public function store(array $household, int $collectorId, array $items, array $meta): array
    {
        $flags = $meta['flags'] ?? [];
        $priced = WastePricing::price($items);
        $at = $meta['at'];
        $id = (int) Database::insert('waste_pickups', [
            'household_id' => (int) $household['id'], 'collector_id' => $collectorId, 'request_id' => $meta['request_id'] ?? null,
            'photo_hash' => $meta['photo_hash'] ?? null, 'photo_class' => $meta['photo_class'] ?? null,
            'photo_confidence' => $meta['photo_confidence'] ?? null, 'confirmed_by_collector' => empty($meta['confirmed_by_collector']) ? 0 : 1,
            'lat' => $meta['lat'] ?? null, 'lng' => $meta['lng'] ?? null, 'total_kg' => round(array_sum(array_column($items, 'kg')), 3),
            'payout_kobo' => $flags ? 0 : $priced['total_kobo'], 'status' => $flags ? 'flagged' : 'verified',
            'fraud_flags' => jenc($flags), 'collector_score_before' => $meta['collector_score_before'] ?? null,
            'idempotency_key' => $meta['idempotency_key'], 'prices_version' => $priced['prices_version'],
            'synthetic' => $meta['synthetic'] ?? 0, 'created_at' => $at,
        ]);
        foreach ($items as $n => $item) {
            $mis = (float) ($item['missorted_kg'] ?? 0.0);
            Database::insert('waste_pickup_items', ['pickup_id' => $id, 'material' => $item['material'], 'kg' => $item['kg'],
                'missorted_kg' => $mis, 'kobo' => $flags ? 0 : $priced['lines'][$n]['kobo'],
                'co2e_avoided_kg' => $flags ? 0 : round(max(0.0, $item['kg'] - $mis) * WasteGrade::avoidedPerKg($item['material']), 3)]);
        }
        $beforeGrade = ['grade' => $household['grade'], 'score' => (float) $household['grade_score']];
        if ($flags) {
            return ['id' => $id, 'total_kobo' => 0, 'grade' => $beforeGrade];
        }
        $grade = $this->gradeAt($household, $at);
        Database::insert('waste_grade_snapshots', ['household_id' => (int) $household['id'], 'pickup_id' => $id,
            'score' => $grade['score'], 'grade' => $grade['grade'], 'score_before' => $beforeGrade['score'], 'grade_before' => $beforeGrade['grade'],
            'e_baseline' => $grade['e_baseline'], 'e_actual' => $grade['e_actual'], 'e_best' => $grade['e_best'],
            'co2e_avoided_kg' => $grade['co2e_avoided_kg'], 'params_version' => $grade['params_version'], 'created_at' => $at]);
        Database::run('UPDATE waste_households SET grade = ?, grade_score = ? WHERE household_id = ?', [$grade['grade'], $grade['score'], $household['id']]);
        return ['id' => $id, 'total_kobo' => $priced['total_kobo'], 'grade' => $grade];
    }

    /** The household's grade from what it sorted in the 30 days up to $at, against its monthly mix. */
    public function gradeAt(array $household, string $at): array
    {
        $from = gmdate('Y-m-d\TH:i:s\Z', strtotime($at) - self::GRADE_WINDOW_DAYS * 86400);
        [$sorted, $missorted] = $this->waste->sortedBetween((int) $household['id'], $from, $at);
        return WasteGrade::forMonth(jdec($household['monthly_mix']) ?? [], $sorted, $missorted);
    }

    /** Pays the household's wallet once. The row is created before the bank is called, keyed on the pickup's key. */
    private function pay(int $pickupId, array $household, int $kobo, string $pickupKey): void
    {
        if ($kobo <= 0) {
            return;
        }
        $digest = hash('sha256', 'waste-pickup:' . $pickupKey);
        $key = 'wp-' . substr($digest, 0, 40);
        $reference = 'KXW-' . strtoupper(substr($digest, 0, 16));
        Database::insertIgnore('waste_payouts', ['pickup_id' => $pickupId, 'household_id' => (int) $household['id'], 'amount_kobo' => $kobo,
            'idempotency_key' => $key, 'reference' => $reference, 'status' => 'pending']);
        $row = Database::one('SELECT * FROM waste_payouts WHERE idempotency_key = ?', [$key]);
        if (!$row || $row['status'] === 'paid') {
            return;
        }
        $bank = Bank::client();
        try {
            $wallet = $household['wallet_id'];
            if (!$wallet) {
                $wallet = $bank->createWallet($household['name'], (string) $household['phone'], 'hh-waste-' . $household['id']);
                Database::run('UPDATE households SET wallet_id = ? WHERE id = ?', [$wallet, $household['id']]);
            }
            $response = $bank->fundWallet($wallet, Settings::OPERATING_ACCOUNT, $kobo, $reference, $key);
            $status = Bank::outcome($response);
        } catch (BankError $e) {
            error_log("waste payout $reference: {$e->getMessage()}");
            $response = ['error' => $e->getMessage()];
            $status = 'pending'; // unknown outcome: the same key is replayed later, never a new one
        }
        Database::update('waste_payouts', (int) $row['id'], ['status' => $status, 'sent_at' => now_iso(), 'bank_response' => jenc($response)]);
        Ledger::append('waste.payout', ['pickup' => $pickupId, 'household' => (int) $household['id'], 'amount_kobo' => $kobo,
            'status' => $status, 'ref' => $reference]);
    }

    /** The contract's response, rebuilt from the stored rows so a replay returns the same thing. */
    public function result(array $pickup): array
    {
        $id = (int) $pickup['id'];
        $flags = jdec($pickup['fraud_flags']) ?? [];
        $payout = $this->waste->payoutForPickup($id);
        $snapshot = $this->waste->snapshotForPickup($id);
        $household = $this->waste->household((int) $pickup['household_id']);
        $current = ['grade' => $household['grade'], 'score' => (float) $household['grade_score']];
        return [
            'pickup' => self::present($pickup, $this->waste->items($id)) + ['household_id' => (int) $pickup['household_id'],
                'household_name' => $household['name'], 'collector_id' => (int) $pickup['collector_id']],
            'fraud' => ['passed' => !$flags, 'flags' => array_column($flags, 'check'), 'details' => $flags],
            'payout' => $payout ? ['kobo' => (int) $payout['amount_kobo'], 'status' => $payout['status'], 'reference' => $payout['reference']] : null,
            'household_grade' => $snapshot
                ? ['before' => $snapshot['grade_before'], 'after' => $snapshot['grade'], 'score_before' => (float) $snapshot['score_before'],
                    'score_after' => (float) $snapshot['score'], 'co2e_avoided_kg' => (float) $snapshot['co2e_avoided_kg'], 'params_version' => $snapshot['params_version']]
                : ['before' => $current['grade'], 'after' => $current['grade'], 'score_before' => $current['score'], 'score_after' => $current['score']],
            'collector_score' => ['before' => self::num($pickup['collector_score_before']), 'after' => self::num($pickup['collector_score_after'])],
        ];
    }

    public static function present(array $pickup, array $items): array
    {
        return ['id' => (int) $pickup['id'], 'at' => $pickup['created_at'], 'status' => $pickup['status'],
            'total_kg' => round((float) $pickup['total_kg'], 2), 'photo_hash' => $pickup['photo_hash'],
            'items' => array_map(fn ($i) => ['material' => $i['material'], 'kg' => round((float) $i['kg'], 2),
                'missorted' => (float) $i['missorted_kg'] > 0, 'missorted_kg' => round((float) $i['missorted_kg'], 2), 'kobo' => (int) $i['kobo']], $items),
            'synthetic' => (bool) $pickup['synthetic']];
    }

    private function findHousehold(array $in): array
    {
        if (!empty($in['household_id'])) {
            $household = $this->waste->household((int) $in['household_id']);
        } elseif (!empty($in['household_phone'])) {
            $household = $this->waste->householdByPhone(PhoneAuthService::normalise((string) $in['household_phone']));
        } else {
            throw new HttpException(422, 'Send the household phone number.', ['household_phone']);
        }
        return $household ?? throw new HttpException(404, 'No household is registered for recycling with that number.');
    }

    private function cleanItems($raw): array
    {
        if (!is_array($raw) || !$raw) {
            throw new HttpException(422, 'Add at least one weighed material.', ['items']);
        }
        $items = [];
        foreach ($raw as $item) {
            $material = is_array($item) ? (string) ($item['material'] ?? '') : '';
            $kg = is_array($item) && is_numeric($item['kg'] ?? null) ? round((float) $item['kg'], 3) : 0.0;
            if (!in_array($material, WasteParams::MATERIALS, true) || $kg <= 0 || $kg > 1000) {
                throw new HttpException(422, 'Each item needs a known material and a weight in kg from the scale.', ['items']);
            }
            $mis = is_numeric($item['missorted_kg'] ?? null) ? max(0.0, min($kg, round((float) $item['missorted_kg'], 3))) : 0.0;
            $items[] = ['material' => $material, 'kg' => $kg, 'missorted_kg' => $mis];
        }
        return $items;
    }

    private static function num($value): ?float
    {
        return $value === null ? null : (float) $value;
    }
}
