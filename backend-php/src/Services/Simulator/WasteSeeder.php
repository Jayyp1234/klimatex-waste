<?php

namespace App\Services\Simulator;

use App\Config\Database;
use App\Config\Settings;
use App\Models\UserRepository;
use App\Models\WasteRepository;
use App\Services\Bank\Bank;
use App\Services\Ledger\Ledger;
use App\Services\Waste\LotService;
use App\Services\Waste\PickupService;
use App\Services\Waste\ScoreService;
use App\Services\Waste\WasteParams;

/**
 * SYNTHETIC recycling pilot on top of the KlimateX homes: Adaeze's household, collector Tunde, an Ikorodu aggregator,
 * 40 more households with a spread of grades, five more collectors, twelve weeks of pickups and a few lots.
 * Every row is flagged synthetic. Dates are relative to the day of seeding, so the last 30 days always have data.
 */
final class WasteSeeder
{
    /** The build spec's Lagos family of five: 60 kg a month. */
    public const MIX = ['organic_food' => 27, 'plastic' => 7, 'paper' => 6, 'metal' => 2, 'glass' => 2, 'residual' => 16];
    public const ADAEZE_PROFILE = ['country' => 'NGA', 'age' => 38, 'female' => 1, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1,
        'internet' => 1, 'digital_pay' => 1, 'educ' => 2, 'inc_q' => 3];
    private const WEEKS = 12;
    private const AREAS = ['Surulere' => [6.4980, 3.3550], 'Yaba' => [6.5095, 3.3781], 'Mushin' => [6.5350, 3.3540],
        'Ikorodu' => [6.6194, 3.5105], 'Agege' => [6.6180, 3.3209]];
    /** Share of recyclables sorted, share of food waste composted. */
    private const TIERS = ['A' => [1.0, 0.97], 'B' => [1.0, 0.70], 'C' => [1.0, 0.44], 'D' => [1.0, 0.14], 'E' => [0.92, 0.0],
        'F' => [0.55, 0.0], 'G' => [0.22, 0.0]];
    private const TIER_COUNTS = ['A' => 4, 'B' => 6, 'C' => 7, 'D' => 7, 'E' => 7, 'F' => 5, 'G' => 4];
    private const FIRST = ['Ngozi', 'Bola', 'Chinedu', 'Funke', 'Emeka', 'Aisha', 'Kunle', 'Blessing', 'Ifeanyi', 'Zainab',
        'Segun', 'Amaka', 'Yusuf', 'Titi', 'Obinna', 'Halima', 'Femi', 'Chioma', 'Musa', 'Kemi'];
    private const LAST = ['Okafor', 'Adeyemi', 'Bello', 'Eze', 'Ogunleye', 'Nwosu', 'Lawal', 'Okoro', 'Balogun', 'Uche'];
    private const COLLECTORS = [
        // name, areas served, profile for the access model (synthetic)
        ['Tunde Bakare', ['Surulere', 'Yaba'], ['age' => 34, 'female' => 0, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 0, 'digital_pay' => 0, 'educ' => 1, 'inc_q' => 2]],
        ['Sadiq Abubakar', ['Mushin'], ['age' => 29, 'female' => 0, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 1, 'digital_pay' => 1, 'educ' => 2, 'inc_q' => 3]],
        ['Grace Effiong', ['Mushin'], ['age' => 41, 'female' => 1, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 0, 'digital_pay' => 0, 'educ' => 1, 'inc_q' => 1]],
        ['Ibrahim Danjuma', ['Ikorodu'], ['age' => 25, 'female' => 0, 'emp_in' => 0, 'urban' => 1, 'mobile' => 1, 'internet' => 0, 'digital_pay' => 0, 'educ' => 1, 'inc_q' => 1]],
        ['Rita Onyeka', ['Ikorodu'], ['age' => 37, 'female' => 1, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 1, 'digital_pay' => 1, 'educ' => 2, 'inc_q' => 4]],
        ['Wale Shittu', ['Agege'], ['age' => 46, 'female' => 0, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 0, 'digital_pay' => 1, 'educ' => 1, 'inc_q' => 2]],
    ];

