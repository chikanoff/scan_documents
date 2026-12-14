"""progress, dual engines, processing log

Revision ID: 0002_progress
Revises: 0001_initial
Create Date: 2026-12-14
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_progress"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("progress", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("documents", sa.Column("processing_started_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("documents", sa.Column("processing_finished_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "documents",
        sa.Column("ocr_engine", postgresql.ENUM(name="ocr_engine", create_type=False), nullable=True),
    )
    op.add_column(
        "documents",
        sa.Column("json_engine", postgresql.ENUM(name="ocr_engine", create_type=False), nullable=True),
    )
    op.add_column(
        "documents",
        sa.Column("processing_log", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("documents", "processing_log")
    op.drop_column("documents", "json_engine")
    op.drop_column("documents", "ocr_engine")
    op.drop_column("documents", "processing_finished_at")
    op.drop_column("documents", "processing_started_at")
    op.drop_column("documents", "progress")
