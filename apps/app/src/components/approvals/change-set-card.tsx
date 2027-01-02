// One change set in the Approvals inbox (stage 2 mockup; COS-13, mockup A): a header with the
// client app, title, owner, counts and age/expiry plus approve/reject buttons, then its pending
// actions with checkboxes, each showing its title (naming its one record), the risk in words only
// where the title cannot say it, the agent's reason and a readable diff. Deciding turns the card
// into its outcome, said once, in place (no toast): its buttons go, its counts say what happened,
// dependent actions rejected with it, failures and skips with reasons; the changes stay a tap away.
import type { CoreOutput } from "@composable-os/core";
import { combinedStep } from "@composable-os/core/client";
import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  XIcon,
} from "lucide-react";
import { type Ref, useEffect, useMemo, useRef, useState } from "react";
import { useBaseCurrency } from "#/components/fields/field-widgets";
import { formatDateTime, formatRelative } from "#/lib/format";
import { errorMessage, useOp } from "#/lib/query";
import { ChangeSetExplanation } from "../ai/summary.tsx";
import { TwoStepButton } from "../assistant/cards/parts.tsx";
import { ChangePreview, RiskPhrase, StatusBadge } from "./change-preview.tsx";
import {
  afterDecision,
  countsLine,
  type DecisionResultItem,
  groupPreview,
  keepNames,
  type ObjectLookup,
  pendingActionTitle,
  readAgainSuggestion,
  readableInputs,
  riskPhrase,
  summariseDecision,
  titleNamesRecord,
  toolOf,
  unnamed,
} from "./describe.ts";
import {
  decide,
  useListFacts,
  useObjectWords,
  useRecordNames,
  useRefreshAfterDecision,
} from "./hooks.ts";
import { OutboundPreview } from "./outbound-preview.tsx";
import { DryRunNotes, ToolCallPreview } from "./tool-call-preview.tsx";
import { useCents } from "./use-cents.ts";
import { VerdictNote } from "./verdict-note.tsx";

type ChangeSet = CoreOutput<"approval.get">;
type ChangeSetSummary = Omit<ChangeSet, "actions">;
type Action = ChangeSet["actions"][number];
type Decision = "approve" | "reject";

interface Outcome {
  decision: Decision;
  headline: string;
  problems: DecisionResultItem[];
  /** What each decided action became, shown at once, before the set is read again. */
  results: DecisionResultItem[];
}

export interface ChangeSetCardProps {
  changeSetId: string;
  /** The set as approval.list returned it: the header shows before the actions load. */
  summary?: ChangeSetSummary;
  /** History: start collapsed with a toggle; actions load when opened. */
  collapsible?: boolean;
  /** Scroll to and outline this set (opened from a record's pending badge). */
  highlighted?: boolean;
  isAdmin: boolean;
}

export function ChangeSetCard({
  changeSetId,
  summary,
  collapsible = false,
  highlighted = false,
  isAdmin,
}: ChangeSetCardProps) {
  const [open, setOpen] = useState(!collapsible || highlighted);
  const detail = useOp(
    "approval.get",
    { changeSetId },
    { staleTime: 0, enabled: open || !summary },
  );
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (highlighted && detail.isSuccess) ref.current?.scrollIntoView({ block: "start" });
  }, [highlighted, detail.isSuccess]);

  const set = detail.data ?? summary;
  if (!set) {
    if (detail.isError) {
      return (
        <Alert variant="destructive">
          <AlertDescription>
            Could not load change set {changeSetId}: {errorMessage(detail.error)}
          </AlertDescription>
        </Alert>
      );
    }
    return <Skeleton className="h-32 rounded-xl" />;
  }
  return (
    <ChangeSetView
      ref={ref}
      set={set}
      actions={detail.data?.actions}
      open={open}
      onToggle={collapsible ? () => setOpen((v) => !v) : null}
      highlighted={highlighted}
      isAdmin={isAdmin}
    />
  );
}

