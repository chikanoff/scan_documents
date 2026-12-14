"""initial documents schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-14
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    document_status = postgresql.ENUM(
        "pending",
        "processing",
        "ready",
        "needs_review",
        "error",
        name="document_status",
        create_type=False,
    )
    document_type = postgresql.ENUM(
        "weighing_sheet_306",
        "cash_receipt",
        "unknown",
        name="document_type",
        create_type=False,
    )
    ocr_engine = postgresql.ENUM(
        "chandra",
        "openrouter",
        name="ocr_engine",
        create_type=False,
    )

    bind = op.get_bind()
    postgresql.ENUM(
        "pending",
        "processing",
        "ready",
        "needs_review",
        "error",
        name="document_status",
    ).create(bind, checkfirst=True)
    postgresql.ENUM(
        "weighing_sheet_306",
        "cash_receipt",
        "unknown",
        name="document_type",
    ).create(bind, checkfirst=True)
    postgresql.ENUM("chandra", "openrouter", name="ocr_engine").create(bind, checkfirst=True)

    op.create_table(
        "documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("original_filename", sa.String(length=512), nullable=False),
        sa.Column("content_type", sa.String(length=128), nullable=False),
        sa.Column("storage_path", sa.String(length=1024), nullable=False),
        sa.Column("status", document_status, nullable=False),
        sa.Column("document_type", document_type, nullable=True),
        sa.Column("engine", ocr_engine, nullable=True),
        sa.Column("result_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("validation_errors", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )

    op.create_table(
        "document_pages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("documents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("page_number", sa.Integer(), nullable=False),
        sa.Column("image_path", sa.String(length=1024), nullable=False),
        sa.Column("ocr_image_path", sa.String(length=1024), nullable=True),
        sa.Column("html", sa.Text(), nullable=True),
    )
    op.create_index("ix_document_pages_document_id", "document_pages", ["document_id"])


def downgrade() -> None:
    op.drop_index("ix_document_pages_document_id", table_name="document_pages")
    op.drop_table("document_pages")
    op.drop_table("documents")
    bind = op.get_bind()
    postgresql.ENUM(name="ocr_engine").drop(bind, checkfirst=True)
    postgresql.ENUM(name="document_type").drop(bind, checkfirst=True)
    postgresql.ENUM(name="document_status").drop(bind, checkfirst=True)
