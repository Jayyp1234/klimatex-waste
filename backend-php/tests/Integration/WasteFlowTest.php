<?php

namespace Tests\Integration;

use App\Config\Database;
use App\Models\KvStore;
use App\Services\Ledger\Ledger;
use App\Services\Simulator\WasteSeeder;
use Tests\Support\ApiTestCase;

final class WasteFlowTest extends ApiTestCase
{
    private const ADAEZE = '0700 001 0012';
    /** The rest of the spec's recyclables: with her three small pickups this is exactly the worked example. */
    private const FULL_BAG = [['material' => 'plastic', 'kg' => 4], ['material' => 'paper', 'kg' => 6], ['material' => 'metal', 'kg' => 1], ['material' => 'glass', 'kg' => 1]];

    protected function setUp(): void
    {
        parent::setUp();
        WasteSeeder::seed();
    }

    private function pickup(array $overrides = [], string $key = 'key-1'): \App\Core\Response
    {
        return $this->call('POST', '/api/waste/pickups', $overrides + ['household_phone' => self::ADAEZE, 'items' => self::FULL_BAG,
            'photo_hash' => "photo-$key", 'photo_class' => 'plastic', 'photo_confidence' => 0.93, 'idempotency_key' => $key], 'collector');
    }

    private function walletBalance(): int
    {
        $wallet = Database::val("SELECT wallet_id FROM households WHERE name = 'Adaeze'");
        return (int) (jdec(KvStore::get('mock_bank'))['wallets'][$wallet] ?? 0);
    }

    public function testASeededDatabaseAnswersThePublicScreensAndIsLabelledSynthetic(): void
    {
        $prices = $this->call('GET', '/api/waste/prices');
        $this->assertSame(200, $prices->status);
        $this->assertTrue($prices->body['meta']['illustrative']);
        $this->assertSame(['plastic', 'paper', 'metal', 'glass', 'organic_food', 'organic_garden', 'ewaste'], array_column($prices->body['data'], 'material'));
        $this->assertSame(15000, $prices->body['data'][0]['kobo_per_kg']);

        $impact = $this->call('GET', '/api/waste/impact')->body['data'];
        $this->assertTrue($impact['synthetic']);
        $this->assertSame(41, $impact['households']);
        $this->assertSame(6, $impact['collectors']);
        $this->assertSame(41, array_sum($impact['grade_distribution']));
        $this->assertSame(['A', 'B', 'C', 'D', 'E', 'F', 'G'], array_keys($impact['grade_distribution']));
        $this->assertGreaterThanOrEqual(5, count(array_filter($impact['grade_distribution'])), 'a spread of grades');
        $this->assertGreaterThan(0, $impact['lots_sold']);
        $this->assertIsInt($impact['paid_kobo']);

        $lots = $this->call('GET', '/api/waste/lots')->body['data'];
        $this->assertNotEmpty(array_filter($lots, fn ($l) => $l['status'] === 'sold'));
        $this->assertNotEmpty(array_filter($lots, fn ($l) => $l['status'] === 'open'));
        $this->assertSame(0, (int) Database::val('SELECT COUNT(*) FROM waste_pickups WHERE synthetic = 0'), 'everything seeded is flagged synthetic');
        $this->assertSame(0, (int) Database::val('SELECT COUNT(*) FROM waste_grade_snapshots WHERE params_version IS NULL OR params_version <> ?', ['v1']));
        $this->assertTrue(Ledger::verify()['ok']);

        $this->assertSame(['seeded' => false, 'reason' => 'already seeded'], array_slice(WasteSeeder::seed(), 0, 2), 'seeding twice changes nothing');
    }

    public function testEachRoleOnlyReachesItsOwnScreens(): void
    {
        $this->assertSame(401, $this->call('GET', '/api/waste/mine')->status);
        $this->assertSame(403, $this->call('GET', '/api/waste/mine', null, 'collector')->status);
        $this->assertSame(403, $this->call('POST', '/api/waste/pickups', [], 'household')->status);
        $this->assertSame(403, $this->call('GET', '/api/waste/lender/portfolio', null, 'collector')->status);
        $this->assertSame(403, $this->call('POST', '/api/waste/lots/build', ['month' => '2026-11'], 'buyer')->status);
        $this->assertSame(403, $this->call('POST', '/api/waste/lots/1/buy', null, 'household')->status);
        $this->assertSame(403, $this->call('POST', '/api/waste/lender/loans/1/approve', null, 'collector')->status);
        $this->assertSame(200, $this->call('GET', '/api/waste/lender/portfolio', null, 'admin')->status);
    }

