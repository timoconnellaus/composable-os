// House rules and gear, set up by staff: the rules and where each shows, the things people need,
// and what each class, one to one and room asks for. A rule's place is changed in its row and saved
// at once; the rest opens in a sheet. Follows the owner's drawings: the list of rules with a place
// each (.kim/mockups/gym/running/, "warning-1") and "Needed for a class"
// (.kim/mockups/gym/community/, "gear"). What each class asks for has no drawing.
import {
  type BookingsHooks,
  gearInWords,
  type BringSetup as Setup,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SettingChoice } from "../ui-setting-sentence/setting-sentence.tsx";
import { type DraftGear, GearSheet } from "./gear-sheet.tsx";
import { PlaceSheet } from "./place-sheet.tsx";
import { type DraftRule, placeOf, RuleSheet, WhereItems, whereOf } from "./rule-sheet.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useBringSetup"
  | "useHouseRulesSave"
  | "useGearSave"
  | "useBringSave"
  | "useBringRemove"
  | "useCurrency"
>;
type Place = Setup["places"][number];

/** The rules most gyms have, to press rather than write. */
const READY = ["weights", "wipe", "phones", "chalk", "clothes", "filming"] as const;

const KINDS = ["classType", "service", "room"] as const;

function Part({ label, says, children }: { label: string; says?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="grid gap-3" aria-labelledby={id}>
      <div className="grid gap-1">
        <h2 id={id} className="font-semibold text-base">
          {label}
        </h2>
        {says ? <p className="text-muted-foreground text-sm">{says}</p> : null}
      </div>
      {children}
    </section>
  );
}

const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button
    type="button"
    variant="ghost"
    className="-ml-3 w-fit text-primary-ink max-md:h-11"
    onClick={onClick}
  >
    <PlusIcon aria-hidden />
    {label}
  </Button>
);

/** One thing in a list that opens. */
function Opens({ title, line, onClick }: { title: string; line: string; onClick: () => void }) {
  return (
    <li>
      <ItemButton className="flex-nowrap" onClick={onClick}>
        <ItemContent>
          <ItemTitle>{title}</ItemTitle>
          <ItemDescription>{line}</ItemDescription>
        </ItemContent>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </ItemButton>
    </li>
  );
}

/** What a class, a one to one or a room asks for, in a line. */
function asksFor(place: Place, setup: Setup): string {
  const things = place.gearIds.flatMap((id) => setup.gear.find((g) => g.id === id)?.name ?? []);
  return (
    [
      ...things,
      ...(place.know.length ? [t("gym.bring.knowCount", { count: place.know.length })] : []),
    ].join(" · ") || t("gym.bring.asksNothing")
  );
}

type Open =
  | { kind: "rule"; rule: DraftRule }
  | { kind: "gear"; gear: DraftGear }
  | { kind: "place"; place: Place };

