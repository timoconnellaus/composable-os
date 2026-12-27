// One person's certificates: how they stand on each the business asks for, the ones they hold with
// who checked them, and the work ahead they can't take. The same page for whoever rosters and for
// the person themselves (agreed drawing: the gym app's running-the-gym set, team, step 3); what
// each may do is the host's answer (`mayCheck`, `own`). Drawn in .kim/mockups/gym/coach-pages/, `certificates-4`.
import {
  type CertificateStanding,
  formatDay,
  type HeldCertificate,
  type RosteringHooks,
  rosterRefusal,
  toAdd,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { FileTextIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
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
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import { HoldForm, type HoldHooks } from "./hold-form.tsx";
import { Rows, Said, StandIns, StandingBadge } from "./parts.tsx";

export type PersonHooks = HoldHooks &
  Pick<
    RosteringHooks,
    "useCertificatesPerson" | "useCertificateCheck" | "useCertificateShow" | "useCertificateDrop"
  >;

/** One they hold: its dates, number and file, who checked it, and what the reader may do. */
function HeldRow({
  one,
  own,
  mayCheck,
  busy,
  onCheck,
  onShow,
  onDelete,
}: {
  one: HeldCertificate;
  own: boolean;
  mayCheck: boolean;
  busy: boolean;
  onCheck: (checked: boolean) => void;
  onShow: (shown: boolean) => void;
  onDelete: () => void;
}) {
  const switchId = useId();
  const checked = one.checkedAt !== null;
  const facts = [
    one.from
      ? t("rostering.certificates.from", { day: formatDay(one.from, { year: true }) })
      : null,
    one.until
      ? t("rostering.certificates.goodUntil", { day: formatDay(one.until, { year: true }) })
      : t("rostering.certificates.noEnd"),
    one.number ? t("rostering.certificates.number", { number: one.number }) : null,
  ].filter(Boolean);
  return (
    <div className="grid gap-2 border-t px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="grid min-w-0 flex-1 basis-56 gap-0.5 text-sm">
          <span className="break-words">{facts.join(" · ")}</span>
          <span className="text-muted-foreground">
            {checked
              ? t("rostering.certificates.checkedBy", { name: one.checkedBy ?? "" })
              : t("rostering.certificates.unchecked")}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {one.file ? (
            <Button asChild variant="outline" size="sm" className="phone:h-11">
              <a
                href={`/api/files/${one.file.id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={t("rostering.certificates.fileOf", { name: one.name })}
              >
                <FileTextIcon aria-hidden="true" />
                {t("rostering.certificates.file")}
              </a>
            </Button>
          ) : null}
          {mayCheck && !checked ? (
            <Button size="sm" className="phone:h-11" disabled={busy} onClick={() => onCheck(true)}>
              {t("rostering.certificates.check")}
            </Button>
          ) : null}
          {mayCheck && checked ? (
            <Button
              size="sm"
              variant="ghost"
              className="phone:h-11"
              disabled={busy}
              onClick={() => onCheck(false)}
            >
              {t("rostering.certificates.uncheck")}
            </Button>
          ) : null}
          {mayCheck || !checked ? (
            <Button
              size="icon-touch"
              variant="ghost"
              disabled={busy}
              aria-label={`${t("rostering.certificates.delete")} ${one.name}`}
              onClick={onDelete}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          ) : null}
        </span>
      </div>
      {own && checked ? (
        <Field orientation="horizontal" className="min-h-11 w-auto items-center gap-3">
          <Switch
            id={switchId}
            checked={one.shown}
            disabled={busy}
            onCheckedChange={(on) => onShow(on === true)}
          />
          <FieldLabel htmlFor={switchId} className="font-normal">
            {t("rostering.certificates.showOnPage")}
          </FieldLabel>
        </Field>
      ) : null}
    </div>
  );
}

export function PersonCertificatesPage({
  rostering,
  account,
  zone,
  back,
  title,
}: {
  rostering: PersonHooks;
  /** Whose; your own when left out. */
  account?: string;
  zone: string;
  back?: ReactNode;
  /** The page's title; the person's name when left out. */
  title?: string;
}) {
  const asked = rostering.useCertificatesPerson(account);
  const check = rostering.useCertificateCheck();
  const show = rostering.useCertificateShow();
  const drop = rostering.useCertificateDrop();
  const [adding, setAdding] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<HeldCertificate | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const heading = <PageHeader title={title ?? asked.data?.name ?? ""} back={back} />;
  if (asked.isPending) {
    return (
      <PageSkeleton shape="list" label={t("rostering.certificates.title")} className="p-4 sm:p-6" />
    );
  }
  if (asked.error || !asked.data) {
    return (
      <div className="flex flex-col">
        {heading}
        <FieldError className="p-4 sm:p-6">{rosterRefusal(asked.error).message}</FieldError>
      </div>
    );
  }
  const person = asked.data;
  const busy = check.isPending || show.isPending || drop.isPending;
  const act = async (run: () => Promise<unknown>, words: string | null) => {
    setRefused(null);
    try {
      await run();
      setSaid(words);
    } catch (error) {
      setSaid(null);
      setRefused(rosterRefusal(error).message);
    }
    await asked.refetch?.();
  };
  const heldOf = (one: CertificateStanding) =>
    person.held.filter((h) => h.certificate === one.certificate);
  const reminders = person.own ? toAdd(person) : [];
  return (
    <div className="flex flex-col">
      {heading}
      <div className="grid gap-5 p-4 sm:p-6">
        <Said words={said} />
        {refused ? <FieldError>{refused}</FieldError> : null}
        {reminders.map((one) => (
          <div
            key={one.certificate}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-foreground"
          >
            <span className="min-w-0 flex-1 basis-56">{one.words}</span>
            <Button size="touch" onClick={() => setAdding(one.certificate)}>
              {t("rostering.certificates.add")}
            </Button>
          </div>
        ))}
        <StandIns
          work={person.standIns}
          zone={zone}
          label={
            person.own
              ? t("rostering.certificates.standInsMine")
              : t("rostering.certificates.group.standIns")
          }
        />
        {person.standing.length ? (
          <Rows label={t("rostering.certificates.title")}>
            {person.standing.map((one) => (
              <li key={one.certificate} className="border-t first:border-t-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <span className="flex min-w-0 flex-1 basis-56 flex-wrap items-center gap-2">
                    <span className="text-sm font-medium break-words">{one.name}</span>
                    {one.needed ? null : (
                      <Badge variant="outline">{t("rostering.certificates.optional")}</Badge>
                    )}
                  </span>
                  {one.needed || one.state !== "missing" ? <StandingBadge one={one} /> : null}
                  <Button
                    variant="outline"
                    size="sm"
                    className="phone:h-11"
                    aria-label={`${t("rostering.certificates.add")} ${one.name}`}
                    onClick={() => setAdding(one.certificate)}
                  >
                    {heldOf(one).length
                      ? t("rostering.certificates.addNew")
                      : t("rostering.certificates.add")}
                  </Button>
                </div>
                {heldOf(one).map((held) => (
                  <HeldRow
                    key={held.id}
                    one={held}
                    own={person.own}
                    mayCheck={person.mayCheck}
                    busy={busy}
                    onCheck={(checked) =>
                      void act(
                        () => check.mutateAsync({ id: held.id, checked }),
                        checked ? t("rostering.certificates.checked", { name: held.name }) : null,
                      )
                    }
                    onShow={(shown) =>
                      void act(() => show.mutateAsync({ id: held.id, shown }), null)
                    }
                    onDelete={() => setDeleting(held)}
                  />
                ))}
              </li>
            ))}
          </Rows>
        ) : (
          <EmptyState title={t("rostering.certificates.emptyMine")} />
        )}
        {person.own && person.held.some((h) => h.checkedAt) ? (
          <p className="text-sm text-muted-foreground">{t("rostering.certificates.showHow")}</p>
        ) : null}
      </div>
      {adding ? (
        <HoldForm
          rostering={rostering}
          person={person}
          certificate={adding}
          onClose={() => setAdding(null)}
          onAdded={(words) => {
            setAdding(null);
            setRefused(null);
            setSaid(words);
            void asked.refetch?.();
          }}
        />
      ) : null}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? undefined : setDeleting(null))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("rostering.certificates.deleteTitle", { name: deleting?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t("rostering.certificates.deleteHow")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("rostering.certificates.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deleting) return;
                const { id, name } = deleting;
                void act(
                  () => drop.mutateAsync({ id }),
                  t("rostering.certificates.deleted", { name }),
                );
              }}
            >
              {t("rostering.certificates.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
