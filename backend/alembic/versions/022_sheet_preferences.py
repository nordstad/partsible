"""Optional stock sizes and kerf for new sheet plans."""

import sqlalchemy as sa

from alembic import op

revision = "022_sheet_preferences"
down_revision = "021_sheet_stock_options"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "user_settings",
        sa.Column(
            "default_sheet_sizes", sa.String(), nullable=False, server_default="[]"
        ),
    )
    op.add_column(
        "user_settings", sa.Column("default_sheet_kerf", sa.Integer(), nullable=True)
    )


def downgrade() -> None:
    with op.batch_alter_table("user_settings") as batch:
        batch.drop_column("default_sheet_sizes")
        batch.drop_column("default_sheet_kerf")
