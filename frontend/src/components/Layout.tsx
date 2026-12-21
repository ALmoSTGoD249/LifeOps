import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, CheckSquare, ChevronsLeft, ChevronsRight, ClipboardList, LayoutDashboard, LogOut, Monitor, Moon, MoreHorizontal, Plus, Search, Sun, User as UserIcon, Users, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { usePrefs } from "../lib/prefs";
import { api, API_BASE } from "../lib/api";
import { NAV } from "../nav";
import { Avatar, cx } from "./ui";

function useOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  });
  return ref;
}

function Menu({ trigger, children, align = "right", wide = false, menuClassName, label }: { trigger: (toggle: (event?: { currentTarget: EventTarget | null }) => void, open: boolean) => ReactNode; children: (close: () => void) => ReactNode; align?: "left" | "right"; wide?: boolean; menuClassName?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [placement, setPlacement] = useState<{ horizontal: "left" | "right"; vertical: "above" | "below" }>({ horizontal: align, vertical: "below" });
  const closeTimer = useRef<number | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const close = () => setOpen(false);
  const ref = useOutside(close);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggle = (event?: { currentTarget: EventTarget | null }) => {
    if (!open && event?.currentTarget instanceof HTMLElement) triggerRef.current = event.currentTarget;
    setOpen((value) => !value);
  };

  useEffect(() => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    if (open) {
      // Re-mount immediately so an exit in progress can be interrupted by an enter.
      setMounted(true);
    } else if (mounted) {
      closeTimer.current = window.setTimeout(() => {
        setMounted(false);
        closeTimer.current = null;
      }, 120);
    }
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useLayoutEffect(() => {
    if (!mounted || !menuRef.current || !ref.current) return;
    const wrapper = ref.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const padding = 8;
    const horizontal = align === "right"
      ? wrapper.right - menu.width < padding ? "left" : "right"
      : wrapper.left + menu.width > window.innerWidth - padding ? "right" : "left";
    const belowTop = wrapper.bottom + padding;
    const aboveTop = wrapper.top - padding - menu.height;
    const vertical = belowTop + menu.height > window.innerHeight - padding && aboveTop >= padding ? "above" : "below";
    setPlacement({ horizontal, vertical });
  }, [align, mounted, ref]);

  const origin = `${placement.vertical === "below" ? "top" : "bottom"} ${placement.horizontal}`;
  return (
    <div ref={ref} className="relative">
      {trigger(toggle, open)}
      {mounted && <div ref={menuRef} role="dialog" aria-label={label} tabIndex={-1} onKeyDown={(e) => {
        const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled])"));
        const index = items.indexOf(document.activeElement as HTMLElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          items[(index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        } else if (e.key === "Home" || e.key === "End") {
          e.preventDefault();
          items[e.key === "Home" ? 0 : items.length - 1]?.focus();
        }
      }} style={{ transformOrigin: origin, "--menu-shift-x": placement.horizontal === "right" ? "4px" : "-4px", "--menu-shift-y": placement.vertical === "above" ? "4px" : "-4px" } as CSSProperties} data-menu-open={open} className={cx("lifeops-menu absolute z-40 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-2xl", open ? "lifeops-menu-enter" : "lifeops-menu-exit", wide ? "w-96" : "w-64", placement.vertical === "below" ? "top-11" : "bottom-11", placement.horizontal === "right" ? "right-0" : "left-0", menuClassName)}>{children(close)}</div>}
    </div>
  );
}

const itemCls = "flex min-h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-left text-sm text-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const iconBtn = "grid size-10 place-items-center rounded-full text-muted hover:bg-surface2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

type Hit = { kind: string; number: string; title: string; subtitle: string; url: string };
type SearchOut = { q: string; total: number; groups: Record<string, Hit[]> };
type Notif = { id: string; kind: string; title: string; body: string; record_number: string | null; url: string | null; created_at: string; read_at: string | null };
type NotifOut = { items: Notif[]; unread: number };

function useDebounced(value: string, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function Palette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim());
  const sections = useMemo(() => NAV.filter((n) => (!n.adminOnly || user?.role === "admin") && n.label.toLowerCase().includes(q.toLowerCase())), [q, user]);
  const search = useQuery({ queryKey: ["search", dq], queryFn: () => api<SearchOut>(`/search?q=${encodeURIComponent(dq)}&limit=5`), enabled: dq.length >= 2 });
  const groups = useMemo(() => Object.entries(search.data?.groups ?? {}).filter(([, v]) => v.length), [search.data]);
  const flat = groups.flatMap(([, v]) => v);
  const go = (p: string) => { nav(p); onClose(); };
  const previous = useRef<HTMLElement | null>(null);
  useEffect(() => {
    previous.current = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous.current?.focus?.(); };
  }, [onClose]);
  return (
    <div className="lifeops-overlay fixed inset-0 z-50 grid place-items-start px-4 pt-[max(10svh,env(safe-area-inset-top))]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="mx-auto w-full max-w-2xl overflow-hidden rounded-[22px] border border-line bg-surface shadow-[var(--shadow-lg)]">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { if (flat[0]) go(flat[0].url); else if (sections[0]) go(sections[0].path); } }} placeholder="Search incidents, tasks, requests, assets, knowledge…" className="h-12 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted/60" />
          <button onClick={onClose} aria-label="Close search" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface2 text-muted"><X className="size-4" /></button>
        </div>
        <div className="max-h-[65svh] overflow-auto overscroll-contain p-2">
          {dq.length < 2 ? (
            <>
              <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted/60">Sections</p>
              <ul className="p-1">{sections.map((n) => <li key={n.path}><button className={itemCls} onClick={() => go(n.path)}><n.icon className="size-4 text-muted" />{n.label}</button></li>)}</ul>
            </>
          ) : search.isLoading ? <p className="px-3 py-8 text-center text-sm text-muted">Searching…</p> : search.isError ? <p className="px-3 py-8 text-center text-sm text-danger">Search is unavailable right now.</p> : groups.length ? groups.map(([name, items]) => (
            <section key={name} className="mb-2">
              <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted/60">{name.replace("_", " ")}</p>
              <ul>{items.map((h) => <li key={`${h.kind}-${h.number}`}><button className={cx(itemCls, "justify-between")} onClick={() => go(h.url)}><span className="min-w-0 truncate"><span className="mr-2 font-mono text-xs text-accent">{h.number}</span>{h.title}</span><span className="ml-3 shrink-0 text-xs text-muted">{h.subtitle}</span></button></li>)}</ul>
            </section>
          )) : <p className="px-3 py-8 text-center text-sm text-muted">No matching records. Try a number, title, or keyword.</p>}
        </div>
        <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Press Enter to open the top result.</p>
      </div>
    </div>
  );
}

