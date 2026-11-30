<?php

namespace App\Controllers;

use App\Core\HttpException;
use App\Core\Request;
use App\Core\Response;
use App\Services\Waste\LenderService;
use App\Services\Waste\LotService;
use App\Services\Waste\PickupService;
use App\Services\Waste\WasteService;

/** Recycling: household wallet and grade, collector pickups and score, lender 2x2, producer lots. */
final class WasteController
{
    public function __construct(
        private WasteService $waste = new WasteService(),
        private PickupService $pickups = new PickupService(),
        private LotService $lots = new LotService(),
        private LenderService $lender = new LenderService(),
    ) {
    }

    public function prices(Request $request): Response
    {
        $response = Response::json($request, 200, $this->waste->prices());
        $response->body['meta']['illustrative'] = true;
        return $response;
    }

    public function impact(): array
    {
        return $this->waste->impact();
    }

    public function mine(Request $request): array
    {
        return $this->waste->mine($this->householdId($request));
    }

    public function createRequest(Request $request): array
    {
        return $this->waste->createRequest($this->householdId($request), $request->body);
    }

    public function requests(Request $request): array
    {
        return $this->waste->requestsFor($request->user);
    }

    public function acceptRequest(Request $request, string $id): array
    {
        return $this->waste->acceptRequest((int) $request->user['id'], (int) $id);
    }

    public function createPickup(Request $request): array
    {
        return $this->pickups->record($this->waste->collectorFor((int) $request->user['id']), $request->body);
    }

    public function collectorMine(Request $request): array
    {
        return $this->waste->collectorMine((int) $request->user['id']);
    }

    public function acceptLoan(Request $request): array
    {
        return $this->waste->acceptLoan((int) $request->user['id']);
    }

    public function portfolio(): array
    {
        return $this->lender->portfolio();
    }

    public function approveLoan(Request $request, string $id): array
    {
        return $this->lender->approve((int) $id, (string) $request->user['name']);
    }

    public function lots(Request $request): array
    {
        return $this->lots->all(['status' => $request->query('status'), 'material' => $request->query('material'), 'month' => $request->query('month')]);
    }

    public function lot(Request $request, string $id): array
    {
        return $this->lots->detail((int) $id);
    }

    public function buildLots(Request $request): array
    {
        return $this->lots->build((string) $request->input('month', gmdate('Y-m')));
    }

    public function buyLot(Request $request, string $id): array
    {
        return $this->lots->buy((int) $id, (int) $request->user['id'], (string) $request->user['name']);
    }

    public function verifyLot(Request $request, string $serial): array
    {
        return $this->lots->verify($serial);
    }

    private function householdId(Request $request): int
    {
        return (int) ($request->user['household_id'] ?? 0) ?: throw new HttpException(404, 'This login is not linked to a household.');
    }
}
