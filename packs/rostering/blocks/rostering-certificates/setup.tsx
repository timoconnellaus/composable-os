// What the business asks its staff for (stage 186, ADR 2460): each certificate with who needs it,
// the ones often asked for at one press, and as sentences what one that has run out does and when
// its holder is reminded. The two sentences are Rostering's settings, an admin's to change.
// Drawn in .kim/mockups/gym/coach-pages/, `certificates-2`.
import type { ScreenLinks } from "@composable-os/client";
import {
  type AskedCertificate,
  type CertificateInput,
  type CertificatesAsked,
  lastsWords,
  type RosteringHooks,
  rosterRefusal,
  type SettingValue,
  suggestedCertificates,
  whoNeeds,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card } from "../ui-card/card.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { BackTo, Rows, Said } from "./parts.tsx";
import { CertificateForm } from "./setup-form.tsx";

type Hooks = Pick<
  RosteringHooks,
  "useCertificatesAsked" | "useCertificateSave" | "useCertificateRemove" | "useSaveSettings"
>;
type Draft = Omit<AskedCertificate, "id"> & { id?: string };

const RULES = ["warn", "block"] as const;
const ruleWords = (rule: (typeof RULES)[number]) =>
  t(`rostering.certificates.setup.${rule === "block" ? "ruleBlock" : "ruleWarn"}`);
const daysWords = (n: number) => t("rostering.certificates.setup.days", { n });
const newOne = (name: string): Draft => ({ name, needed: true, lastsMonths: null, needs: [] });

/** Who needs one and how long it lasts, under its name. */
const lineOf = (one: AskedCertificate, data: CertificatesAsked) =>
  [whoNeeds(one, data), lastsWords(one.lastsMonths)].join(" · ");

/** What happens, as two sentences; the choices are an admin's, words to anybody else. */
function WhatHappens({
  rule,
  remindDays,
  maySet,
  save,
}: {
  rule: "warn" | "block";
  remindDays: readonly number[];
  maySet: boolean;
  save: (values: Record<string, SettingValue>) => void;
}) {
  const [first = 60, last = first] = remindDays;
  const days = (name: string, value: number, usual: readonly number[], label: string) =>
    maySet ? (
      <SettingChoice
        aria-label={label}
        value={String(value)}
        onValueChange={(v) => save({ [name]: Number(v) })}
      >
        {[...new Set([...usual, value])]
          .sort((a, b) => a - b)
          .map((n) => (
            <SelectItem key={n} value={String(n)}>
              {daysWords(n)}
            </SelectItem>
          ))}
      </SettingChoice>
    ) : (
      <strong className="font-medium">{daysWords(value)}</strong>
    );
  return (
    <Card className="gap-1 px-4.5 py-4 shadow-none">
      <h2 className="text-base font-semibold">{t("rostering.certificates.setup.section")}</h2>
      <SettingLine
        says={t(
          `rostering.certificates.setup.${rule === "block" ? "ruleBlockSays" : "ruleWarnSays"}`,
        )}
      >
        <span>{t("rostering.certificates.setup.rule")}</span>
        {maySet ? (
          <SettingChoice
            aria-label={t("rostering.certificates.setup.rule")}
            value={rule}
            onValueChange={(v) => save({ certificateRule: v })}
          >
            {RULES.map((r) => (
              <SelectItem key={r} value={r}>
                {ruleWords(r)}
              </SelectItem>
            ))}
          </SettingChoice>
        ) : (
          <strong className="font-medium">{ruleWords(rule)}</strong>
        )}
      </SettingLine>
      <SettingLine says={maySet ? undefined : t("rostering.certificates.setup.adminOnly")}>
        <span>{t("rostering.certificates.setup.remind")}</span>
        {days(
          "certificateRemindFirst",
          first,
          [30, 60, 90],
          t("rostering.certificates.setup.remind"),
        )}
        <span>{t("rostering.certificates.setup.remindAnd")}</span>
        {days(
          "certificateRemindLast",
          last,
          [7, 14, 21],
          t("rostering.certificates.setup.remindAnd"),
        )}
        <span>{t("rostering.certificates.setup.remindBefore")}</span>
      </SettingLine>
    </Card>
  );
}

