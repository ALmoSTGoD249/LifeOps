import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, HTMLAttributes, ChangeEvent } from "react";
import { useEffect, useRef, useState } from "react";
import type { TextareaHTMLAttributes } from "react";
import { Loader2, X, type LucideIcon } from "lucide-react";

export function cx(...c: (string | false | undefined | null)[]) { return c.filter(Boolean).join(" "); }

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "subtle"; busy?: boolean };
export function Button({ variant = "subtle", busy, className, children, disabled, style, onPointerMove, onPointerLeave, onPointerDown, onPointerUp, onPointerCancel, ...p }: BtnProps) {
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
      data-busy={busy ? "true" : undefined}
      style={style}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--button-pointer-x", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--button-pointer-y", `${e.clientY - rect.top}px`);
        e.currentTarget.style.setProperty("--button-magnetic-x", `${(e.clientX - rect.left - rect.width / 2) * .04}px`);
        e.currentTarget.style.setProperty("--button-magnetic-y", `${(e.clientY - rect.top - rect.height / 2) * .04}px`);
        onPointerMove?.(e);
      }}
      onPointerDown={(e) => {
        if (!e.currentTarget.disabled && (e.pointerType !== "mouse" || e.button === 0)) {
          e.currentTarget.dataset.pointerPressed = "true";
        }
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        delete e.currentTarget.dataset.pointerPressed;
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        delete e.currentTarget.dataset.pointerPressed;
        onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        delete e.currentTarget.dataset.pointerPressed;
        e.currentTarget.style.removeProperty("--button-pointer-x");
        e.currentTarget.style.removeProperty("--button-pointer-y");
        e.currentTarget.style.removeProperty("--button-magnetic-x");
        e.currentTarget.style.removeProperty("--button-magnetic-y");
        onPointerLeave?.(e);
      }}
      className={cx("lifeops-button touch-manipulation select-none inline-flex min-h-10 min-w-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50", v, className)}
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
  shimmer?: boolean;
  reveal?: boolean;
};

export function Skeleton({ variant = "text", className, width, height, shimmer = true, reveal = false }: SkeletonProps) {
  const style = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
  return <span aria-hidden="true" style={style} className={cx("lifeops-skeleton block", `lifeops-skeleton--${variant}`, shimmer && "is-shimmering", reveal && "is-revealing", className)} />;
}

/** Small motion primitives. They are intentionally content-agnostic so they can be
 * composed in dense screens without bringing another animation dependency. */
export function TiltCard({ children, className, intensity = 8, ...p }: HTMLAttributes<HTMLDivElement> & { intensity?: number }) {
  return <div {...p} className={cx("lifeops-tilt-card", className)}
    onPointerMove={(e) => {
      const r = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--tilt-x", `${((e.clientY - r.top) / r.height - .5) * -intensity}deg`);
      e.currentTarget.style.setProperty("--tilt-y", `${((e.clientX - r.left) / r.width - .5) * intensity}deg`);
      p.onPointerMove?.(e);
    }}
    onPointerLeave={(e) => {
      e.currentTarget.style.removeProperty("--tilt-x");
      e.currentTarget.style.removeProperty("--tilt-y");
      p.onPointerLeave?.(e);
    }}>{children}</div>;
}

export function NumberPopIn({ value, className }: { value: ReactNode; className?: string }) {
  return <span key={String(value)} className={cx("lifeops-number-pop", className)}>{value}</span>;
}

/**
 * Rolls only when a settled value changes. Keeping the previous and next
 * values in the viewport avoids the distracting scale-from-zero treatment
 * used by the older number pop primitive.
 */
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
      <span aria-hidden="true" className={cx("block transition-transform duration-250 ease-out motion-reduce:transition-none", rolling ? "-translate-y-full" : "translate-y-0")}>{shown}</span>
      <span aria-hidden="true" className={cx("absolute inset-x-0 top-0 block transition-transform duration-250 ease-out motion-reduce:transition-none", rolling ? "translate-y-0" : "translate-y-full")}>{incoming}</span>
    </span>
  );
}

export function TextSwap({ children, alternate, active = false, className }: { children: ReactNode; alternate: ReactNode; active?: boolean; className?: string }) {
  return <span className={cx("lifeops-text-swap", active && "is-active", className)}><span>{children}</span><span aria-hidden={!active}>{alternate}</span></span>;
}

