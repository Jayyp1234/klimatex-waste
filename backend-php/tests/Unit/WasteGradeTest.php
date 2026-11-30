<?php

namespace Tests\Unit;

use App\Services\Waste\GreenScore;
use App\Services\Waste\WasteFraud;
use App\Services\Waste\WasteGrade;
use App\Services\Waste\WasteParams;
use App\Services\Waste\WastePricing;
use PHPUnit\Framework\TestCase;

/** The engine against the worked example in the build spec (Lagos family of five, 60 kg a month); same numbers as tests/test_grade.py. */
final class WasteGradeTest extends TestCase
{
    private const MIX = ['organic_food' => 27, 'plastic' => 7, 'paper' => 6, 'metal' => 2, 'glass' => 2, 'residual' => 16];
    private const RECYCLE = ['plastic' => 'recycle', 'paper' => 'recycle', 'metal' => 'recycle', 'glass' => 'recycle'];

    public function testOneBagIsG(): void
    {
        $r = WasteGrade::grade(self::MIX, []);
        $this->assertEqualsWithDelta(52.1, $r['e_baseline'], 0.1);
        $this->assertEqualsWithDelta(14.5, $r['e_best'], 0.1);
        $this->assertSame(0.0, $r['score']);
        $this->assertSame('G', $r['grade']);
    }

    public function testSellingRecyclablesIsE(): void
    {
        $r = WasteGrade::grade(self::MIX, self::RECYCLE);
        $this->assertEqualsWithDelta(32.3, $r['e_actual'], 0.1);
        $this->assertSame(53.0, round($r['score']));
        $this->assertSame('E', $r['grade']);
        $this->assertEqualsWithDelta(19.8, $r['co2e_avoided_kg'], 0.1);
    }

    public function testPlusCompostIsA(): void
    {
        $r = WasteGrade::grade(self::MIX, self::RECYCLE + ['organic_food' => 'compost']);
        $this->assertSame(100.0, $r['score']);
        $this->assertSame('A', $r['grade']);
    }

    public function testMissortingLowersTheScore(): void
    {
        $this->assertLessThan(WasteGrade::grade(self::MIX, self::RECYCLE)['score'], WasteGrade::grade(self::MIX, self::RECYCLE, 3)['score']);
    }

    public function testAMonthOfVerifiedPickupsGivesTheSameGradeAsTheWorkedExample(): void
    {
        $this->assertSame('G', WasteGrade::forMonth(self::MIX, [])['grade']);
        $month = WasteGrade::forMonth(self::MIX, ['plastic' => 7, 'paper' => 6, 'metal' => 2, 'glass' => 2]);
        $this->assertSame('E', $month['grade']);
        $this->assertSame(WasteGrade::grade(self::MIX, self::RECYCLE)['score'], $month['score']);
        $this->assertSame('A', WasteGrade::forMonth(self::MIX, ['plastic' => 7, 'paper' => 6, 'metal' => 2, 'glass' => 2, 'organic_food' => 27])['grade']);
        $this->assertLessThan($month['score'], WasteGrade::forMonth(self::MIX, ['plastic' => 5, 'paper' => 6, 'metal' => 2, 'glass' => 2], 2.0)['score']);
    }

    public function testEveryResultCarriesTheParamsVersionAndFactorsMatchTheSharedFile(): void
    {
        $this->assertSame('v1', WasteGrade::grade(self::MIX, [])['params_version']);
        $this->assertSame(WasteParams::version(), WasteGrade::forMonth(self::MIX, [])['params_version']);
        $shared = dirname(__DIR__, 3) . '/params/emission_params_v1.json';
        if (is_file($shared)) {
            $this->assertEquals(json_decode(file_get_contents($shared), true), WasteParams::emissions(), 'backend-php/data must stay a copy of params/');
        }
    }