function NotificationsMenu() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: () => api<NotifOut>("/notifications?limit=20"), refetchInterval: 30000 });
  useEffect(() => {
    const es = new EventSource(`${API_BASE}/notifications/stream`, { withCredentials: true } as EventSourceInit);
    es.onmessage = () => { qc.invalidateQueries({ queryKey: ["notifications"] }); };
    return () => es.close();
  }, [qc]);
  const markAll = async () => { await api("/notifications/read-all", { method: "POST" }); qc.invalidateQueries({ queryKey: ["notifications"] }); };
  const openOne = async (n: Notif, close: () => void, nav: (p: string) => void) => { if (!n.read_at) await api(`/notifications/${n.id}/read`, { method: "POST" }); qc.invalidateQueries({ queryKey: ["notifications"] }); close(); if (n.url) nav(n.url); };
  const nav = useNavigate();
  const unread = q.data?.unread ?? 0;
  return (
    <Menu label="Notifications" wide menuClassName="lifeops-notification-menu" trigger={(t) => (
      <button onClick={t} aria-label="Notifications" className={cx(iconBtn, "relative")}>
        <Bell className="size-[19px]" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-semibold leading-4 text-accentfg">{unread > 9 ? "9+" : unread}</span>}
      </button>
    )}>
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-3 py-2"><p className="text-sm font-semibold">Notifications</p>{unread > 0 && <button onClick={markAll} className="min-h-10 px-2 text-xs font-medium text-accent hover:underline">Mark all read</button>}</div>
          <div className="max-h-96 overflow-auto overscroll-contain">
            {q.isLoading ? <p className="px-3 py-8 text-center text-sm text-muted">Loading…</p> : q.isError ? <p className="px-3 py-8 text-center text-sm text-danger">Could not load notifications.</p> : (q.data?.items ?? []).length ? (q.data!.items.map((n) => (
              <button key={n.id} onClick={() => openOne(n, close, nav)} className={cx("block w-full rounded-xl px-3 py-2.5 text-left hover:bg-surface2", !n.read_at && "bg-accent/5")}>
                <p className="truncate text-sm text-ink">{n.title}</p>
                {n.body && <p className="mt-0.5 truncate text-xs text-muted">{n.body}</p>}
                <p className="mt-1 text-[11px] text-muted">{new Date(n.created_at).toLocaleString()}</p>
              </button>
            ))) : <p className="px-3 py-8 text-center text-sm text-muted">No notifications yet. Assignments, approvals and updates will appear here.</p>}
          </div>
        </div>
      )}
    </Menu>
  );
}

const navGroups = [
  { label: "Workspace", paths: ["/", "/my-work"] },
  { label: "Operations", paths: ["/incidents", "/catalog", "/requests", "/tasks"] },
  { label: "Household", paths: ["/assets", "/maintenance", "/knowledge"] },
  { label: "System", paths: ["/activity", "/admin"] },
];