    public static function seed(): array
    {
        $base = Simulator::seed();
        if ((int) Database::val('SELECT COUNT(*) FROM waste_collectors') > 0) {
            return ['seeded' => false, 'reason' => 'already seeded', 'solar' => $base];
        }
        $waste = Database::tx(fn () => self::load());
        return ['seeded' => true, 'synthetic' => true, 'solar' => $base, 'waste' => $waste];
    }

    private static function load(): array
    {
        $rng = new Rng(1212);
        $now = time();
        $iso = fn (int $t) => gmdate('Y-m-d\TH:i:s\Z', $t);
        $users = new UserRepository();
        $hash = Settings::demoPassword() !== null ? password_hash(Settings::demoPassword(), PASSWORD_DEFAULT) : null;
        $bank = Bank::client();

        $aggregator = Database::insert('waste_collectors', ['name' => 'Ikorodu Recovery Hub', 'phone' => '+2347000030001', 'kind' => 'aggregator',
            'area' => 'Ikorodu', 'lat' => 6.6194, 'lng' => 3.5105, 'synthetic' => 1, 'created_at' => $iso($now - 100 * 86400),
            'profile' => jenc(['country' => 'NGA', 'age' => 44, 'female' => 0, 'emp_in' => 1, 'urban' => 1, 'mobile' => 1, 'internet' => 1, 'digital_pay' => 1, 'educ' => 3, 'inc_q' => 4])]);

        $byArea = [];
        $collectors = [];
        foreach (self::COLLECTORS as $n => [$name, $areas, $profile]) {
            $userId = null;
            if ($n === 0 && $hash !== null) {
                $userId = $users->create('collector@demo.klimatex.test', $name, $hash, 'collector');
            }
            [$lat, $lng] = self::AREAS[$areas[0]];
            $id = Database::insert('waste_collectors', ['user_id' => $userId, 'name' => $name, 'phone' => sprintf('+23470000300%02d', $n + 2),
                'kind' => 'collector', 'area' => $areas[0], 'lat' => $lat, 'lng' => $lng, 'profile' => jenc(['country' => 'NGA'] + $profile),
                'synthetic' => 1, 'created_at' => $iso($now - 100 * 86400)]);
            $collectors[] = $id;
            foreach ($areas as $area) {
                $byArea[$area][] = $id;
            }
        }

        // Adaeze: the KlimateX solar home, new to sorting. Three small pickups of bottles and cans so far (grade G).
        // Fewer than four, so the spike check has no history to judge her first full bag against.
        $adaeze = Database::one("SELECT h.id, s.lat, s.lon FROM households h JOIN sites s ON s.household_id = h.id WHERE s.label = 'Home 12'");
        Database::insert('waste_households', ['household_id' => $adaeze['id'], 'area' => 'Surulere', 'lat' => $adaeze['lat'], 'lng' => $adaeze['lon'],
            'monthly_mix' => jenc(self::MIX), 'profile' => jenc(self::ADAEZE_PROFILE), 'synthetic' => 1, 'created_at' => $iso($now - 21 * 86400)], '');
        $events = [];
        foreach ([[1.0, 0.25, 0.5], [1.0, 0.5, 0.25], [1.0, 0.25, 0.25]] as $k => [$plastic, $metal, $glass]) {
            $events[] = ['at' => $now - (3 + 7 * $k) * 86400 - 5 * 3600, 'household' => (int) $adaeze['id'], 'collector' => $collectors[0],
                'items' => [['material' => 'plastic', 'kg' => $plastic], ['material' => 'metal', 'kg' => $metal], ['material' => 'glass', 'kg' => $glass]],
                'lat' => (float) $adaeze['lat'], 'lng' => (float) $adaeze['lon']];
        }

        $tiers = [];
        foreach (self::TIER_COUNTS as $tier => $count) {
            $tiers = [...$tiers, ...array_fill(0, $count, $tier)];
        }
        $areaFor = fn (int $i) => $i < 10 ? 'Surulere' : ($i < 18 ? 'Yaba' : ($i < 26 ? 'Mushin' : ($i < 33 ? 'Ikorodu' : 'Agege')));
        for ($i = 0; $i < 40; $i++) {
            $tier = $tiers[($i * 7) % 40];
            $area = $areaFor($i);
            $name = self::FIRST[$i % 20] . ' ' . self::LAST[($i * 3 + intdiv($i, 20)) % 10];
            $phone = sprintf('+23470000200%02d', $i + 1);
            $household = Database::insert('households', ['name' => $name, 'phone' => $phone,
                'wallet_id' => $bank->createWallet($name, $phone, 'hh-waste-seed-' . ($i + 1)), 'consent_hash' => hash('sha256', "waste-consent-$i")]);
            $scale = $rng->uniform(0.65, 1.35);
            $mix = array_map(fn ($kg) => round($kg * $scale, 1), self::MIX);
            $lat = self::AREAS[$area][0] + $rng->uniform(-0.006, 0.006);
            $lng = self::AREAS[$area][1] + $rng->uniform(-0.006, 0.006);
            $profile = ['country' => 'NGA', 'age' => $rng->int(22, 61), 'female' => (int) ($rng->uniform(0, 1) < 0.55),
                'emp_in' => (int) ($rng->uniform(0, 1) < 0.6), 'urban' => 1, 'mobile' => (int) ($rng->uniform(0, 1) < 0.92),
                'internet' => (int) ($rng->uniform(0, 1) < 0.5), 'digital_pay' => (int) ($rng->uniform(0, 1) < 0.42),
                'educ' => $rng->int(1, 3), 'inc_q' => $rng->int(1, 5)];
            Database::insert('waste_households', ['household_id' => $household, 'area' => $area, 'lat' => $lat, 'lng' => $lng,
                'monthly_mix' => jenc($mix), 'profile' => jenc($profile), 'synthetic' => 1, 'created_at' => $iso($now - 90 * 86400)], '');
            [$sortShare, $compostShare] = self::TIERS[$tier];
            $collector = $byArea[$area][$i % count($byArea[$area])];
            $sloppy = $rng->uniform(0, 1) < 0.22;
            $day = $rng->int(0, 6);
            for ($week = self::WEEKS - 1; $week >= 0; $week--) {
                $attend = $rng->uniform(0, 1) < 0.93;
                $items = [];
                foreach (['plastic' => $sortShare, 'paper' => $sortShare, 'metal' => $sortShare, 'glass' => $sortShare, 'organic_food' => $compostShare] as $material => $share) {
                    $kg = round($mix[$material] * $share * 7 / 30 * $rng->uniform(0.9, 1.1), 2);
                    if ($kg >= 0.1) {
                        $items[] = ['material' => $material, 'kg' => $kg,
                            'missorted_kg' => $sloppy && $material === 'plastic' ? round($kg * $rng->uniform(0.08, 0.2), 2) : 0.0];
                    }
                }
                $at = $now - ($week * 7 + $day) * 86400 - $rng->int(3600, 9 * 3600);
                if ($attend && $items && $at < $now - 600) {
                    $events[] = ['at' => $at, 'household' => (int) $household, 'collector' => $collector, 'items' => $items,
                        'lat' => $lat + $rng->uniform(-0.0004, 0.0004), 'lng' => $lng + $rng->uniform(-0.0004, 0.0004)];
                }
            }
        }

        // Store in time order, so every snapshot's "before" is the grade the household really had that day.
        usort($events, fn ($a, $b) => $a['at'] <=> $b['at']);
        $repo = new WasteRepository();
        $pickups = new PickupService($repo);
        foreach ($events as $n => $e) {
            $key = sprintf('seed-%04d', $n);
            $stored = $pickups->store($repo->household($e['household']), $e['collector'], $e['items'], [
                'photo_hash' => hash('sha256', "synthetic-photo-$n"), 'photo_class' => $e['items'][0]['material'],
                'photo_confidence' => round($rng->uniform(0.72, 0.98), 2), 'lat' => $e['lat'], 'lng' => $e['lng'],
                'idempotency_key' => $key, 'at' => $iso($e['at']), 'synthetic' => 1]);
            if ($stored['total_kobo'] > 0) {
                // No bank call for synthetic history: the row records what the pilot would have paid.
                Database::insert('waste_payouts', ['pickup_id' => $stored['id'], 'household_id' => $e['household'], 'amount_kobo' => $stored['total_kobo'],
                    'idempotency_key' => "wp-$key", 'reference' => sprintf('KXW-SEED-%04d', $n), 'status' => 'paid', 'sent_at' => $iso($e['at']),
                    'bank_response' => jenc(['synthetic' => true])]);
            }
        }

        // Collectors sell what they gathered to the aggregator each week (mass balance within a few percent).
        $sold = [];
        foreach (Database::all("SELECT p.collector_id, i.material, p.created_at, i.kg - i.missorted_kg AS kg FROM waste_pickup_items i
                JOIN waste_pickups p ON p.id = i.pickup_id WHERE i.material IN ('plastic','paper','metal','glass')") as $row) {
            $age = intdiv($now - strtotime($row['created_at']), 604800);
            $sold[$age][$row['collector_id']][$row['material']] = ($sold[$age][$row['collector_id']][$row['material']] ?? 0) + $row['kg'];
        }
        krsort($sold);
        foreach ($sold as $age => $perCollector) {
            foreach ($perCollector as $collector => $materials) {
                foreach ($materials as $material => $kg) {
                    $kg = round($kg * 0.97, 1);
                    if ($kg > 0) {
                        Database::insert('waste_sales', ['collector_id' => $collector, 'aggregator_id' => $aggregator, 'material' => $material,
                            'kg' => $kg, 'price_kobo' => (int) round($kg * WasteParams::koboPerKg($material) * 1.2 / 100) * 100, 'synthetic' => 1,
                            'created_at' => $iso($now - $age * 604800 - 1800)]);
                    }
                }
            }
        }

        // The two earlier months become lots; a producer has already bought a few. This month is left for the demo.
        $lots = new LotService();
        $buyer = $users->findByEmail('buyer@demo.klimatex.test');
        $built = 0;
        foreach ([2, 1] as $back) {
            $month = gmdate('Y-m', strtotime(gmdate('Y-m-15', $now) . " -$back month"));
            foreach ($lots->build($month, true)['lots'] as $lot) {
                $built++;
                if (($back === 2 && in_array($lot['material'], ['plastic', 'paper', 'metal'], true)) || ($back === 1 && $lot['material'] === 'glass')) {
                    $lots->buy($lot['id'], $buyer ? (int) $buyer['id'] : 0, $buyer['name'] ?? DemoService::BUYER, false);
                }
            }
        }

        foreach (Database::all("SELECT household_id FROM waste_households WHERE area IN ('Surulere','Yaba') AND household_id <> ? ORDER BY household_id LIMIT 3", [$adaeze['id']]) as $n => $row) {
            Database::insert('waste_pickup_requests', ['household_id' => $row['household_id'], 'materials' => jenc([['plastic', 'paper'], ['plastic', 'metal', 'glass'], ['paper', 'organic_food']][$n]),
                'preferred_date' => gmdate('Y-m-d', $now + ($n + 1) * 86400), 'note' => ['Two bags by the gate', 'Call when you are close', null][$n],
                'status' => 'open', 'created_at' => $iso($now - ($n + 1) * 5400)]);
        }

        $scores = new ScoreService($repo);
        foreach ($collectors as $id) {
            $scores->ensureOffer($id, $scores->collector($id)['score']);
        }
        $summary = ['households' => 41, 'collectors' => count($collectors), 'aggregators' => 1, 'pickups' => count($events), 'lots' => $built, 'synthetic' => true];
        Ledger::append('waste.seed.loaded', $summary);
        return $summary;
    }
}
