"""pedidos de clientes (orders/order_items) y foto de producto

Revision ID: 0001
Revises:
Create Date: 2026-12-06
"""
from alembic import op
import app.models  # noqa: F401
from app.database import Base

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    # Idempotente: en una BD nueva (seed.py ya corrió create_all) estas tablas pueden existir.
    for name in ("orders", "order_items"):
        Base.metadata.tables[name].create(bind, checkfirst=True)
    op.execute("ALTER TABLE products ADD COLUMN IF NOT EXISTS image_path VARCHAR(255)")


def downgrade() -> None:
    op.execute("ALTER TABLE products DROP COLUMN IF EXISTS image_path")
    op.execute("DROP TABLE IF EXISTS order_items")
    op.execute("DROP TABLE IF EXISTS orders")
