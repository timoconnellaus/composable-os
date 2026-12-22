// Organisation details card with inline edit (`e`, or the Edit button): name, domains (one
// primary), website, industry, addresses, parent organisation, owner, tags and the Markdown
// description. Saves the changed fields with organisation.update.
import type { Organisation } from "@composable-os/core";
import {
  COUNTRY_CODES,
  postcodeProblem,
  postcodeRuleOf,
  regionNamesOf,
} from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
} from "@composable-os/ui/components/place-inputs";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useBusinessPlace } from "#/lib/business-place";
import { useHotkey } from "#/lib/hotkeys";
import { patchRecord, plainPatch } from "#/lib/optimistic";
import { errorMessage, useOpMutation } from "#/lib/query";
import { useUserLabel } from "#/lib/users-adapter";
import { RowList, TagInput } from "../fields.tsx";
import { Markdown, MarkdownEditor } from "../markdown.tsx";
import { Empty, Item, OwnerField, PrimaryToggle } from "../record/details-parts.tsx";
import { RecordPicker } from "../record-picker.tsx";
import {
  BLANK_ADDRESS,
  draftToUpdate,
  formatAddress,
  isEmptyUpdate,
  type OrganisationDraft,
  toDraft,
} from "./organisation-draft.ts";

export interface OrganisationDetailsCardProps {
  organisation: Organisation;
  /** Read-only (e.g. the organisation is in Trash). */
  readOnly?: boolean;
}

export function OrganisationDetailsCard({ organisation, readOnly }: OrganisationDetailsCardProps) {
  const [editing, setEditing] = useState(false);
  // A save that failed after the form closed optimistically reopens it with the draft and error.
  const [failed, setFailed] = useState<{ draft: OrganisationDraft; error: string } | null>(null);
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
            organisation={organisation}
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
          <DetailsView organisation={organisation} />
        )}
      </CardContent>
    </Card>
  );
}

/** An external link for a website value, adding https:// when it has no scheme. */
export function websiteHref(website: string): string {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(website) ? website : `https://${website}`;
}

