"""Preserve all offered sheet formats without inventing a universal sheet size."""

import sqlalchemy as sa

from alembic import op

revision = "021_sheet_stock_options"
down_revision = "020_add_wallpaper"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("user_sheet_projects") as batch:
        batch.add_column(sa.Column("stock_options", sa.String(), nullable=True))
        batch.alter_column("sheet_width", existing_type=sa.Float(), nullable=True)
        batch.alter_column("sheet_height", existing_type=sa.Float(), nullable=True)


def downgrade() -> None:
    # A mixed record cannot be represented truthfully by the older schema.
    connection = op.get_bind()
    if connection.scalar(
        sa.text(
            "SELECT COUNT(*) FROM user_sheet_projects "
            "WHERE sheet_width IS NULL OR sheet_height IS NULL"
        )
    ):
        raise RuntimeError("Export/remove mixed-format plans before downgrading")
    with op.batch_alter_table("user_sheet_projects") as batch:
        batch.drop_column("stock_options")
        batch.alter_column("sheet_width", existing_type=sa.Float(), nullable=False)
        batch.alter_column("sheet_height", existing_type=sa.Float(), nullable=False)
