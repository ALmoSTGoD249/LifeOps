import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { Loader2, X, type LucideIcon } from "lucide-react";

export function cx(...c: (string | false | undefined | null)[]) { return c.filter(Boolean).join(" "); }

/* --------------------------------------------------------------------------
   Scroll locking shared by sheets, modals and alerts.
-------------------------------------------------------------------------- */
let scrollLocks = 0;
function lockScroll() {
  if (scrollLocks++ === 0) {
    document.body.style.overflow = "hidden";
    const main = document.querySelector<HTMLElement>("main");
    if (main) {
      main.dataset.prevOverflow = main.style.overflowY || "";
      main.style.overflowY = "hidden";
    }
  }
  return () => {
    if (--scrollLocks === 0) {
      document.body.style.overflow = "";
      const main = document.querySelector<HTMLElement>("main");
      if (main) {
        main.style.overflowY = main.dataset.prevOverflow || "";
        delete main.dataset.prevOverflow;
      }
    }
  };
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "subtle"; busy?: boolean };
export function Button({ variant = "subtle", busy, className, children, disabled, ...p }: BtnProps) {
  const v = {
    primary: "bg-accent text-accentfg hover:opacity-90",
    subtle: "bg-surface2 text-ink border border-line hover:border-muted/60",
    ghost: "text-muted hover:text-ink hover:bg-surface2",
  }[variant];
  return (
    <button
      {...p}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx("lifeops-button inline-flex min-h-10 min-w-10 touch-manipulation select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50", v, className)}
    >
      {busy && <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />}{children}
    </button>
  );
}

type HoldToDeleteProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> & {
  /** Called after the pointer has been held continuously for `duration` milliseconds. */
  onConfirm?: () => void;
  /** Alias for callers that describe this action as deletion. */
  onDelete?: () => void;
  children?: ReactNode;
  duration?: number;
};

/**
 * A deliberate destructive action for pointer users. Keyboard activation is an
 * accessible fallback and invokes the action immediately through the native
 * button click behavior.
 */
export function HoldToDelete({
  onConfirm,
  onDelete,
  children = "Hold to delete",
  duration = 900,
  className,
  disabled,
  ...p
}: HoldToDeleteProps) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressTimer = useRef<number | null>(null);
  const startedAt = useRef(0);
  const pointerInteraction = useRef(false);
  const completed = useRef(false);
  const action = onConfirm ?? onDelete;

  const clearHold = () => {
    if (timer.current) clearTimeout(timer.current);
    if (progressTimer.current) cancelAnimationFrame(progressTimer.current);
    timer.current = null;
    progressTimer.current = null;
  };

  useEffect(() => clearHold, []);

  const cancelHold = () => {
    clearHold();
    completed.current = false;
    setProgress(0);
  };

  const startHold = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || event.pointerType === "mouse" && event.button !== 0) return;
    pointerInteraction.current = true;
    completed.current = false;
    startedAt.current = performance.now();
    setProgress(0);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    clearHold();
    const updateProgress = () => {
      setProgress(Math.min(1, (performance.now() - startedAt.current) / duration));
      if (performance.now() - startedAt.current < duration) {
        progressTimer.current = requestAnimationFrame(updateProgress);
      }
    };
    progressTimer.current = requestAnimationFrame(updateProgress);
    timer.current = setTimeout(() => {
      clearHold();
      completed.current = true;
      setProgress(1);
      action?.();
    }, duration);
  };

  const finishPointer = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointerInteraction.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (!completed.current) cancelHold();
    // The synthetic click following a pointer gesture must not act as the
    // keyboard fallback or turn a short press into a delete.
  };

  return (
    <button
      {...p}
      type={p.type ?? "button"}
      disabled={disabled}
      aria-label={p["aria-label"] ?? (typeof children === "string" ? children : "Hold to delete")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      data-holding={progress > 0 && progress < 1 ? "true" : undefined}
      style={{ ...p.style, "--hold-progress": `${progress * 100}%` } as React.CSSProperties}
      onPointerDown={startHold}
      onPointerUp={finishPointer}
      onPointerCancel={(event) => {
        cancelHold();
        pointerInteraction.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }}
      onClick={() => {
        if (pointerInteraction.current) {
          pointerInteraction.current = false;
          return;
        }
        // Native keyboard activation arrives here, providing the accessible
        // fallback without requiring a 900ms key hold.
        action?.();
      }}
      className={cx("lifeops-hold-delete relative overflow-hidden", className)}
    >
      <span className="relative z-[1]">{children}</span>
    </button>
  );
}

