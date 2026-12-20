"""Phase 4: notifications, indexes, and search-friendly fields (additive, no data loss)."""
from alembic import op
import sqlalchemy as sa

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def _idx(name: str, table: str, cols: str) -> None:
    op.execute(f"CREATE INDEX IF NOT EXISTS {name} ON {table} ({cols})")


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if not insp.has_table("notifications"):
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
            sa.Column("details", sa.JSON(), nullable=False),
            sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
    _idx("ix_notifications_user_created", "notifications", "user_id, created_at")
    _idx("ix_notifications_user_read", "notifications", "user_id, read_at")
    _idx("ix_notifications_record", "notifications", "record_type, record_id")

    # Additive performance indexes for common filters/sorts.
    _idx("ix_incidents_assigned_state", "incidents", "assigned_to_id, state")
    _idx("ix_incidents_due_date", "incidents", "due_date")
    _idx("ix_tasks_assigned_state", "tasks", "assigned_to_id, state")
    _idx("ix_requests_requester_state", "requests", "requester_id, state")
    _idx("ix_ritms_state", "requested_items", "state")
    _idx("ix_sctasks_assigned_state", "service_tasks", "assigned_to_id, state")
    _idx("ix_assets_status", "assets", "status")
    _idx("ix_schedules_next_due", "maintenance_schedules", "next_due")
    _idx("ix_kb_status", "knowledge_articles", "status")


def downgrade() -> None:
    # Downgrade drops only Phase 4 additive objects. Existing business data is unaffected.
    for name in [
        "ix_kb_status", "ix_schedules_next_due", "ix_assets_status", "ix_sctasks_assigned_state",
        "ix_ritms_state", "ix_requests_requester_state", "ix_tasks_assigned_state", "ix_incidents_due_date",
        "ix_incidents_assigned_state", "ix_notifications_record", "ix_notifications_user_read", "ix_notifications_user_created",
    ]:
        op.execute(f"DROP INDEX IF EXISTS {name}")
    op.execute("DROP TABLE IF EXISTS notifications")