function NavList({ collapsed, onNavigate, alwaysLabels = false }: { collapsed: boolean; onNavigate?: () => void; alwaysLabels?: boolean }) {
  const { user } = useAuth();
  const visible = NAV.filter((n) => !n.adminOnly || user?.role === "admin");
  return (
    <nav className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-2 py-2">
      {navGroups.map((group) => {
        const items = visible.filter((n) => group.paths.includes(n.path));
        if (!items.length) return null;
        return (
          <section key={group.label} className="space-y-0.5">
            <p className={cx("hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted/60 min-[1200px]:block", collapsed && !alwaysLabels && "min-[1200px]:hidden", alwaysLabels && "block")}>{group.label}</p>
            {items.map((n) => (
              <NavLink key={n.path} to={n.path} end={n.path === "/"} onClick={onNavigate} title={n.label} aria-label={n.label}
                className={({ isActive }) => cx("lifeops-nav-link flex min-h-10 items-center justify-center gap-3 rounded-xl px-0 py-2 text-[14px] transition-colors min-[1200px]:justify-start min-[1200px]:px-3", alwaysLabels && "justify-start px-3", isActive ? "text-ink" : "text-muted")}>
                <n.icon className="size-[19px] shrink-0" />{<span className={cx("truncate", alwaysLabels ? "inline" : "hidden min-[1200px]:inline", collapsed && !alwaysLabels && "min-[1200px]:hidden")}>{n.label}</span>}
              </NavLink>
            ))}
          </section>
        );
      })}
    </nav>
  );
}