    public function testTheDemoFlowFromPickupToVerifiedLot(): void
    {
        $before = $this->call('GET', '/api/waste/mine', null, 'household')->body['data'];
        $this->assertSame('G', $before['grade']);
        $this->assertCount(3, $before['pickups']);
        $scoreBefore = $this->call('GET', '/api/waste/collector/mine', null, 'collector')->body['data'];
        $this->assertSame('Tunde Bakare', $scoreBefore['name']);

        // Collector weighs and photographs the bag: checks pass, the household is paid, the grade moves G -> E.
        $response = $this->pickup(['lat' => $this->adaezeHome()[0], 'lng' => $this->adaezeHome()[1]]);
        $this->assertSame(200, $response->status, jenc($response->body));
        $result = $response->body['data'];
        $this->assertTrue($result['fraud']['passed']);
        $this->assertSame([], $result['fraud']['flags']);
        $this->assertSame(['kobo' => 130200, 'status' => 'paid'], array_slice($result['payout'], 0, 2));
        $this->assertSame(130200, $this->walletBalance(), 'the wallet at the bank holds exactly this payout');
        $this->assertSame('G', $result['household_grade']['before']);
        $this->assertSame('E', $result['household_grade']['after']);
        $this->assertSame(53.0, round($result['household_grade']['score_after']), 'the spec\'s worked example');
        $this->assertSame('v1', Database::val('SELECT params_version FROM waste_grade_snapshots WHERE pickup_id = ?', [$result['pickup']['id']]));

        $mine = $this->call('GET', '/api/waste/mine', null, 'household')->body['data'];
        $this->assertSame('E', $mine['grade']);
        $this->assertSame('G', $mine['grade_before']);
        $this->assertSame($before['earned_kobo'] + 130200, $mine['earned_kobo']);
        $this->assertSame($result['pickup']['id'], $mine['pickups'][0]['id']);
        $this->assertSame('paid', $mine['pickups'][0]['payout_status']);
        $this->assertSame('Tunde Bakare', $mine['pickups'][0]['collector_name']);
        $this->assertEqualsWithDelta($before['co2e_avoided_kg'] + 4 * 0.91 + 6 * 2.24, $mine['co2e_avoided_kg'], 0.11);

        // The collector's score rises with the verified kilos, and it has earned a loan offer.
        $this->assertGreaterThan($result['collector_score']['before'], $result['collector_score']['after']);
        $collector = $this->call('GET', '/api/waste/collector/mine', null, 'collector')->body['data'];
        $this->assertSame($result['collector_score']['after'], $collector['score']);
        $this->assertGreaterThan($scoreBefore['verified_kg'], $collector['verified_kg']);
        $this->assertSame(['amount_kobo' => 85000000, 'term_weeks' => 52, 'purpose' => 'Cargo tricycle for collection rounds', 'illustrative' => true], $collector['loan_offer']);
        $this->assertNull($collector['loan']);
        $this->assertNotEmpty($collector['sales']);

        // The lender sees him as green but invisible to formal finance, and the collector takes the offer.
        $portfolio = $this->call('GET', '/api/waste/lender/portfolio', null, 'lender')->body['data'];
        $this->assertSame('fallback', $portfolio['model']['source'], 'no ML service in tests, and it says so');
        $this->assertNull($portfolio['model']['auc']);
        $this->assertSame(count($portfolio['people']), array_sum($portfolio['quadrants']));
        $tunde = array_values(array_filter($portfolio['people'], fn ($p) => $p['name'] === 'Tunde Bakare'))[0];
        $this->assertSame('green_invisible', $tunde['quadrant']);
        $this->assertSame('offered', $tunde['loan_status']);
        $accepted = $this->call('POST', '/api/waste/collector/loan/accept', null, 'collector')->body['data'];
        $this->assertNull($accepted['loan_offer']);
        $this->assertSame('accepted', $accepted['loan']['status']);
        $approved = $this->call('POST', "/api/waste/lender/loans/{$tunde['loan_id']}/approve", null, 'lender');
        $this->assertSame(200, $approved->status, jenc($approved->body));
        $this->assertSame('active', $approved->body['data']['status']);
        $this->assertSame(409, $this->call('POST', "/api/waste/lender/loans/{$tunde['loan_id']}/approve", null, 'lender')->status);

        // This month's plastic becomes a lot, a producer buys it, and anyone can verify it.
        $built = $this->call('POST', '/api/waste/lots/build', ['month' => gmdate('Y-m')], 'admin')->body['data'];
        $plastic = array_values(array_filter($built['lots'], fn ($l) => $l['material'] === 'plastic'))[0];
        $this->assertSame('open', $plastic['status']);
        $detail = $this->call('GET', "/api/waste/lots/{$plastic['id']}")->body['data'];
        $this->assertContains($result['pickup']['id'], array_column($detail['items'], 'pickup_id'), 'her bag is in the lot');
        $this->assertEqualsWithDelta($plastic['kg'], array_sum(array_column($detail['items'], 'kg')), 0.05);
        $bought = $this->call('POST', "/api/waste/lots/{$plastic['id']}/buy", null, 'buyer');
        $this->assertSame(200, $bought->status, jenc($bought->body));
        $this->assertSame('sold', $bought->body['data']['lot']['status']);

        $proof = $this->call('GET', '/api/waste/verify/lot/' . $plastic['serial'])->body['data'];
        $this->assertSame('Mama Nkechi Provisions Ltd', $proof['lot']['buyer_name']);
        $this->assertSame('waste.lot.built', $proof['ledger']['built']['type']);
        $this->assertSame('waste.lot.sold', $proof['ledger']['sold']['type']);
        $this->assertTrue($proof['ledger']['chain_ok']);
        $this->assertContains('Tunde Bakare', array_column($proof['collectors'], 'name'));
        $this->assertSame(404, $this->call('GET', '/api/waste/verify/lot/KXW-NOPE-000')->status);
        $this->assertTrue(Ledger::verify()['ok']);
    }

