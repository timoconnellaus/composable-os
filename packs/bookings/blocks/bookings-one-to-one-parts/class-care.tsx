// On a class's list (stage 178): who does not want photos taken and who still has to sign, beside
// the name, and whom to call for one person, opened by a press. The host records who opened whose,
// so it is asked for on the press and forgotten when the dialog closes. The crossed-out camera is
// the owner's drawing (.kim/mockups/gym/running/, "photos"); the dialog had no drawing.
import type { ScreenLinks } from "@composable-os/client";
import {
  type BookingsHooks,
  checkIdLabel,
  guestOfLabel,
  noPhotosLabel,
  toSignLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { CameraOffIcon, PhoneIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type Roster = NonNullable<ReturnType<BookingsHooks["useRoster"]>["data"]>;
export type CareMarks = Roster["bookings"][number]["care"];

/** Whose contact is open: a booking's person, and whether there is anything to read. */
export interface Asked {
  personId: string;
  name: string;
  /** Whether the host has anything for them: nothing is read, or recorded, when it has not. */
  care: boolean;
  /** The class and when it is, for an accident written down from here. */
  where?: string;
}

/** Whether there is anything to draw beside the name. */
export const hasCareBadges = (care: CareMarks | undefined): boolean =>
  Boolean(noPhotosLabel(care) || toSignLabel(care) || guestOfLabel(care) || checkIdLabel(care));

/** Beside a name: whose guest they are, a crossed-out camera with what they said no to, what is still to sign, and an ID to look at. */
export function CareBadges({ care }: { care: CareMarks | undefined }) {
  const photos = noPhotosLabel(care);
  const sign = toSignLabel(care);
  const guest = guestOfLabel(care);
  const id = checkIdLabel(care);
  return (
    <>
      {guest ? (
        <Badge className="phone:self-start" variant="outline">
          {guest}
        </Badge>
      ) : null}
      {photos ? (
        <Badge className="phone:self-start" variant="secondary">
          <CameraOffIcon aria-hidden="true" />
          {photos}
        </Badge>
      ) : null}
      {sign ? (
        <Badge className="phone:self-start" variant="warning">
          {sign}
        </Badge>
      ) : null}
      {id ? (
        <Badge className="phone:self-start" variant="warning">
          {id}
        </Badge>
      ) : null}
    </>
  );
}

/** At the end of a row: whom to call for this person. */
export function CallButton({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="touch"
      className="size-11 shrink-0"
      aria-label={t("gym.care.callFor", { name })}
      title={t("gym.care.emergency")}
      onClick={onPress}
    >
      <PhoneIcon aria-hidden="true" />
    </Button>
  );
}

const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
/** On a phone the press calls; on a computer it shows the number. */
const onPhone = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(pointer: coarse) and (max-width: 767px)").matches;

/** Opens whom to call for somebody on this class: the press, and the dialog it opens. */
export function useClassCare(
  bookings: Partial<Pick<BookingsHooks, "useCareOf">>,
  classId: string,
  links?: ScreenLinks,
) {
  const read = bookings.useCareOf?.();
  const [asked, setAsked] = useState<Asked | null>(null);
  const [failed, setFailed] = useState(false);
  const open = async (who: Asked) => {
    setAsked(who);
    setFailed(false);
    read?.reset?.();
    if (!who.care || !read) return;
    try {
      const { contact } = await read.mutateAsync({ classId, personId: who.personId });
      if (contact && onPhone()) window.location.href = telOf(contact.phone);
    } catch {
      setFailed(true);
    }
  };
  const close = () => {
    setAsked(null);
    read?.reset?.();
  };
  const told = asked?.care ? read?.data : undefined;
  const contact = told?.contact;
  const details = told?.details;
  const lines = [
    { label: t("gym.care.allergies"), value: details?.allergies },
    { label: t("gym.care.medicine"), value: details?.medicine },
    { label: t("gym.care.collect"), value: details?.collect },
  ].filter((line) => line.value);
  const dialog = asked ? (
    <Dialog open onOpenChange={(next) => (next ? null : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("gym.care.emergencyFor", { name: asked.name })}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 text-sm">
          {failed ? <FieldError>{t("gym.care.notLoaded")}</FieldError> : null}
          {asked.care && !told && !failed ? (
            <PageSkeleton inPage shape="list" label={t("gym.care.loading")} />
          ) : null}
          {contact ? (
            <div className="grid gap-2">
              <p>{[contact.name, contact.relation].filter(Boolean).join(" · ")}</p>
              <Button asChild size="touch" className="h-11">
                <a href={telOf(contact.phone)}>
                  <PhoneIcon aria-hidden="true" />
                  {t("gym.care.call", { phone: contact.phone })}
                </a>
              </Button>
            </div>
          ) : null}
          {!asked.care || (told && !contact) ? <p>{t("gym.care.nobody")}</p> : null}
          {lines.length ? (
            <dl className="grid gap-3">
              {lines.map((line) => (
                <div key={line.label} className="grid gap-0.5">
                  <dt className="text-muted-foreground">{line.label}</dt>
                  <dd className="whitespace-pre-wrap">{line.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {links ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="h-11"
              onClick={() =>
                links.go(
                  `${links.record("person", asked.personId)}/accident?${new URLSearchParams({ on: "bookings.class", record: classId, where: asked.where ?? "" })}`,
                )
              }
            >
              {t("gym.care.accident")}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  ) : null;
  return { open: bookings.useCareOf ? (who: Asked) => void open(who) : undefined, dialog };
}