function setHeading(set: ChangeSetSummary): string {
  // Somebody's own change, over a limit of theirs: it is from them, not from a connection.
  if (set.actor === "human") return set.userName ?? "Somebody on the team";
  return set.clientName ?? (set.actor === "mcp" ? "MCP client" : set.actor);
}

/** The counts of a set whose actions are not loaded (History, collapsed). */
function summaryCountsLine(set: ChangeSetSummary): string {
  const c = set.counts;
  const parts = [`${c.total} change${c.total === 1 ? "" : "s"}`];
  if (c.pending) parts.push(`${c.pending} need${c.pending === 1 ? "s" : ""} review`);
  if (c.applied) parts.push(`${c.applied} applied`);
  if (c.rejected) parts.push(`${c.rejected} rejected`);
  if (c.failed) parts.push(`${c.failed} failed`);
  if (c.skipped) parts.push(`${c.skipped} skipped`);
  if (c.expired) parts.push(`${c.expired} expired`);
  return parts.join(" · ");
}

const NO_ACTIONS: Action[] = [];

function ChangeSetView({
  ref,
  set,
  actions = NO_ACTIONS,
  open,
  onToggle,
  highlighted,
  isAdmin,
}: {
  ref: Ref<HTMLElement>;
  set: ChangeSetSummary;
  /** Undefined while loading. */
  actions?: Action[];
  open: boolean;
  /** Collapsible sets get a toggle. */
  onToggle: (() => void) | null;
  highlighted: boolean;
  isAdmin: boolean;
}) {
  const refresh = useRefreshAfterDecision();
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Decision | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The approver's read-again choices for publish requests, by action id (ADR 0702).
  const [readAgain, setReadAgain] = useState<Record<string, boolean>>({});

  // What the decision did shows at once: the set is read again after it.
  const shown = useMemo(
    () => (outcome ? afterDecision(actions, outcome.results) : actions),
    [actions, outcome],
  );
  const pending = shown.filter((a) => a.status === "pending");
  const selected = pending.filter((a) => !deselected.has(a.id));
  const all = selected.length === pending.length;
  // Decided whole: the card is its outcome, the changes a tap away.
  const decided = outcome !== null && pending.length === 0 && actions !== NO_ACTIONS;
  const [showDecided, setShowDecided] = useState(false);
  // Names read before a decision stay: the host no longer names a record it moved to Trash.
  const fresh = useRecordNames(actions);
  const [kept, setKept] = useState<ReadonlyMap<string, string>>(fresh);
  const names = useMemo(() => keepNames(kept, fresh), [kept, fresh]);
  useEffect(() => {
    if ([...fresh].some(([id, name]) => kept.get(id) !== name)) setKept(names);
  }, [fresh, kept, names]);
  const objects = useObjectWords();
  const listFacts = useListFacts(actions);
  const titles = useMemo(
    () => new Map(actions.map((a) => [a.id, pendingActionTitle(a, objects, names)])),
    [actions, objects, names],
  );

  async function run(decision: Decision, confirm?: string) {
    if (!selected.length) return;
    setBusy(decision);
    setError(null);
    const requested = all ? null : selected.map((a) => a.id);
    try {
      const out = await decide(
        decision,
        requested ? { actionIds: requested } : { changeSetId: set.id },
        confirm,
        readAgain,
      );
      const summary = summariseDecision(
        decision,
        out.results,
        requested ?? pending.map((a) => a.id),
      );
      // Said once, in the card: no toast (COS-13).
      setOutcome({
        decision,
        headline: summary.headline,
        problems: summary.problems,
        results: [...out.results],
      });
      setShowDecided(false);
      setDeselected(new Set());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  const n = selected.length;
  const approveLabel = n > 1 ? `Approve ${n}` : "Approve";
  const rejectLabel = all ? (n > 1 ? "Reject all" : "Reject") : `Reject ${n}`;
  const heading = setHeading(set);
  // High risk: the server refuses one press, so the button takes two (ADR 0345).
  const step = combinedStep(selected.map((a) => a.secondStep));

  return (
    <section
      ref={ref}
      className={cn(
        "scroll-mt-20 overflow-hidden rounded-xl border",
        highlighted && "ring-2 ring-ring",
      )}
      aria-label={`Change set from ${heading}${set.title ? `: ${set.title}` : ""}`}
      data-testid="change-set"
      data-change-set={set.id}
      data-status={set.status}
    >
      <header className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-3.5 py-3 sm:flex-nowrap">
        {onToggle && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={open ? "Hide changes" : "Show changes"}
            aria-expanded={open}
            onClick={onToggle}
          >
            <ChevronRightIcon className={cn("transition-transform", open && "rotate-90")} />
          </Button>
        )}
        <div className="grid min-w-0 flex-1 gap-0.5">
          <div className="text-sm">
            <span className="font-semibold">{heading}</span>
            {set.title && <span> · “{set.title}”</span>}
          </div>
          <div className="text-xs text-muted-foreground">
            {set.userName && set.actor !== "human" ? `${set.userName}'s connection · ` : ""}
            <span data-testid="change-set-counts">
              {actions === NO_ACTIONS ? summaryCountsLine(set) : countsLine(shown)}
            </span>{" "}
            ·{" "}
            <time dateTime={set.createdAt} title={formatDateTime(set.createdAt)}>
              {formatRelative(set.createdAt)}
            </time>
            {set.expiresAt &&
              set.status === "awaiting_review" &&
              (actions === NO_ACTIONS || pending.length > 0) && (
                <>
                  {" "}
                  · expires{" "}
                  <time dateTime={set.expiresAt} title={formatDateTime(set.expiresAt)}>
                    {formatRelative(set.expiresAt)}
                  </time>
                </>
              )}
          </div>
        </div>
        {pending.length > 0 && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 max-sm:min-h-11 sm:flex-none"
              disabled={!n || busy !== null}
              onClick={() => void run("reject")}
            >
              <XIcon />
              {busy === "reject" ? "Rejecting…" : rejectLabel}
            </Button>
            {step ? (
              <TwoStepButton
                label={step.label}
                confirmLabel={step.confirmLabel}
                onConfirm={() => void run("approve", step.confirmLabel)}
                disabled={!n || busy !== null}
                testId="approval-two-step"
                className="flex-1 max-sm:min-h-11 sm:h-8 sm:flex-none"
              />
            ) : (
              <Button
                size="sm"
                className="flex-1 max-sm:min-h-11 sm:flex-none"
                disabled={!n || busy !== null}
                onClick={() => void run("approve")}
              >
                <CheckIcon />
                {busy === "approve" ? "Applying…" : approveLabel}
              </Button>
            )}
          </div>
        )}
      </header>
      {error && (
        <Alert
          variant="destructive"
          className="rounded-none border-x-0 border-t-0"
          data-testid="decision-error"
        >
          <AlertTriangleIcon aria-hidden />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {outcome && (
        <div
          className={cn(
            "flex flex-wrap items-start gap-x-3 gap-y-1 px-3.5 py-3 text-sm",
            (!decided || showDecided) && "border-b",
            outcome.problems.length
              ? "bg-amber-50 dark:bg-amber-500/10"
              : "bg-green-50 dark:bg-green-500/10",
          )}
        >
          <div className="grid min-w-0 flex-1 gap-1" role="status" data-testid="decision-result">
            <p className="flex items-center gap-2 font-semibold">
              {!outcome.problems.length && (
                <CircleCheckIcon
                  className="size-4 shrink-0 text-green-700 dark:text-green-400"
                  aria-hidden
                />
              )}
              {outcome.headline}
            </p>
            {outcome.problems.length > 0 && (
              <ul className="grid gap-0.5 text-xs">
                {outcome.problems.map((p) => (
                  <li key={p.actionId}>
                    <span className="font-medium">{titles.get(p.actionId) ?? "A change"}</span>{" "}
                    {p.status}: {p.statusReason?.replace(/^(Failed|Skipped): /, "")}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {decided && (
            <Button
              variant="link"
              size="sm"
              className="h-auto min-h-11 p-0 sm:min-h-0"
              aria-expanded={showDecided}
              onClick={() => setShowDecided((v) => !v)}
            >
              {showDecided ? "Hide changes" : "Show changes"}
            </Button>
          )}
        </div>
      )}
      {open && !decided && set.counts.total > 0 && <ChangeSetExplanation changeSetId={set.id} />}
      {open && actions === NO_ACTIONS && set.counts.total > 0 && (
        <div className="p-3.5">
          <Skeleton className="h-16" />
        </div>
      )}
      {open && (!decided || showDecided) && (
        <ul aria-label="Changes" className="divide-y">
          {shown.map((action) => (
            <ActionItem
              key={action.id}
              action={action}
              title={titles.get(action.id) ?? action.operation}
              listFacts={listFacts}
              titles={titles}
              names={names}
              objects={objects}
              selected={!deselected.has(action.id)}
              onSelect={(checked) =>
                setDeselected((current) => {
                  const next = new Set(current);
                  if (checked) next.delete(action.id);
                  else next.add(action.id);
                  return next;
                })
              }
              isAdmin={isAdmin}
              byPerson={set.actor === "human"}
              readAgain={readAgain[action.id]}
              onReadAgain={(value) =>
                setReadAgain((current) => ({ ...current, [action.id]: value }))
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ActionItem({
  action,
  title,
  listFacts,
  titles,
  names,
  objects,
  selected,
  onSelect,
  isAdmin,
  byPerson,
  readAgain,
  onReadAgain,
}: {
  action: Action;
  title: string;
  listFacts: (object: string) => readonly string[] | undefined;
  titles: Map<string, string>;
  names: Map<string, string>;
  objects: ObjectLookup;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  isAdmin: boolean;
  /** Asked for by a person, whose own reason (if any) is among what it runs with. */
  byPerson: boolean;
  readAgain: boolean | undefined;
  onReadAgain: (value: boolean) => void;
}) {
  const [details, setDetails] = useState(false);
  const suggested = useMemo(() => readAgainSuggestion(action.preview), [action.preview]);
  const currency = useBaseCurrency();
  const groups = useMemo(
    () => groupPreview(action.preview, { names, objects, currency, listFacts }),
    [action.preview, names, objects, currency, listFacts],
  );
  const named = titleNamesRecord(action, names);
  const cents = useCents(action.operation);
  // The details' input, in words: never JSON, an id or an object's key (U14).
  const inputs = useMemo(
    () => readableInputs(action.input, { names, objects, currency, cents }),
    [action.input, names, objects, currency, cents],
  );
  const pending = action.status === "pending";
  const checkboxId = `select-${action.id}`;
  return (
    <li
      className="flex items-start gap-3 px-3.5 py-3"
      data-testid="pending-action"
      data-action={action.id}
      data-status={action.status}
    >
      <div className="flex h-5 w-4 shrink-0 items-center">
        {pending && (
          <Checkbox
            id={checkboxId}
            checked={selected}
            onCheckedChange={(checked) => onSelect(checked === true)}
            aria-label={`Select: ${title}`}
          />
        )}
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <Field
          orientation="horizontal"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
        >
          <FieldLabel htmlFor={pending ? checkboxId : undefined} className="font-semibold">
            {title}
          </FieldLabel>
          <RiskPhrase phrase={riskPhrase(action)} />
          {!pending && <StatusBadge status={action.status} />}
        </Field>
        {byPerson ? null : (
          <p className="text-sm text-muted-foreground">Agent's reason: {action.reason}</p>
        )}
        {action.adjudication && <VerdictNote verdict={action.adjudication} />}
        {action.outbound ? (
          <OutboundPreview outbound={action.outbound} />
        ) : toolOf(action.operation) ? (
          <ToolCallPreview
            input={action.input}
            pending={pending}
            ranAtQueue={action.toolRanAtQueue}
            names={names}
            objects={objects}
            currency={currency}
          />
        ) : (
          <>
            <ChangePreview groups={groups} names={names} objects={objects} named={named} />
            {(!action.preview.length || action.notes.length > 0) && (
              <ToolCallPreview
                input={action.input}
                pending={pending}
                ranAtQueue={false}
                names={names}
                objects={objects}
                currency={currency}
                cents={cents}
                tool={false}
              />
            )}
          </>
        )}
        {pending && suggested !== null && (
          <ReadAgainChoice
            suggested={suggested}
            value={readAgain ?? suggested}
            onChange={onReadAgain}
          />
        )}
        {pending && <DryRunNotes notes={action.notes} />}
        {!pending && action.statusReason && (
          <p
            className={cn(
              "text-xs",
              action.status === "failed" ? "text-destructive" : "text-muted-foreground",
            )}
            data-testid="status-reason"
          >
            {action.statusReason}
          </p>
        )}
        {pending && action.dependsOn.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Depends on{" "}
            {action.dependsOn.map((id) => titles.get(id) ?? "an earlier change").join(", ")}:
            approve it first or together; rejecting it rejects this too.
          </p>
        )}
        {details && (
          <dl className="grid gap-x-3 gap-y-1 rounded-md border p-2.5 text-xs sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted-foreground">Queued</dt>
            <dd>{formatDateTime(action.createdAt)}</dd>
            {pending && (
              <>
                <dt className="text-muted-foreground">Expires</dt>
                <dd>{formatDateTime(action.expiresAt)}</dd>
              </>
            )}
            {action.bindings && Object.keys(action.bindings).length > 0 && (
              <>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="grid gap-0.5" data-testid="action-created">
                  {Object.entries(action.bindings).map(([provisional, real]) => (
                    <span key={provisional}>
                      {names.get(real) ??
                        names.get(provisional) ??
                        unnamed(
                          action.preview.find((p) => p.id === provisional)?.object ?? "",
                          real,
                          objects,
                        )}
                    </span>
                  ))}
                </dd>
              </>
            )}
            {inputs.length > 0 && (
              <>
                <dt className="text-muted-foreground">Input</dt>
                <dd className="min-w-0" data-testid="action-input">
                  <dl className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[8rem_1fr]">
                    {inputs.map(({ name, value }, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the inputs are fixed for the action.
                      <div key={`${i}-${name}`} className="contents">
                        <dt className="text-muted-foreground">{name}</dt>
                        <dd className="min-w-0 break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </dd>
              </>
            )}
            {isAdmin && (action.requestAuditId || action.appliedAuditId) && (
              <>
                <dt className="text-muted-foreground">Audit log</dt>
                <dd>
                  <Link
                    to="/settings/audit"
                    search={{ pendingActionId: action.id }}
                    className="underline underline-offset-2"
                  >
                    {action.appliedAuditId ? "Request and applied result" : "Request"}
                  </Link>
                </dd>
              </>
            )}
          </dl>
        )}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="shrink-0 max-sm:min-h-11"
        aria-expanded={details}
        onClick={() => setDetails((v) => !v)}
      >
        {details ? "Hide" : "View"}
      </Button>
    </li>
  );
}

/**
 * A publish of something staff confirm they have read (ADR 0702): the approver chooses whether
 * it asks everyone again or is a small fix. The request's suggestion is chosen to start with.
 */
function ReadAgainChoice({
  suggested,
  value,
  onChange,
}: {
  suggested: boolean;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const options = [
    { value: true, label: "Ask everyone to confirm again" },
    { value: false, label: "Small fix: keep their confirmations" },
  ];
  return (
    <fieldset className="grid gap-1.5 text-sm" data-testid="read-again-choice">
      <legend className="text-muted-foreground">
        Asked for: {suggested ? "everyone confirms again" : "a small fix"}. You choose:
      </legend>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={2}
        className="flex-wrap"
        value={String(value)}
        // Pressing the one already chosen leaves it chosen.
        onValueChange={(v) => v && onChange(v === "true")}
      >
        {options.map((o) => (
          <ToggleGroupItem key={String(o.value)} value={String(o.value)}>
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </fieldset>
  );
}
