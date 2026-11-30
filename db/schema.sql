CREATE TABLE access_scores (
	id SERIAL NOT NULL, 
	entity_id VARCHAR(32) NOT NULL, 
	model_version VARCHAR(32) NOT NULL, 
	probability FLOAT NOT NULL, 
	top_drivers JSON, 
	PRIMARY KEY (id)
);

CREATE TABLE collectors (
	id VARCHAR(32) NOT NULL, 
	type VARCHAR(16) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	area VARCHAR(80) NOT NULL, 
	wallet_id VARCHAR(64), 
	kyc_status VARCHAR(16) NOT NULL, 
	float_kobo INTEGER NOT NULL, 
	synthetic BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE credit_scores (
	id SERIAL NOT NULL, 
	entity_id VARCHAR(32) NOT NULL, 
	week VARCHAR(10) NOT NULL, 
	score FLOAT NOT NULL, 
	factors JSON NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (entity_id, week)
);

CREATE TABLE fraud_flags (
	id SERIAL NOT NULL, 
	object_type VARCHAR(24) NOT NULL, 
	object_id VARCHAR(32) NOT NULL, 
	"check" VARCHAR(40) NOT NULL, 
	evidence JSON NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE households (
	id VARCHAR(32) NOT NULL, 
	people_count INTEGER NOT NULL, 
	area VARCHAR(80) NOT NULL, 
	lat FLOAT, 
	lon FLOAT, 
	wallet_id VARCHAR(64), 
	consent_date DATE, 
	synthetic BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE ledger (
	id SERIAL NOT NULL, 
	prev_hash VARCHAR(64) NOT NULL, 
	event VARCHAR(40) NOT NULL, 
	payload TEXT NOT NULL, 
	hash VARCHAR(64) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (hash)
);

CREATE TABLE loans (
	id SERIAL NOT NULL, 
	borrower_id VARCHAR(32) NOT NULL, 
	asset VARCHAR(60) NOT NULL, 
	principal_kobo INTEGER NOT NULL, 
	repayment_share FLOAT NOT NULL, 
	outstanding_kobo INTEGER NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE recovery_lots (
	id SERIAL NOT NULL, 
	waste_class VARCHAR(24) NOT NULL, 
	kg FLOAT NOT NULL, 
	area VARCHAR(80) NOT NULL, 
	month VARCHAR(7) NOT NULL, 
	evidence_hash VARCHAR(64), 
	buyer VARCHAR(80), 
	locked BOOLEAN NOT NULL, 
	credit_status VARCHAR(24) NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE pickups (
	id SERIAL NOT NULL, 
	household_id VARCHAR(32) NOT NULL, 
	collector_id VARCHAR(32) NOT NULL, 
	time TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	lat FLOAT, 
	lon FLOAT, 
	bag_qr VARCHAR(64) NOT NULL, 
	status VARCHAR(16) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(household_id) REFERENCES households (id), 
	FOREIGN KEY(collector_id) REFERENCES collectors (id), 
	UNIQUE (bag_qr)
);

CREATE TABLE sales (
	id SERIAL NOT NULL, 
	collector_id VARCHAR(32) NOT NULL, 
	aggregator_id VARCHAR(32) NOT NULL, 
	waste_class VARCHAR(24) NOT NULL, 
	kg FLOAT NOT NULL, 
	price_kobo INTEGER NOT NULL, 
	date TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(collector_id) REFERENCES collectors (id), 
	FOREIGN KEY(aggregator_id) REFERENCES collectors (id)
);

CREATE TABLE grade_snapshots (
	id SERIAL NOT NULL, 
	household_id VARCHAR(32) NOT NULL, 
	pickup_id INTEGER, 
	period VARCHAR(16) NOT NULL, 
	e_baseline FLOAT NOT NULL, 
	e_actual FLOAT NOT NULL, 
	e_best FLOAT NOT NULL, 
	score FLOAT NOT NULL, 
	grade VARCHAR(1) NOT NULL, 
	footprint FLOAT, 
	params_version VARCHAR(16) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(household_id) REFERENCES households (id), 
	FOREIGN KEY(pickup_id) REFERENCES pickups (id)
);

CREATE TABLE payouts (
	id SERIAL NOT NULL, 
	pickup_id INTEGER NOT NULL, 
	recipient VARCHAR(32) NOT NULL, 
	amount_kobo INTEGER NOT NULL, 
	idempotency_key VARCHAR(80) NOT NULL, 
	access_txn_id VARCHAR(80), 
	status VARCHAR(16) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(pickup_id) REFERENCES pickups (id), 
	UNIQUE (idempotency_key)
);

CREATE TABLE pickup_items (
	id SERIAL NOT NULL, 
	pickup_id INTEGER NOT NULL, 
	waste_class VARCHAR(24) NOT NULL, 
	kg FLOAT NOT NULL, 
	route VARCHAR(16) NOT NULL, 
	photo_url VARCHAR(255), 
	photo_hash VARCHAR(64), 
	ai_class_probs JSON, 
	contamination_flag BOOLEAN NOT NULL, 
	missorted_kg FLOAT NOT NULL, 
	confirmed_class VARCHAR(24), 
	lot_id INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(pickup_id) REFERENCES pickups (id), 
	FOREIGN KEY(lot_id) REFERENCES recovery_lots (id)
);

CREATE TABLE repayments (
	id SERIAL NOT NULL, 
	loan_id INTEGER NOT NULL, 
	sale_id INTEGER, 
	amount_kobo INTEGER NOT NULL, 
	date TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(loan_id) REFERENCES loans (id), 
	FOREIGN KEY(sale_id) REFERENCES sales (id)
);

-- Ledger is insert-only: revoke UPDATE, DELETE on ledger from the app role in production.
