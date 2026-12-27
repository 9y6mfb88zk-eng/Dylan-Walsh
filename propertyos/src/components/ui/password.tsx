"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Input } from "./form";

/** The most common long passwords and ones that name this site. Length does most of the work. */
const WEAK = ["passwordpassword", "123456789012", "qwertyuiopas", "propertyos123", "propertyospropertyos", "letmeinletmein", "password1234", "administrator"];

export function passwordProblem(p: string): string | undefined {
  if (p.length < 12) return "Use at least 12 characters";
  if (p.length > 128) return "Use 128 characters or fewer";
  if (/^(.)\1+$/.test(p) || WEAK.includes(p.toLowerCase())) return "That password is easy to guess. Choose another";
  return undefined;
}

export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} maxLength={128} className={`pr-11! ${className ?? ""}`} />
      <button type="button" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-muted hover:text-ink">
        <Icon className="size-4.5" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
