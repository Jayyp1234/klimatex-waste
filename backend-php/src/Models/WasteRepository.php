<?php

namespace App\Models;

use App\Config\Database;

/** Reads and writes for the recycling stream. Pickups, items, payouts and snapshots are only ever inserted. */
final class WasteRepository
{
    public function household(int $id): ?array
    {
        return Database::one('SELECT h.id, h.name, h.phone, h.wallet_id, w.* FROM households h
            JOIN waste_households w ON w.household_id = h.id WHERE h.id = ?', [$id]);
    }

    public function householdByPhone(string $phone): ?array
    {
        $id = Database::val('SELECT h.id FROM households h JOIN waste_households w ON w.household_id = h.id WHERE h.phone = ?', [$phone]);
        return $id ? $this->household((int) $id) : null;
    }

    public function collector(int $id): ?array
    {
        return Database::one('SELECT * FROM waste_collectors WHERE id = ?', [$id]);
    }

    public function collectorForUser(int $userId): ?array
    {
        return Database::one('SELECT * FROM waste_collectors WHERE user_id = ?', [$userId]);
    }

    public function pickup(int $id): ?array
    {
        return Database::one('SELECT * FROM waste_pickups WHERE id = ?', [$id]);
    }

    public function pickupByKey(string $key): ?array
    {
        return Database::one('SELECT * FROM waste_pickups WHERE idempotency_key = ?', [$key]);
    }

    public function items(int $pickupId): array
    {
        return Database::all('SELECT * FROM waste_pickup_items WHERE pickup_id = ? ORDER BY id', [$pickupId]);
    }

    public function photoSeen(string $hash): bool
    {
        return (bool) Database::val('SELECT 1 FROM waste_pickups WHERE photo_hash = ? LIMIT 1', [$hash]);
    }

    /** Totals of a household's earlier verified pickups, oldest first. */
    public function householdHistoryKg(int $householdId): array
    {
        return array_map('floatval', array_column(Database::all(
            "SELECT total_kg FROM waste_pickups WHERE household_id = ? AND status = 'verified' ORDER BY created_at", [$householdId]), 'total_kg'));
    }

    /** Good kilos per material, and missorted kilos, from verified pickups in a window. */
    public function sortedBetween(int $householdId, string $from, string $to): array
    {
        $sorted = [];
        $missorted = 0.0;
        foreach (Database::all("SELECT i.material, SUM(i.kg - i.missorted_kg) AS good, SUM(i.missorted_kg) AS mis
                FROM waste_pickup_items i JOIN waste_pickups p ON p.id = i.pickup_id
                WHERE p.household_id = ? AND p.status = 'verified' AND p.created_at > ? AND p.created_at <= ? GROUP BY i.material",
            [$householdId, $from, $to]) as $row) {
            $sorted[$row['material']] = (float) $row['good'];
            $missorted += (float) $row['mis'];
        }
        return [$sorted, $missorted];
    }

    public function latestSnapshot(int $householdId): ?array
    {
        return Database::one('SELECT * FROM waste_grade_snapshots WHERE household_id = ? ORDER BY id DESC LIMIT 1', [$householdId]);
    }

    public function payoutForPickup(int $pickupId): ?array
    {
        return Database::one('SELECT * FROM waste_payouts WHERE pickup_id = ?', [$pickupId]);
    }

    public function snapshotForPickup(int $pickupId): ?array
    {
        return Database::one('SELECT * FROM waste_grade_snapshots WHERE pickup_id = ?', [$pickupId]);
    }

    /** One row per pickup with its item sums, for a household or a collector, since a date. */
    public function pickupFacts(string $column, int $id, string $since): array
    {
        return Database::all("SELECT p.id, p.created_at, p.status, p.total_kg, p.payout_kobo,
                (SELECT COALESCE(SUM(missorted_kg), 0) FROM waste_pickup_items WHERE pickup_id = p.id) AS missorted_kg,
                (SELECT COALESCE(SUM(co2e_avoided_kg), 0) FROM waste_pickup_items WHERE pickup_id = p.id) AS co2e_avoided_kg,
                (SELECT status FROM waste_payouts WHERE pickup_id = p.id) AS payout_status,
                (SELECT score FROM waste_grade_snapshots WHERE pickup_id = p.id) AS grade_score,
                (SELECT grade FROM waste_grade_snapshots WHERE pickup_id = p.id) AS grade
            FROM waste_pickups p WHERE p.$column = ? AND p.created_at >= ? ORDER BY p.created_at", [$id, $since]);
    }

    public function loanForCollector(int $collectorId): ?array
    {
        return Database::one('SELECT * FROM waste_loans WHERE collector_id = ?', [$collectorId]);
    }
}
