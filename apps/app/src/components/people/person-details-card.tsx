// Person details card with inline edit (`e`, or the Edit button): names, emails, phones,
// location and timezone, social profiles, owner, tags and the Markdown description. Saves the
// changed fields with person.update.
import { formatClock, isTimeZone } from "@composable-os/client";
import type { Person } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { TimeZonePicker } from "@composable-os/ui/components/place-inputs";
import { DetailList } from "@composable-os/ui/components/record";
import { useQueryClient } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useBusinessPlace } from "#/lib/business-place";
import { useHotkey } from "#/lib/hotkeys";
import { patchRecord, plainPatch } from "#/lib/optimistic";
import { errorMessage, useOpMutation } from "#/lib/query";
import { useUserLabel } from "#/lib/users-adapter";
import { RowList, TagInput } from "../fields.tsx";
import { Markdown, MarkdownEditor } from "../markdown.tsx";
import { Empty, Item, OwnerField, PrimaryToggle } from "../record/details-parts.tsx";
import { PersonBirthDate } from "./person-birth-date.tsx";
import { draftToUpdate, isEmptyUpdate, type PersonDraft, toDraft } from "./person-draft.ts";
import { PersonProof } from "./person-proof.tsx";

export interface PersonDetailsCardProps {
  person: Person;
  /** Read-only (e.g. the person is in Trash). */
  readOnly?: boolean;
  /** What ends the panel, under the details: the Add line and "No app account" (COS-16). */
  footer?: ReactNode;
}

function localTime(timezone: string | null): string | null {
  if (!timezone) return null;
  return isTimeZone(timezone) ? formatClock(new Date(), timezone) : null;
}

