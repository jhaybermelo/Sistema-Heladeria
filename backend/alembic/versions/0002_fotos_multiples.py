"""varias fotos por producto (product_images); migra products.image_path

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-06
"""
from alembic import op
from sqlalchemy import inspect
import app.models  # noqa: F401
from app.database import Base

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.tables["product_images"].create(bind, checkfirst=True)
    cols = [c["name"] for c in inspect(bind).get_columns("products")]
    if "image_path" in cols:
        op.execute(
            "INSERT INTO product_images (product_id, path, position, created_at) "
            "SELECT id, image_path, 0, now() FROM products WHERE image_path IS NOT NULL"
        )
        op.execute("ALTER TABLE products DROP COLUMN image_path")


def downgrade() -> None:
    op.execute("ALTER TABLE products ADD COLUMN IF NOT EXISTS image_path VARCHAR(255)")
    op.execute(
        "UPDATE products p SET image_path = (SELECT path FROM product_images i "
        "WHERE i.product_id = p.id ORDER BY position, id LIMIT 1)"
    )
    op.execute("DROP TABLE IF EXISTS product_images")