    public function testTheSameKeyTwicePaysOnce(): void
    {
        $first = $this->pickup()->body['data'];
        $second = $this->pickup();
        $this->assertSame(200, $second->status);
        $this->assertTrue($second->body['data']['replayed']);
        $this->assertSame($first['pickup']['id'], $second->body['data']['pickup']['id']);
        $this->assertSame($first['payout'], $second->body['data']['payout']);
        $this->assertSame(1, (int) Database::val('SELECT COUNT(*) FROM waste_payouts WHERE pickup_id = ?', [$first['pickup']['id']]));
        $this->assertSame(1, (int) Database::val("SELECT COUNT(*) FROM waste_pickups WHERE idempotency_key = 'key-1'"));
        $this->assertSame(130200, $this->walletBalance(), 'one payout reached the bank');
        $this->assertSame(1, (int) Database::val("SELECT COUNT(*) FROM ledger WHERE event_type = 'waste.payout'"));
        $this->assertSame(422, $this->pickup(['idempotency_key' => ''])->status);
        $keys = Database::all('SELECT idempotency_key FROM waste_payouts');
        $this->assertSame(count($keys), count(array_unique(array_column($keys, 'idempotency_key'))), 'every payout has its own key');
    }

    public function testFraudChecksRunBeforeAnyPayout(): void
    {
        $this->assertTrue($this->pickup()->body['data']['fraud']['passed']);
        $paid = $this->walletBalance();
        $payouts = (int) Database::val('SELECT COUNT(*) FROM waste_payouts');

        $duplicate = $this->pickup(['photo_hash' => 'photo-key-1', 'photo_class' => 'paper', 'items' => [['material' => 'paper', 'kg' => 2]]], 'key-2')->body['data'];
        $this->assertFalse($duplicate['fraud']['passed']);
        $this->assertSame(['duplicate_photo'], $duplicate['fraud']['flags']);
        $this->assertNull($duplicate['payout']);
        $this->assertSame('flagged', $duplicate['pickup']['status']);
        $this->assertSame($duplicate['household_grade']['before'], $duplicate['household_grade']['after']);

        $heavy = $this->pickup(['items' => [['material' => 'plastic', 'kg' => 9.5]]], 'key-3')->body['data'];
        $this->assertContains('weight_vs_photo', $heavy['fraud']['flags'], 'the scale sets the weight, and 9.5 kg of plastic in one bag is not plausible');
        $this->assertNull($heavy['payout']);

        $far = $this->pickup(['items' => [['material' => 'paper', 'kg' => 2]], 'photo_class' => 'paper', 'lat' => 6.6194, 'lng' => 3.5105], 'key-4')->body['data'];
        $this->assertSame(['gps_mismatch'], $far['fraud']['flags']);

        $unsure = $this->pickup(['items' => [['material' => 'paper', 'kg' => 2]], 'photo_class' => 'paper', 'photo_confidence' => 0.35], 'key-5');
        $this->assertSame(422, $unsure->status);
        $this->assertSame(['confirmed_by_collector'], $unsure->body['error']['fields']);
        $this->assertNull(Database::one("SELECT id FROM waste_pickups WHERE idempotency_key = 'key-5'"), 'nothing is stored until the collector confirms');

        $this->assertSame($paid, $this->walletBalance(), 'no flagged pickup moved money');
        $this->assertSame($payouts, (int) Database::val('SELECT COUNT(*) FROM waste_payouts'));
        $flagged = $this->call('GET', '/api/waste/mine', null, 'household')->body['data']['pickups'];
        $this->assertSame(['gps_mismatch'], $flagged[0]['fraud_flags']);
        $this->assertSame('held', $flagged[0]['payout_status']);

        $confirmed = $this->pickup(['items' => [['material' => 'paper', 'kg' => 2]], 'photo_class' => 'paper', 'photo_confidence' => 0.35,
            'confirmed_by_collector' => true], 'key-5');
        $this->assertSame(200, $confirmed->status, jenc($confirmed->body));
        $this->assertTrue($confirmed->body['data']['fraud']['passed']);
        $this->assertSame('paid', $confirmed->body['data']['payout']['status']);

        $this->assertSame(404, $this->pickup(['household_phone' => '0803 000 0000'], 'key-6')->status);
        $this->assertSame(422, $this->pickup(['items' => [['material' => 'gold', 'kg' => 1]]], 'key-7')->status);
        $this->assertSame(422, $this->pickup(['items' => [['material' => 'paper', 'kg' => 0]]], 'key-8')->status);
    }

