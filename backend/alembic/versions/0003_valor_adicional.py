"""valor adicional en pedidos y ventas

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-08
"""
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # IF NOT EXISTS: en una BD nueva seed.py ya creó las columnas con create_all.
    for table in ("orders", "sales"):
        op.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS extra_amount NUMERIC(12, 2) NOT NULL DEFAULT 0")
        op.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS extra_note VARCHAR(100)")


def downgrade() -> None:
    for table in ("orders", "sales"):
        op.execute(f"ALTER TABLE {table} DROP COLUMN IF EXISTS extra_amount")
        op.execute(f"ALTER TABLE {table} DROP COLUMN IF EXISTS extra_note")
