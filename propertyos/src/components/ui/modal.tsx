"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./button";

/**
 * Built on the native dialog element, which handles focus trapping, Escape and inert content.
 * Mount it only while open: `{open && <Modal ... />}`.
 */
export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  size = "md",
  side,
}: {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Render as a panel against the right edge. */
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={clsx(
        "bg-surface text-body shadow-pop",
        side
          ? "enter-right mr-0 ml-auto h-dvh w-full max-w-md"
          : [
              "enter-rise mx-auto mt-auto mb-0 max-h-[92dvh] w-full rounded-t-xl sm:mt-[8vh] sm:mb-auto sm:max-h-[84vh] sm:rounded-xl",
              size === "sm" && "sm:max-w-md",
              size === "md" && "sm:max-w-xl",
              size === "lg" && "sm:max-w-3xl",
            ],
      )}
    >
      <div className={clsx("flex flex-col", side ? "h-full" : "max-h-[inherit]")}>
        <header className="flex items-start gap-4 border-b border-line py-3.5 pr-3 pl-5">
          <div className="min-w-0 flex-1 pt-1">
            <h2 id={titleId} className="text-base leading-6 font-semibold">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4.5" />
          </IconButton>
        </header>
        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer ? <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
