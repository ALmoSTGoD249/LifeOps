import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckSquare, ChevronLeft, ChevronRight, KanbanSquare, ListTodo, Plus, Repeat } from "lucide-react";
import { api } from "../lib/api";
import { PriorityBadge, fmt, useMembers } from "../lib/incidents";
import { TSTATE_LABEL, TaskStateBadge, isTaskOverdue, type Task } from "../lib/tasks";
import { Avatar, Button, Card, EmptyState, ErrorNote, Modal, Select, Spinner, cx, promptDialog } from "../components/ui";
import TaskForm, { taskPayload } from "../components/TaskForm";
import { PageHeader } from "./Placeholder";

const SCOPES: [string, string][] = [["mine", "My tasks"], ["by_me", "Assigned by me"], ["upcoming", "Upcoming"], ["overdue", "Overdue"], ["unassigned", "Unassigned"], ["all", "All"]];
const COLS = ["open", "in_progress", "blocked", "completed"];
const VIEWS = [["table", ListTodo, "Table"], ["board", KanbanSquare, "Board"], ["calendar", CalendarDays, "Calendar"]] as const;
const COL_DOT: Record<string, string> = { open: "bg-neutral", in_progress: "bg-info", blocked: "bg-warning", completed: "bg-success" };
const SIZE = 25;
type Page = { items: Task[]; total: number };

function Meta({ t }: { t: Task }) {
  const bits = [t.parent?.number, t.category].filter(Boolean).join(" · ");
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-muted">
      {bits && <span className="truncate">{bits}</span>}
      {t.recurrence && <span className="inline-flex items-center gap-1"><Repeat className="size-3" aria-hidden="true" /><span className="sr-only">Recurring</span></span>}
      {isTaskOverdue(t) && <span className="rounded-full bg-danger/10 px-1.5 py-px text-[11px] font-medium text-danger">Overdue</span>}
      {t.is_blocked_by_dependency && <span className="rounded-full bg-warning/10 px-1.5 py-px text-[11px] font-medium text-warning">Waiting on dependency</span>}
      {t.checklist_total > 0 && <span className="font-mono text-[11px] tabular-nums text-muted/80">{t.checklist_done}/{t.checklist_total}</span>}
    </span>
  );
}

