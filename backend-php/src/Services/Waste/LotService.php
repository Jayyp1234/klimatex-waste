<?php

namespace App\Services\Waste;

use App\Config\Database;
use App\Config\Settings;
use App\Core\HttpException;
use App\Services\Bank\Bank;
use App\Services\Ledger\Ledger;

/**
 * Recovery lots: a month of one material, traceable to the pickups it came from (for producers' EPR reporting).
 * An item joins at most one lot. A bought lot is locked.
 */
final class LotService
{
    private const CODES = ['plastic' => 'PLA', 'paper' => 'PAP', 'metal' => 'MET', 'glass' => 'GLA', 'organic_food' => 'FOO',
        'organic_garden' => 'GAR', 'ewaste' => 'EWA'];

    /** Puts every verified, unassigned item of the month into one new lot per material. */
    public function build(string $month, bool $synthetic = false): array
    {
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
            throw new HttpException(422, 'Month must look like 2026-11.', ['month']);
        }
        return Database::tx(function () use ($month, $synthetic) {
            Database::lock('waste_lots');
            $built = [];
            foreach (WasteParams::MATERIALS as $material) {
                $items = Database::all("SELECT i.id, i.pickup_id, i.kg, i.missorted_kg, i.co2e_avoided_kg FROM waste_pickup_items i
                    JOIN waste_pickups p ON p.id = i.pickup_id
                    WHERE i.lot_id IS NULL AND i.material = ? AND p.status = 'verified' AND substr(p.created_at, 1, 7) = ?", [$material, $month]);
                $kg = round(array_sum(array_map(fn ($i) => $i['kg'] - $i['missorted_kg'], $items)), 2);
                if ($kg <= 0) {
                    continue;
                }
                $n = (int) Database::val('SELECT COUNT(*) FROM waste_lots WHERE material = ? AND month = ?', [$material, $month]) + 1;
                $serial = sprintf('KXW-%s-%s-%03d', self::CODES[$material], str_replace('-', '', $month), $n);
                $lot = (int) Database::insert('waste_lots', ['serial' => $serial, 'material' => $material, 'kg' => $kg,
                    'price_kobo' => WastePricing::lotPrice($material, $kg), 'status' => 'open', 'month' => $month,
                    'pickups_count' => count(array_unique(array_column($items, 'pickup_id'))),
                    'co2e_avoided_kg' => round(array_sum(array_column($items, 'co2e_avoided_kg')), 2),
                    'prices_version' => WasteParams::pricesVersion(), 'synthetic' => $synthetic ? 1 : 0, 'created_at' => now_iso()]);
                $marks = implode(',', array_fill(0, count($items), '?'));
                $joined = Database::run("UPDATE waste_pickup_items SET lot_id = ? WHERE lot_id IS NULL AND id IN ($marks)",
                    [$lot, ...array_column($items, 'id')])->rowCount();
                if ($joined !== count($items)) {
                    throw new HttpException(409, 'Another lot build is running. Try again.');
                }
                $hash = Ledger::append('waste.lot.built', ['serial' => $serial, 'material' => $material, 'kg' => $kg, 'month' => $month,
                    'items' => count($items), 'items_hash' => hash('sha256', jenc(array_map('intval', array_column($items, 'id'))))]);
                Database::run('UPDATE waste_lots SET built_hash = ? WHERE id = ?', [$hash, $lot]);
                $built[] = $this->present(Database::one('SELECT * FROM waste_lots WHERE id = ?', [$lot]));
            }
            return ['month' => $month, 'built' => count($built), 'lots' => $built];
        });
    }