    public function testAnItemJoinsOneLotAndABoughtLotIsLocked(): void
    {
        $this->pickup();
        $month = gmdate('Y-m');
        $first = $this->call('POST', '/api/waste/lots/build', ['month' => $month], 'admin')->body['data'];
        $this->assertGreaterThan(0, $first['built']);
        $again = $this->call('POST', '/api/waste/lots/build', ['month' => $month], 'admin')->body['data'];
        $this->assertSame(0, $again['built'], 'every item of the month is already in a lot');
        $this->assertSame(422, $this->call('POST', '/api/waste/lots/build', ['month' => 'November'], 'admin')->status);

        $lot = $first['lots'][0];
        $itemsBefore = Database::all('SELECT id FROM waste_pickup_items WHERE lot_id = ? ORDER BY id', [$lot['id']]);
        $this->assertSame(200, $this->call('POST', "/api/waste/lots/{$lot['id']}/buy", null, 'buyer')->status);
        $second = $this->call('POST', "/api/waste/lots/{$lot['id']}/buy", null, 'buyer');
        $this->assertSame(409, $second->status);
        $this->assertSame(1, (int) Database::val("SELECT COUNT(*) FROM ledger WHERE event_type = 'waste.lot.sold' AND payload LIKE ?", ['%' . $lot['serial'] . '%']));

        // A later pickup of the same material in the same month starts a new lot; the sold one does not change.
        $this->pickup(['items' => [['material' => $lot['material'], 'kg' => 1.5]], 'photo_class' => $lot['material']], 'key-9');
        $later = $this->call('POST', '/api/waste/lots/build', ['month' => $month], 'admin')->body['data'];
        $this->assertSame(1, $later['built']);
        $this->assertNotSame($lot['serial'], $later['lots'][0]['serial']);
        $this->assertSame($itemsBefore, Database::all('SELECT id FROM waste_pickup_items WHERE lot_id = ? ORDER BY id', [$lot['id']]));
        $sold = $this->call('GET', "/api/waste/lots/{$lot['id']}")->body['data']['lot'];
        $this->assertSame([$lot['kg'], 'sold'], [$sold['kg'], $sold['status']]);
        $this->assertSame(404, $this->call('POST', '/api/waste/lots/99999/buy', null, 'buyer')->status);
    }

    public function testAHouseholdAsksForAPickupAndOneCollectorTakesIt(): void
    {
        $this->assertSame(422, $this->call('POST', '/api/waste/pickup-requests', ['materials' => ['gold']], 'household')->status);
        $created = $this->call('POST', '/api/waste/pickup-requests', ['materials' => ['plastic', 'paper'], 'preferred_date' => '2026-12-02', 'note' => 'Blue gate'], 'household');
        $this->assertSame(200, $created->status, jenc($created->body));
        $id = $created->body['data']['id'];
        $this->assertSame('open', $created->body['data']['status']);
        $this->assertSame([$id], array_column($this->call('GET', '/api/waste/pickup-requests', null, 'household')->body['data'], 'id'), 'a household sees only its own');

        $open = $this->call('GET', '/api/waste/pickup-requests', null, 'collector')->body['data'];
        $this->assertContains($id, array_column($open, 'id'));
        $this->assertSame('+2347000010012', array_column($open, 'household_phone', 'id')[$id]);
        $accepted = $this->call('POST', "/api/waste/pickup-requests/$id/accept", null, 'collector')->body['data'];
        $this->assertSame(['accepted', 'Tunde Bakare'], [$accepted['status'], $accepted['collector_name']]);
        $this->assertSame(409, $this->call('POST', "/api/waste/pickup-requests/$id/accept", null, 'collector')->status);

        $this->assertSame(200, $this->pickup(['request_id' => $id])->status);
        $this->assertSame('done', $this->call('GET', '/api/waste/pickup-requests', null, 'household')->body['data'][0]['status']);
    }

    private function adaezeHome(): array
    {
        $row = Database::one("SELECT w.lat, w.lng FROM waste_households w JOIN households h ON h.id = w.household_id WHERE h.name = 'Adaeze'");
        return [(float) $row['lat'], (float) $row['lng']];
    }
}
