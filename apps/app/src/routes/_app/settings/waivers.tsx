// Settings → Waivers and photos (stage 178, ADRs 2380 to 2383): how long a signature lasts, who
// signs and who witnesses it, extra words by location, whether people are asked about photos and
// for somebody to call, and which kind of note an accident is. The words themselves are written in
// Settings, Agreements. It had no drawing; it is laid out as Ages and families is
// (.kim/mockups/gym/parents/gym.html). A choice is saved as it is made; the host says who may.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { renderTerms } from "@composable-os/sdk/messages";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { FieldLabel, FieldLegend, FieldSet } from "@composable-os/ui/components/field";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { useGlossary } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/waivers")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      read("agreement.rules", {}),
      read("care.settings", {}),
      read("note.kinds.list", {}),
      read("location.list", {}),
    ]),
  component: WaiversPage,
});

type Doc = CoreOutput<"agreement.rules">["items"][number];
type SaveRules = (change: Omit<CoreInput<"agreement.rules.save">, "documentId">) => void;

const EVER = "ever";
const NONE = "none";
const LASTS = [3, 6, 12, 24, 36];
const ASKS = [
  { value: "members", label: "{Term:customers}" },
  { value: "visitors", label: "Casual visitors" },
  { value: "guests", label: "Guests" },
  { value: "watchers", label: "People who only watch" },
] as const;
const EMERGENCY = { off: "aren't asked", asked: "are asked", needed: "must say" } as const;
const months = (n: number | null) =>
  n === null ? "for ever" : n === 1 ? "1 month" : `${n} months`;
const row =
  "flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function WaiversPage() {
  const { isAdmin } = Route.useRouteContext();
  const rules = useOp("agreement.rules", {});
  const care = useOp("care.settings", {});
  const kinds = useOp("note.kinds.list", {});
  const locations = useOp("location.list", {});
  const saveRules = useOpMutation("agreement.rules.save", { invalidates: ["agreement."] });
  const saveCare = useOpMutation("care.updateSettings", { invalidates: ["care.", "agreement."] });
  const say = async (saving: Promise<unknown>) => {
    try {
      await saving;
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const back = { to: "/settings" as const, label: "Settings" };
  if (!rules.data || !care.data) {
    const failed = rules.isError ? rules : care.isError ? care : null;
    return (
      <PageLayout title="Waivers and photos" back={back}>
        {failed ? (
          <ErrorState
            title="These settings could not be loaded"
            error={failed.error}
            onRetry={() => void failed.refetch()}
          />
        ) : (
          <Skeleton className="h-24" />
        )}
      </PageLayout>
    );
  }
  // A health form is asked again by its own rule, in Agreements.
  const docs = rules.data.items.filter((d) => d.kind !== "health");
  const { photos, emergency, accidentKind, places } = care.data;
  const locked = !isAdmin || saveCare.isPending;
  const change = (input: CoreInput<"care.updateSettings">) => void say(saveCare.mutateAsync(input));
  const open = (locations.data?.items ?? []).filter((l) => l.state === "open");
  return (
    <PageLayout title="Waivers and photos" back={back}>
      <div className="grid gap-6">
        {docs.map((doc) => (
          <DocumentRules
            key={doc.documentId}
            doc={doc}
            docs={docs}
            locations={places ? open : []}
            locked={saveRules.isPending}
            save={(input) =>
              void say(saveRules.mutateAsync({ documentId: doc.documentId, ...input }))
            }
          />
        ))}
        {docs.length ? null : (
          <p className="text-sm text-muted-foreground">
            You have no waiver yet. Write one in Agreements, then say here how long it lasts and who
            signs it.
          </p>
        )}
        <Link to="/settings/agreements" className={row}>
          Write or change the words
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
        </Link>
        <RecordSection
          label="Photos"
          content={
            <SettingSentence
              control="switch"
              before="Ask people whether you may use photos of them"
              hasAfter={false}
              hasSays
              says="Two questions, apart from the waiver: photos in the app, and photos in ads and social media. They change their answers any time in Account."
              checked={photos}
              switchProps={{
                checked: photos,
                disabled: locked,
                onCheckedChange: (on) => change({ photos: on }),
              }}
            />
          }
        />
        <RecordSection
          label="In an emergency"
          content={
            <>
              <SettingSentence
                before="People"
                after="who to call."
                value={EMERGENCY[emergency]}
                selectTriggerProps={{
                  value: emergency,
                  disabled: locked,
                  "aria-label": "Whether people say who to call",
                  onValueChange: (value) => change({ emergency: value as typeof emergency }),
                }}
                selectTriggerChildren={(["needed", "asked", "off"] as const).map((what) => (
                  <SelectItem key={what} value={what}>
                    {EMERGENCY[what]}
                  </SelectItem>
                ))}
                hasSays={emergency === "needed"}
                says="Nobody can join or book for themselves until they have. Your staff still can for them."
              />
              {kinds.data ? (
                <SettingSentence
                  before="An accident is written down as"
                  hasAfter={false}
                  value={
                    kinds.data.items.find((k) => k.id === accidentKind)?.name ?? "any kind of note"
                  }
                  selectTriggerProps={{
                    value: accidentKind ?? NONE,
                    disabled: locked,
                    onValueChange: (value) =>
                      change({ accidentKind: value === NONE ? null : value }),
                  }}
                  selectTriggerChildren={
                    <>
                      <SelectItem value={NONE}>any kind of note</SelectItem>
                      {kinds.data.items.map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.name}
                        </SelectItem>
                      ))}
                    </>
                  }
                />
              ) : null}
            </>
          }
        />
        <RecordSection
          label="Extra words"
          content={
            <SettingSentence
              control="switch"
              before="Some locations have extra words to sign"
              hasAfter={false}
              hasSays
              says="Ask a lawyer before you turn this on. What a waiver can say is different in each state."
              checked={places}
              switchProps={{
                checked: places,
                disabled: locked,
                onCheckedChange: (on) => change({ places: on }),
              }}
            />
          }
        />
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">
            Only admins can change photos, emergencies and extra words.
          </p>
        )}
      </div>
    </PageLayout>
  );
}

