// To check (stage 149): what was reported in Community, for those who hold `community:check`. The
// host says what waits and who may answer; this reads it, opens one, and sends the answer. On
// Today it is a short list that shows nothing when nothing waits.
import { formatDay, type ScreenLinks } from "@composable-os/client";
import {
  type CheckItem,
  type CommunityHooks,
  firstName,
  type Kind,
  reasonLabel,
  refusalOf,
  whenSaid,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { TodaySection } from "../ui-today/today.tsx";
import {
  CheckItemView,
  CheckListView,
  type CheckRow,
  CheckRows,
  type Said,
} from "./check-view.tsx";

export type CheckHooks = Pick<
  CommunityHooks,
  "useToCheck" | "useCheckItem" | "useRemoveIt" | "usePutBack" | "useRemoveAndPause"
>;

/** The most Today lists; the rest are on the page. */
const ON_TODAY = 3;

/** An item in an address: its kind and its id. */
const keyOf = (of: { kind: Kind; id: string }) => `${of.kind}-${of.id}`;
function itemOf(key: string | null | undefined): { kind: Kind; id: string } | null {
  const [, kind, id] = /^(post|comment)-(.+)$/.exec(key ?? "") ?? [];
  return kind && id ? { kind: kind as Kind, id } : null;
}

export function rowOf(item: CheckItem): CheckRow {
  const [first] = item.reports;
  const more = item.reports.length > 1 ? item.reports.length : 0;
  return {
    key: keyOf(item),
    name: item.author.name,
    why: first ? reasonLabel(first.reason) : t("community.check.askedAgain"),
    line: [
      item.author.name,
      item.group ?? t("community.check.everyone"),
      whenSaid(item.since),
      more ? t("community.check.reports", { count: more }) : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

/** What waits for a look, on Today: nothing at all when nothing does. */
export function ToCheckToday({
  community,
  links,
}: {
  community: Pick<CheckHooks, "useToCheck">;
  links?: ScreenLinks;
}) {
  const waiting = community.useToCheck();
  if (waiting.isPending) return null;
  if (waiting.error || !waiting.data) {
    return <FieldError>{refusalOf(waiting.error).message}</FieldError>;
  }
  const { items, more } = waiting.data;
  if (!items.length) return null;
  return (
    <TodaySection
      title={t("community.check.title")}
      countLabel={`${items.length}${more ? "+" : ""}`}
      hasAction={items.length > ON_TODAY && links !== undefined}
      action={
        <Button variant="ghost" size="touch" onClick={() => links?.go(links.screen("check"))}>
          {t("community.check.all")}
        </Button>
      }
      content={
        <CheckRows
          rows={items.slice(0, ON_TODAY).map(rowOf)}
          onOpen={(key) => links?.go(links.screen("check", key))}
        />
      }
    />
  );
}

export function ToCheckScreen({
  community,
  links,
  recordId,
}: {
  community: CheckHooks;
  links?: ScreenLinks;
  /** The one the address opens: "post-…" or "comment-…". */
  recordId?: string;
}) {
  const waiting = community.useToCheck();
  const [open, setOpen] = useState(() => itemOf(recordId));
  const item = community.useCheckItem(open);
  const removeIt = community.useRemoveIt();
  const putBack = community.usePutBack();
  const pause = community.useRemoveAndPause();
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  const openOne = (key: string) => {
    setSaid(null);
    setRefused(null);
    setOpen(itemOf(key));
  };
  async function answer(call: () => Promise<unknown>, then: Said): Promise<void> {
    setRefused(null);
    try {
      await call();
      setOpen(null);
      setSaid(then);
      void waiting.refetch?.();
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }

  if (!open || !item.data) {
    const problem = open ? item.error : waiting.error;
    return (
      <CheckListView
        rows={!open && waiting.data ? waiting.data.items.map(rowOf) : null}
        more={!open && waiting.data?.more === true}
        said={said}
        refused={refused ?? (problem ? refusalOf(problem).message : null)}
        onOpen={openOne}
      />
    );
  }

  const { item: found, around, removedBefore, pausedUntil } = item.data;
  const of = { kind: found.kind, id: found.id };
  const { author } = found;
  const first = firstName(author.name);
  const personId = author.id;
  const back = () =>
    void answer(() => putBack.mutateAsync(of), { message: t("community.check.kept") });
  return (
    <CheckItemView
      onBack={() => setOpen(null)}
      where={found.group ?? t("community.check.everyone")}
      why={
        found.reports.length
          ? found.reports.map((report) =>
              t("community.check.reportedBy", {
                name: report.by,
                reason: reasonLabel(report.reason),
              }),
            )
          : found.askedAgainAt
            ? [
                t("community.check.askedLine", {
                  name: author.name,
                  when: whenSaid(found.askedAgainAt),
                }),
              ]
            : []
      }
      around={around.map((one) => ({
        id: one.id,
        name: one.name,
        when: whenSaid(one.at),
        words: one.words,
        reported: one.this,
      }))}
      author={
        personId
          ? {
              name: author.name,
              first,
              before: removedBefore
                ? t("community.check.removedBefore", { count: removedBefore })
                : t("community.check.neverRemoved"),
              paused: pausedUntil
                ? t("community.check.paused", {
                    day: formatDay(pausedUntil, { weekday: "short", year: false }),
                  })
                : null,
            }
          : null
      }
      onPerson={personId && links ? () => links.go(links.record("person", personId)) : undefined}
      removed={found.askedAgainAt !== null}
      busy={
        removeIt.isPending
          ? "remove"
          : putBack.isPending
            ? "back"
            : pause.isPending
              ? "pause"
              : null
      }
      refused={refused}
      onRemove={() =>
        void answer(() => removeIt.mutateAsync(of), {
          message: found.askedAgainAt
            ? t("community.check.stays")
            : personId
              ? t("community.check.removed", { name: first })
              : t("community.check.removedOwn"),
          onPutBack: back,
        })
      }
      onPutBack={back}
      onPause={() =>
        void answer(() => pause.mutateAsync(of), {
          message: t("community.check.pausedNow", { name: first }),
          onPutBack: back,
        })
      }
    />
  );
}
