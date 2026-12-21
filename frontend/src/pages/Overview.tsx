import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowRight, ArrowUpRight, CheckSquare, ChevronRight, ClipboardList, Clock3, Plus, Users, Wrench } from "lucide-react";
import { api, type User } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Avatar, Card, EmptyState, ErrorNote, RollNumber, Skeleton } from "../components/ui";
import { fmt } from "../lib/incidents";

type Summary = { open_incidents: number; my_incidents: number; active_tasks: number; my_tasks: number; overdue_tasks: number; pending_requests: number; approvals_waiting: number; confirmations_waiting: number; maintenance_due: number; maintenance_overdue: number };
type ActivityRow = { id: string; action: string; record_type: string; record_number: string | null; url: string | null; user_name: string | null; created_at: string };

function label(a: ActivityRow) {
  const who = a.user_name || "System";
  const rec = a.record_number ? `${a.record_type} ${a.record_number}` : a.record_type;
  return `${who} ${a.action.replace(/_/g, " ")}${a.record_number ? ` ${rec}` : ""}`.replace(/\s+/g, " ").trim();
}

function SectionTitle({ id, children, action }: { id?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3 px-1">
      <h2 id={id} className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {action}
    </div>
  );
}

function ActivityLoading() {
  return (
    <ul aria-label="Loading recent changes" className="divide-y divide-line">
      {[0, 1, 2].map((row) => (
        <li key={row} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-2 h-3 w-2/5" />
          </div>
          <Skeleton className="h-3 w-16 shrink-0" />
        </li>
      ))}
    </ul>
  );
}