export function CertificateSetup({ rostering, links }: { rostering: Hooks; links?: ScreenLinks }) {
  const asked = rostering.useCertificatesAsked();
  const keep = rostering.useCertificateSave();
  const remove = rostering.useCertificateRemove();
  const set = rostering.useSaveSettings();
  const [open, setOpen] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  if (asked.isPending)
    return (
      <PageSkeleton shape="form" label={t("rostering.certificates.setup")} className="p-4 sm:p-6" />
    );
  if (asked.error || !asked.data) {
    return <FieldError>{rosterRefusal(asked.error).message}</FieldError>;
  }
  const data = asked.data;
  if (!data.rosters) return <p role="status">{t("rostering.certificates.rostersOnly")}</p>;
  const act = async (run: () => Promise<unknown>, words: string | null) => {
    setRefused(null);
    setSaid(null);
    try {
      await run();
      setSaid(words);
      setOpen(null);
    } catch (error) {
      setRefused(rosterRefusal(error).message);
    }
    await asked.refetch?.();
  };
  const start = (draft: Draft) => {
    setSaid(null);
    setRefused(null);
    setOpen(draft);
  };
  if (open) {
    const id = open.id;
    return (
      <div className="flex flex-col">
        <PageHeader
          title={id ? open.name : t("rostering.certificates.setup.newTitle")}
          back={
            <BackTo
              label={t("rostering.certificates.setup")}
              onClick={() => {
                setRefused(null);
                setOpen(null);
              }}
            />
          }
        />
        <CertificateForm
          key={id ?? "new"}
          start={open}
          asked={data}
          busy={keep.isPending || remove.isPending}
          refused={refused}
          onSave={(certificate: CertificateInput) =>
            void act(
              () => keep.mutateAsync(certificate),
              t("rostering.certificates.setup.saved", { name: certificate.name }),
            )
          }
          onRemove={id ? () => setRemoving({ id, name: open.name }) : undefined}
        />
        <AlertDialog
          open={removing !== null}
          onOpenChange={(shown) => (shown ? undefined : setRemoving(null))}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("rostering.certificates.setup.removeTitle", { name: removing?.name ?? "" })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("rostering.certificates.setup.removeHow")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("rostering.certificates.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  if (!removing) return;
                  void act(
                    () => remove.mutateAsync({ id: removing.id }),
                    t("rostering.certificates.setup.removed", { name: removing.name }),
                  );
                }}
              >
                {t("rostering.certificates.setup.remove")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }
  const names = new Set(data.certificates.map((c) => c.name.toLowerCase()));
  const suggested = suggestedCertificates().filter((name) => !names.has(name.toLowerCase()));
  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("rostering.certificates.setup")}
        back={
          links ? (
            <BackTo
              label={t("rostering.certificates.title")}
              onClick={() => links.go(links.screen("certificates"))}
            />
          ) : undefined
        }
      />
      <div className="grid gap-6 p-4 sm:p-6">
        <Said words={said} />
        {refused ? <FieldError>{refused}</FieldError> : null}
        <p className="text-sm text-muted-foreground">{t("rostering.certificates.setup.how")}</p>
        {data.certificates.length ? (
          <Rows label={t("rostering.certificates.setup.list")} count={data.certificates.length}>
            {data.certificates.map((one) => (
              <li key={one.id} className="border-t first:border-t-0">
                <ItemButton
                  variant="default"
                  className="min-h-14 rounded-none"
                  onClick={() => start(one)}
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle className="break-words">{one.name}</ItemTitle>
                    <ItemDescription>{lineOf(one, data)}</ItemDescription>
                  </ItemContent>
                  <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                </ItemButton>
              </li>
            ))}
          </Rows>
        ) : null}
        <section
          aria-label={t("rostering.certificates.setup.suggest")}
          className="flex flex-wrap items-center gap-2"
        >
          {suggested.length ? (
            <h2 className="basis-full text-sm font-medium">
              {t("rostering.certificates.setup.suggest")}
            </h2>
          ) : null}
          {suggested.map((name) => (
            <Button key={name} variant="outline" size="touch" onClick={() => start(newOne(name))}>
              <PlusIcon aria-hidden="true" />
              {name}
            </Button>
          ))}
          <Button variant="ghost" size="touch" onClick={() => start(newOne(""))}>
            <PlusIcon aria-hidden="true" />
            {t("rostering.certificates.setup.new")}
          </Button>
        </section>
        <WhatHappens
          rule={data.rule}
          remindDays={data.remindDays}
          maySet={data.maySet}
          save={(values) =>
            void act(() => set.mutateAsync({ extension: "rostering", values }), null)
          }
        />
      </div>
    </div>
  );
}
