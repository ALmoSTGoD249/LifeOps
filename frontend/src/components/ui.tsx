import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { useEffect, useRef, useState } from "react";
import type { TextareaHTMLAttributes } from "react";
import { Loader2, X, type LucideIcon } from "lucide-react";

export function cx(...c: (string | false | undefined | null)[]) { return c.filter(Boolean).join(" "); }

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "subtle"; busy?: boolean };
export function Button({ variant = "subtle", busy, className, children, disabled, style, onPointerMove, onPointerLeave, ...p }: BtnProps) {
  const v = {
    primary: "bg-accent text-accentfg hover:opacity-90",
    subtle: "bg-surface2 text-ink border border-line hover:border-muted/60",
    ghost: "text-muted hover:text-ink hover:bg-surface2",
  }[variant];
  return (
    <button
      {...p}
      disabled={disabled || busy}
      style={style}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--button-pointer-x", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--button-pointer-y", `${e.clientY - rect.top}px`);
        e.currentTarget.style.setProperty("--button-magnetic-x", `${(e.clientX - rect.left - rect.width / 2) * .04}px`);
        e.currentTarget.style.setProperty("--button-magnetic-y", `${(e.clientY - rect.top - rect.height / 2) * .04}px`);
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--button-pointer-x");
        e.currentTarget.style.removeProperty("--button-pointer-y");
        e.currentTarget.style.removeProperty("--button-magnetic-x");
        e.currentTarget.style.removeProperty("--button-magnetic-y");
        onPointerLeave?.(e);
      }}
      className={cx("lifeops-button inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50", v, className)}
    >
      {busy && <Loader2 className="size-4 animate-spin" />}{children}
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
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  const pointerInteraction = useRef(false);
  const completed = useRef(false);
  const action = onConfirm ?? onDelete;

  const clearHold = () => {
    if (timer.current) clearTimeout(timer.current);
    if (progressTimer.current) clearInterval(progressTimer.current);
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
    progressTimer.current = setInterval(() => {
      setProgress(Math.min(1, (performance.now() - startedAt.current) / duration));
    }, 16);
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
      style={{ ...p.style, "--hold-progress": `${progress * 100}%` } as CSSProperties}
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
};

export function Skeleton({ variant = "text", className, width, height }: SkeletonProps) {
  const style = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
  return <span aria-hidden="true" style={style} className={cx("lifeops-skeleton block", `lifeops-skeleton--${variant}`, className)} />;
}

export function Field({ label, error, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      <input {...p} className="h-10 w-full rounded-lg border border-line bg-surface2 px-3 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx("h-9 rounded-lg border border-line bg-surface2 px-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50", p.className)} />;
}

export function Card({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("lifeops-card overflow-hidden rounded-xl border border-line bg-surface", className)}>
      {title && <header className="lifeops-card-header flex items-center justify-between border-b border-line px-5 py-3"><h2 className="text-sm font-medium">{title}</h2>{action}</header>}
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
      <span className="mb-4 grid size-12 place-items-center rounded-xl border border-line bg-surface2 text-muted"><Icon className="size-5" /></span>
      <h3 className="text-base font-medium">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function Spinner() { return <div className="grid h-full place-items-center"><Loader2 className="size-5 animate-spin text-muted" /></div>; }
export function ErrorNote({ message }: { message: string }) { return <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{message}</p>; }

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="lifeops-overlay fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className={cx("max-h-[92svh] w-full overflow-auto rounded-t-2xl border border-line bg-surface shadow-[var(--shadow)] sm:rounded-2xl", wide ? "max-w-3xl" : "max-w-xl")}>
        <header className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-3.5"><h2 className="text-sm font-medium">{title}</h2><button aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface2"><X className="size-4" /></button></header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function TextArea({ label, error, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
        <textarea {...p} className="min-h-24 w-full rounded-lg border border-line bg-surface2 px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function SelectField({ label, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      <Select {...p} className="h-10 w-full">{children}</Select>
    </label>
  );
}
