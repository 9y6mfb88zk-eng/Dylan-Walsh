import clsx from "clsx";
import type { PaymentStage } from "@/lib/selectors";
import { CASE_STATUSES, type CaseStatus, type ContractorStatus, type DocumentStatus, type Priority, type TenancyStatus } from "@/lib/types";

const STATUS_COLOR: Record<CaseStatus, string> = {
  New: "text-accent",
  "Under review": "text-navy-600",
  "Awaiting quotation": "text-warn-mark",
  Approved: "text-accent",
  Scheduled: "text-accent",
  "In progress": "text-accent",
  Completed: "text-ok-mark",
};

/** A ring that fills as the case moves through its stages, so status reads without colour. */
export function StatusIcon({ status, className }: { status: CaseStatus; className?: string }) {
  const step = CASE_STATUSES.indexOf(status);
  const r = 3.25;
  const length = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 16 16" className={clsx("size-4 shrink-0", STATUS_COLOR[status], className)} aria-hidden>
      {status === "Completed" ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="m5 8.2 2 2 4-4.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={step === 0 ? "2.4 1.53" : undefined} />
          {step > 0 ? (
            <circle
              cx="8"
              cy="8"
              r={r / 2 + 0.3}
              fill="none"
              stroke="currentColor"
              strokeWidth={r + 0.6}
              strokeDasharray={`${((length / 2 + 0.95) * step) / 6} 100`}
              transform="rotate(-90 8 8)"
            />
          ) : null}
        </>
      )}
    </svg>
  );
}

export function StatusLabel({ status, className }: { status: CaseStatus; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <StatusIcon status={status} />
      {status}
    </span>
  );
}

export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  if (priority === "Urgent") {
    return (
      <svg viewBox="0 0 16 16" className={clsx("size-4 shrink-0 text-danger-mark", className)} aria-hidden>
        <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="currentColor" />
        <path d="M8 4.5v4" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="8" cy="11.2" r="1" fill="#fff" />
      </svg>
    );
  }
  const level = { High: 3, Medium: 2, Low: 1 }[priority];
  return (
    <svg viewBox="0 0 16 16" className={clsx("size-4 shrink-0", priority === "High" ? "text-warn-mark" : "text-navy-600", className)} aria-hidden>
      {[1, 2, 3].map((n) => (
        <rect key={n} x={n * 4 - 2} y={13 - n * 3.3} width="2.75" height={n * 3.3} rx="0.8" fill="currentColor" opacity={n <= level ? 1 : 0.22} />
      ))}
    </svg>
  );
}

export function PriorityLabel({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <PriorityIcon priority={priority} />
      {priority}
    </span>
  );
}

const TONES = {
  ok: "bg-ok-tint text-ok",
  warn: "bg-warn-tint text-warn",
  danger: "bg-danger-tint text-danger",
  accent: "bg-accent-tint text-accent-strong",
  neutral: "bg-sunken text-body",
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex h-5.5 items-center gap-1 rounded-sm px-1.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>
      {children}
    </span>
  );
}

export const TenancyBadge = ({ status }: { status: TenancyStatus }) => (
  <Badge tone={status === "Let" ? "ok" : status === "Notice given" ? "warn" : "neutral"}>{status}</Badge>
);
export const ContractorBadge = ({ status }: { status: ContractorStatus }) => (
  <Badge tone={status === "Available" ? "ok" : status === "Busy" ? "warn" : "neutral"}>{status}</Badge>
);
export const DocumentBadge = ({ status }: { status: DocumentStatus }) => (
  <Badge tone={status === "Current" ? "ok" : status === "Expiring soon" ? "warn" : status === "Expired" ? "danger" : "neutral"}>{status}</Badge>
);
const PAYMENT_TONE: Record<PaymentStage, Tone> = {
  "Awaiting invoice": "neutral",
  "Invoice to approve": "warn",
  "Invoice to pay": "accent",
  Paid: "ok",
  "No charge": "neutral",
};
export const PaymentBadge = ({ stage }: { stage: PaymentStage }) => <Badge tone={PAYMENT_TONE[stage]}>{stage}</Badge>;