    public function testBands(): void
    {
        $this->assertSame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'G'], array_map([WasteGrade::class, 'band'], [92, 81, 69, 55, 39, 21, 20, 0]));
    }

    public function testFraudChecks(): void
    {
        $this->assertSame('duplicate_photo', WasteFraud::duplicatePhoto('abc', true)[0]['check']);
        $this->assertSame([], WasteFraud::duplicatePhoto('abc', false));

        $this->assertSame([], WasteFraud::weightPlausibility([['material' => 'plastic', 'kg' => 8.0]]));
        $heavy = WasteFraud::weightPlausibility([['material' => 'plastic', 'kg' => 8.5], ['material' => 'paper', 'kg' => 3.0]]);
        $this->assertCount(1, $heavy);
        $this->assertSame(['material' => 'plastic', 'kg' => 8.5, 'max' => 8], $heavy[0]['evidence']);

        $this->assertSame([], WasteFraud::spike([2, 2, 2], 50), 'too little history to judge');
        $this->assertSame('spike', WasteFraud::spike([4, 5, 4, 6, 5], 30)[0]['check']);
        $this->assertSame([], WasteFraud::spike([4, 5, 4, 6, 5], 7));

        $this->assertSame([], WasteFraud::gps(6.4980, 3.3550, 6.4985, 3.3553));
        $far = WasteFraud::gps(6.6194, 3.5105, 6.4980, 3.3550);
        $this->assertSame('gps_mismatch', $far[0]['check']);
        $this->assertGreaterThan(15, $far[0]['evidence']['km']);
        $this->assertSame([], WasteFraud::gps(null, null, 6.4980, 3.3550), 'no GPS is not a mismatch');

        $this->assertSame('mass_balance', WasteFraud::massBalance(100, 70)[0]['check']);
        $this->assertSame([], WasteFraud::massBalance(100, 90));

        $this->assertTrue(WasteFraud::needsConfirmation('plastic', 0.41, ['plastic']), 'low confidence');
        $this->assertTrue(WasteFraud::needsConfirmation('glass', 0.95, ['plastic']), 'the photo shows another class');
        $this->assertFalse(WasteFraud::needsConfirmation('plastic', 0.95, ['plastic', 'paper']));
        $this->assertFalse(WasteFraud::needsConfirmation(null, null, ['plastic']));
    }

    public function testPricesAreKoboIntegersAndWholeNaira(): void
    {
        $clean = WastePricing::price([['material' => 'plastic', 'kg' => 4.0], ['material' => 'paper', 'kg' => 6.0], ['material' => 'metal', 'kg' => 1.0], ['material' => 'glass', 'kg' => 1.0]]);
        $this->assertSame(130200, $clean['total_kobo'], '124,000 kobo plus the 5% well-sorted bonus');
        $this->assertTrue($clean['illustrative']);
        $sloppy = WastePricing::price([['material' => 'plastic', 'kg' => 4.0, 'missorted_kg' => 1.0]]);
        $this->assertSame(45000, $sloppy['total_kobo'], 'missorted kilos earn the residual rate and there is no bonus');
        $odd = WastePricing::price([['material' => 'glass', 'kg' => 0.333]]);
        $this->assertIsInt($odd['total_kobo']);
        $this->assertSame(0, $odd['total_kobo'] % 100);
    }

    public function testScoresAndTheTwoByTwo(): void
    {
        $this->assertSame(0.0, GreenScore::collector([])['score']);
        $steady = array_fill(0, 12, ['kg' => 100, 'missorted_kg' => 1, 'co2e_avoided_kg' => 90, 'payouts' => 10, 'payouts_late' => 0, 'disputes' => 0]);
        $score = GreenScore::collector($steady);
        $this->assertEqualsWithDelta(100.0, $score['parts']['consistency'], 0.01);
        $this->assertEqualsWithDelta(99.0, $score['parts']['sorting_quality'], 0.01);
        $this->assertSame(50.0, $score['parts']['repayment'], 'neutral until there is a repayment record');
        $busier = $steady;
        $busier[11]['kg'] += 12;
        $busier[11]['co2e_avoided_kg'] += 20;
        $this->assertGreaterThan($score['parts']['volume'], GreenScore::collector($busier)['parts']['volume']);
        $disputed = $steady;
        $disputed[11]['disputes'] = 2;
        $this->assertLessThan($score['score'], GreenScore::collector($disputed)['score']);

        $household = GreenScore::household(array_fill(0, 13, ['kg' => 4, 'missorted_kg' => 0, 'grade_score' => 53]));
        $this->assertSame(13, $household['weeks_active']);
        $this->assertEqualsWithDelta(0.4 * 53 + 0.2 * 100 + 0.2 * 100 + 0.1 * 50 + 0.1 * (52 / 60 * 100), $household['score'], 0.1);

        $this->assertSame('green_invisible', GreenScore::quadrant(0.05, 62.0));
        $this->assertSame('green_visible', GreenScore::quadrant(0.30, 62.0));
        $this->assertSame('not_green_visible', GreenScore::quadrant(0.30, 40.0));
        $this->assertSame('not_green_invisible', GreenScore::quadrant(0.05, 40.0));
    }
}