type SkeletonProps = {
  variant?: "text" | "circular" | "rectangular";
  className?: string;
  width?: number | string;
  height?: number | string;
  shimmer?: boolean;
  reveal?: boolean;
};

export function Skeleton({ variant = "text", className, width, height, shimmer = true, reveal = false }: SkeletonProps) {
  const style = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
  return <span aria-hidden="true" style={style} className={cx("lifeops-skeleton block", `lifeops-skeleton--${variant}`, !shimmer && "[&::after]:hidden", reveal && "is-revealing", className)} />;
}

/** Rolls only when a settled value changes. */
export function RollNumber({ value, className }: { value: number | string; className?: string }) {
  const next = String(value);
  const [shown, setShown] = useState(next);
  const [incoming, setIncoming] = useState(next);
  const [rolling, setRolling] = useState(false);
  const frame = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (next === shown) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (timer.current !== null) clearTimeout(timer.current);
    setIncoming(next);
    setRolling(false);
    frame.current = requestAnimationFrame(() => setRolling(true));
    timer.current = setTimeout(() => {
      setShown(next);
      setIncoming(next);
      setRolling(false);
    }, 280);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [next, shown]);

  return (
    <span aria-label={next} className={cx("relative inline-block overflow-hidden align-bottom", className)}>
      <span aria-hidden="true" className={cx("block transition-transform duration-[250ms] ease-out motion-reduce:transition-none", rolling ? "-translate-y-full" : "translate-y-0")}>{shown}</span>
      <span aria-hidden="true" className={cx("absolute inset-x-0 top-0 block transition-transform duration-[250ms] ease-out motion-reduce:transition-none", rolling ? "translate-y-0" : "translate-y-full")}>{incoming}</span>
    </span>
  );
}

export function Field({ label, error, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      <input {...p} className={cx("h-11 w-full rounded-xl border border-line bg-surface2 px-3.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30", className)} />
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx("h-10 rounded-xl border border-line bg-surface2 px-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50", p.className)} />;
}

export function Card({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("lifeops-card overflow-hidden", className)}>
      {title && <header className="lifeops-card-header flex items-center justify-between gap-3"><h2>{title}</h2>{action}</header>}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
  return src
    ? <img src={src} alt="" style={{ width: size, height: size }} className="rounded-full object-cover" />
    : <span style={{ width: size, height: size, fontSize: size * 0.38 }} className="grid shrink-0 place-items-center rounded-full bg-accent/15 font-medium text-accent">{initials || "?"}</span>;
}

export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl border border-line bg-surface2 text-muted"><Icon className="size-5" /></span>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function Spinner() { return <div role="status" aria-label="Loading" className="grid h-full place-items-center"><Loader2 aria-hidden="true" className="size-5 motion-safe:animate-spin text-muted" /></div>; }
export function ErrorNote({ message }: { message: string }) { return <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{message}</p>; }

/* --------------------------------------------------------------------------
   Modal: iOS sheet on phones, centered dialog from tablet up. Traps focus,
   restores it on close, locks the page scroller and labels itself properly.
-------------------------------------------------------------------------- */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const unlock = lockScroll();
    const focusTimer = window.setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [data-autofocus]')
        ?? panel.current?.querySelector<HTMLElement>("button:not([disabled])")
        ?? panel.current;
      target?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== "Tab") return;
      const items = panel.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      unlock();
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="lifeops-overlay fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={cx("lifeops-modal-panel max-h-[92svh] w-full overflow-auto outline-none sm:max-h-[85svh]", wide ? "max-w-3xl" : "max-w-xl")}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-5 py-3.5 backdrop-blur-xl">
          <h2 id={titleId} className="text-[17px] font-semibold tracking-tight">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-surface2 text-muted transition hover:text-ink">
            <X className="size-4" />
          </button>
        </header>
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function TextArea({ label, error, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      <textarea {...p} className={cx("min-h-24 w-full rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30", className)} />
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function SelectField({ label, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      <Select {...p} className="h-11 w-full">{children}</Select>
    </label>
  );
}

/* --------------------------------------------------------------------------
   Alerts: iOS-style confirm and prompt sheets replacing window.confirm /
   window.prompt. Mount <DialogHost /> once near the app root.
-------------------------------------------------------------------------- */
export type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean };
export type PromptOptions = ConfirmOptions & { defaultValue?: string; placeholder?: string; required?: boolean };

type DialogState =
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void };