export default function TaskList() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const members = useMembers().data ?? [];
  const get = (k: string, d = "") => sp.get(k) ?? d;
  const scope = get("scope", "mine"), view = get("view", "table"), page = Number(get("page", "1")) || 1, assignee = get("assigned");
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [err, setErr] = useState("");
  const setParam = (patch: Record<string, string | null>) => setSp((prev) => {
    const n = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k);
    if (!("page" in patch)) n.delete("page");
    return n;
  }, { replace: true });

  const gridStart = new Date(cursor); gridStart.setDate(1 - ((cursor.getDay() + 6) % 7));
  const gridEnd = new Date(gridStart); gridEnd.setDate(gridEnd.getDate() + 42);

  const qs = new URLSearchParams({ scope });
  if (assignee) qs.set("assigned_to", assignee);
  if (view === "table") { qs.set("page", String(page)); qs.set("page_size", String(SIZE)); }
  else { qs.set("page_size", "200"); qs.set("sort", view === "board" ? "updated_at" : "due_date"); if (view === "board") { qs.set("order", "desc"); qs.set("state", "open,in_progress,blocked,completed"); } }
  if (view === "calendar") { qs.set("due_from", gridStart.toISOString()); qs.set("due_to", gridEnd.toISOString()); }
  const list = useQuery({ queryKey: ["tasks", qs.toString()], queryFn: () => api<Page>(`/tasks?${qs}`), placeholderData: keepPreviousData });
  const items = list.data?.items ?? [];

  const create = useMutation({
    mutationFn: (b: object) => api<Task>("/tasks", { method: "POST", body: b }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tasks"] }); setParam({ new: null, incident: null }); },
  });
  const move = useMutation({
    mutationFn: (v: { number: string; to: string; blocked_reason?: string }) => api(`/tasks/${v.number}/transition`, { method: "POST", body: { to: v.to, blocked_reason: v.blocked_reason } }),
    onSuccess: () => { setErr(""); qc.invalidateQueries({ queryKey: ["tasks"] }); }, onError: (e) => setErr((e as Error).message),
  });
  const moveTo = async (t: Task, to: string) => {
    if (t.state === to) return;
    let reason: string | undefined;
    if (to === "blocked") {
      const r = await promptDialog({
        title: `Block ${t.number}?`,
        message: "What is blocking this task?",
        placeholder: "e.g. Waiting for a part",
        confirmLabel: "Block",
        defaultValue: t.blocked_reason ?? "",
      });
      if (r === null) return;
      reason = r;
    }
    move.mutate({ number: t.number, to, blocked_reason: reason });
  };

  const empty = <EmptyState icon={CheckSquare} title="Nothing here" text={scope === "mine" ? "You have no open tasks. Enjoy it, or create one." : "No tasks match this view."}><Button variant="primary" className="rounded-full" onClick={() => setParam({ new: "1" })}><Plus className="size-4" />New task</Button></EmptyState>;
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const days = Array.from({ length: 42 }, (_, n) => { const d = new Date(gridStart); d.setDate(d.getDate() + n); return d; });
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = new Map<string, Task[]>();
  for (const t of items) if (t.due_date) { const k = key(new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(t.due_date) ? t.due_date : t.due_date + "Z")); byDay.set(k, [...(byDay.get(k) ?? []), t]); }

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <PageHeader title="Tasks" subtitle="Everything that needs doing, from incidents, requests, maintenance or just life." />
        <Button variant="primary" className="shrink-0 rounded-full" aria-label="New task" onClick={() => setParam({ new: "1" })}><Plus className="size-4" /><span className="hidden sm:inline">New task</span></Button>
      </div>

      <div className="mb-4 space-y-2.5">
        <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {SCOPES.map(([k, l]) => <button key={k} onClick={() => setParam({ scope: k })} aria-pressed={scope === k} className={cx("tab-pill shrink-0", scope === k && "tab-pill-active")}>{l}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Assignee" className="h-9 rounded-full" value={assignee} onChange={(e) => setParam({ assigned: e.target.value || null })}><option value="">Anyone</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</Select>
          <div role="group" aria-label="Task view" className="ml-auto inline-flex items-center rounded-full bg-surface2 p-0.5">
            {VIEWS.map(([k, I, l]) => (
              <button key={k} aria-label={`${l} view`} aria-pressed={view === k} title={l} onClick={() => setParam({ view: k })} className={cx("grid min-h-8 min-w-8 place-items-center rounded-full transition", view === k ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}><I className="size-4" /></button>
            ))}
          </div>
        </div>
      </div>

      {err && <div className="mb-3"><ErrorNote message={err} /></div>}
      {list.isError ? <ErrorNote message={(list.error as Error).message} /> : list.isLoading ? <div className="h-48"><Spinner /></div> : view === "table" ? (
        <>
          <Card className="overflow-hidden [&>div]:p-0">
            {items.length === 0 ? empty : (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-line/70 px-4 py-2.5">
                  <span className="text-xs font-medium text-muted">{total} task{total === 1 ? "" : "s"}</span>
                  <span className="text-[11px] text-muted/70">Select a task for details</span>
                </div>
                <ul className="divide-y divide-line">
                  {items.map((t) => (
                    <li key={t.id} className="group relative">
                      <Link to={`/tasks/${t.number}`} className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface2/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-surface2/60">
                        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-surface2 text-muted transition-colors group-hover:text-accent">
                          <CheckSquare className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono text-[11px] font-medium text-accent">{t.number}</span>
                            <TaskStateBadge s={t.state} />
                            <PriorityBadge p={t.priority} />
                          </span>
                          <span className="mt-1 block truncate text-[15px] font-medium">{t.title}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Meta t={t} />
                            {t.due_date && <span className="text-[11px] text-muted sm:hidden">{fmt(t.due_date)}</span>}
                          </span>
                        </span>
                        <span className="hidden shrink-0 flex-col items-end gap-1 pt-0.5 sm:flex">
                          {t.assigned_to ? (
                            <span className="flex items-center gap-1.5 text-[11px] text-muted">
                              <span className="hidden max-w-24 truncate md:inline">{t.assigned_to.full_name}</span>
                              <Avatar name={t.assigned_to.full_name} src={t.assigned_to.avatar_url} size={22} />
                            </span>
                          ) : <span className="text-[11px] text-muted">Unassigned</span>}
                          <span className={cx("text-[11px]", isTaskOverdue(t) ? "text-danger" : "text-muted")}>{fmt(t.due_date)}</span>
                        </span>
                        <ChevronRight className="mt-1 size-4 shrink-0 text-muted/50 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
          {total > SIZE && (
            <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
              <span className="text-xs">{(page - 1) * SIZE + 1}–{Math.min(page * SIZE, total)} of {total}</span>
              <div className="flex gap-2">
                <Button className="rounded-full" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })}>Previous</Button>
                <Button className="rounded-full" disabled={page >= pages} onClick={() => setParam({ page: String(page + 1) })}>Next</Button>
              </div>
            </div>
          )}
        </>
      ) : view === "board" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {COLS.map((c) => {
            const col = items.filter((t) => t.state === c);
            return (
              <section key={c} aria-label={TSTATE_LABEL[c]} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const t = items.find((x) => x.number === e.dataTransfer.getData("text/plain")); if (t) void moveTo(t, c); }} className="min-h-40 rounded-[18px] border border-line/70 bg-surface2/30 p-2.5">
                <h3 className="mb-2 flex items-center justify-between px-1.5 text-[12px] font-semibold text-muted">
                  <span className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", COL_DOT[c])} aria-hidden="true" />{TSTATE_LABEL[c]}</span>
                  <span className="rounded-full bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums">{col.length}</span>
                </h3>
                <ul className="space-y-2">
                  {col.map((t) => (
                    <li key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", t.number)} className="cursor-grab rounded-2xl border border-line/70 bg-surface p-3 shadow-[var(--shadow-sm)] transition hover:border-muted/50 active:cursor-grabbing active:scale-[.99]">
                      <Link to={`/tasks/${t.number}`} className="block text-sm font-medium leading-snug hover:text-accent">{t.title}</Link>
                      <div className="mt-1.5"><Meta t={t} /></div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <PriorityBadge p={t.priority} />
                        {t.assigned_to && <Avatar name={t.assigned_to.full_name} src={t.assigned_to.avatar_url} size={20} />}
                      </div>
                      <Select aria-label={`Move ${t.number}`} className="mt-2 h-9 w-full rounded-full text-xs" value={t.state} onChange={(e) => void moveTo(t, e.target.value)}>{["open", "in_progress", "blocked", "completed", "cancelled"].map((s) => <option key={s} value={s}>{TSTATE_LABEL[s]}</option>)}</Select>
                    </li>
                  ))}
                </ul>
                {!col.length && <p className="rounded-xl border border-dashed border-line/70 px-2 py-5 text-center text-xs text-muted/70">No tasks</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <Card className="[&>div]:p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <h2 className="text-[15px] font-semibold">{monthLabel}</h2>
            <div className="flex items-center gap-0.5">
              <Button variant="ghost" className="rounded-full" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><ChevronLeft className="size-4" /></Button>
              <Button variant="ghost" className="min-h-8 rounded-full px-3 text-xs" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
              <Button variant="ghost" className="rounded-full" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}><ChevronRight className="size-4" /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-line/70 text-center text-[11px] font-medium uppercase tracking-wide text-muted">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}</div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const ts = byDay.get(key(d)) ?? [];
              const today = key(d) === key(new Date());
              return (
                <div key={key(d)} className={cx("min-h-20 border-b border-r border-line/60 p-1.5 text-xs sm:min-h-24", d.getMonth() !== cursor.getMonth() && "bg-surface2/20 text-muted/60")}>
                  <span className={cx("mb-1 inline-grid size-5 place-items-center rounded-full font-medium", today && "bg-accent text-accentfg")}>{d.getDate()}</span>
                  {ts.slice(0, 3).map((t) => <button key={t.id} onClick={() => nav(`/tasks/${t.number}`)} title={t.title} className={cx("mb-0.5 block w-full truncate rounded-md bg-surface2 px-1.5 py-1 text-left text-[11px] leading-tight transition hover:bg-line/60", t.state === "completed" && "line-through opacity-60", isTaskOverdue(t) && "text-danger")}>{t.title}</button>)}
                  {ts.length > 3 && <span className="px-1 text-[11px] text-muted">+{ts.length - 3} more</span>}
                </div>
              );
            })}
          </div>
          {!items.length && <p className="p-4 text-center text-sm text-muted">No tasks with a due date in this view.</p>}
        </Card>
      )}
      {get("new") === "1" && <Modal title="New task" onClose={() => setParam({ new: null, incident: null })}>
        <TaskForm incident={get("incident")} submitLabel="Create task" busy={create.isPending} error={create.isError ? (create.error as Error).message : undefined} onSubmit={(v) => create.mutate(taskPayload(v, true))} onCancel={() => setParam({ new: null, incident: null })} /></Modal>}
    </div>
  );
}
