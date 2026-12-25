// The small parts the certificate screens share: how one stands, a list with its heading and
// count, what was just done, and the back link of a page opened from a list.
import {
  type CertificateStanding,
  type StandIn,
  shiftTime,
  standingWords,
  stops,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { type ReactNode, useId } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { PageBack, PageBackMark } from "../ui-page-layout/page-layout.tsx";

/** How one stands: orange when it needs somebody, quiet when it is fine. The words say which. */
export function StandingBadge({
  one,
  named = false,
}: {
  one: CertificateStanding;
  /** Whether the certificate's name goes first, in a list of people. */
  named?: boolean;
}) {
  const attention = stops(one) || one.state === "soon";
  return (
    <Badge variant={attention ? "warning" : "secondary"} className="h-auto whitespace-normal">
      {named ? `${one.name}: ${standingWords(one)}` : standingWords(one)}
    </Badge>
  );
}

/** A heading with its count, and the rows under it. */
export function Rows({
  label,
  count,
  note,
  children,
}: {
  label: string;
  count?: number;
  note?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="text-sm font-medium">
          {label}
        </h2>
        {count === undefined ? null : <Badge variant="secondary">{count}</Badge>}
        {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
      </div>
      <ul aria-labelledby={id} className="overflow-hidden rounded-lg border bg-card">
        {children}
      </ul>
    </section>
  );
}

/** Work ahead whose person lacks a certificate it needs, to find a stand-in for. */
export function StandIns({
  work,
  zone,
  label,
  named,
  onFind,
}: {
  work: readonly StandIn[];
  zone: string;
  label: string;
  /** Whether each says whose it is (not on one's own page). */
  named: boolean;
  /** Opens the people who could take one, where whoever reads this may put them on it. */
  onFind?: (one: StandIn) => void;
}) {
  if (!work.length) return null;
  return (
    <Rows label={label} count={work.length} note={t("rostering.certificates.standInsNote")}>
      {work.map((one) => (
        <li
          key={`${one.object}:${one.id}`}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-3 first:border-t-0"
        >
          <span className="grid min-w-0 flex-1 basis-56 gap-0.5">
            <span className="text-sm font-medium break-words">{one.title}</span>
            <span className="text-sm text-muted-foreground">
              {shiftTime(one, zone, { withDate: true })}
            </span>
          </span>
          <Badge variant="warning" className="h-auto whitespace-normal">
            {named
              ? t("rostering.certificates.standInLine", { name: one.name, why: one.why.join(", ") })
              : one.why.join(", ")}
          </Badge>
          {onFind ? (
            <Button size="sm" variant="outline" className="phone:h-11" onClick={() => onFind(one)}>
              {t("rostering.certificates.findStandIn")}
            </Button>
          ) : null}
        </li>
      ))}
    </Rows>
  );
}

/** What was just done, read out as it appears. */
export function Said({ words }: { words: string | null }) {
  return (
    <div role="status">
      {words ? <p className="rounded-lg border bg-card px-4 py-3 text-sm">{words}</p> : null}
    </div>
  );
}

/** Back to the list this page was opened from. */
export function BackTo({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <PageBack asChild>
      <Button
        variant="link"
        className="h-auto justify-start p-0 font-normal has-[>svg]:px-0 phone:min-h-11"
        onClick={onClick}
      >
        <PageBackMark />
        {label}
      </Button>
    </PageBack>
  );
}
