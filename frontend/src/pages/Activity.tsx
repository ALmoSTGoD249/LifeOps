import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { api } from "../lib/api";
import { Card, EmptyState, ErrorNote, Select, Skeleton } from "../components/ui";
import { fmt } from "../lib/incidents";
import { PageHeader } from "./Placeholder";

type Row = { id: string; action: string; record_type: string; record_number: string | null; url: string | null; user_name: string | null; details: Record<string, unknown>; created_at: string };

function label(a: Row) {
  const who = a.user_name || "System";
  const rec = a.record_number ? `${a.record_type} ${a.record_number}` : a.record_type;
  const map: Record<string, string> = {
    created: `${who} created ${rec}`,
    updated: `${who} updated ${rec}`,
    commented: `${who} commented on ${rec}`,
    state_changed: `${who} changed ${rec} state`,
    assigned: `${who} assigned ${rec}`,
    completed: `${who} completed ${rec}`,
    approved: `${who} approved ${rec}`,
    rejected: `${who} rejected ${rec}`,
    login: `${who} signed in`,
    logout: `${who} signed out`,
  };
  return map[a.action] || `${who} ${a.action.replace(/_/g, " ")} ${rec}`;
}

function ActivityLoading() {
  return (
    <ul aria-label="Loading activity" className="divide-y divide-line">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-2 h-3 w-2/5" />
          </div>
          <Skeleton className="h-3 w-20 shrink-0" />
        </li>
      ))}
    </ul>
  );
}

export default function ActivityPage() {
  const [type, setType] = useState("");
  const q = useQuery({ queryKey: ["activity", type], queryFn: () => api<{ items: Row[] }>(`/activity?limit=80${type ? `&record_type=${encodeURIComponent(type)}` : ""}`), refetchInterval: 15000 });
  const items = q.data?.items ?? [];
  const types = useMemo(() => ["incident", "task", "request", "ritm", "sctask", "asset", "maintenance", "article", "user"], []);
  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <PageHeader title="Activity" subtitle="A chronological audit trail of changes across the household." />
      <Card
        title="Recent activity"
        action={<Select aria-label="Record type" value={type} onChange={(e) => setType(e.target.value)} className="h-9 rounded-full"><option value="">All records</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</Select>}
      >
        {q.isLoading ? <ActivityLoading /> : q.isError ? <ErrorNote message={(q.error as Error).message} /> : items.length === 0 ? <EmptyState icon={Activity} title="No activity yet" text="Changes to records will appear here." /> : (
          <ul className="divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm leading-snug text-ink">{a.url ? <Link to={a.url} className="font-medium hover:text-accent hover:underline">{label(a)}</Link> : label(a)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted">
                    <span className="rounded-full bg-surface2 px-2 py-0.5 font-mono">{a.record_type}</span>
                    {a.record_number && <span className="font-mono">· {a.record_number}</span>}
                    {Object.keys(a.details || {}).length ? <span>· {Object.keys(a.details).slice(0, 2).join(", ")}</span> : null}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{fmt(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
