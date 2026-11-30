<?php

namespace App\Services\Waste;

use App\Config\Database;
use App\Config\Env;
use App\Config\Settings;
use App\Core\HttpException;
use App\Models\KvStore;
use App\Services\Bank\Bank;
use App\Services\Bank\BankError;
use App\Services\Ledger\Ledger;

/**
 * The lender's 2x2: can formal finance already see this person (Findex access model, served by the Python ML service),
 * and does their verified waste record show green potential. Loan terms are illustrative.
 */
final class LenderService
{
    private ?bool $mlUp = null;

    public function __construct(private ScoreService $scores = new ScoreService())
    {
    }

    public function portfolio(): array
    {
        $people = [];
        $sources = [];
        $model = $this->model();
        $cutoff = (float) ($model['cutoff'] ?? GreenScore::ACCESS_HIGH);
        $loans = array_column(Database::all('SELECT * FROM waste_loans'), null, 'collector_id');
        foreach (Database::all('SELECT * FROM waste_collectors ORDER BY id') as $c) {
            [$prob, $source] = $this->access('waste_collectors', 'id', (int) $c['id'], $c, $model);
            $score = $this->scores->collector((int) $c['id'])['score'];
            $loan = $loans[$c['id']] ?? null;
            $people[] = $this->person('c' . $c['id'], $c['name'], $c['kind'], $c['area'], $score, $prob, $source, $cutoff,
                $loan['status'] ?? 'none', $loan ? (int) $loan['id'] : null, (bool) $c['synthetic']);
            $sources[$source] = true;
        }
        foreach (Database::all('SELECT h.id, h.name, w.* FROM waste_households w JOIN households h ON h.id = w.household_id ORDER BY h.id') as $h) {
            [$prob, $source] = $this->access('waste_households', 'household_id', (int) $h['id'], $h, $model);
            $people[] = $this->person('h' . $h['id'], $h['name'], 'household', $h['area'], $this->scores->household((int) $h['id'])['score'],
                $prob, $source, $cutoff, 'none', null, (bool) $h['synthetic']);
            $sources[$source] = true;
        }
        $fallback = isset($sources['fallback']) || !$model;
        if ($fallback) { // someone is on the stand-in, so everyone is judged against the stand-in's line
            $cutoff = GreenScore::ACCESS_HIGH;
            $people = array_map(fn ($p) => ['quadrant' => GreenScore::quadrant($p['access_probability'], $p['green_score'], $cutoff)] + $p, $people);
        }
        $quadrants = array_fill_keys(array_keys(GreenScore::QUADRANT_ACTIONS), 0);
        foreach ($people as $p) {
            $quadrants[$p['quadrant']]++;
        }
        return [
            'quadrants' => $quadrants,
            'people' => $people,
            'model' => [
                'source' => $fallback ? 'fallback' : $model['version'],
                'auc' => $fallback ? null : $model['auc'],
                'auc_grouped_cv' => $fallback ? null : $model['auc_grouped_cv'],
                'auc_nigeria_held_out' => $fallback ? null : $model['auc_nigeria_held_out'],
                'access_cutoff' => $cutoff,
                'green_cutoff' => GreenScore::GREEN_HIGH,
                'target' => $fallback ? null : $model['target'],
                'note' => $fallback
                    ? 'The access model service was not reachable, so access probabilities are a rough stand-in from the profile. Not the trained model.'
                    : 'Access probability comes from a model trained on Global Findex 2025 microdata. Its drivers are associations, not causes. '
                        . 'auc is a random split; auc_grouped_cv holds whole countries out; auc_nigeria_held_out holds Nigeria out.',
            ],
            'actions' => array_map(fn ($a) => ['label' => $a[0], 'action' => $a[1]], GreenScore::QUADRANT_ACTIONS),
            'synthetic' => true,
            'illustrative_terms' => true,
        ];
    }

    private function person(string $id, string $name, string $role, ?string $area, float $green, float $prob, string $source, float $cutoff,
                            string $loanStatus, ?int $loanId, bool $synthetic): array
    {
        return ['id' => $id, 'name' => $name, 'role' => $role, 'area' => $area, 'green_score' => $green, 'access_probability' => round($prob, 3),
            'quadrant' => GreenScore::quadrant($prob, $green, $cutoff), 'loan_status' => $loanStatus, 'loan_id' => $loanId,
            'access_source' => $source, 'synthetic' => $synthetic];
    }