export function BringSetup({ bookings }: { bookings: Hooks }) {
  const read = bookings.useBringSetup();
  const currency = bookings.useCurrency().data?.baseCurrency ?? null;
  const saveRules = bookings.useHouseRulesSave();
  const remove = bookings.useBringRemove();
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState<{ words: string; undo?: () => Promise<unknown> } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setup = read.data;

  if (!setup) {
    return read.error ? (
      <div className="grid justify-items-start gap-3 p-4 sm:p-6">
        <FieldError>{t("gym.bring.notRead")}</FieldError>
        <Button type="button" variant="outline" onClick={() => void read.refetch?.()}>
          {t("gym.oneToOne.tryAgain")}
        </Button>
      </div>
    ) : (
      <PageSkeleton shape="table" />
    );
  }

  /** Does it, says it, and reads the page again. */
  async function run(work: () => Promise<unknown>, words: string, undo?: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setSaid(null);
    try {
      await work();
      setSaid({ words, ...(undo ? { undo } : {}) });
    } catch {
      setProblem(t("gym.setUp.notSaved"));
    }
    await read.refetch?.();
    setBusy(false);
  }
  const saved = (words: string, undo?: () => Promise<unknown>) => {
    setOpen(null);
    setProblem(null);
    setSaid({ words, ...(undo ? { undo } : {}) });
    void read.refetch?.();
  };
  const openUp = (next: Open) => {
    setSaid(null);
    setProblem(null);
    setOpen(next);
  };
  const { rules, gear, places } = setup;
  const ready = READY.map((key) => t(`gym.bring.ready.${key}`)).filter(
    (words) => !rules.some((r) => r.rule === words),
  );

  return (
    <div>
      <PageHeader title={t("gym.bring.setUp")} />
      <div className="grid max-w-3xl gap-8 px-4 py-4 sm:px-6">
        {problem ? <FieldError>{problem}</FieldError> : null}
        {said ? (
          <div
            role="status"
            className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-4 py-1 text-sm"
          >
            {said.words}
            {said.undo ? (
              <Button
                type="button"
                variant="link"
                className="max-md:h-11"
                disabled={busy}
                onClick={() => {
                  if (said.undo) void run(said.undo, t("gym.setUp.undone"));
                }}
              >
                {t("gym.app.undo")}
              </Button>
            ) : null}
          </div>
        ) : null}

        <Part label={t("gym.bring.houseRules")} says={t("gym.bring.houseRulesSays")}>
          {rules.length ? (
            <ul className="divide-y rounded-md border">
              {rules.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    className="-ml-3 h-auto min-h-11 min-w-0 flex-1 basis-60 flex-col items-start gap-0 whitespace-normal py-1.5 text-left font-normal"
                    onClick={() => openUp({ kind: "rule", rule: r })}
                  >
                    {r.rule}
                    {r.more ? <span className="text-muted-foreground">{r.more}</span> : null}
                  </Button>
                  <SettingChoice
                    aria-label={t("gym.bring.whereFor", { rule: r.rule })}
                    value={whereOf(r)}
                    disabled={busy}
                    onValueChange={(where) =>
                      void run(
                        () => saveRules.mutateAsync({ rules: [{ ...r, ...placeOf(where) }] }),
                        t("gym.setUp.saved"),
                        () => saveRules.mutateAsync({ rules: [r] }),
                      )
                    }
                  >
                    <WhereItems places={places} />
                  </SettingChoice>
                </li>
              ))}
            </ul>
          ) : null}
          {ready.length ? (
            <div className="grid gap-2">
              <p className="text-sm">{t("gym.bring.readySays")}</p>
              <ul className="flex flex-wrap gap-2" aria-label={t("gym.bring.readySays")}>
                {ready.map((words) => (
                  <li key={words}>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-auto min-h-9 whitespace-normal text-left font-normal max-md:min-h-11"
                      disabled={busy}
                      onClick={() => {
                        let id: string | undefined;
                        void run(
                          async () => {
                            const done = await saveRules.mutateAsync({ rules: [{ rule: words }] });
                            id = done.ids[0];
                          },
                          t("gym.bring.ruleAdded"),
                          async () => (id ? remove.mutateAsync({ ruleId: id }) : null),
                        );
                      }}
                    >
                      <PlusIcon aria-hidden />
                      {words}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Plus
            label={t("gym.bring.addRule")}
            onClick={() =>
              openUp({
                kind: "rule",
                rule: { rule: "", more: null, roomId: null, classTypeId: null },
              })
            }
          />
        </Part>

        <Part label={t("gym.bring.gear")} says={t("gym.bring.gearSays")}>
          {gear.length ? (
            <ul className="grid gap-2">
              {gear.map((g) => (
                <Opens
                  key={g.id}
                  title={g.name}
                  line={gearInWords(g, setup, currency)}
                  onClick={() => openUp({ kind: "gear", gear: { ...g, gearId: g.id } })}
                />
              ))}
            </ul>
          ) : null}
          <Plus
            label={t("gym.bring.addGear")}
            onClick={() =>
              openUp({
                kind: "gear",
                gear: {
                  name: "",
                  must: true,
                  borrow: false,
                  borrowPrice: null,
                  start: "none",
                  buyId: null,
                  freeWith: [],
                  lendId: null,
                },
              })
            }
          />
        </Part>

        {places.length ? (
          <Part label={t("gym.bring.places")} says={t("gym.bring.placesSays")}>
            {KINDS.map((kind) => {
              const those = places.filter((p) => p.kind === kind);
              return those.length ? (
                <div key={kind} className="grid gap-2">
                  <h3 className="font-medium text-sm">{t(`gym.bring.kind.${kind}`)}</h3>
                  <ul className="grid gap-2">
                    {those.map((p) => (
                      <Opens
                        key={p.id}
                        title={p.name}
                        line={asksFor(p, setup)}
                        onClick={() => openUp({ kind: "place", place: p })}
                      />
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
          </Part>
        ) : null}
      </div>
      {open?.kind === "rule" ? (
        <RuleSheet
          key={open.rule.id ?? "new"}
          bookings={bookings}
          setup={setup}
          start={open.rule}
          onClose={() => setOpen(null)}
          onDone={saved}
        />
      ) : null}
      {open?.kind === "gear" ? (
        <GearSheet
          key={open.gear.gearId ?? "new"}
          bookings={bookings}
          setup={setup}
          currency={currency}
          start={open.gear}
          onClose={() => setOpen(null)}
          onDone={saved}
        />
      ) : null}
      {open?.kind === "place" ? (
        <PlaceSheet
          key={open.place.id}
          bookings={bookings}
          setup={setup}
          place={open.place}
          onClose={() => setOpen(null)}
          onDone={saved}
        />
      ) : null}
    </div>
  );
}