/** One document's rules: a part of another follows that one's and adds only where it is asked. */
function DocumentRules({
  doc,
  docs,
  locations,
  locked,
  save,
}: {
  doc: Doc;
  docs: Doc[];
  locations: { id: string; name: string }[];
  locked: boolean;
  save: SaveRules;
}) {
  const glossary = useGlossary();
  const base = docs.find((d) => d.documentId === doc.partOf);
  // What it can be signed with: a document of its own, and never one others are signed with.
  const bases = docs.filter((d) => d.documentId !== doc.documentId && !d.partOf);
  const hasParts = docs.some((d) => d.partOf === doc.documentId);
  const lasts = [...new Set([...LASTS, ...(doc.lastsMonths ? [doc.lastsMonths] : [])])].sort(
    (a, b) => a - b,
  );
  return (
    <RecordSection
      label={doc.title}
      content={
        <>
          {doc.partOf ? null : (
            <>
              <SettingSentence
                before="A signature lasts"
                hasAfter={false}
                hasSays
                says="A change holds for signatures from now on. People are emailed two weeks before theirs runs out."
                value={months(doc.lastsMonths)}
                selectTriggerProps={{
                  value: doc.lastsMonths === null ? EVER : String(doc.lastsMonths),
                  disabled: locked,
                  "aria-label": `How long a signature on ${doc.title} lasts`,
                  onValueChange: (value) =>
                    save({ lastsMonths: value === EVER ? null : Number(value) }),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value={EVER}>for ever</SelectItem>
                    {lasts.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {months(n)}
                      </SelectItem>
                    ))}
                  </>
                }
              />
              <Choices
                legend="Who signs"
                says="A parent signs for a child."
                choices={ASKS.map((a) => ({ ...a, label: renderTerms(a.label, glossary) }))}
                chosen={doc.asks}
                locked={locked}
                least={1}
                onChange={(asks) => save({ asks })}
              />
              <SettingSentence
                control="switch"
                before="Staff sign as the witness"
                hasAfter={false}
                hasSays
                says="Whoever signs from now on gets in once one of your staff has signed too, on the person's page."
                checked={doc.witness}
                switchProps={{
                  checked: doc.witness,
                  disabled: locked,
                  "aria-label": `Staff sign ${doc.title} as the witness`,
                  onCheckedChange: (witness) => save({ witness }),
                }}
              />
            </>
          )}
          {locations.length ? (
            <>
              {hasParts || !(bases.length || base) ? null : (
                <SettingSentence
                  before="It is signed"
                  hasAfter={false}
                  value={base ? `with ${base.title}` : "on its own"}
                  selectTriggerProps={{
                    value: doc.partOf ?? NONE,
                    disabled: locked,
                    "aria-label": `What ${doc.title} is signed with`,
                    onValueChange: (value) => save({ partOf: value === NONE ? null : value }),
                  }}
                  selectTriggerChildren={
                    <>
                      <SelectItem value={NONE}>on its own</SelectItem>
                      {bases.map((d) => (
                        <SelectItem key={d.documentId} value={d.documentId}>
                          {`with ${d.title}`}
                        </SelectItem>
                      ))}
                    </>
                  }
                />
              )}
              <Choices
                legend="Where it is asked"
                says="None ticked is every location."
                choices={locations.map((l) => ({ value: l.id, label: l.name }))}
                chosen={doc.places}
                locked={locked}
                least={0}
                onChange={(places) => save({ places })}
              />
            </>
          ) : null}
        </>
      }
    />
  );
}

/** A few choices ticked at once, saved as each is ticked. */
function Choices<V extends string>({
  legend,
  says,
  choices,
  chosen,
  locked,
  least,
  onChange,
}: {
  legend: string;
  says: string;
  choices: readonly { value: V; label: string }[];
  chosen: readonly V[];
  locked: boolean;
  /** How many stay ticked: the last of them can't be taken off. */
  least: number;
  onChange: (next: V[]) => void;
}) {
  return (
    <FieldSet className="gap-1 self-stretch py-1">
      <FieldLegend variant="label" className="mb-0 font-normal">
        {legend}
      </FieldLegend>
      <div className="flex flex-wrap gap-x-5">
        {choices.map((c) => {
          const on = chosen.includes(c.value);
          return (
            <FieldLabel
              key={c.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 font-normal has-data-[state=checked]:bg-transparent md:min-h-9 dark:has-data-[state=checked]:bg-transparent"
            >
              <Checkbox
                checked={on}
                disabled={locked || (on && chosen.length <= least)}
                onCheckedChange={(next) =>
                  onChange(
                    choices
                      .map((one) => one.value)
                      .filter((v) => (v === c.value ? next === true : chosen.includes(v))),
                  )
                }
              />
              {c.label}
            </FieldLabel>
          );
        })}
      </div>
      <p className="text-[13px] leading-4.5 text-muted-foreground">{says}</p>
    </FieldSet>
  );
}