export function ConfettiBurst({ active = false, count = 12, className }: { active?: boolean; count?: number; className?: string }) {
  return <span aria-hidden="true" className={cx("lifeops-confetti", active && "is-active", className)}>{Array.from({ length: count }, (_, i) => <i key={i} style={{ "--confetti-i": i } as CSSProperties} />)}</span>;
}

export function GooeyPlus({ children = "+", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} type={p.type ?? "button"} className={cx("lifeops-gooey-plus", className)}><span>{children}</span></button>;
}

export function IconSwap({ icon, activeIcon, active = false, className }: { icon: ReactNode; activeIcon: ReactNode; active?: boolean; className?: string }) {
  return <span className={cx("lifeops-icon-swap", active && "is-active", className)}><span>{icon}</span><span aria-hidden={!active}>{activeIcon}</span></span>;
}

export function SuccessCheck({ complete = true, size = 28, className }: { complete?: boolean; size?: number; className?: string }) {
  return <span aria-label={complete ? "Success" : undefined} role={complete ? "img" : undefined} style={{ width: size, height: size }} className={cx("lifeops-success-check", complete && "is-complete", className)}><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4L18.5 8" /></svg></span>;
}

export function AvatarGroupHover({ avatars, max = 5, className }: { avatars: { name: string; src?: string | null }[]; max?: number; className?: string }) {
  const shown = avatars.slice(0, max);
  return <div className={cx("lifeops-avatar-group", className)}>{shown.map((avatar, i) => <span key={`${avatar.name}-${i}`} style={{ zIndex: shown.length - i }}><Avatar {...avatar} size={32} /></span>)}{avatars.length > max && <span className="lifeops-avatar-more">+{avatars.length - max}</span>}</div>;
}

export function CardStack({ cards, className }: { cards: ReactNode[]; className?: string }) {
  return <div className={cx("lifeops-card-stack", className)}>{cards.map((card, i) => <div key={i} style={{ "--stack-i": i, "--stagger-index": i } as CSSProperties}>{card}</div>)}</div>;
}

export function ErrorShake({ children, shake = false, className }: { children: ReactNode; shake?: boolean; className?: string }) {
  return <div className={cx("lifeops-error-shake", shake && "is-shaking", className)}>{children}</div>;
}

type InputClearProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void; onClear?: () => void };
export function InputClear({ value, onChange, onClear, className, ...p }: InputClearProps) {
  return <span className="lifeops-input-clear"><input {...p} value={value} onChange={onChange} className={className} />{value && <button type="button" aria-label="Clear input" onClick={onClear ?? (() => onChange({ target: { value: "" } } as ChangeEvent<HTMLInputElement>))}><X /></button>}</span>;
}

export function ShimmerText({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("lifeops-shimmer-text", className)}>{children}</span>;
}

export function OrganicShimmer({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("lifeops-organic-shimmer", className)}>{children}</span>;
}

export function LikeButton({ liked: controlledLiked, onChange, className, children = "Like", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { liked?: boolean; onChange?: (liked: boolean) => void }) {
  const [internalLiked, setInternalLiked] = useState(controlledLiked ?? false);
  const liked = controlledLiked ?? internalLiked;
  return <button {...p} type={p.type ?? "button"} aria-pressed={liked} onClick={(e) => { const next = !liked; if (controlledLiked === undefined) setInternalLiked(next); onChange?.(next); p.onClick?.(e); }} className={cx("lifeops-like-button", liked && "is-liked", className)}><span aria-hidden="true">♥</span>{children}</button>;
}

export function LearnMoreHover({ children = "Learn more", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} type={p.type ?? "button"} className={cx("lifeops-learn-more", className)}>{children}<span aria-hidden="true">↗</span></button>;
}

export function CheckboxCheck({ checked, onChange, className, label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return <label className={cx("lifeops-checkbox-check", className)}><input {...p} type="checkbox" checked={checked} onChange={onChange} /><span aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3 8 3 3 7-7" /></svg></span>{label}</label>;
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

export function Spinner() { return <div role="status" aria-label="Loading" className="grid h-full place-items-center"><Loader2 aria-hidden="true" className="size-5 motion-safe:animate-spin text-muted" /></div>; }
export function ErrorNote({ message }: { message: string }) { return <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{message}</p>; }

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="lifeops-overlay fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className={cx("lifeops-modal-panel max-h-[92svh] w-full overflow-auto rounded-t-2xl border border-line bg-surface shadow-[var(--shadow)] sm:rounded-2xl", wide ? "max-w-3xl" : "max-w-xl")}>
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
