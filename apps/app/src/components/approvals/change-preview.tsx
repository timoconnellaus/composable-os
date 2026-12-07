// The pieces of a pending action a reviewer reads: the risk in words where the title cannot say it,
// status badges, record links, and the human-readable diff in the app's own type: label and value,
// old struck and new in green (COS-13); bulk groups with a "show list" expander.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
  type DiffLine,
  isProvisional,
  nounOf,
  type ObjectLookup,
  objectOfPrefix,
  type PreviewGroup,
  unnamed,
} from "./describe.ts";

/**
 * The risk of a change in a reviewer's words (`riskPhrase`): "Sends an email", "Changes how the
 * app is set up". Nothing where the title already says what will happen; never a risk key (U14).
 */
export function RiskPhrase({ phrase }: { phrase: string | null | undefined }) {
  if (!phrase) return null;
  return (
    <Badge
      variant="secondary"
      className="rounded-sm px-1.5 font-normal bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"
      data-testid="risk-phrase"
    >
      {phrase}
    </Badge>
  );
}

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
  applied: "bg-green-100 text-green-900 dark:bg-green-500/15 dark:text-green-300",
  failed: "bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-300",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  applied: "Applied",
  failed: "Failed",
  skipped: "Skipped",
  rejected: "Rejected",
  expired: "Expired",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn("rounded-sm px-1.5", STATUS_STYLE[status])}
      data-testid="status-badge"
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

/**
 * A record's name, as its page names it, linking to its page; never its id (U14). One with no
 * name to show reads as its kind. Provisional records are not links yet.
 */
export function RecordLink({
  object,
  id,
  names,
  objects,
}: {
  object: string;
  id: string;
  names: ReadonlyMap<string, string>;
  objects?: ObjectLookup | undefined;
}) {
  const kind = object || objectOfPrefix(id.split("_")[0] ?? "");
  const name = names.get(id);
  const label = name ?? unnamed(kind, id, objects);
  if (isProvisional(id)) {
    return <span className="font-medium">{name ? `${name} (new)` : label}</span>;
  }
  const className = "font-medium underline-offset-2 hover:underline";
  if (kind === "person") {
    return (
      <Link to="/people/$id" params={{ id }} className={className}>
        {label}
      </Link>
    );
  }
  if (kind === "organisation") {
    return (
      <Link to="/organisations/$id" params={{ id }} className={className}>
        {label}
      </Link>
    );
  }
  return <span className="font-medium">{label}</span>;
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One line of a preview: its label, then the value as the record's page draws it. */
function Line({ line }: { line: DiffLine }) {
  const old = "text-red-700 decoration-red-700/50 dark:text-red-400";
  const now = "font-medium text-green-700 no-underline dark:text-green-400";
  let value: ReactNode;
  if (line.kind === "add") value = <ins className={now}>{line.text}</ins>;
  else if (line.kind === "remove") value = <del className={old}>{line.text}</del>;
  else if (line.kind === "change") {
    value = (
      <>
        {line.before !== undefined && (
          <>
            <del className={old}>{line.before}</del>
            <span className="text-muted-foreground">{" → "}</span>
          </>
        )}
        <ins className={now}>{line.text}</ins>
      </>
    );
  } else
    value = (
      <span className={line.kind === "note" ? "text-muted-foreground" : ""}>{line.text}</span>
    );
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{line.label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

/** The diff of one pending action, grouped by records that change the same way. */
export function ChangePreview({
  groups,
  names,
  objects,
  named = false,
}: {
  groups: PreviewGroup[];
  names: ReadonlyMap<string, string>;
  /** Objects' words (`useObjectWords`), for objects the browser's registry does not hold. */
  objects?: ObjectLookup | undefined;
  /** The title names the one record changed (`titleNamesRecord`): the preview does not repeat it. */
  named?: boolean;
}) {
  // A group with no lines, of one record the screen has no name for, would only repeat the
  // title's kind ("Delete person" over "Person"); one whose record the title names adds nothing.
  const shown = groups.filter(
    (g) => g.lines.length || g.ids.length > 1 || g.about || (!named && names.has(g.ids[0] ?? "")),
  );
  if (!shown.length) return null;
  return (
    <div className="grid gap-2" data-testid="change-preview">
      {shown.map((group) => (
        <PreviewGroupView
          key={`${group.object}:${group.action}:${group.ids[0]}`}
          group={group}
          names={names}
          objects={objects}
          labelled={shown.length > 1 || (group.ids.length === 1 && !named)}
        />
      ))}
    </div>
  );
}

function PreviewGroupView({
  group,
  names,
  objects,
  labelled,
}: {
  group: PreviewGroup;
  names: ReadonlyMap<string, string>;
  objects: ObjectLookup | undefined;
  labelled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const many = group.ids.length > 1;
  const first = group.ids[0] ?? "";
  return (
    <div className="grid gap-1 rounded-md bg-muted/60 px-2.5 py-2 text-sm">
      {group.about ? (
        // A stock movement reads as the stock of the record it changes.
        <div className="text-xs text-muted-foreground">
          Stock of{" "}
          <RecordLink
            object={group.about.object}
            id={group.about.id}
            names={names}
            objects={objects}
          />
        </div>
      ) : (
        labelled && (
          <div className="text-xs text-muted-foreground">
            {many ? (
              `${group.ids.length} ${nounOf(group.object, group.ids.length, objects)}`
            ) : names.has(first) ? (
              <>
                {upperFirst(nounOf(group.object, 1, objects))}{" "}
                <RecordLink object={group.object} id={first} names={names} objects={objects} />
              </>
            ) : (
              // No name to show: its kind, said once ("Person", never "Person Person").
              unnamed(group.object, first, objects)
            )}
          </div>
        )
      )}
      {group.lines.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-0.5">
          {group.lines.map((line) => (
            <Line key={`${line.kind}:${line.label}:${line.text}`} line={line} />
          ))}
        </dl>
      )}
      {many && (
        <div className="text-xs text-muted-foreground">
          on {group.ids.length} {nounOf(group.object, group.ids.length, objects)} ·{" "}
          <Button
            variant="link"
            size="inline"
            type="button"
            className="underline underline-offset-2 hover:text-foreground"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "hide list" : "show list"}
          </Button>
          {open && (
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1" data-testid="record-list">
              {group.ids.map((id) => (
                <li key={id}>
                  <RecordLink object={group.object} id={id} names={names} objects={objects} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