export function PersonDetailsCard({ person, readOnly, footer }: PersonDetailsCardProps) {
  const [editing, setEditing] = useState(false);
  // A save that failed after the form closed optimistically reopens it with the draft and error.
  const [failed, setFailed] = useState<{ draft: PersonDraft; error: string } | null>(null);
  useHotkey("e", () => setEditing(true), { enabled: !editing && !readOnly });
  useEffect(() => {
    if (readOnly) setEditing(false);
  }, [readOnly]);

  return (
    <Card className="gap-3 py-4" data-testid="details-card">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Details</CardTitle>
        {!editing && !readOnly && (
          <CardAction>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditing(true)}
              aria-keyshortcuts="e"
              data-testid="edit-details"
            >
              <PencilIcon />
              Edit
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="px-4">
        {editing ? (
          <DetailsForm
            person={person}
            retry={failed}
            onDone={() => {
              setEditing(false);
              setFailed(null);
            }}
            onFailed={(draft, error) => {
              setFailed({ draft, error });
              setEditing(true);
            }}
          />
        ) : (
          <>
            <DetailsView person={person} readOnly={readOnly} />
            {footer}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function DetailsView({ person, readOnly }: { person: Person; readOnly?: boolean }) {
  const userLabel = useUserLabel();
  const time = localTime(person.timezone);
  return (
    <DetailList className="grid gap-3">
      <Item label="Emails">
        {person.emails.length ? (
          <ul className="grid gap-0.5">
            {person.emails.map((e) => (
              <li key={e.email} className="flex flex-wrap items-center gap-1.5">
                <a href={`mailto:${e.email}`} className="truncate hover:underline">
                  {e.email}
                </a>
                {e.label && <span className="text-xs text-muted-foreground">{e.label}</span>}
                {e.primary && person.emails.length > 1 && (
                  <Badge variant="secondary">Primary</Badge>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Phones">
        {person.phones.length ? (
          <ul className="grid gap-0.5">
            {person.phones.map((p) => (
              <li key={p.number} className="flex flex-wrap items-center gap-1.5">
                <a href={`tel:${p.number}`} className="hover:underline">
                  {p.number}
                </a>
                {p.label && <span className="text-xs text-muted-foreground">{p.label}</span>}
                {p.primary && person.phones.length > 1 && (
                  <Badge variant="secondary">Primary</Badge>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Item>
      <PersonBirthDate personId={person.id} readOnly={readOnly} />
      <PersonProof
        personId={person.id}
        name={person.givenName || person.displayName}
        readOnly={readOnly}
      />
      <Item label="Location">{person.location ?? <Empty />}</Item>
      <Item label="Time zone">
        {person.timezone ? (
          <>
            {person.timezone}
            {time && <span className="text-muted-foreground"> · {time} local time</span>}
          </>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Social profiles">
        {person.socialProfiles.length ? (
          <ul className="grid gap-0.5">
            {person.socialProfiles.map((s) => (
              <li key={s.url}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {s.handle || s.network}
                </a>{" "}
                <span className="text-xs text-muted-foreground">{s.network}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Owner">{userLabel(person.ownerId) || <Empty />}</Item>
      <Item label="Tags">
        {person.tags.length ? (
          <span className="flex flex-wrap gap-1">
            {person.tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </span>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Description">
        {person.description ? <Markdown>{person.description}</Markdown> : <Empty />}
      </Item>
    </DetailList>
  );
}

function DetailsForm({
  person,
  retry,
  onDone,
  onFailed,
}: {
  person: Person;
  retry: { draft: PersonDraft; error: string } | null;
  onDone: () => void;
  onFailed: (draft: PersonDraft, error: string) => void;
}) {
  const [draft, setDraft] = useState<PersonDraft>(() => retry?.draft ?? toDraft(person));
  const [error, setError] = useState<string | null>(retry?.error ?? null);
  const client = useQueryClient();
  const update = useOpMutation("person.update");
  const { zone: businessZone } = useBusinessPlace();
  const formRef = useRef<HTMLFormElement>(null);
  const set = <K extends keyof PersonDraft>(key: K, value: PersonDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  async function onSubmit(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    const input = draftToUpdate(person, draft);
    if (isEmptyUpdate(input)) {
      onDone();
      return;
    }
    // Optimistic: the details show the new values and the form closes at once. A failed save
    // rolls the details back and reopens the form with the draft and the error.
    const rollback = await patchRecord(client, ["person."], person.id, plainPatch(input));
    onDone();
    try {
      await update.mutateAsync(input);
      toast.success("Saved");
    } catch (caught) {
      rollback();
      onFailed(draft, errorMessage(caught));
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="grid gap-4"
      aria-label="Edit details"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          // Leave Escape to open popovers/selects first.
          if ((event.target as HTMLElement).closest("[data-state=open]")) return;
          event.preventDefault();
          onDone();
        } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void onSubmit();
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="edit-given">Given name</FieldLabel>
          <Input
            id="edit-given"
            value={draft.givenName}
            onChange={(e) => set("givenName", e.target.value)}
          />
        </Field>
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="edit-family">Family name</FieldLabel>
          <Input
            id="edit-family"
            value={draft.familyName}
            onChange={(e) => set("familyName", e.target.value)}
          />
        </Field>
      </div>
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="edit-display">Shown name</FieldLabel>
        <Input
          id="edit-display"
          value={draft.displayName}
          onChange={(e) => set("displayName", e.target.value)}
        />
      </Field>

      <RowList
        label="Emails"
        rows={draft.emails}
        onChange={(rows) => set("emails", rows)}
        blank={() => ({ email: "", label: "", primary: draft.emails.length === 0 })}
        addLabel="Add email"
        renderRow={(row, patch, i) => (
          <>
            <Input
              type="email"
              aria-label={`Email ${i + 1}`}
              value={row.email}
              onChange={(e) => patch({ email: e.target.value })}
              className="min-w-0 flex-[2_1_10rem]"
            />
            <Input
              aria-label={`Email ${i + 1} label`}
              placeholder="Label"
              value={row.label}
              onChange={(e) => patch({ label: e.target.value })}
              className="min-w-0 flex-[1_1_5rem]"
            />
            <PrimaryToggle
              checked={row.primary}
              label={`Email ${i + 1} is primary`}
              onChange={() =>
                set(
                  "emails",
                  draft.emails.map((r, j) => ({ ...r, primary: j === i })),
                )
              }
            />
          </>
        )}
      />

      <RowList
        label="Phones"
        rows={draft.phones}
        onChange={(rows) => set("phones", rows)}
        blank={() => ({ number: "", label: "", primary: draft.phones.length === 0 })}
        addLabel="Add phone"
        renderRow={(row, patch, i) => (
          <>
            <Input
              type="tel"
              aria-label={`Phone ${i + 1}`}
              value={row.number}
              onChange={(e) => patch({ number: e.target.value })}
              className="min-w-0 flex-[2_1_10rem]"
            />
            <Input
              aria-label={`Phone ${i + 1} label`}
              placeholder="Label"
              value={row.label}
              onChange={(e) => patch({ label: e.target.value })}
              className="min-w-0 flex-[1_1_5rem]"
            />
            <PrimaryToggle
              checked={row.primary}
              label={`Phone ${i + 1} is primary`}
              onChange={() =>
                set(
                  "phones",
                  draft.phones.map((r, j) => ({ ...r, primary: j === i })),
                )
              }
            />
          </>
        )}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="edit-location">Location</FieldLabel>
          <Input
            id="edit-location"
            value={draft.location}
            placeholder="Sydney, Australia"
            onChange={(e) => set("location", e.target.value)}
          />
        </Field>
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="edit-timezone">Time zone</FieldLabel>
          {/* Picked, never typed (ADR 0023, amended 2026-12-01): one typed before is shown with
              a line asking for the zone it is in. Empty: not known. */}
          <TimeZonePicker
            id="edit-timezone"
            value={draft.timezone || null}
            onValueChange={(zone) => set("timezone", zone ?? "")}
            businessZone={businessZone}
            allowEmpty
            emptyLabel="Not known"
          />
        </Field>
      </div>

      <RowList
        label="Social profiles"
        rows={draft.socialProfiles}
        onChange={(rows) => set("socialProfiles", rows)}
        blank={() => ({ network: "", url: "", handle: "" })}
        addLabel="Add profile"
        renderRow={(row, patch, i) => (
          <>
            <Input
              type="url"
              aria-label={`Profile ${i + 1} URL`}
              placeholder="https://linkedin.com/in/…"
              value={row.url}
              onChange={(e) => patch({ url: e.target.value })}
              className="min-w-0 flex-[2_1_10rem]"
            />
            <Input
              aria-label={`Profile ${i + 1} network`}
              placeholder="Network"
              value={row.network}
              onChange={(e) => patch({ network: e.target.value })}
              className="min-w-0 flex-[1_1_5rem]"
            />
          </>
        )}
      />

      <OwnerField
        id="edit-owner"
        saved={person.ownerId}
        value={draft.ownerId}
        onChange={(ownerId) => set("ownerId", ownerId)}
      />

      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="edit-tags">Tags</FieldLabel>
        <TagInput id="edit-tags" value={draft.tags} onChange={(tags) => set("tags", tags)} />
      </Field>

      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Description</span>
        <MarkdownEditor
          label="Description"
          value={draft.description}
          onChange={(value) => set("description", value)}
          maxLength={50_000}
        />
      </div>

      {error && <FieldError>{error}</FieldError>}
      <div className="sticky bottom-0 flex justify-end gap-2 bg-card py-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
