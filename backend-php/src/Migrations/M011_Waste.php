<?php

namespace App\Migrations;

/**
 * Recycling as a second stream: household -> pickup (weighed, photographed, checked) -> payout -> grade snapshot,
 * collector -> score -> loan, and pickup items -> recovery lot -> producer. Adds the collector role.
 */
final class M011_Waste
{
    public static function up(bool $sqlite): array
    {
        $id = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'SERIAL PRIMARY KEY';
        $f = 'DOUBLE PRECISION';
        $big = $sqlite ? 'INTEGER' : 'BIGINT';
        $roles = "('household','installer','auditor','buyer','lender','admin','collector')";
        // SQLite cannot alter a CHECK, so the users table is rebuilt in place; foreign keys are checked at commit.
        $role = $sqlite ? [
            'PRAGMA defer_foreign_keys = ON',
            "CREATE TABLE users_new (id $id, email VARCHAR(160) UNIQUE NOT NULL, name VARCHAR(120) NOT NULL, password_hash VARCHAR(255) NOT NULL,
                role VARCHAR(12) NOT NULL CHECK (role IN $roles),
                household_id INTEGER REFERENCES households(id), installer_id INTEGER REFERENCES installers(id),
                active INTEGER NOT NULL DEFAULT 1, created_at VARCHAR(40), phone VARCHAR(20), pin_hash VARCHAR(255))",
            'INSERT INTO users_new (id, email, name, password_hash, role, household_id, installer_id, active, created_at, phone, pin_hash)
                SELECT id, email, name, password_hash, role, household_id, installer_id, active, created_at, phone, pin_hash FROM users',
            'DROP TABLE users',
            'ALTER TABLE users_new RENAME TO users',
            'CREATE UNIQUE INDEX users_phone ON users (phone)',
        ] : [
            'ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check',
            "ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN $roles)",
        ];
        return [...$role,
            // What the family throws away in a month (kg per class) is the baseline its grade is measured against.
            "CREATE TABLE waste_households (household_id INTEGER PRIMARY KEY REFERENCES households(id), area VARCHAR(60), lat $f, lng $f,
                monthly_mix TEXT NOT NULL, profile TEXT, grade VARCHAR(1) NOT NULL DEFAULT 'G', grade_score $f NOT NULL DEFAULT 0,
                access_prob $f, access_source VARCHAR(60), synthetic INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(40))",
            "CREATE TABLE waste_collectors (id $id, user_id INTEGER UNIQUE REFERENCES users(id), name VARCHAR(120) NOT NULL, phone VARCHAR(20),
                kind VARCHAR(12) NOT NULL DEFAULT 'collector' CHECK (kind IN ('collector','aggregator')), area VARCHAR(60), lat $f, lng $f,
                profile TEXT, access_prob $f, access_source VARCHAR(60), synthetic INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(40))",
            "CREATE TABLE waste_pickup_requests (id $id, household_id INTEGER NOT NULL REFERENCES households(id), materials TEXT NOT NULL,
                preferred_date VARCHAR(20), note VARCHAR(240), status VARCHAR(10) NOT NULL DEFAULT 'open',
                collector_id INTEGER REFERENCES waste_collectors(id), accepted_at VARCHAR(40), created_at VARCHAR(40))",
            "CREATE TABLE waste_lots (id $id, serial VARCHAR(40) UNIQUE NOT NULL, material VARCHAR(20) NOT NULL, kg $f NOT NULL,
                price_kobo $big NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','sold')), month VARCHAR(7) NOT NULL,
                pickups_count INTEGER NOT NULL DEFAULT 0, co2e_avoided_kg $f NOT NULL DEFAULT 0, buyer_user_id INTEGER, buyer_name VARCHAR(120),
                bought_at VARCHAR(40), payment_reference VARCHAR(64), built_hash VARCHAR(64), sold_hash VARCHAR(64),
                prices_version VARCHAR(10), synthetic INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(40))",
            "CREATE TABLE waste_pickups (id $id, household_id INTEGER NOT NULL REFERENCES households(id),
                collector_id INTEGER NOT NULL REFERENCES waste_collectors(id), request_id INTEGER REFERENCES waste_pickup_requests(id),
                photo_hash VARCHAR(80), photo_class VARCHAR(20), photo_confidence $f, confirmed_by_collector INTEGER NOT NULL DEFAULT 0,
                lat $f, lng $f, total_kg $f NOT NULL, payout_kobo $big NOT NULL DEFAULT 0,
                status VARCHAR(10) NOT NULL CHECK (status IN ('verified','flagged')), fraud_flags TEXT,
                collector_score_before $f, collector_score_after $f, idempotency_key VARCHAR(80) UNIQUE NOT NULL,
                prices_version VARCHAR(10), synthetic INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(40) NOT NULL)",
            // lot_id is a single column, so an item can only ever sit in one lot.
            "CREATE TABLE waste_pickup_items (id $id, pickup_id INTEGER NOT NULL REFERENCES waste_pickups(id), material VARCHAR(20) NOT NULL,
                kg $f NOT NULL, missorted_kg $f NOT NULL DEFAULT 0, kobo $big NOT NULL DEFAULT 0, co2e_avoided_kg $f NOT NULL DEFAULT 0,
                lot_id INTEGER REFERENCES waste_lots(id))",
            "CREATE TABLE waste_payouts (id $id, pickup_id INTEGER UNIQUE NOT NULL REFERENCES waste_pickups(id),
                household_id INTEGER NOT NULL REFERENCES households(id), amount_kobo $big NOT NULL,
                idempotency_key VARCHAR(80) UNIQUE NOT NULL, reference VARCHAR(64) UNIQUE NOT NULL,
                status VARCHAR(12) NOT NULL DEFAULT 'pending', sent_at VARCHAR(40), bank_response TEXT)",
            "CREATE TABLE waste_grade_snapshots (id $id, household_id INTEGER NOT NULL REFERENCES households(id),
                pickup_id INTEGER REFERENCES waste_pickups(id), score $f NOT NULL, grade VARCHAR(1) NOT NULL, score_before $f, grade_before VARCHAR(1),
                e_baseline $f, e_actual $f, e_best $f, co2e_avoided_kg $f, params_version VARCHAR(10) NOT NULL, created_at VARCHAR(40) NOT NULL)",
            "CREATE TABLE waste_sales (id $id, collector_id INTEGER NOT NULL REFERENCES waste_collectors(id),
                aggregator_id INTEGER NOT NULL REFERENCES waste_collectors(id), material VARCHAR(20) NOT NULL, kg $f NOT NULL,
                price_kobo $big NOT NULL, synthetic INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(40) NOT NULL)",
            "CREATE TABLE waste_loans (id $id, collector_id INTEGER UNIQUE NOT NULL REFERENCES waste_collectors(id), principal_kobo $big NOT NULL,
                term_weeks INTEGER NOT NULL, purpose VARCHAR(160) NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'offered'
                CHECK (status IN ('offered','accepted','approved','active')), repaid_kobo $big NOT NULL DEFAULT 0, bank_loan_id VARCHAR(64),
                score_at_offer $f, approved_by VARCHAR(120), created_at VARCHAR(40), updated_at VARCHAR(40))",
            'CREATE INDEX waste_pickups_household ON waste_pickups (household_id, created_at)',
            'CREATE INDEX waste_pickups_collector ON waste_pickups (collector_id, created_at)',
            'CREATE INDEX waste_pickups_photo ON waste_pickups (photo_hash)',
            'CREATE INDEX waste_items_pickup ON waste_pickup_items (pickup_id)',
            'CREATE INDEX waste_items_lot ON waste_pickup_items (lot_id, material)',
            'CREATE INDEX waste_snapshots_household ON waste_grade_snapshots (household_id, id)',
        ];
    }
}
