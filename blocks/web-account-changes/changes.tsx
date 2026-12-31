// What's changed (stage 188, ADR 2480), for the web: what the business told the signed-in customer in
// the last year, the newest first. Opening one shows its words and tells the business it was read,
// so it isn't sent again. A new price says what they pay now, what they will pay and by when they
// can leave with no fee, all in the host's words (me.notices.list), with the way to their plan.
import {
  type AccountHooks,
  type AccountNotice,
  accountDay,
  formatDay,
} from "@composable-os/client";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type Hooks = Pick<AccountHooks, "useNotices" | "useOpenNotice">;

/** Two memberships of theirs may be in one message: each is a row of its own. */
const keyOf = (notice: AccountNotice) => `${notice.id}:${notice.price?.subscriptionId ?? ""}`;

export function WhatsChanged({
  account,
  at,
  onPlan,
}: {
  account: Hooks;
  /** The notice to open first, by its id: the one a link was about. */
  at?: string | undefined;
  /** Goes to where a plan is changed or cancelled; undefined for one with nowhere on this page. */
  onPlan?: (notice: AccountNotice) => (() => void) | undefined;
}) {
  const notices = account.useNotices();
  const read = account.useOpenNotice();
  const [open, setOpen] = useState<string | null>(null);
  const items = notices.data?.items;
  const first = useRef(at);

  function show(notice: AccountNotice) {
    setOpen(keyOf(notice));
    // Not counted as read is no fault of theirs: it opens all the same.
    if (notice.isNew) {
      read
        .mutateAsync({ id: notice.id })
        .then(() => notices.refetch?.())
        .catch(() => undefined);
    }
  }
  useEffect(() => {
    const wanted = first.current && items?.find((n) => n.id === first.current);
    if (!wanted) return;
    first.current = undefined;
    show(wanted);
  });

  if (notices.isPending) return <PageSkeleton inPage shape="list" label="what's changed" />;
  if (notices.error || !items) {
    return <FieldError>We could not load what's changed. Try again in a minute.</FieldError>;
  }
  if (!items.length) return <p>Nothing has changed.</p>;

  return (
    <ul className="grid gap-2">
      {items.map((notice) => {
        const key = keyOf(notice);
        const shown = open === key;
        const toPlan = notice.price ? onPlan?.(notice) : undefined;
        return (
          <li key={key} className="rounded-md border" data-notice={notice.id}>
            <h3>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={shown}
                aria-controls={`notice-${key}`}
                className="h-auto min-h-11 w-full justify-between gap-3 p-3 text-left font-normal"
                onClick={() => (shown ? setOpen(null) : show(notice))}
              >
                <span className="grid">
                  <strong className="font-medium">{notice.title}</strong>
                  <span className="text-muted-foreground text-sm">{accountDay(notice.at)}</span>
                </span>
                {notice.isNew ? <span className="text-sm font-medium">New</span> : null}
              </Button>
            </h3>
            {shown ? (
              <div id={`notice-${key}`} className="grid gap-3 p-3 pt-0">
                {notice.words ? <p className="whitespace-pre-wrap">{notice.words}</p> : null}
                {notice.price?.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {!notice.price && notice.startsOn ? (
                  <p className="text-muted-foreground text-sm">
                    Starts on{" "}
                    {formatDay(`${notice.startsOn}T12:00:00.000Z`, {
                      zone: "UTC",
                      weekday: "short",
                    })}
                  </p>
                ) : null}
                {toPlan ? (
                  <Button variant="outline" className="justify-self-start" onClick={toPlan}>
                    Change or cancel your plan
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
