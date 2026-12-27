// The member's bookings on the gym's site (stage 96 step 8; the mock-ups the owner agreed are
// .kim/mockups/gym/members-website, "my-bookings" to "cancel-a-booking-in-time"): each day's rows
// with what can be done about them, and the question a press asks first. A class the gym cancelled
// stays, with what the gym wrote for its members, and one joined online has its link once it is
// open (stage 154: .kim/mockups/gym/classes). It holds no state: my-bookings.tsx gives it its data.
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";

export interface MyBookingsViewRow {
  id: string;
  title: string;
  lengthAndCoach: string;
  status: string;
  /** Theirs still: the status in the brand's colour. */
  strong: boolean;
  /** What needs saying first: "Cancelled. Mia is away today." */
  attention?: string | undefined;
  /** "Cancel booking", "Leave the waitlist"; none when there is nothing to do. */
  action?: { label: string; press?: ComponentProps<typeof RowAction>["buttonPress"] } | undefined;
  /** A second press before it: "Change booking". */
  more?: MyBookingsViewRow["action"];
  /** The class's link, once it is open. */
  link?: string | undefined;
}

export interface MyBookingsViewGroup {
  id: string;
  day: string;
  rows: MyBookingsViewRow[];
}

/** What is asked before a booking is given up. */
export interface MyBookingsViewQuestion {
  title: string;
  line: string;
  keep: string;
  yes: string;
  /** What `yes` gives up is in red; saying yes to a place is not. */
  gives?: boolean;
  busy?: boolean;
  onKeep?: () => void;
  /** Closing the question with no answer; `onKeep` when there is none. */
  onClose?: () => void;
  onYes?: () => void;
}

export interface MyBookingsViewProps {
  summary: string;
  groups: MyBookingsViewGroup[];
  /** Under the bookings: the free late cancels they have used (stage 164). */
  lines?: readonly string[];
  question?: MyBookingsViewQuestion | null;
}

export function MyBookingsView({ summary, groups, lines = [], question }: MyBookingsViewProps) {
  return (
    <div className="flex flex-col items-start gap-6 overflow-hidden px-4 pt-5 pb-8 md:px-40 md:pt-8 md:pb-12">
      <PageHeader
        className="self-stretch"
        title={t("gym.website.myBookings")}
        description={summary}
        count={false}
      />
      <div className="contents max-md:hidden">
        <Groups groups={groups} touch={false} />
      </div>
      <div className="contents md:hidden">
        <Groups groups={groups} touch />
      </div>
      {lines.length > 0 && (
        <div className="grid gap-1 text-sm text-muted-foreground">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {question ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) (question.onClose ?? question.onKeep)?.();
          }}
        >
          <DialogContent showCloseButton>
            <DialogHeader>
              <DialogTitle>{question.title}</DialogTitle>
              <DialogDescription>{question.line}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                className="max-md:h-11"
                variant="outline"
                disabled={question.busy}
                onClick={question.onKeep}
              >
                {question.keep}
              </Button>
              <Button
                className="max-md:h-11"
                variant={question.gives ? "default" : "destructive"}
                disabled={question.busy}
                onClick={question.onYes}
              >
                {question.yes}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function Groups({ groups, touch }: { groups: MyBookingsViewGroup[]; touch: boolean }) {
  return groups.map((group) => (
    <QueueGroup
      key={group.id}
      className="self-stretch"
      tone="plain"
      hasNote={false}
      label={group.day}
      count={group.rows.length}
      rows={group.rows.map((row, i) => (
        <WorkRow
          key={row.id}
          className="self-stretch"
          divider={i > 0}
          title={row.title}
          hasAttention={Boolean(row.attention)}
          attention={row.attention}
          hasLine={false}
          fact1={row.lengthAndCoach}
          hasFact2={!row.strong}
          strongFact2={row.strong}
          fact2={row.status}
          hasFact3={false}
          hasAction={Boolean(row.action || row.more || row.link)}
          action={
            <>
              {row.link ? (
                <Button
                  asChild
                  size={touch ? "touch" : "sm"}
                  className={touch ? "self-stretch" : undefined}
                >
                  <a href={row.link} target="_blank" rel="noopener noreferrer">
                    {t("gym.classes.openLink")}
                  </a>
                </Button>
              ) : null}
              {row.more ? (
                <RowAction
                  className={touch ? "self-stretch" : undefined}
                  touch={touch}
                  label={row.more.label}
                  buttonPress={row.more.press}
                />
              ) : null}
              {row.action ? (
                <RowAction
                  className={touch ? "self-stretch" : undefined}
                  touch={touch}
                  label={row.action.label}
                  buttonPress={row.action.press}
                />
              ) : null}
            </>
          }
        />
      ))}
    />
  ));
}