function MoreSheet({ onClose }: { onClose: () => void }) {
  const { prefs, update } = usePrefs();
  const themes = [["dark", "Dark", Moon], ["light", "Light", Sun], ["system", "System", Monitor]] as const;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="lifeops-overlay fixed inset-0 z-50 flex items-end md:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Browse" className="lifeops-sheet safe-bottom max-h-[86svh] w-full overflow-y-auto overscroll-contain">
        <div className="lifeops-sheet-grabber" />
        <div className="flex items-center justify-between px-5 pb-2 pt-2"><span className="text-[17px] font-semibold tracking-tight">Browse</span><button aria-label="Close" onClick={onClose} className={iconBtn}><X className="size-4" /></button></div>
        <NavList collapsed={false} onNavigate={onClose} alwaysLabels />
        <div className="border-t border-line px-5 py-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted/60">Appearance</p>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface2 p-1">
            {themes.map(([v, l, I]) => <button key={v} onClick={() => update({ theme: v })} className={cx("flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition", prefs.theme === v ? "bg-surface text-ink shadow-sm" : "text-muted")}><I className="size-4" />{l}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { prefs, update } = usePrefs();
  const nav = useNavigate();
  const location = useLocation();
  const main = useRef<HTMLElement>(null);
  const [palette, setPalette] = useState(false);
  const [more, setMore] = useState(false);
  const collapsed = prefs.sidebar_collapsed;

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(true); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    const item = NAV.find((n) => n.path === location.pathname || (n.path !== "/" && location.pathname.startsWith(n.path + "/")));
    document.title = item ? `${item.label} · LifeOps` : "LifeOps";
    setMore(false);
  }, [location.pathname]);

  const themes = [["dark", "Dark", Moon], ["light", "Light", Sun], ["system", "System", Monitor]] as const;
  const ThemeIcon = themes.find((t) => t[0] === prefs.theme)![2];
  const quick = [["Report an incident", "/incidents?new=1"], ["Submit a request", "/catalog"], ["Create a task", "/tasks?new=1"], ["Add an asset", "/assets"], ["Schedule maintenance", "/maintenance"]] as const;
  const phoneTabs = [
    { path: "/", label: "Home", icon: LayoutDashboard },
    { path: "/incidents", label: "Incidents", icon: AlertTriangle },
    { path: "/requests", label: "Requests", icon: ClipboardList },
    { path: "/tasks", label: "Tasks", icon: CheckSquare },
  ];
  const morePaths = ["/my-work", "/catalog", "/assets", "/maintenance", "/knowledge", "/activity", "/admin", "/profile"];
  const moreActive = morePaths.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  return (
    <div className="flex h-[100svh] min-h-svh w-full max-w-full overflow-hidden bg-bg">
      <aside className={cx("hidden h-full w-[76px] shrink-0 flex-col border-r border-line bg-surface md:flex", collapsed ? "min-[1200px]:w-[84px]" : "min-[1200px]:w-[264px]")}>
        <div className="flex h-16 shrink-0 items-center justify-center gap-2.5 min-[1200px]:justify-start min-[1200px]:px-5">
          <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent text-sm font-bold text-accentfg">L</span>
          <span className={cx("hidden truncate text-[17px] font-semibold tracking-tight min-[1200px]:inline", collapsed && "min-[1200px]:hidden")}>LifeOps</span>
        </div>
        <NavList collapsed={collapsed} />
        <div className="border-t border-line p-2">
          <button onClick={() => update({ sidebar_collapsed: !collapsed })} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden min-h-10 w-full items-center gap-2 rounded-xl px-3 text-xs text-muted transition hover:bg-surface2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent min-[1200px]:flex">
            {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" />Collapse</>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="safe-top relative z-30 shrink-0 border-b border-line bg-surface/90 backdrop-blur-xl">
          <div className="safe-x flex h-14 items-center gap-2 md:h-16">
            <NavLink to="/" className="flex items-center gap-2 md:hidden" aria-label="LifeOps home">
              <span className="grid size-8 place-items-center rounded-[10px] bg-accent text-sm font-bold text-accentfg">L</span>
            </NavLink>
            <button onClick={() => setPalette(true)} aria-label="Search" className="hidden h-10 min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface2 px-3 text-sm text-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:flex sm:max-w-xs md:max-w-sm">
              <Search className="size-4 shrink-0" /><span className="truncate">Search</span><kbd className="ml-auto hidden rounded-md border border-line px-1.5 font-mono text-[10px] lg:block">⌘K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-0.5">
              <button onClick={() => setPalette(true)} aria-label="Search" className={cx(iconBtn, "sm:hidden")}><Search className="size-[19px]" /></button>
              <Menu label="Quick actions" menuClassName="lifeops-quick-menu" trigger={(t, open) => <button onClick={t} aria-label="Quick create" aria-haspopup="dialog" aria-expanded={open} className={cx("lifeops-quick-trigger grid size-9 place-items-center bg-accent text-accentfg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", open && "is-open")}><Plus className="size-4" /></button>}>
                {(close) => quick.map(([l, p], index) => <button key={p} style={{ "--quick-delay": `${index * 22}ms` } as CSSProperties} className={cx(itemCls, "lifeops-quick-item")} onClick={() => { nav(p); close(); }}>{l}</button>)}
              </Menu>
              <NotificationsMenu />
              <Menu label="Theme" trigger={(t, open) => <button onClick={t} aria-label="Theme" aria-haspopup="dialog" aria-expanded={open} className={cx(iconBtn, "hidden md:grid")}><ThemeIcon className="size-[19px]" /></button>}>
                {(close) => themes.map(([v, l, I]) => <button key={v} className={cx(itemCls, prefs.theme === v && "text-accent")} onClick={() => { update({ theme: v }); close(); }}><I className="size-4" />{l}</button>)}
              </Menu>
              <Menu label="Account" trigger={(t, open) => <button onClick={t} aria-label="Account" aria-haspopup="dialog" aria-expanded={open} className="ml-0.5 grid size-10 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><Avatar name={user?.full_name ?? ""} src={user?.avatar_url} /></button>}>
                {(close) => (
                  <>
                    <div className="px-2.5 py-2"><p className="truncate text-sm font-semibold">{user?.full_name}</p><p className="truncate text-xs text-muted">{user?.email}</p></div>
                    <div className="my-1 h-px bg-line" />
                    <button className={itemCls} onClick={() => { nav("/profile"); close(); }}><UserIcon className="size-4" />Profile and password</button>
                    <button className={itemCls} onClick={() => logout()}><Users className="size-4" />Switch user</button>
                    <button className={itemCls} onClick={() => logout()}><LogOut className="size-4" />Sign out</button>
                  </>
                )}
              </Menu>
            </div>
          </div>
        </header>
        <main ref={main} className="safe-x min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-8 md:pb-10 md:pt-7">
          <div className="mx-auto w-full max-w-[1320px]"><Outlet /></div>
        </main>
      </div>

      <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/92 backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5">
          {phoneTabs.map((n) => (
            <NavLink key={n.path} to={n.path} end={n.path === "/"} className={({ isActive }) => cx("flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors", isActive ? "text-accent" : "text-muted")}>{({ isActive }) => <><n.icon className="size-[22px]" strokeWidth={isActive ? 2.2 : 1.8} /><span>{n.label}</span></>}</NavLink>
          ))}
          <button onClick={() => setMore(true)} aria-label="More navigation" aria-expanded={more} className={cx("flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium", moreActive ? "text-accent" : "text-muted")}><MoreHorizontal className="size-[22px]" strokeWidth={moreActive ? 2.2 : 1.8} /><span>More</span></button>
        </div>
      </nav>

      {more && <MoreSheet onClose={() => setMore(false)} />}
      {palette && <Palette onClose={() => setPalette(false)} />}
    </div>
  );
}