function MembersLoading() {
  return (
    <ul aria-label="Loading household members" className="divide-y divide-line">
      {[0, 1, 2].map((row) => (
        <li key={row} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <Skeleton className="size-[38px] shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Overview() {
  const { user } = useAuth();
  const summary = useQuery({ queryKey: ["dashboard-summary"], queryFn: () => api<Summary>("/dashboard/summary"), refetchInterval: 30000 });
  const members = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const activity = useQuery({ queryKey: ["activity", "overview"], queryFn: () => api<{ items: ActivityRow[] }>("/activity?limit=8") });
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const shortcuts = [
    { label: "Report an incident", detail: "Something needs attention", to: "/incidents?new=1", icon: AlertTriangle },
    { label: "Create a task", detail: "Add something to the to-do list", to: "/tasks?new=1", icon: CheckSquare },
    { label: "Browse services", detail: "Request help or a household service", to: "/catalog", icon: ClipboardList },
  ];
  const value = (key: keyof Summary) => summary.isError ? "—" : summary.data?.[key] ?? 0;
  const attention = [
    { key: "open_incidents" as const, label: "Open incidents", detail: "Active disruption", icon: AlertTriangle, to: "/incidents", tone: "text-danger", urgent: true },
    { key: "overdue_tasks" as const, label: "Overdue tasks", detail: "Past their due date", icon: Clock3, to: "/tasks?scope=overdue", tone: "text-warning", urgent: true },
    { key: "maintenance_overdue" as const, label: "Overdue maintenance", detail: "Needs scheduling", icon: Wrench, to: "/maintenance", tone: "text-warning", urgent: true },
    { key: "approvals_waiting" as const, label: "Approvals waiting", detail: "Pending decision", icon: ClipboardList, to: "/my-work", tone: "text-info", urgent: false },
  ];
  const moving = [
    { key: "active_tasks" as const, label: "Active tasks", detail: "Currently in progress", icon: CheckSquare, to: "/tasks?scope=all", tone: "text-accent" },
    { key: "my_tasks" as const, label: "My active tasks", detail: "Assigned to you", icon: CheckSquare, to: "/my-work", tone: "text-accent" },
    { key: "pending_requests" as const, label: "Pending requests", detail: "Awaiting progress", icon: ClipboardList, to: "/requests?tab=all", tone: "text-info" },
  ];

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-muted">{date}</p>
          <h1 className="mt-0.5 text-[28px] font-bold leading-tight tracking-[-.04em] sm:text-[34px]">{greet}, {user?.full_name.split(" ")[0]}</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full rounded-full bg-success opacity-40 motion-safe:animate-ping" /><span className="relative inline-flex size-2 rounded-full bg-success" /></span>
            Live household status
          </p>
        </div>
        <Link to="/tasks?new=1" className="lifeops-button inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accentfg shadow-sm hover:opacity-90">
          <Plus className="size-4" /> Create task
        </Link>
      </header>

      <section aria-labelledby="needs-attention">
        <SectionTitle id="needs-attention">Needs attention</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {attention.map((item) => {
            const count = value(item.key);
            const hot = !summary.isError && count !== 0 && item.urgent;
            return (
              <Link key={item.key} to={item.to} className={`group flex flex-col rounded-[18px] border bg-surface p-4 shadow-[var(--shadow-sm)] transition duration-200 hover:-translate-y-px hover:border-accent/40 active:scale-[.98] ${hot ? "border-danger/45" : "border-line/80"}`}>
                <div className="flex items-center justify-between">
                  <span className={`grid size-9 place-items-center rounded-full ${hot ? "bg-danger/10 text-danger" : `bg-surface2 ${item.tone}`}`}><item.icon className="size-[17px]" /></span>
                  <ArrowUpRight className="size-4 text-muted/50 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                {summary.isLoading ? <Skeleton className="mt-4 h-7 w-12" /> : <p className={`mt-4 font-mono text-[28px] font-semibold leading-none tracking-tight tabular-nums ${hot ? "text-danger" : ""}`}>{summary.isError ? "—" : <RollNumber value={count} />}</p>}
                <p className="mt-2 text-[13px] font-medium leading-snug">{item.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted">{item.detail}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="happening-now">
        <SectionTitle id="happening-now">Happening now</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          {moving.map((item) => (
            <Link key={item.key} to={item.to} className="group flex items-center gap-3 rounded-[18px] border border-line/80 bg-surface p-3.5 shadow-[var(--shadow-sm)] transition duration-200 hover:border-accent/40 active:scale-[.98]">
              <span className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface2 ${item.tone}`}><item.icon className="size-[18px]" /></span>
              <span className="min-w-0 flex-1">
                {summary.isLoading ? <Skeleton className="mb-1 h-6 w-10" /> : <span className="block font-mono text-[20px] font-semibold leading-tight tabular-nums">{summary.isError ? "—" : <RollNumber value={value(item.key)} />}</span>}
                <span className="block truncate text-[13px] font-medium">{item.label}</span>
                <span className="block truncate text-[11px] text-muted">{item.detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted/50 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <section aria-label="Recent changes">
            <SectionTitle action={<Link to="/activity" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent">View activity <ArrowRight className="size-3.5" /></Link>}>Recent changes</SectionTitle>
            <Card>
              {activity.isLoading ? <ActivityLoading /> : activity.isError ? <ErrorNote message={(activity.error as Error).message} /> : (activity.data?.items.length ? (
                <ul className="divide-y divide-line">{activity.data.items.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      {a.url ? <Link to={a.url} className="block truncate text-sm hover:text-accent">{label(a)}</Link> : <p className="truncate text-sm">{label(a)}</p>}
                      <p className="mt-0.5 text-xs text-muted">{a.record_type}{a.record_number ? ` · ${a.record_number}` : ""}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{fmt(a.created_at)}</span>
                  </li>
                ))}</ul>
              ) : <EmptyState icon={Activity} title="Nothing has happened yet" text="Incidents, requests and assignments will appear here as activity is recorded." />)}
            </Card>
          </section>
        </div>

        <aside className="space-y-6 xl:col-span-4">
          <section aria-label="Upcoming">
            <SectionTitle action={<Link to="/maintenance" className="text-[12px] font-medium text-accent">Open schedule</Link>}>Upcoming</SectionTitle>
            <Card>
              <ul className="divide-y divide-line text-sm">
                <li className="flex items-center justify-between py-2.5 first:pt-0"><span className="text-muted">Maintenance due</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono tabular-nums"><RollNumber value={value("maintenance_due")} /></span>}</li>
                <li className="flex items-center justify-between py-2.5 last:pb-0"><span className="text-muted">Confirmations waiting</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono tabular-nums"><RollNumber value={value("confirmations_waiting")} /></span>}</li>
              </ul>
            </Card>
          </section>

          <section aria-label="Resources">
            <SectionTitle action={<span className="inline-flex items-center gap-1 text-[12px] text-muted"><Users className="size-3.5" /> {members.isLoading ? <Skeleton className="h-3 w-5" /> : members.data?.length ?? "—"}</span>}>Resources</SectionTitle>
            <Card>
              <div className="grid gap-1.5">
                {shortcuts.map((item) => (
                  <Link key={item.label} to={item.to} className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface2/60 active:scale-[.99]">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface2 text-muted group-hover:text-accent"><item.icon className="size-4" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.label}</span><span className="block truncate text-[11px] text-muted">{item.detail}</span></span>
                    <ChevronRight className="size-4 shrink-0 text-muted/50" />
                  </Link>
                ))}
              </div>
            </Card>
          </section>

          <section aria-label="My work">
            <SectionTitle action={<Link to="/my-work" className="text-[12px] font-medium text-accent">Open</Link>}>My work</SectionTitle>
            <Card>
              <ul className="divide-y divide-line text-sm">
                <li className="flex items-center justify-between py-2.5 first:pt-0"><span className="text-muted">My open incidents</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono tabular-nums"><RollNumber value={value("my_incidents")} /></span>}</li>
                <li className="flex items-center justify-between py-2.5 last:pb-0"><span className="text-muted">My active tasks</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono tabular-nums"><RollNumber value={value("my_tasks")} /></span>}</li>
              </ul>
            </Card>
          </section>

          <section aria-label="Household">
            <SectionTitle action={<span className="inline-flex items-center gap-1 text-[12px] text-muted"><Users className="size-3.5" /> {members.isLoading ? <Skeleton className="h-3 w-5" /> : members.data?.length ?? "—"}</span>}>Household</SectionTitle>
            <Card>
              {members.isError ? <ErrorNote message="Could not load household members" /> : members.isLoading ? <MembersLoading /> : (
                <ul className="divide-y divide-line">
                  {(members.data ?? []).map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <Avatar name={m.full_name} src={m.avatar_url} size={36} />
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.full_name}</p><p className="mt-0.5 text-xs capitalize text-muted">{m.role}</p></div>
                      {m.is_active && <span className="size-2 rounded-full bg-success" title="Active member" />}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </aside>
      </div>
    </div>
  );
}
