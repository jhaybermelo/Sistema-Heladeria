"""cliente asociado al pedido

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-08
"""
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # IF NOT EXISTS: en una BD nueva seed.py ya creó la columna con create_all.
    op.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id)")


def downgrade() -> None:
    op.execute("ALTER TABLE orders DROP COLUMN IF EXISTS customer_id")
