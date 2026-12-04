import { ReactNode } from "react";
import { clsx } from "clsx";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("rounded-xl2 border border-void-700 bg-void-900/60 p-5", className)}>{children}</div>;
}

export function Badge({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "live" | "preview" | "danger";
}) {
  const tones: Record<string, string> = {
    default: "bg-void-700 text-mist-300",
    live: "bg-signal-green/15 text-signal-green",
    preview: "bg-signal-amber/15 text-signal-amber",
    danger: "bg-signal-red/15 text-signal-red",
  };
  return (
    <span className={clsx("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase", tones[tone])}>
      {children}
    </span>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl2 border border-dashed border-void-700 py-14 text-center">
      <Inbox className="text-mist-700" size={22} strokeWidth={1.5} />
      <p className="text-sm text-mist-300">{title}</p>
      {description && <p className="max-w-xs text-xs text-mist-700">{description}</p>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", description }: { title?: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl2 border border-signal-red/20 bg-signal-red/5 py-14 text-center">
      <AlertTriangle className="text-signal-red" size={22} strokeWidth={1.5} />
      <p className="text-sm text-mist-100">{title}</p>
      {description && <p className="max-w-xs text-xs text-mist-500">{description}</p>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-md bg-void-700/70", className)} />;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-mist-500">
      <Loader2 className="animate-spin" size={16} />
      {label}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "primary",
  disabled,
  type = "button",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "outline";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  const variants: Record<string, string> = {
    primary: "bg-ion-500 text-void-950 hover:bg-ion-400 disabled:bg-void-700 disabled:text-mist-700",
    ghost: "text-mist-300 hover:bg-void-800",
    outline: "border border-void-600 text-mist-100 hover:bg-void-800",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed",
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
}
