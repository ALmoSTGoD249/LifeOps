import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowRight, ArrowUpRight, CheckSquare, ClipboardList, Clock3, Plus, Users, Wrench } from "lucide-react";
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
  const [liveLabel, setLiveLabel] = useState("Live household status");
  const summary = useQuery({ queryKey: ["dashboard-summary"], queryFn: () => api<Summary>("/dashboard/summary"), refetchInterval: 30000 });
  const members = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const activity = useQuery({ queryKey: ["activity", "overview"], queryFn: () => api<{ items: ActivityRow[] }>("/activity?limit=8") });
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveLabel((current) => current === "Live household status" ? "Updated just now" : "Live household status");
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);
  const shortcuts = [
    { label: "Report an incident", detail: "Something needs attention", to: "/incidents?new=1", icon: AlertTriangle },
    { label: "Create a task", detail: "Add something to the to-do list", to: "/tasks?new=1", icon: CheckSquare },
    { label: "Browse services", detail: "Request help or a household service", to: "/catalog", icon: ClipboardList },
  ];
  const value = (key: keyof Summary) => summary.isError ? "—" : summary.data?.[key] ?? 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7">
        <div className="absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-accent/10 to-transparent" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Operations overview</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2rem]">{greet}, {user?.full_name.split(" ")[0]}</h1>
          <p className="mt-2 text-sm text-muted">{date} <span className="mx-1.5 text-line">/</span> <span key={liveLabel} className="motion-safe:animate-[lifeops-fade-in_320ms_var(--ease-standard)_both]">{liveLabel}</span></p>
        </div>
        <Link to="/tasks?new=1" className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-semibold text-accentfg shadow-sm transition hover:brightness-105"><Plus className="size-4" /> Create task</Link>
        </div>
      </section>

      <section aria-labelledby="needs-attention">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-danger">01 / Priority queue</p><h2 id="needs-attention" className="mt-1 text-xl font-semibold tracking-tight">Needs attention</h2><p className="mt-1 text-sm text-muted">Items requiring review or intervention.</p></div>
          <span className="hidden items-center gap-1.5 text-[11px] text-muted sm:inline-flex"><span className="size-1.5 rounded-full bg-[var(--success)]" /> <span key={liveLabel} className="motion-safe:animate-[lifeops-fade-in_320ms_var(--ease-standard)_both]">{liveLabel === "Live household status" ? "Live data" : "Updated just now"}</span></span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { key: "open_incidents" as const, label: "Open incidents", detail: "Active service disruption", icon: AlertTriangle, to: "/incidents", tone: "text-danger" },
            { key: "overdue_tasks" as const, label: "Overdue tasks", detail: "Past their due date", icon: Clock3, to: "/tasks?scope=overdue", tone: "text-[var(--warning)]" },
            { key: "maintenance_overdue" as const, label: "Overdue maintenance", detail: "Requires scheduling", icon: Wrench, to: "/maintenance", tone: "text-[var(--warning)]" },
            { key: "approvals_waiting" as const, label: "Approvals waiting", detail: "Pending your decision", icon: ClipboardList, to: "/my-work", tone: "text-[var(--info)]" },
          ].map((item, index) => {
            const count = value(item.key);
            const urgent = !summary.isError && count !== 0 && (item.key === "open_incidents" || item.key === "overdue_tasks" || item.key === "maintenance_overdue");
            return (
            <Link key={item.key} to={item.to} style={{ animationDelay: `${index * 70}ms` }} className={`velocity-tilt group rounded-xl border bg-surface p-4 transition-[transform,box-shadow,border-color,background-color] duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface2/70 motion-safe:animate-[lifeops-fade-in_420ms_var(--ease-standard)_both] ${urgent ? "border-danger/55 bg-danger/[0.035] shadow-[0_8px_24px_-18px_var(--danger)]" : "border-line"}`}>
              <div className="flex items-center justify-between"><span className={`grid size-8 place-items-center rounded-lg bg-surface2 ${urgent ? "bg-danger/10" : ""} ${item.tone}`}><item.icon className="size-4" /></span><ArrowUpRight className="size-4 text-muted/60 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" /></div>
               {summary.isLoading ? <Skeleton className="mt-4 h-7 w-12" /> : <p className={`mt-4 font-mono text-[1.7rem] font-semibold leading-none tracking-tight tabular-nums ${urgent ? "text-danger" : ""}`}>{summary.isError ? "—" : <RollNumber value={count} />}</p>}
              <p className="mt-2 text-sm font-medium">{item.label}</p><p className="mt-0.5 text-xs text-muted">{item.detail}</p>
            </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-8 xl:grid-cols-12">
        <div className="space-y-8 xl:col-span-8">
          <section aria-labelledby="happening-now">
            <div className="mb-3"><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">02 / Execution</p><h2 id="happening-now" className="mt-1 text-xl font-semibold tracking-tight">Happening now</h2><p className="mt-1 text-sm text-muted">Work currently in motion across the household.</p></div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { key: "active_tasks" as const, label: "Active tasks", detail: "Currently in progress", icon: CheckSquare, to: "/tasks?scope=all", tone: "text-accent" },
                { key: "my_tasks" as const, label: "My active tasks", detail: "Assigned to you", icon: CheckSquare, to: "/my-work", tone: "text-accent" },
                { key: "pending_requests" as const, label: "Pending requests", detail: "Awaiting progress", icon: ClipboardList, to: "/requests?tab=all", tone: "text-[var(--info)]" },
               ].map((item, index) => <Link key={item.key} to={item.to} style={{ animationDelay: `${index * 70 + 180}ms` }} className="velocity-tilt group flex items-center gap-3 rounded-xl border border-line bg-surface p-4 transition-[transform,border-color,background-color] duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface2/70 motion-safe:animate-[lifeops-fade-in_420ms_var(--ease-standard)_both]"><span className={`grid size-9 place-items-center rounded-lg bg-surface2 ${item.tone}`}><item.icon className="size-[17px]" /></span><span className="min-w-0 flex-1">{summary.isLoading ? <Skeleton className="mb-1 h-6 w-10" /> : <span className="block font-mono text-xl font-semibold tabular-nums">{summary.isError ? "—" : <RollNumber value={value(item.key)} />}</span>}<span className="block text-sm font-medium">{item.label}</span><span className="mt-0.5 block text-xs text-muted">{item.detail}</span></span><ArrowUpRight className="size-4 text-muted/60 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" /></Link>)}
            </div>
          </section>

          <section aria-label="Recent changes">
          <Card title="Recent changes" action={<Link to="/activity" className="inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-accent">View activity <ArrowRight className="size-3.5" /></Link>}>
            {activity.isLoading ? <ActivityLoading /> : activity.isError ? <ErrorNote message={(activity.error as Error).message} /> : (activity.data?.items.length ? (
              <ul className="divide-y divide-line">{activity.data.items.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 motion-safe:animate-[lifeops-fade-in_420ms_var(--ease-standard)_both]" style={{ animationDelay: `${Math.min(240, activity.data.items.indexOf(a) * 45)}ms` }}>
                  <div className="min-w-0">{a.url ? <Link to={a.url} className="block truncate text-sm hover:text-accent">{label(a)}</Link> : <p className="truncate text-sm">{label(a)}</p>}<p className="mt-0.5 text-xs text-muted">{a.record_type}{a.record_number ? ` · ${a.record_number}` : ""}</p></div>
                  <span className="shrink-0 text-xs text-muted">{fmt(a.created_at)}</span>
                </li>
              ))}</ul>
            ) : <EmptyState icon={Activity} title="Nothing has happened yet" text="Incidents, requests and assignments will appear here as activity is recorded." />)}
          </Card>
          </section>

        </div>

        <aside className="space-y-5 xl:col-span-4">
          <section aria-label="Upcoming">
          <Card title="Upcoming" action={<Link to="/maintenance" className="text-xs font-medium text-muted hover:text-accent">Open schedule</Link>}>
             <div className="space-y-3 text-sm"><div className="flex items-center justify-between"><span className="text-muted">Maintenance due</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono"><RollNumber value={value("maintenance_due")} /></span>}</div><div className="flex items-center justify-between"><span className="text-muted">Confirmations waiting</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono"><RollNumber value={value("confirmations_waiting")} /></span>}</div></div>
          </Card>
          </section>
          <section aria-label="Resources">
           <Card title="Resources" action={<span className="inline-flex items-center gap-1 text-xs text-muted"><Users className="size-3.5" /> {members.isLoading ? <Skeleton className="h-3 w-5" /> : members.data?.length ?? "—"}</span>}>
            <div className="grid gap-2">{shortcuts.map((item) => <Link key={item.label} to={item.to} className="group flex items-center gap-3 rounded-lg border border-line bg-bg/40 p-3 transition hover:border-accent/40 hover:bg-surface2/60"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface2 text-muted group-hover:text-accent"><item.icon className="size-4" /></span><span className="min-w-0"><span className="block text-sm font-medium">{item.label}</span><span className="mt-0.5 block text-xs text-muted">{item.detail}</span></span><ArrowUpRight className="ml-auto size-3.5 text-muted/60 group-hover:text-accent" /></Link>)}</div>
          </Card>
          </section>
           <Card title="My work" action={<Link to="/my-work" className="text-xs font-medium text-muted hover:text-accent">Open</Link>}>
             <ul className="space-y-3 text-sm">
                <li className="flex items-center justify-between"><span className="text-muted">My open incidents</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono"><RollNumber value={value("my_incidents")} /></span>}</li>
                <li className="flex items-center justify-between"><span className="text-muted">My active tasks</span>{summary.isLoading ? <Skeleton className="h-4 w-8" /> : summary.isError ? <span className="font-mono">—</span> : <span className="font-mono"><RollNumber value={value("my_tasks")} /></span>}</li>
             </ul>
           </Card>
           <Card title="Household" action={<span className="inline-flex items-center gap-1 text-xs text-muted"><Users className="size-3.5" /> {members.isLoading ? <Skeleton className="h-3 w-5" /> : members.data?.length ?? "—"}</span>}>
             {members.isError ? <ErrorNote message="Could not load household members" /> : members.isLoading ? <MembersLoading /> : (
               <ul className="divide-y divide-line">
                {(members.data ?? []).map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <Avatar name={m.full_name} src={m.avatar_url} size={38} />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{m.full_name}</p><p className="mt-0.5 text-xs capitalize text-muted">{m.role}</p></div>
                    {m.is_active && <span className="size-2 rounded-full bg-[var(--success)]" title="Active member" />}
                  </li>
                ))}
               </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
