"""Print Postgres DDL for every table: python -m db.dump_schema > db/schema.sql"""
from sqlalchemy.schema import CreateTable
from sqlalchemy.dialects import postgresql
from app.db import Base
from app import models  # noqa: F401

for t in Base.metadata.sorted_tables:
    print(str(CreateTable(t).compile(dialect=postgresql.dialect())).strip() + ";\n")
print("-- Ledger is insert-only: revoke UPDATE, DELETE on ledger from the app role in production.")