function DetailsView({ organisation: org }: { organisation: Organisation }) {
  const userLabel = useUserLabel();
  return (
    <dl className="grid gap-3">
      <Item label="Domains">
        {org.domains.length ? (
          <ul className="grid gap-0.5">
            {org.domains.map((d) => (
              <li key={d.domain} className="flex flex-wrap items-center gap-1.5">
                <a
                  href={`https://${d.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate hover:underline"
                >
                  {d.domain}
                </a>
                {d.primary && org.domains.length > 1 && <Badge variant="secondary">Primary</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Website">
        {org.website ? (
          <a
            href={websiteHref(org.website)}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {org.website}
          </a>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Industry">{org.industry ?? <Empty />}</Item>
      <Item label="Addresses">
        {org.addresses.length ? (
          <ul className="grid gap-1">
            {org.addresses.map((a, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: addresses have no id.
              <li key={i}>
                {a.label && <span className="text-xs text-muted-foreground">{a.label} · </span>}
                {formatAddress(a)}
                {a.primary && org.addresses.length > 1 && (
                  <Badge variant="secondary" className="ml-1">
                    Primary
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Parent organisation">
        {org.parentId ? (
          <Link
            to="/organisations/$id"
            params={{ id: org.parentId }}
            className="hover:underline"
            data-testid="parent-link"
          >
            {org.parentName ?? org.parentId}
          </Link>
        ) : (
          <Empty />
        )}
      </Item>
      <Item label="Owner">{userLabel(org.ownerId) || <Empty />}</Item>
      <Item label="Tags">
        {org.tags.length ? (
          <span className="flex flex-wrap gap-1">
            {org.tags.map((tag) => (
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
        {org.description ? <Markdown>{org.description}</Markdown> : <Empty />}
      </Item>
    </dl>
  );
}

function DetailsForm({
  organisation: org,
  retry,
  onDone,
  onFailed,
}: {
  organisation: Organisation;
  retry: { draft: OrganisationDraft; error: string } | null;
  onDone: () => void;
  onFailed: (draft: OrganisationDraft, error: string) => void;
}) {
  const [draft, setDraft] = useState<OrganisationDraft>(() => retry?.draft ?? toDraft(org));
  const [error, setError] = useState<string | null>(retry?.error ?? null);
  const client = useQueryClient();
  const update = useOpMutation("organisation.update");
  const { likelyCountry } = useBusinessPlace();
  const formRef = useRef<HTMLFormElement>(null);
  const set = <K extends keyof OrganisationDraft>(key: K, value: OrganisationDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  async function onSubmit(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    const input = draftToUpdate(org, draft);
    if (isEmptyUpdate(input)) {
      onDone();
      return;
    }
    // Optimistic: the details show the new values and the form closes at once. A failed save
    // rolls the details back and reopens the form with the draft and the error.
    const rollback = await patchRecord(client, ["organisation."], org.id, plainPatch(input));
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
    <Form
      ref={formRef}
      onSubmit={onSubmit}
      className="grid gap-4"
      aria-label="Edit details"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          if ((event.target as HTMLElement).closest("[data-state=open]")) return;
          event.preventDefault();
          onDone();
        } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void onSubmit();
        }
      }}
    >
      <Field need="required" missing="Add a name" className="grid gap-1.5">
        <FieldLabel htmlFor="edit-org-name">Name</FieldLabel>
        <Input
          id="edit-org-name"
          value={draft.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>

      <RowList
        label="Domains"
        rows={draft.domains}
        onChange={(rows) => set("domains", rows)}
        blank={() => ({ domain: "", primary: draft.domains.length === 0 })}
        addLabel="Add domain"
        renderRow={(row, patch, i) => (
          <>
            <Input
              aria-label={`Domain ${i + 1}`}
              placeholder="acme.com"
              value={row.domain}
              onChange={(e) => patch({ domain: e.target.value })}
              className="min-w-0 flex-[2_1_10rem]"
            />
            <PrimaryToggle
              checked={row.primary}
              label={`Domain ${i + 1} is primary`}
              onChange={() =>
                set(
                  "domains",
                  draft.domains.map((r, j) => ({ ...r, primary: j === i })),
                )
              }
            />
          </>
        )}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Field need="optional" className="grid gap-1.5">
          <FieldLabel htmlFor="edit-org-website">Website</FieldLabel>
          <Input
            id="edit-org-website"
            value={draft.website}
            placeholder="https://acme.com"
            onChange={(e) => set("website", e.target.value)}
          />
        </Field>
        <Field need="optional" className="grid gap-1.5">
          <FieldLabel htmlFor="edit-org-industry">Industry</FieldLabel>
          <Input
            id="edit-org-industry"
            value={draft.industry}
            onChange={(e) => set("industry", e.target.value)}
          />
        </Field>
      </div>

      <RowList
        label="Addresses"
        rows={draft.addresses}
        onChange={(rows) => set("addresses", rows)}
        // A new address starts in the business's country (U22); a person changes it, not types it.
        blank={() => ({
          ...BLANK_ADDRESS,
          country: likelyCountry ?? "",
          primary: draft.addresses.length === 0,
        })}
        addLabel="Add address"
        renderRow={(row, patch, i) => (
          <div className="grid w-full gap-2 rounded-md border p-2 sm:grid-cols-2">
            <Input
              aria-label={`Address ${i + 1} label`}
              placeholder="Label (HQ, billing)"
              value={row.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
            <Input
              aria-label={`Address ${i + 1} line 1`}
              placeholder="Street"
              value={row.line1}
              onChange={(e) => patch({ line1: e.target.value })}
            />
            <Input
              aria-label={`Address ${i + 1} line 2`}
              placeholder="Suite, floor"
              value={row.line2}
              onChange={(e) => patch({ line2: e.target.value })}
            />
            <Input
              aria-label={`Address ${i + 1} city`}
              placeholder="City"
              value={row.city}
              onChange={(e) => patch({ city: e.target.value })}
            />
            {/* Picked, never typed (ADR 0023, amended 2026-12-01): the country by its name, the
                state from its list where the host has one, the postcode checked as the host
                checks it. */}
            <RegionInput
              label={`Address ${i + 1} region`}
              country={row.country || null}
              regions={regionNamesOf(row.country)}
              value={row.region || null}
              onValueChange={(region) => patch({ region: region ?? "" })}
            />
            <PostcodeInput
              label={`Address ${i + 1} postcode`}
              value={row.postalCode || null}
              onValueChange={(postcode) => patch({ postalCode: postcode ?? "" })}
              digits={postcodeRuleOf(row.country)?.digits ?? false}
              example={postcodeRuleOf(row.country)?.example ?? "Postcode"}
              problem={row.postalCode ? postcodeProblem(row.country, row.postalCode) : null}
            />
            <CountryPicker
              label={`Address ${i + 1} country`}
              countries={COUNTRY_CODES}
              value={row.country || null}
              onValueChange={(country) => patch({ country: country ?? "" })}
              businessCountry={likelyCountry}
              allowEmpty
            />
            <PrimaryToggle
              checked={row.primary}
              label={`Address ${i + 1} is primary`}
              onChange={() =>
                set(
                  "addresses",
                  draft.addresses.map((r, j) => ({ ...r, primary: j === i })),
                )
              }
            />
          </div>
        )}
      />

      <Field need="optional" className="grid gap-1.5">
        <FieldLabel htmlFor="edit-org-parent">Parent organisation</FieldLabel>
        <RecordPicker
          id="edit-org-parent"
          object="organisation"
          label="Parent organisation"
          placeholder="No parent"
          value={draft.parent}
          exclude={[org.id]}
          onChange={(parent) => set("parent", parent)}
        />
      </Field>

      <OwnerField
        id="edit-org-owner"
        saved={org.ownerId}
        value={draft.ownerId}
        onChange={(ownerId) => set("ownerId", ownerId)}
      />

      <Field need="optional" className="grid gap-1.5">
        <FieldLabel htmlFor="edit-org-tags">Tags</FieldLabel>
        <TagInput id="edit-org-tags" value={draft.tags} onChange={(tags) => set("tags", tags)} />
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
    </Form>
  );
}
