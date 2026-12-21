import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BadgeCheck, CheckCheck, CheckSquare, ClipboardList, ChevronRight, type LucideIcon } from "lucide-react";
import { api } from "../lib/api";
import { Incident, PriorityBadge, StateBadge, fmt } from "../lib/incidents";
import { ApprovalRow, Req, RState, SCTask } from "../lib/requests";
import { Task, TaskStateBadge } from "../lib/tasks";
import { Card, EmptyState, ErrorNote, Spinner, cx } from "../components/ui";
import { ApprovalCard, SCTaskTable } from "../components/RequestParts";
import { PageHeader } from "./Placeholder";

type Work = { incidents: Incident[]; tasks: Task[]; sctasks: SCTask[]; approvals: ApprovalRow[]; confirmations: { ritm_number: string; item_name: string; request_number: string }[]; requests: Req[] };

const TONES = { accent: "bg-accent/10 text-accent", danger: "bg-danger/10 text-danger", info: "bg-info/10 text-info", warning: "bg-warning/10 text-warning" };

function IconTile({ icon: Icon, tone }: { icon: LucideIcon; tone: keyof typeof TONES }) {
  return <span className={cx("grid size-8 shrink-0 place-items-center rounded-full", TONES[tone])}><Icon className="size-4" aria-hidden="true" /></span>;
}

function GroupTitle({ id, count, children }: { id?: string; count: number; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-2 flex items-center gap-2 px-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
      {children}
      <span className="rounded-full bg-surface2 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">{count}</span>
    </h2>
  );
}

const Count = ({ n }: { n: number }) => <span className="rounded-full bg-surface2 px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted">{n}</span>;

export default function MyWork() {
  const q = useQuery({ queryKey: ["my-work"], queryFn: () => api<Work>("/my-work"), refetchOnWindowFocus: true });
  if (q.isLoading) return <div className="h-64"><Spinner /></div>;
  if (q.isError) return <ErrorNote message={(q.error as Error).message} />;
  const w = q.data!;
  const empty = !w.incidents.length && !w.tasks.length && !w.sctasks.length && !w.approvals.length && !w.confirmations.length && !w.requests.length;
  const row = "flex min-h-11 items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-surface2/40 active:bg-surface2/60 sm:px-5";
  const chevron = <ChevronRight className="size-4 shrink-0 text-muted/50" aria-hidden="true" />;

  return (
    <div className="space-y-6">
      <PageHeader title="My Work" subtitle="Everything waiting on you, in one place." />

      {empty && <Card className="[&>div]:p-0"><EmptyState icon={CheckCheck} title="You are all caught up" text="Nothing is assigned to you and nothing needs your approval." /></Card>}

      {w.approvals.length > 0 && (
        <section aria-labelledby="approvals-heading">
          <GroupTitle id="approvals-heading" count={w.approvals.length}>Waiting for your approval</GroupTitle>
          <div className="space-y-3">{w.approvals.map((a) => <ApprovalCard key={a.id} a={a} />)}</div>
        </section>
      )}

      {w.confirmations.length > 0 && (
        <Card title="Please confirm completion" action={<Count n={w.confirmations.length} />} className="[&>div]:p-0">
          <ul className="divide-y divide-line">
            {w.confirmations.map((c) => (
              <li key={c.ritm_number}>
                <Link to={`/requests/${c.request_number}`} className={row}>
                  <span className="flex min-w-0 items-center gap-3">
                    <IconTile icon={BadgeCheck} tone="info" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{c.item_name}</span>
                      <span className="block font-mono text-[11px] text-muted">{c.ritm_number}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-accent">Review{chevron}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {w.incidents.length > 0 && (
        <Card title={`Incidents (${w.incidents.length})`} className="[&>div]:p-0">
          <ul className="divide-y divide-line">
            {w.incidents.map((i) => (
              <li key={i.id}>
                <Link to={`/incidents/${i.number}`} className={row}>
                  <span className="flex min-w-0 items-center gap-3">
                    <IconTile icon={AlertTriangle} tone="danger" />
                    <span className="min-w-0 truncate"><span className="mr-2 font-mono text-[11px] text-accent">{i.number}</span>{i.short_description}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2"><PriorityBadge p={i.priority} /><StateBadge s={i.state} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {w.tasks.length > 0 && (
        <Card title={`Tasks (${w.tasks.length})`} className="[&>div]:p-0">
          <ul className="divide-y divide-line">
            {w.tasks.map((t) => (
              <li key={t.id}>
                <Link to={`/tasks/${t.number}`} className={row}>
                  <span className="flex min-w-0 items-center gap-3">
                    <IconTile icon={CheckSquare} tone="accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate"><span className="mr-2 font-mono text-[11px] text-accent">{t.number}</span>{t.title}</span>
                      {t.due_date && <span className="mt-0.5 block text-[11px] text-muted sm:hidden">Due {fmt(t.due_date)}</span>}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted">{t.due_date && <span className="hidden sm:inline">{fmt(t.due_date)}</span>}<TaskStateBadge s={t.state} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {w.sctasks.length > 0 && <Card title={`Fulfillment tasks (${w.sctasks.length})`} className="[&>div]:p-0"><SCTaskTable items={w.sctasks} empty="" /></Card>}

      {w.requests.length > 0 && (
        <Card title="My requests in progress" className="[&>div]:p-0">
          <ul className="divide-y divide-line">
            {w.requests.map((r) => (
              <li key={r.id}>
                <Link to={`/requests/${r.number}`} className={row}>
                  <span className="flex min-w-0 items-center gap-3">
                    <IconTile icon={ClipboardList} tone="warning" />
                    <span className="min-w-0 truncate"><span className="mr-2 font-mono text-[11px] text-accent">{r.number}</span>{r.short_description}</span>
                  </span>
                  <RState s={r.state} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