let pushDialog: ((d: DialogState | null) => void) | null = null;

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!pushDialog) { resolve(window.confirm(opts.message ?? opts.title)); return; }
    pushDialog({ kind: "confirm", opts, resolve });
  });
}

export function promptDialog(opts: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    if (!pushDialog) { resolve(window.prompt(opts.message ?? opts.title, opts.defaultValue ?? "")); return; }
    pushDialog({ kind: "prompt", opts, resolve });
  });
}

export function DialogHost() {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    pushDialog = (d) => {
      setDialog(d);
      if (d?.kind === "prompt") setValue(d.opts.defaultValue ?? "");
    };
    return () => { pushDialog = null; };
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const unlock = lockScroll();
    const timer = window.setTimeout(() => input.current?.focus({ preventScroll: true }), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); cancel(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); unlock(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  if (!dialog) return null;
  const { opts } = dialog;
  const cancel = () => {
    if (dialog.kind === "confirm") dialog.resolve(false);
    else dialog.resolve(null);
    setDialog(null);
  };
  const confirm = () => {
    if (dialog.kind === "confirm") dialog.resolve(true);
    else dialog.resolve(value);
    setDialog(null);
  };
  const disabled = dialog.kind === "prompt" && dialog.opts.required && !value.trim();

  return (
    <div className="lifeops-overlay fixed inset-0 z-[60] grid place-items-center px-8" onMouseDown={(e) => { if (e.target === e.currentTarget) cancel(); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="lifeops-dialog-title" className="lifeops-dialog w-full max-w-[300px] overflow-hidden rounded-[22px] border border-line bg-surface text-center shadow-[var(--shadow-lg)]">
        <div className="px-5 pb-4 pt-5">
          <h2 id="lifeops-dialog-title" className="text-[17px] font-semibold leading-tight tracking-tight">{opts.title}</h2>
          {opts.message && <p className="mt-1.5 text-[13px] leading-snug text-muted">{opts.message}</p>}
          {dialog.kind === "prompt" && (
            <input
              ref={input}
              value={value}
              aria-label={opts.title}
              onChange={(e) => setValue(e.target.value)}
              placeholder={dialog.opts.placeholder}
              onKeyDown={(e) => { if (e.key === "Enter" && !disabled) confirm(); }}
              className="mt-3 h-10 w-full rounded-lg border border-line bg-surface2 px-3 text-center text-[15px] text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          )}
        </div>
        <div className="grid grid-cols-2 border-t border-line">
          <button onClick={cancel} className="min-h-11 border-r border-line px-2 text-[17px] text-accent transition active:bg-surface2">{opts.cancelLabel ?? "Cancel"}</button>
          <button onClick={confirm} disabled={disabled} className="min-h-11 px-2 text-[17px] font-semibold transition active:bg-surface2 disabled:opacity-40" style={{ color: opts.destructive ? "var(--danger)" : "var(--accent)" }}>{opts.confirmLabel ?? (opts.destructive ? "Delete" : "OK")}</button>
        </div>
      </div>
    </div>
  );
}

/* Kept for callers that need a controlled checkbox with a label. */
export function Checkbox({ checked, onChange, label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return (
    <label className={cx("inline-flex items-center gap-2.5 text-sm", className)}>
      <input {...p} type="checkbox" checked={checked} onChange={onChange} className="toggle-squash" />
      {label}
    </label>
  );
}
