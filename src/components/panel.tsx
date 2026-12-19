import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export function PanelBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-5 py-5 sm:px-6", className)}>{children}</div>;
}

export function PanelFooter({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 z-10 mt-auto flex items-center gap-2 border-t border-line bg-panel px-5 py-4 sm:px-6">{children}</div>;
}

export function Kicker({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint", className)}>
      <span>{children}</span>
      {right && <span className="normal-case tracking-normal">{right}</span>}
    </div>
  );
}
