// Gear and hire (agreed mock-up: .kim/mockups/gym/community/gym-screens.html, #gear): who has
// something of ours and when it is due back, with one press when it is back, and what is kept for a
// class to hand out. Lending is a panel beside the list. A day's-work screen.

import { formatDayTime, type ScreenLinks } from "@composable-os/client";
import {
  dueWords,
  isLate,
  type LoanRow,
  type ShopHooks,
  staffRefusal,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { LocationPick, type Said, SaidNote, useLocations } from "../shop-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";
import { LendPanel } from "./lend.tsx";
import { LoanPanel } from "./loan.tsx";

export type GearHooks = Pick<
  ShopHooks,
  | "useWhatsOut"
  | "useGiveBack"
  | "usePutBackOut"
  | "useHandOut"
  | "useLonger"
  | "useChargeNotBack"
  | "useHireChoices"
  | "useFindPeople"
  | "useLend"
  | "useLocationList"
>;

function Group({
  title,
  count,
  empty,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="flex gap-1.5 font-medium text-sm">
        <span>{title}</span>
        <span className="text-muted-foreground tabular-nums">{count}</span>
      </h2>
      <div className="overflow-hidden rounded-lg border bg-card">
        {count ? <ul>{children}</ul> : <p className="px-4 py-3 text-sm">{empty}</p>}
      </div>
    </section>
  );
}

function Row({
  loan,
  line,
  late = false,
  action,
  onOpen,
}: {
  loan: LoanRow;
  line: string;
  late?: boolean;
  action: ReactNode;
  onOpen: () => void;
}) {
  const what = loan.size ? `${loan.name}, ${loan.size}` : loan.name;
  return (
    <li className="flex flex-wrap items-center gap-x-2 border-t pr-3 first:border-t-0">
      <ItemButton
        variant="default"
        className="min-h-14 min-w-0 flex-1 basis-48 rounded-none"
        onClick={onOpen}
      >
        <ItemContent className="min-w-0">
          <ItemTitle>{what}</ItemTitle>
          <ItemDescription>
            {`${loan.person} · `}
            <span className={late ? "text-destructive" : undefined}>{line}</span>
          </ItemDescription>
        </ItemContent>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </ItemButton>
      {action}
    </li>
  );
}

export function GearAndHire({ shop, links }: { shop: GearHooks; links?: ScreenLinks }) {
  const { places } = useLocations(shop);
  const [location, setLocation] = useState<string | null>(null);
  const asked = shop.useWhatsOut(location ? { location } : {});
  const giveBack = shop.useGiveBack();
  const putBackOut = shop.usePutBackOut();
  const handOut = shop.useHandOut();
  const [open, setOpen] = useState<{ kind: "lend" } | { kind: "loan"; id: string } | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = giveBack.isPending || putBackOut.isPending || handOut.isPending;
  if (asked.isPending)
    return <PageSkeleton shape="list" label="gear and hire" className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("shop.notLoaded")}</FieldError>;
  const { out, needed, timezone } = asked.data;
  const again = async () => {
    await asked.refetch?.();
  };
  /** Does one thing, says what happened, and reads the list again whichever way it went. */
  const act = async (doing: () => Promise<Said | null>) => {
    setProblem(null);
    try {
      setSaid(await doing());
    } catch (error) {
      setSaid(null);
      setProblem(staffRefusal(error));
    }
    await again();
  };
  const back = (loan: LoanRow) =>
    act(async () => {
      await giveBack.mutateAsync({ loanId: loan.id });
      setOpen(null);
      return {
        words: t(loan.kind === "locker" ? "shop.lockerBack" : "shop.isBack", { what: loan.name }),
        undo: () =>
          act(async () => {
            await putBackOut.mutateAsync({ loanId: loan.id });
            return null;
          }),
      };
    });
  const give = (loan: LoanRow, unit?: string) =>
    act(async () => {
      const done = await handOut.mutateAsync({ loanId: loan.id, ...(unit ? { unit } : {}) });
      setOpen(null);
      return { words: t("shop.handedOut", { who: loan.person, what: done.loan.name }) };
    });
  const shown = open?.kind === "loan" ? [...out, ...needed].find((l) => l.id === open.id) : null;

  return (
    <SideDock scrolls>
      <PageHeader
        title={t("shop.gearAndHire")}
        actions={
          <Button size="touch" onClick={() => setOpen({ kind: "lend" })}>
            <PlusIcon aria-hidden="true" />
            {t("shop.lend")}
          </Button>
        }
        toolbar={
          places.length > 1 ? (
            <LocationPick places={places} value={location} every onPick={setLocation} />
          ) : undefined
        }
      />
      <div className="grid gap-6 p-4 sm:p-6">
        {said || problem ? (
          <div className="grid gap-2">
            <SaidNote said={said} busy={busy} />
            {problem ? <FieldError>{problem}</FieldError> : null}
          </div>
        ) : null}
        <Group title={t("shop.out")} count={out.length} empty={t("shop.allBack")}>
          {out.map((loan) => (
            <Row
              key={loan.id}
              loan={loan}
              line={dueWords(loan, timezone)}
              late={isLate(loan)}
              onOpen={() => setOpen({ kind: "loan", id: loan.id })}
              action={
                <Button
                  variant="outline"
                  size="touch"
                  disabled={busy}
                  aria-label={t("shop.itsBackOf", { what: loan.name })}
                  onClick={() => void back(loan)}
                >
                  {t("shop.itsBack")}
                </Button>
              }
            />
          ))}
        </Group>
        {needed.length ? (
          <Group title={t("shop.needed")} count={needed.length}>
            {needed.map((loan) => (
              <Row
                key={loan.id}
                loan={loan}
                line={formatDayTime(loan.outAt, { zone: timezone, weekday: "short", year: false })}
                onOpen={() => setOpen({ kind: "loan", id: loan.id })}
                action={
                  <Button
                    variant="outline"
                    size="touch"
                    disabled={busy}
                    aria-label={t("shop.handOutOf", { what: loan.name, who: loan.person })}
                    onClick={() => void give(loan)}
                  >
                    {t("shop.handOut")}
                  </Button>
                }
              />
            ))}
          </Group>
        ) : null}
      </div>
      {open?.kind === "lend" ? (
        <DockPanel title={t("shop.lend")} onClose={() => setOpen(null)}>
          <LendPanel
            shop={shop}
            location={location}
            timezone={timezone}
            {...(links ? { onSetUp: () => links.go(links.screen("hireSetup")) } : {})}
            onLent={(loan) => {
              setOpen(null);
              setProblem(null);
              setSaid({
                words: t("shop.lent", {
                  who: loan.person,
                  what: loan.name,
                  due: dueWords(loan, timezone),
                }),
              });
              void again();
            }}
          />
        </DockPanel>
      ) : null}
      {shown ? (
        <DockPanel
          key={shown.id}
          title={shown.name}
          line={shown.person}
          onClose={() => setOpen(null)}
        >
          <LoanPanel
            shop={shop}
            loan={shown}
            timezone={timezone}
            busy={busy}
            onBack={() => void back(shown)}
            onHandOut={(unit) => void give(shown, unit)}
            onDone={(words) => {
              setOpen(null);
              setProblem(null);
              setSaid({ words });
              void again();
            }}
          />
        </DockPanel>
      ) : null}
    </SideDock>
  );
}