    /** The first buyer to get here owns the lot; everyone after is told it is sold. */
    public function buy(int $lotId, int $buyerUserId, string $buyerName, bool $charge = true): array
    {
        return Database::tx(function () use ($lotId, $buyerUserId, $buyerName, $charge) {
            $lot = Database::one('SELECT * FROM waste_lots WHERE id = ?', [$lotId]) ?? throw new HttpException(404, 'Lot not found.');
            $reference = 'KXWLOT-' . $lot['id'] . '-' . substr(hash('sha256', $lot['serial']), 0, 10);
            $locked = Database::run("UPDATE waste_lots SET status = 'sold', buyer_user_id = ?, buyer_name = ?, bought_at = ?, payment_reference = ?
                WHERE id = ? AND status = 'open'", [$buyerUserId, $buyerName, now_iso(), $reference, $lotId])->rowCount() === 1;
            if (!$locked) {
                throw new HttpException(409, 'This lot has already been bought.');
            }
            if ($charge) {
                // Checkout with the sandbox test card, as the credit marketplace does. A failure rolls the lock back.
                $bank = Bank::client();
                $bank->createCheckout(Settings::REGISTRY_MERCHANT, (int) $lot['price_kobo'], $reference, "Recovery lot {$lot['serial']}",
                    Settings::publicBase() . '/app/buyer', ['name' => $buyerName], ['lot' => $lot['serial']]);
                $bank->payWithTestCard($reference);
                if (Bank::outcome($bank->verifyPayment($reference)) !== 'paid') {
                    throw new HttpException(402, 'The payment did not go through. The lot is still available.');
                }
            }
            $hash = Ledger::append('waste.lot.sold', ['serial' => $lot['serial'], 'buyer' => $buyerName, 'price_kobo' => (int) $lot['price_kobo'],
                'kg' => (float) $lot['kg'], 'ref' => $reference]);
            Database::run('UPDATE waste_lots SET sold_hash = ? WHERE id = ?', [$hash, $lotId]);
            return $this->detail($lotId);
        });
    }

    public function all(array $filters = []): array
    {
        $where = [];
        $params = [];
        foreach (['status', 'material', 'month'] as $key) {
            if (!empty($filters[$key])) {
                $where[] = "$key = ?";
                $params[] = (string) $filters[$key];
            }
        }
        $sql = 'SELECT * FROM waste_lots' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY month DESC, material, id';
        return array_map(fn ($lot) => $this->present($lot), Database::all($sql, $params));
    }

    public function detail(int $id): array
    {
        $lot = Database::one('SELECT * FROM waste_lots WHERE id = ?', [$id]) ?? throw new HttpException(404, 'Lot not found.');
        return $this->withItems($lot);
    }

    /** Public proof for one lot: where every kilo came from, and its two entries in the hash-chained ledger. */
    public function verify(string $serial): array
    {
        $lot = Database::one('SELECT * FROM waste_lots WHERE serial = ?', [$serial]) ?? throw new HttpException(404, 'No lot has that serial.');
        $entry = function (?string $hash) {
            $e = $hash ? Database::one('SELECT id, ts, event_type, prev_hash, hash FROM ledger WHERE hash = ?', [$hash]) : null;
            return $e ? ['entry' => (int) $e['id'], 'at' => $e['ts'], 'type' => $e['event_type'], 'hash' => $e['hash'], 'prev_hash' => $e['prev_hash']] : null;
        };
        $chain = Ledger::verify();
        return $this->withItems($lot) + ['ledger' => ['built' => $entry($lot['built_hash']), 'sold' => $entry($lot['sold_hash']),
            'chain_ok' => (bool) $chain['ok'], 'entries' => $chain['entries'] ?? null, 'root' => $chain['root'] ?? null],
            'note' => 'CO2e avoided is an estimate from IPCC factors. It is not a carbon or plastic credit.'];
    }

    private function withItems(array $lot): array
    {
        $rows = Database::all('SELECT i.id, i.pickup_id, i.kg, i.missorted_kg, i.co2e_avoided_kg, p.created_at, p.photo_hash, p.household_id,
                c.id AS collector_id, c.name AS collector_name, c.area
            FROM waste_pickup_items i JOIN waste_pickups p ON p.id = i.pickup_id JOIN waste_collectors c ON c.id = p.collector_id
            WHERE i.lot_id = ? ORDER BY p.created_at, i.id', [$lot['id']]);
        $collectors = [];
        $items = [];
        foreach ($rows as $r) {
            $kg = round($r['kg'] - $r['missorted_kg'], 2);
            $items[] = ['pickup_id' => (int) $r['pickup_id'], 'at' => $r['created_at'], 'kg' => $kg,
                'household_ref' => sprintf('HH-%04d', $r['household_id']), 'collector_id' => (int) $r['collector_id'],
                'collector_name' => $r['collector_name'], 'photo_hash' => $r['photo_hash'], 'co2e_avoided_kg' => round((float) $r['co2e_avoided_kg'], 2)];
            $c = &$collectors[$r['collector_id']];
            $c ??= ['id' => (int) $r['collector_id'], 'name' => $r['collector_name'], 'area' => $r['area'], 'kg' => 0.0, 'pickups' => []];
            $c['kg'] += $kg;
            $c['pickups'][$r['pickup_id']] = true;
            unset($c);
        }
        $collectors = array_map(fn ($c) => ['kg' => round($c['kg'], 2), 'pickups' => count($c['pickups'])] + $c, array_values($collectors));
        usort($collectors, fn ($a, $b) => $b['kg'] <=> $a['kg']);
        return ['lot' => $this->present($lot), 'items' => $items, 'collectors' => $collectors];
    }

    public function present(array $lot): array
    {
        return ['id' => (int) $lot['id'], 'serial' => $lot['serial'], 'material' => $lot['material'],
            'label' => WasteParams::LABELS[$lot['material']] ?? $lot['material'], 'kg' => round((float) $lot['kg'], 2),
            'price_kobo' => (int) $lot['price_kobo'], 'status' => $lot['status'], 'month' => $lot['month'],
            'pickups_count' => (int) $lot['pickups_count'], 'co2e_avoided_kg' => round((float) $lot['co2e_avoided_kg'], 2),
            'buyer_name' => $lot['buyer_name'], 'bought_at' => $lot['bought_at'], 'illustrative_price' => true,
            'synthetic' => (bool) $lot['synthetic']];
    }
}
