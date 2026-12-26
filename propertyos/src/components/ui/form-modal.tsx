"use client";

import { useId, type ReactNode } from "react";
import { useBusy } from "@/lib/use-busy";
import { Button } from "./button";
import { Modal } from "./modal";

/** A form in a dialog that closes once the server has saved it. */
export function FormModal({ title, description, button, danger, onClose, onSubmit, disabled, children }: { title: string; description?: string; button: string; danger?: boolean; onClose: () => void; onSubmit: () => Promise<unknown>; disabled?: boolean; children: ReactNode }) {
  const id = useId();
  const [busy, run] = useBusy();
  return (
    <Modal
      title={title}
      description={description}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant={danger ? "danger" : "primary"} disabled={busy || disabled}>
            {button}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            if (await onSubmit()) onClose();
          });
        }}
      >
        {children}
      </form>
    </Modal>
  );
}
