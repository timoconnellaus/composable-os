"use client";

import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import * as React from "react";

// An email address: checked when the person leaves the field (never while they type), and a
// hint under it when the domain looks like a slip of a common one ("gmial.com"), which fixes it
// in one tap. Not shadcn's. The problem is handed to the screen (`onProblem`) for its
// FieldError: the field says what is wrong, the same way every field does.

/** The words the email input says, in English unless a screen passes its own. */
export type EmailInputWords = {
  /** What was typed is not an email address. */
  notAnEmail: string;
  /** The hint's words, with the address it would change to. */
  didYouMean: (email: string) => React.ReactNode;
};

const WORDS: EmailInputWords = {
  notAnEmail: "Enter an email address like name@example.com.",
  didYouMean: (email) => (
    <>
      Did you mean <span className="font-medium">{email}</span>?
    </>
  ),
};

/** The domains most addresses here are at: a slip of one of these is worth a hint. */
export const COMMON_EMAIL_DOMAINS = [
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "outlook.com.au",
  "hotmail.com",
  "hotmail.co.uk",
  "live.com",
  "live.com.au",
  "msn.com",
  "yahoo.com",
  "yahoo.com.au",
  "yahoo.co.uk",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "bigpond.com",
  "bigpond.net.au",
  "optusnet.com.au",
  "iinet.net.au",
  "tpg.com.au",
  "internode.on.net",
  "xtra.co.nz",
] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

/** Whether `text` reads as an email address: something, an @, a domain with a dot in it. */
export function isEmail(text: string): boolean {
  return EMAIL.test(text.trim());
}

/** Edits between two words, a swap of two letters side by side counting as one. */
function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  const at = (i: number, j: number) => rows[i]?.[j] ?? 0;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        best = Math.min(best, at(i - 2, j - 2) + 1);
      const row = rows[i];
      if (row) row[j] = best;
    }
  return at(a.length, b.length);
}

/**
 * The address with its domain put right, when the domain is a slip of a common one (`gmial.com`,
 * `gmail.con`, `gmail`); null when it is one, or nothing like one.
 */
export function suggestEmail(
  text: string,
  domains: readonly string[] = COMMON_EMAIL_DOMAINS,
): string | null {
  const typed = text.trim();
  const at = typed.lastIndexOf("@");
  if (at < 1) return null;
  const domain = typed.slice(at + 1).toLowerCase();
  if (domain.length < 3 || domains.includes(domain)) return null;
  let best: { domain: string; by: number } | null = null;
  for (const known of domains) {
    // `gmail` with no ending is gmail.com.
    const by = domain.includes(".")
      ? distance(domain, known)
      : known.startsWith(`${domain}.`)
        ? 1
        : Number.POSITIVE_INFINITY;
    // One slip in a short domain, two in a longer one.
    const allowed = known.length <= 6 ? 1 : 2;
    if (by <= allowed && (!best || by < best.by)) best = { domain: known, by };
  }
  return best ? `${typed.slice(0, at)}@${best.domain}` : null;
}

type EmailInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "children"
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /**
   * What is wrong with the address, or null: checked when the field is left, and again as it is
   * put right. An address given at the start is checked at once.
   */
  onProblem?: (problem: string | null) => void;
  /** The domains a slip is checked against; the common ones by default. */
  domains?: readonly string[];
  words?: Partial<EmailInputWords>;
};

function EmailInput({
  value,
  defaultValue,
  onValueChange,
  onProblem,
  domains,
  words,
  className,
  readOnly,
  disabled,
  onBlur,
  ...props
}: EmailInputProps) {
  const w = { ...WORDS, ...words };
  const [own, setOwn] = React.useState(defaultValue ?? "");
  const current = value ?? own;

  const [problem, setProblem] = React.useState<string | null>(null);
  const [checked, setChecked] = React.useState(false);
  const report = React.useRef(onProblem);
  report.current = onProblem;
  const said = React.useRef<string | null>(null);

  const check = React.useCallback(
    (text: string) => {
      const next = text.trim() && !isEmail(text) ? w.notAnEmail : null;
      if (said.current !== next) {
        said.current = next;
        report.current?.(next);
      }
      setProblem(next);
      setChecked(true);
    },
    [w.notAnEmail],
  );

  // An address the field starts with (a record being edited) is checked straight away.
  const initial = React.useRef(current);
  React.useEffect(() => {
    if (initial.current.trim()) check(initial.current);
  }, [check]);

  const change = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
    // Once checked, a fix clears the problem as it is typed; a new problem waits for the blur.
    if (problem && (!next.trim() || isEmail(next))) check(next);
  };

  const suggestion = checked && !readOnly && !disabled ? suggestEmail(current, domains) : null;

  return (
    <div data-slot="email-input" className={cn("flex w-full flex-col gap-1.5", className)}>
      <Input
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        readOnly={readOnly}
        disabled={disabled}
        value={current}
        className="max-sm:h-11 pointer-coarse:h-11"
        onChange={(event) => change(event.target.value)}
        onBlur={(event) => {
          onBlur?.(event);
          check(event.target.value);
        }}
        {...props}
        aria-invalid={props["aria-invalid"] || !!problem || undefined}
      />
      <div aria-live="polite" className="empty:hidden">
        {suggestion ? (
          <Button
            type="button"
            variant="link"
            size="inline"
            className="h-auto min-h-11 justify-start text-left text-sm font-normal whitespace-normal text-muted-foreground sm:min-h-0 pointer-coarse:min-h-11"
            onClick={() => {
              change(suggestion);
              check(suggestion);
            }}
          >
            <span className="[overflow-wrap:anywhere]">{w.didYouMean(suggestion)}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export { EmailInput };
