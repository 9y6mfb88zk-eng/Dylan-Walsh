import type { ReactNode } from "react";
import { Panel } from "@/components/ui/panel";

export function Card({ title, intro, children, below }: { title: string; intro?: ReactNode; children?: ReactNode; below?: ReactNode }) {
  return (
    <>
      <Panel className="p-5 sm:p-7">
        <h1 className="text-xl font-semibold tracking-[-0.01em]">{title}</h1>
        {intro ? <div className="mt-1.5 text-sm">{intro}</div> : null}
        {children ? <div className="mt-5">{children}</div> : null}
      </Panel>
      {below ? <div className="mt-5 text-center text-sm">{below}</div> : null}
    </>
  );
}

export function Problem({ children }: { children?: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-md bg-danger-tint px-3 py-2.5 text-sm text-danger">
      {children}
    </p>
  ) : null;
}
