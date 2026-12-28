// On a Person's page, beside what they signed (stage 178, ADRs 2382 and 2383): what they said about
// photos, whom to call in an emergency and, for a child, what their parent told the gym. The host
// records who opened whose, so it is asked for on a press and never with the page. It had no
// drawing; it follows the cards beside it.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { DetailItem, DetailList } from "@composable-os/ui/components/record";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { Link } from "@tanstack/react-router";
import { CameraOffIcon, PhoneIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { formatDate } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

type Held = CoreOutput<"person.care">;
type PhotoUse = "app" | "ads";
const USES: { key: PhotoUse; label: string }[] = [
  { key: "app", label: "Photos in the app" },
  { key: "ads", label: "Photos in ads and social media" },
];
const DETAILS = [
  { key: "allergies", label: "Allergies" },
  { key: "medicine", label: "Medicine" },
  { key: "collect", label: "Who can collect them" },
] as const;
const said = (answer: boolean | null) =>
  answer === null ? "Not asked yet" : answer ? "Yes" : "No";

export function PersonCare({
  personId,
  name,
  readOnly,
}: {
  personId: string;
  name: string;
  readOnly: boolean;
}) {
  const settings = useOp("care.settings", {}, { staleTime: 60_000 });
  const [open, setOpen] = useState(false);
  if (!settings.data) return null;
  return (
    <Card role="region" aria-label="Photos and emergencies">
      <CardHeader>
        <CardTitle>Photos and emergencies</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {open ? (
          <Opened personId={personId} name={name} readOnly={readOnly} />
        ) : (
          <p className="text-muted-foreground text-sm">
            What {name} said about photos, and who to call. We keep a record of who opens this.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {open ? null : (
            <Button variant="outline" className="max-md:h-11" onClick={() => setOpen(true)}>
              Show
            </Button>
          )}
          {readOnly ? null : (
            <Button asChild variant="outline" className="max-md:h-11">
              <Link to="/people/$id/accident" params={{ id: personId }}>
                Write down an accident
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Opened({
  personId,
  name,
  readOnly,
}: {
  personId: string;
  name: string;
  readOnly: boolean;
}) {
  // Each read is recorded by the host, so this asks once and forgets it with the card.
  const read = useOp(
    "person.care",
    { personId },
    { staleTime: Number.POSITIVE_INFINITY, gcTime: 0 },
  );
  const [editing, setEditing] = useState(false);
  if (read.isPending) return <Skeleton className="h-24 w-full" />;
  if (read.isError) return <FieldError>{errorMessage(read.error)}</FieldError>;
  const { asks, photos, history, contact, details, child, seesDetails, mayChange } = read.data;
  return (
    <div className="grid gap-4">
      {asks.photos || history.length ? (
        <div className="grid gap-2">
          <DetailList className="grid gap-3 sm:grid-cols-2">
            {USES.map((use) => (
              <DetailItem
                key={use.key}
                label={use.label}
                value={
                  <span className="flex items-center gap-1.5">
                    {photos[use.key] === false ? (
                      <CameraOffIcon className="size-4" aria-hidden />
                    ) : null}
                    {said(photos[use.key])}
                  </span>
                }
              />
            ))}
          </DetailList>
          {history.length ? (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer content-center md:min-h-0">
                Every answer
              </summary>
              <ul className="mt-1 grid gap-1 text-muted-foreground">
                {history.map((h, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: answers are only ever added at the front.
                  <li key={`${h.at}-${i}`}>{answerLine(h)}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
      {asks.emergency !== "off" || contact ? (
        <DetailList className="grid gap-3">
          <DetailItem
            label="In an emergency, call"
            value={
              contact ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {[`${contact.firstName} ${contact.lastName}`.trim(), contact.relation]
                    .filter(Boolean)
                    .join(" · ")}
                  <a
                    href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium underline-offset-4 hover:underline md:min-h-0"
                  >
                    <PhoneIcon className="size-4" aria-hidden />
                    {contact.phone}
                  </a>
                </span>
              ) : (
                "Nobody yet"
              )
            }
          />
          {details
            ? DETAILS.filter((d) => details[d.key]).map((d) => (
                <DetailItem key={d.key} label={d.label} value={details[d.key]} />
              ))
            : null}
        </DetailList>
      ) : null}
      {child && !seesDetails && asks.emergency !== "off" ? (
        <p className="text-muted-foreground text-sm">
          Staff who can read health answers see their allergies, their medicine and who can collect
          them.
        </p>
      ) : null}
      {mayChange && !readOnly ? (
        <Button variant="outline" className="w-fit max-md:h-11" onClick={() => setEditing(true)}>
          Write down what they said
        </Button>
      ) : null}
      {editing ? (
        <WriteDown
          held={read.data}
          name={name}
          child={child}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void read.refetch();
          }}
        />
      ) : null}
    </div>
  );
}

/** "No to photos in the app, 4 May 2026, by Priya Nair". */
export function answerLine(h: Held["history"][number]): string {
  const use = USES.find((u) => u.key === h.use)?.label ?? h.use;
  const by =
    h.by === "self"
      ? "by themselves"
      : h.by === "guardian"
        ? `by ${h.byName ?? "a parent"}`
        : `written down by ${h.byName ?? "staff"}`;
  return `${said(h.answer)} to ${use[0]?.toLowerCase()}${use.slice(1)}, ${formatDate(h.at)}, ${by}`;
}

const UNSAID = "unsaid";

/** Staff write down what somebody told them; only what changed is sent. */
function WriteDown({
  held,
  name,
  child,
  onClose,
  onSaved,
}: {
  held: Held;
  name: string;
  child: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const save = useOpMutation("person.care.update", { invalidates: ["x.bookings."] });
  const [photos, setPhotos] = useState(held.photos);
  const [contact, setContact] = useState(
    held.contact ?? { firstName: "", lastName: "", relation: "", phone: "" },
  );
  const [details, setDetails] = useState({
    allergies: held.details?.allergies ?? "",
    medicine: held.details?.medicine ?? "",
    collect: held.details?.collect ?? "",
  });
  const some = Boolean(
    contact.firstName.trim() ||
      contact.lastName.trim() ||
      contact.relation.trim() ||
      contact.phone.trim(),
  );
  const asksContact = held.asks.emergency !== "off";
  const asksDetails = child && held.seesDetails;
  async function submit(event: FormEvent) {
    event.preventDefault();
    const change: Omit<CoreInput<"person.care.update">, "personId"> = {};
    const answers = USES.filter((u) => photos[u.key] !== held.photos[u.key]);
    if (answers.length) {
      change.photos = Object.fromEntries(answers.map((u) => [u.key, photos[u.key] === true]));
    }
    const before = held.contact;
    if (some) {
      const next = {
        firstName: contact.firstName.trim(),
        lastName: contact.lastName.trim(),
        relation: contact.relation.trim(),
        phone: contact.phone.trim(),
      };
      if (
        next.firstName !== before?.firstName ||
        next.lastName !== before.lastName ||
        next.relation !== before.relation ||
        next.phone !== before.phone
      ) {
        change.contact = next;
      }
    } else if (before) {
      change.contact = null;
    }
    if (
      asksDetails &&
      DETAILS.some((d) => details[d.key].trim() !== (held.details?.[d.key] ?? ""))
    ) {
      change.details = details;
    }
    if (!Object.keys(change).length) {
      onClose();
      return;
    }
    try {
      await save.mutateAsync({ personId: held.personId, ...change });
      toast.success("Saved");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <Form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Write down what they said</DialogTitle>
            <DialogDescription>
              {child
                ? `Only what a parent or guardian of ${name} told you. It is kept as written by you.`
                : `Only what ${name} told you. It is kept as written by you.`}
            </DialogDescription>
          </DialogHeader>
          {held.asks.photos
            ? USES.map((use) => (
                <Field key={use.key} need="optional" className="grid gap-1">
                  <FieldLabel htmlFor={`${id}-${use.key}`}>{use.label}</FieldLabel>
                  <Select
                    value={photos[use.key] === null ? UNSAID : photos[use.key] ? "yes" : "no"}
                    onValueChange={(v) => setPhotos({ ...photos, [use.key]: v === "yes" })}
                  >
                    <SelectTrigger id={`${id}-${use.key}`} className="w-full max-md:h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {photos[use.key] === null ? (
                        <SelectItem value={UNSAID} disabled>
                          Not asked yet
                        </SelectItem>
                      ) : null}
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              ))
            : null}
          {asksContact ? (
            <fieldset className="grid gap-3">
              <legend className="mb-1 text-sm font-medium">In an emergency, call</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  need={some ? "required" : "optional"}
                  missing="Add their first name"
                  className="grid gap-1"
                >
                  <FieldLabel htmlFor={`${id}-first`}>First name</FieldLabel>
                  <Input
                    id={`${id}-first`}
                    maxLength={100}
                    value={contact.firstName}
                    onChange={(e) => setContact({ ...contact, firstName: e.target.value })}
                  />
                </Field>
                <Field need="optional" className="grid gap-1">
                  <FieldLabel htmlFor={`${id}-last`}>Last name</FieldLabel>
                  <Input
                    id={`${id}-last`}
                    maxLength={100}
                    value={contact.lastName}
                    onChange={(e) => setContact({ ...contact, lastName: e.target.value })}
                  />
                </Field>
              </div>
              <Field
                need={some ? "required" : "optional"}
                missing="Add who they are to them"
                className="grid gap-1"
              >
                <FieldLabel htmlFor={`${id}-relation`}>Who they are to them</FieldLabel>
                <Input
                  id={`${id}-relation`}
                  maxLength={80}
                  placeholder="Mother, partner, friend"
                  value={contact.relation}
                  onChange={(e) => setContact({ ...contact, relation: e.target.value })}
                />
              </Field>
              <Field
                need={some ? "required" : "optional"}
                missing="Add their phone number"
                className="grid gap-1"
              >
                <FieldLabel htmlFor={`${id}-phone`}>Phone</FieldLabel>
                <Input
                  id={`${id}-phone`}
                  type="tel"
                  maxLength={40}
                  value={contact.phone}
                  onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                />
              </Field>
            </fieldset>
          ) : null}
          {asksDetails && asksContact
            ? DETAILS.map((d) => (
                <Field key={d.key} need="optional" className="grid gap-1">
                  <FieldLabel htmlFor={`${id}-${d.key}`}>{d.label}</FieldLabel>
                  <Textarea
                    id={`${id}-${d.key}`}
                    maxLength={1000}
                    value={details[d.key]}
                    onChange={(e) => setDetails({ ...details, [d.key]: e.target.value })}
                  />
                </Field>
              ))
            : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="max-md:h-11" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" className="max-md:h-11" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
