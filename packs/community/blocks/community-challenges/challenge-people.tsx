// Who is in a challenge (stage 184): how many of theirs count, when the last one was, who made it
// and who has gone quiet (for staff to see; nobody is told so). Staff add someone, put a count
// right, take someone out, write to everybody in its group, print the list, and at the end press
// Give after looking. Every count, and who a shout-out may name, is the host's.
import type { ScreenLinks } from "@composable-os/client";
import {
  amountWords,
  type ChallengePeople,
  type ChallengePerson,
  type CommunityHooks,
  challengeLine,
  GIVE_AT_ONCE,
  goneQuiet,
  lastWords,
  type PrizesGiven,
  peopleWords,
  prizeWords,
  refusalOf,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { EllipsisIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { AddBox, AskBox, PutRightBox, WordsBox } from "./challenge-boxes.tsx";
import { printList } from "./print-list.ts";

type Hooks = Pick<
  CommunityHooks,
  | "useCallOffChallenge"
  | "useAddToChallenge"
  | "useTakeOutOfChallenge"
  | "usePutCountRight"
  | "useMessageChallenge"
  | "useGivePrizes"
  | "useUndoPrize"
  | "useShoutOutChallenge"
  | "usePeople"
>;

type Shown = "all" | "made" | "quiet";
type Box =
  | { kind: "add" | "message" | "shoutOut" | "callOff" | "giveAll" }
  | { kind: "putRight" | "takeOut" | "undo"; one: ChallengePerson };

/** What giving came to, in words. */
export function givenWords({ given, waiting, not }: PrizesGiven): string {
  return [
    given
      ? given === 1
        ? t("community.staffChallenges.givenOne")
        : t("community.staffChallenges.givenMany", { count: given })
      : null,
    waiting ? t("community.staffChallenges.waiting", { count: waiting }) : null,
    ...new Set(not.map((one) => one.why)),
  ]
    .filter(Boolean)
    .join(" ");
}

export function ChallengePeoplePage({
  community,
  open,
  today,
  currency,
  said: saidBefore,
  back,
  links,
  onEdit,
  onChanged,
  onGone,
}: {
  community: Hooks;
  open: ChallengePeople;
  today: string;
  currency: string | null;
  said: string | null;
  back: { href: string | undefined; onBack: () => void };
  links: ScreenLinks | undefined;
  onEdit: () => void;
  /** Something changed: the page is read again. */
  onChanged: () => Promise<void>;
  onGone: (words: string) => void;
}) {
  const { challenge: c, people, shoutOut } = open;
  const [shown, setShown] = useState<Shown>("all");
  const [box, setBox] = useState<Box | null>(null);
  const [said, setSaid] = useState<string | null>(saidBefore);
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const callOff = community.useCallOffChallenge();
  const takeOut = community.useTakeOutOfChallenge();
  const putRight = community.usePutCountRight();
  const message = community.useMessageChallenge();
  const give = community.useGivePrizes();
  const undo = community.useUndoPrize();
  const shout = community.useShoutOutChallenge();

  const quiet = people.filter((one) => goneQuiet(one, c, today));
  const made = people.filter((one) => one.made);
  const toGive = c.prize === "none" ? [] : made.filter((one) => !one.prizeAt);
  const rows = shown === "made" ? made : shown === "quiet" ? quiet : people;
  const prize = prizeWords(c, currency);
  const live = c.phase !== "off";
  const countOf = (one: ChallengePerson) =>
    c.counts === "test" ? t("community.staffChallenges.onTheirPage") : amountWords(c, one.value);

  /** Calls the host, closes the box and reads again. A refusal stays in the box that asked. */
  async function run(call: () => Promise<string>): Promise<boolean> {
    setBusy(true);
    setRefused(null);
    setSaid(null);
    try {
      const words = await call();
      setBox(null);
      setSaid(words);
      await onChanged();
      setBusy(false);
      return true;
    } catch (error) {
      setRefused(refusalOf(error).message);
      setBusy(false);
      return false;
    }
  }
  const giveTo = (some: readonly ChallengePerson[]) =>
    run(async () => {
      const all: PrizesGiven = { given: 0, waiting: 0, not: [] };
      // Some at a time: a call that ran out of time would leave some written down as given.
      for (let i = 0; i < some.length; i += GIVE_AT_ONCE) {
        const entryIds = some.slice(i, i + GIVE_AT_ONCE).map((one) => one.entryId);
        try {
          const part = await give.mutateAsync({ challengeId: c.id, entryIds });
          all.given += part.given;
          all.waiting += part.waiting;
          all.not.push(...part.not);
        } catch (error) {
          if (i === 0) throw error;
          // Those before were given it: said, with why the rest were not.
          all.not.push({ entryId: entryIds[0] ?? "", why: refusalOf(error).message });
          break;
        }
      }
      return givenWords(all);
    });
  const start = (next: Box) => {
    setSaid(null);
    setRefused(null);
    setBox(next);
  };
  const close = () => setBox(null);
  const print = () =>
    printList({
      title: c.name,
      line: challengeLine(c),
      heads: [
        t("community.staffChallenges.name"),
        t("community.challenges.soFar"),
        t("community.staffChallenges.last"),
        t("community.staffChallenges.madeIt"),
      ],
      rows: rows
        .filter((one) => !one.paying)
        .map((one) => [
          one.name,
          countOf(one),
          lastWords(one),
          one.made ? t("community.staffChallenges.yes") : "",
        ]),
    });

  const filters: { key: Shown; label: string; count: number }[] = [
    { key: "all", label: t("community.staffChallenges.everyone"), count: people.length },
    { key: "made", label: t("community.staffChallenges.madeIt"), count: made.length },
    { key: "quiet", label: t("community.staffChallenges.quiet"), count: quiet.length },
  ];
  const failed = refused && !box ? <FieldError>{refused}</FieldError> : null;

  return (
    <div className="flex flex-col">
      <PageHeader
        title={c.name}
        description={[challengeLine(c), prize].filter(Boolean).join(" · ")}
        back={
          <PageBack
            href={back.href ?? "#"}
            onClick={(e) => {
              e.preventDefault();
              back.onBack();
            }}
          >
            <PageBackMark />
            {t("community.staffChallenges.title")}
          </PageBack>
        }
        actions={
          live ? (
            <>
              {toGive.length > 1 ? (
                <Button
                  variant="outline"
                  className="phone:h-11"
                  onClick={() => start({ kind: "giveAll" })}
                >
                  {t("community.staffChallenges.giveAll", { count: toGive.length })}
                </Button>
              ) : null}
              {c.phase === "over" ? null : (
                <Button className="phone:h-11" onClick={() => start({ kind: "add" })}>
                  {t("community.staffChallenges.add")}
                </Button>
              )}
              <More label={t("community.staffChallenges.more")}>
                <DropdownMenuItem onSelect={onEdit}>
                  {t("community.staffChallenges.edit")}
                </DropdownMenuItem>
                {open.group ? (
                  <DropdownMenuItem onSelect={() => start({ kind: "message" })}>
                    {t("community.staffChallenges.message")}
                  </DropdownMenuItem>
                ) : null}
                {c.shoutOut && !shoutOut.postedAt ? (
                  <DropdownMenuItem onSelect={() => start({ kind: "shoutOut" })}>
                    {t("community.staffChallenges.postShoutOut")}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={print}>
                  {t("community.staffChallenges.print")}
                </DropdownMenuItem>
                {c.phase === "over" ? null : (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => start({ kind: "callOff" })}
                  >
                    {t("community.staffChallenges.callOff")}
                  </DropdownMenuItem>
                )}
              </More>
            </>
          ) : null
        }
      />
      <div className="grid gap-4 px-4 pt-4 pb-8 sm:px-6">
        {said ? (
          <p role="status" className="text-sm font-medium">
            {said}
          </p>
        ) : null}
        {failed}
        {live ? null : <p className="text-sm">{t("community.staffChallenges.calledOff")}</p>}
        {people.length ? (
          <>
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              className="flex-wrap"
              aria-label={t("community.staffChallenges.show")}
              value={shown}
              onValueChange={(next) => next && setShown(next as Shown)}
            >
              {filters.map((one) => (
                <ToggleGroupItem
                  key={one.key}
                  value={one.key}
                  className="rounded-full px-3.5 phone:h-11"
                >
                  {`${one.label} ${one.count}`}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {rows.length ? (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {rows.map((one) => (
                  <li key={one.entryId} className="flex items-center gap-3 px-4 py-2.5 sm:gap-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      {links ? (
                        <a
                          className="text-sm font-medium underline-offset-4 hover:underline phone:py-2"
                          href={links.record("person", one.personId)}
                        >
                          {one.name}
                        </a>
                      ) : (
                        <span className="text-sm font-medium">{one.name}</span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        <span className="tabular-nums sm:hidden">{countOf(one)} · </span>
                        {one.paying ? t("community.staffChallenges.paying") : lastWords(one)}
                      </span>
                    </div>
                    <span className="hidden w-28 text-sm tabular-nums sm:block">
                      {countOf(one)}
                    </span>
                    <span className="flex items-center text-sm sm:w-36">
                      {one.prizeAt ? (
                        t("community.staffChallenges.given")
                      ) : one.made && c.prize !== "none" && live ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="phone:h-11"
                          disabled={busy}
                          aria-label={t("community.staffChallenges.giveTo", { name: one.name })}
                          onClick={() => void giveTo([one])}
                        >
                          {t("community.staffChallenges.give")}
                        </Button>
                      ) : one.made ? (
                        t("community.staffChallenges.madeIt")
                      ) : null}
                    </span>
                    {live && !one.paying ? (
                      <More label={t("community.staffChallenges.moreFor", { name: one.name })}>
                        {c.counts === "test" ? null : (
                          <DropdownMenuItem onSelect={() => start({ kind: "putRight", one })}>
                            {t("community.staffChallenges.putRight")}
                          </DropdownMenuItem>
                        )}
                        {one.prizeAt ? (
                          <DropdownMenuItem onSelect={() => start({ kind: "undo", one })}>
                            {t("community.staffChallenges.notGiven")}
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => start({ kind: "takeOut", one })}
                        >
                          {t("community.staffChallenges.takeOut")}
                        </DropdownMenuItem>
                      </More>
                    ) : (
                      <span className="w-9 phone:w-11" />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("community.staffChallenges.nobodyHere")}
              </p>
            )}
          </>
        ) : live ? (
          <EmptyState
            title={t("community.staffChallenges.nobody")}
            description={t("community.staffChallenges.nobodyLine")}
          />
        ) : null}
      </div>

      {box?.kind === "add" ? (
        <AddBox
          community={community}
          challengeId={c.id}
          onClose={close}
          onAdded={(name) => {
            setBox(null);
            setSaid(t("community.staffChallenges.added", { name }));
            void onChanged();
          }}
        />
      ) : null}
      {box?.kind === "putRight" ? (
        <PutRightBox
          name={box.one.name}
          has={amountWords(c, box.one.value)}
          whole={c.counts !== "log"}
          busy={busy}
          refused={refused}
          onClose={close}
          onSave={(amount, note) =>
            void run(async () => {
              await putRight.mutateAsync({ entryId: box.one.entryId, amount, note });
              return t("community.staffChallenges.isRight", { name: box.one.name });
            })
          }
        />
      ) : null}
      {box?.kind === "message" ? (
        <WordsBox
          title={t("community.staffChallenges.message")}
          line={t("community.staffChallenges.messageLine", { group: open.group?.name ?? c.name })}
          action={t("community.staffChallenges.post")}
          busy={busy}
          refused={refused}
          onClose={close}
          onSave={(words) =>
            void run(async () => {
              await message.mutateAsync({ challengeId: c.id, words });
              return t("community.staffChallenges.posted");
            })
          }
        />
      ) : null}
      {box?.kind === "shoutOut" ? (
        <AskBox
          title={t("community.staffChallenges.shoutOutTitle")}
          line={shoutOut.words ?? t("community.staffChallenges.shoutOutNobody")}
          {...(shoutOut.words
            ? {
                under: t("community.staffChallenges.shoutOutUnder"),
                action: t("community.staffChallenges.post"),
              }
            : {})}
          busy={busy}
          refused={refused}
          onClose={close}
          onYes={() =>
            void run(async () => {
              await shout.mutateAsync({ challengeId: c.id });
              return t("community.staffChallenges.posted");
            })
          }
        />
      ) : null}
      {box?.kind === "giveAll" ? (
        <AskBox
          title={t("community.staffChallenges.giveAllTitle", {
            prize: prize ?? "",
            count: toGive.length,
          })}
          line={toGive.map((one) => one.name).join(", ")}
          action={t("community.staffChallenges.give")}
          busy={busy}
          refused={refused}
          onClose={close}
          onYes={() => void giveTo(toGive)}
        />
      ) : null}
      {box?.kind === "undo" ? (
        <AskBox
          title={t("community.staffChallenges.undoTitle", { name: box.one.name })}
          line={
            c.prize === "credit"
              ? t("community.staffChallenges.undoCredit")
              : t("community.staffChallenges.undoLine")
          }
          action={t("community.staffChallenges.notGiven")}
          busy={busy}
          refused={refused}
          onClose={close}
          onYes={() =>
            void run(async () => {
              await undo.mutateAsync({ entryId: box.one.entryId });
              return t("community.staffChallenges.undone", { name: box.one.name });
            })
          }
        />
      ) : null}
      {box?.kind === "takeOut" ? (
        <AskBox
          destructive
          title={t("community.staffChallenges.takeOutTitle", { name: box.one.name })}
          line={
            box.one.paid
              ? t("community.staffChallenges.takeOutPaid")
              : t("community.staffChallenges.takeOutLine")
          }
          action={t("community.staffChallenges.takeOut")}
          busy={busy}
          refused={refused}
          onClose={close}
          onYes={() =>
            void run(async () => {
              await takeOut.mutateAsync({ entryId: box.one.entryId });
              return t("community.staffChallenges.isOut", { name: box.one.name });
            })
          }
        />
      ) : null}
      {box?.kind === "callOff" ? (
        <AskBox
          destructive
          title={t("community.staffChallenges.callOffTitle", { name: c.name })}
          line={`${c.people ? `${peopleWords(c.people)}. ` : ""}${t("community.staffChallenges.callOffLine")}`}
          action={t("community.staffChallenges.callOff")}
          busy={busy}
          refused={refused}
          onClose={close}
          onYes={async () => {
            setBusy(true);
            setRefused(null);
            try {
              await callOff.mutateAsync({ challengeId: c.id });
              onGone(t("community.staffChallenges.isCalledOff", { name: c.name }));
            } catch (error) {
              setRefused(refusalOf(error).message);
              setBusy(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}

function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="phone:size-11" aria-label={label}>
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