    /** The lender's yes. With the collector's yes as well, the loan becomes active and the bank is asked to open it. */
    public function approve(int $loanId, string $lenderName): array
    {
        $loan = Database::one('SELECT * FROM waste_loans WHERE id = ?', [$loanId]) ?? throw new HttpException(404, 'Loan not found.');
        $next = ['offered' => 'approved', 'accepted' => 'active'][$loan['status']] ?? throw new HttpException(409, 'This loan has already been approved.');
        $bankLoan = null;
        if ($next === 'active') {
            try {
                $bankLoan = Bank::client()->openLoan(Settings::LOAN_APPLICANT_ACCOUNT, Settings::LOAN_APPLICANT_BVN, (int) $loan['principal_kobo'],
                    $loan['purpose'], 'loan_waste_' . $loan['id']);
            } catch (BankError $e) {
                error_log("waste loan {$loan['id']}: {$e->getMessage()}");
            }
        }
        Database::tx(function () use ($loan, $next, $bankLoan, $lenderName) {
            if (Database::run('UPDATE waste_loans SET status = ?, approved_by = ?, bank_loan_id = ?, updated_at = ? WHERE id = ? AND status = ?',
                    [$next, $lenderName, $bankLoan, now_iso(), $loan['id'], $loan['status']])->rowCount() !== 1) {
                throw new HttpException(409, 'This loan has already been approved.');
            }
            Ledger::append('waste.loan.approved', ['loan' => (int) $loan['id'], 'collector' => (int) $loan['collector_id'],
                'principal_kobo' => (int) $loan['principal_kobo'], 'status' => $next, 'by' => $lenderName]);
        });
        $loan = Database::one('SELECT l.*, c.name AS collector_name FROM waste_loans l JOIN waste_collectors c ON c.id = l.collector_id WHERE l.id = ?', [$loanId]);
        return WasteService::presentLoan($loan) + ['collector_id' => (int) $loan['collector_id'], 'collector_name' => $loan['collector_name'],
            'approved_by' => $loan['approved_by']];
    }

    /** [probability, source]. A model answer is kept on the row until the model version changes; the stand-in never is. */
    private function access(string $table, string $pk, int $id, array $row, ?array $model): array
    {
        if ($model && $row['access_prob'] !== null && $row['access_source'] === $model['version']) {
            return [(float) $row['access_prob'], $row['access_source']];
        }
        $profile = jdec($row['profile']) ?? [];
        $answer = $model && $profile ? $this->askModel($profile) : null;
        if ($answer) {
            Database::run("UPDATE $table SET access_prob = ?, access_source = ? WHERE $pk = ?", [$answer[0], $answer[1], $id]);
            return $answer;
        }
        return [self::standIn($profile), 'fallback'];
    }

    private function askModel(array $profile): ?array
    {
        $data = $this->ml('POST', '/decision', ['record' => ['weekly' => [], 'role' => 'household'], 'profile' => $profile]);
        if (!isset($data['access_prob']) || !is_numeric($data['access_prob'])) {
            return null;
        }
        return [(float) $data['access_prob'], substr((string) ($data['access_source'] ?? 'access model'), 0, 60)];
    }

    /**
     * The loaded model as the ML service describes it: version, cut-off and its own test metrics. Null when the
     * service is unset or unreachable. The last good answer is kept, so stored probabilities keep their own cut-off.
     */
    private function model(): ?array
    {
        $info = $this->ml('GET', '/v1/access/model');
        if (is_array($info) && !empty($info['available']) && isset($info['cutoff'])) {
            $outcome = $info['outcomes'][$info['headline_outcome'] ?? 'borrowed_formal'] ?? [];
            $round = fn ($v) => is_numeric($v) ? round((float) $v, 3) : null;
            $model = ['version' => substr((string) ($info['version'] ?? 'access model'), 0, 60), 'cutoff' => (float) $info['cutoff'],
                'auc' => $round($outcome['metrics']['random_split']['auc'] ?? null),
                'auc_grouped_cv' => $round($outcome['metrics']['grouped_cv']['auc'] ?? null),
                'auc_nigeria_held_out' => $round($outcome['nigeria_held_out']['auc'] ?? null),
                'target' => $outcome['definition'] ?? null];
            KvStore::set('waste_access_model', jenc($model));
            return $model;
        }
        if ($this->mlUp === false || rtrim((string) Env::get('ML_API_BASE', ''), '/') === '') {
            return null;
        }
        return jdec(KvStore::get('waste_access_model')); // reachable but not answering this route: last known model
    }

    /** One JSON call to the Python ML service. Sends X-API-Key when ML_API_KEY is set. */
    private function ml(string $method, string $path, ?array $body = null): ?array
    {
        $base = rtrim((string) Env::get('ML_API_BASE', ''), '/');
        if ($base === '' || $this->mlUp === false) {
            return null;
        }
        $headers = "Content-Type: application/json\r\nAccept: application/json\r\n";
        $key = (string) Env::get('ML_API_KEY', '');
        if ($key !== '') {
            $headers .= 'X-API-Key: ' . str_replace(["\r", "\n"], '', $key) . "\r\n";
        }
        $raw = @file_get_contents($base . $path, false, stream_context_create(['http' => ['method' => $method, 'timeout' => 4,
            'header' => $headers, 'ignore_errors' => true, 'content' => $body === null ? '' : jenc($body)]]));
        if ($raw === false) {
            $this->mlUp = false; // unreachable: stop asking for the rest of this request
            return null;
        }
        $this->mlUp = true;
        $data = json_decode($raw, true);
        return is_array($data) ? $data : null;
    }

    /** A rough, clearly labelled stand-in so the screen still works without the ML service. Not the trained model. */
    public static function standIn(array $p): float
    {
        $x = 0.035 + 0.06 * (int) ($p['digital_pay'] ?? 0) + 0.02 * (int) ($p['internet'] ?? 0) + 0.02 * (int) ($p['emp_in'] ?? 0)
            + 0.012 * max(0, (int) ($p['inc_q'] ?? 1) - 1) + 0.015 * max(0, (int) ($p['educ'] ?? 1) - 1);
        return round(min(0.6, $x), 3);
    }
}
