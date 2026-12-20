"""Phase 4: notifications, indexes, and search-friendly fields (additive, no data loss)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("kind", sa.String(length=50), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False, server_default=""),
        sa.Column("record_type", sa.String(length=30), nullable=True),
        sa.Column("record_id", sa.String(length=64), nullable=True),
        sa.Column("record_number", sa.String(length=30), nullable=True),
        sa.Column("url", sa.String(length=255), nullable=True),
        sa.Column("details", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )
    op.create_index("ix_notifications_user_created", "notifications", ["user_id", "created_at"])
    op.create_index("ix_notifications_user_read", "notifications", ["user_id", "read_at"])
    op.create_index("ix_notifications_record", "notifications", ["record_type", "record_id"])

    # Additive performance indexes for common filters/sorts.
    op.create_index("ix_incidents_assigned_state", "incidents", ["assigned_to_id", "state"])
    op.create_index("ix_incidents_due_date", "incidents", ["due_date"])
    op.create_index("ix_tasks_assigned_state", "tasks", ["assigned_to_id", "state"])
    op.create_index("ix_requests_requester_state", "requests", ["requester_id", "state"])
    op.create_index("ix_ritms_state", "requested_items", ["state"])
    op.create_index("ix_sctasks_assigned_state", "service_tasks", ["assigned_to_id", "state"])
    op.create_index("ix_assets_status", "assets", ["status"])
    op.create_index("ix_schedules_next_due", "maintenance_schedules", ["next_due"])
    op.create_index("ix_kb_status", "knowledge_articles", ["status"])


def downgrade() -> None:
    # Downgrade drops only Phase 4 additive objects. Existing business data is unaffected.
    op.drop_index("ix_kb_status", table_name="knowledge_articles")
    op.drop_index("ix_schedules_next_due", table_name="maintenance_schedules")
    op.drop_index("ix_assets_status", table_name="assets")
    op.drop_index("ix_sctasks_assigned_state", table_name="service_tasks")
    op.drop_index("ix_ritms_state", table_name="requested_items")
    op.drop_index("ix_requests_requester_state", table_name="requests")
    op.drop_index("ix_tasks_assigned_state", table_name="tasks")
    op.drop_index("ix_incidents_due_date", table_name="incidents")
    op.drop_index("ix_incidents_assigned_state", table_name="incidents")
    op.drop_index("ix_notifications_record", table_name="notifications")
    op.drop_index("ix_notifications_user_read", table_name="notifications")
    op.drop_index("ix_notifications_user_created", table_name="notifications")
    op.drop_table("notifications")
