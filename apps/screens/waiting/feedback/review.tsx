// Review mode on the web (stage 105): drawn over a sample page of the gym's Weekly classes, with the
// New weekly class dialog open where a comment is being made. The page under review is sample
// content; what is designed here is review mode: the toggle, the outline and name, the comment
// box, the pins and the side panel (the shared parts' review.tsx; ReviewTarget, below, only places
// them on this sample page as the app's review mode places them over the running screen).
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldGroup, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import {
  CommentGroups,
  type CommentRow,
  CommentThread,
  ReviewComposer,
  ReviewPin,
  type ReviewState,
  type ThreadEntry,
} from "@composable-os/ui/components/review";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { SidePanel } from "@composable-os/ui/components/side-panel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

const none = () => {};

/** An element on the sample page in review mode: hovered, outlined with its name; pinned, its pin. */
function ReviewTarget({
  hovered,
  name,
  pin,
  children,
  className,
}: {
  hovered?: boolean;
  name?: string | undefined;
  pin?: { n: number; state: ReviewState; waiting?: boolean | undefined } | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      {children}
      {hovered && (
        <>
          <div className="pointer-events-none absolute -inset-1 rounded-md border-2 border-primary-ink bg-primary/10" />
          {name && (
            <div className="pointer-events-none absolute -top-8 left-0 z-10 rounded-md bg-foreground px-2 py-1 text-background shadow-md">
              <span className="font-mono text-xs">{name}</span>
            </div>
          )}
        </>
      )}
      {pin && (
        <ReviewPin
          n={pin.n}
          state={pin.state}
          waiting={pin.waiting}
          className="absolute -top-3 -right-3 z-10"
        />
      )}
    </div>
  );
}

export interface WeeklyClass {
  id: string;
  title: string;
  days: string;
  time: string;
  room: string;
  places: number;
}

export interface ReviewViewProps {
  rows: WeeklyClass[];
  /** The New weekly class dialog is open. */
  dialog: boolean;
  /** An element hovered in review mode: which, and its name. */
  hover?: { target: "coach" | "places" | "new"; name: string };
  /** The comment box open at an element. */
  composing?: { target: "coach"; names: string[]; text: string };
  /** Pins already made on this screen, by the element they sit on. */
  pins?: {
    target: "coach" | "places" | "new" | "row";
    n: number;
    state: ReviewState;
    waiting?: boolean;
  }[];
  /** The side panel: the list of comments, or one comment opened. */
  panel?:
    | { kind: "list"; groups: { screen: string; rows: CommentRow[] }[]; open: number }
    | {
        kind: "comment";
        row: CommentRow;
        names: string[];
        captured: { label: string; value: string }[];
        thread: Omit<ThreadEntry, "key">[];
      };
}

function pinOn(pins: ReviewViewProps["pins"], target: string) {
  return pins?.find((p) => p.target === target);
}

function WeeklyClassForm({
  hover,
  composing,
  pins,
}: Pick<ReviewViewProps, "hover" | "composing" | "pins">) {
  const field = (key: "coach" | "places", label: string, control: ReactNode) => (
    <ReviewTarget
      hovered={hover?.target === key || composing?.target === key}
      name={hover?.target === key ? hover.name : undefined}
      pin={pinOn(pins, key)}
    >
      <Field>
        <FieldLabel>{label}</FieldLabel>
        {control}
      </Field>
    </ReviewTarget>
  );
  const none = (label: string) => (
    <Select defaultValue="none">
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">None</SelectItem>
      </SelectContent>
    </Select>
  );
  return (
    <Dialog open>
      <DialogContent className="sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle>New weekly class</DialogTitle>
          <DialogDescription>
            Makes the class on these days every week, eight weeks ahead.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel>Class type</FieldLabel>
            {none("Class type")}
          </Field>
          <Field>
            <FieldLabel>Starts at</FieldLabel>
            <Input defaultValue="06:00" aria-label="Starts at" />
          </Field>
          <Field>
            <FieldLabel>Room</FieldLabel>
            {none("Room")}
          </Field>
          {field("coach", "Coach", none("Coach"))}
          {field("places", "Places", <Input defaultValue="16" aria-label="Places" />)}
        </FieldGroup>
        <DialogFooter>
          <Button variant="ghost">Cancel</Button>
          <Button>Create weekly class</Button>
        </DialogFooter>
        {composing && (
          <ReviewComposer
            names={composing.names}
            value={composing.text}
            onValueChange={none}
            onCancel={none}
            onPin={none}
            className="absolute top-[58%] left-[calc(100%+12px)]"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The picture a comment keeps, drawn small: the dialog with its pin. */
function Picture({ n, state }: { n: number; state: ReviewState }) {
  return (
    <div className="relative flex h-36 items-center justify-center bg-muted">
      <div className="flex w-40 flex-col gap-1.5 rounded-md border bg-background p-2.5 shadow-sm">
        <div className="h-2 w-20 rounded bg-foreground/70" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="relative h-3 rounded-sm border bg-background">
            {i === 3 && (
              <ReviewTarget pin={{ n, state }} className="absolute inset-0">
                <span />
              </ReviewTarget>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReviewView({ rows, dialog, hover, composing, pins, panel }: ReviewViewProps) {
  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader
          title="Weekly classes"
          count={rows.length}
          actions={
            <ReviewTarget
              hovered={hover?.target === "new"}
              name={hover?.target === "new" ? hover.name : undefined}
              pin={pinOn(pins, "new")}
            >
              <Button className="max-md:h-11">
                <PlusIcon />
                New weekly class
              </Button>
            </ReviewTarget>
          }
        />
        <div className="px-6 py-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Days</TableHead>
                <TableHead>Starts</TableHead>
                <TableHead>Room</TableHead>
                <TableHead className="text-right">Places</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, i) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {i === 1 && pinOn(pins, "row") ? (
                      <ReviewTarget pin={pinOn(pins, "row")} className="inline-block pr-4">
                        {row.title}
                      </ReviewTarget>
                    ) : (
                      row.title
                    )}
                  </TableCell>
                  <TableCell>{row.days}</TableCell>
                  <TableCell>{row.time}</TableCell>
                  <TableCell>{row.room}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.places}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
      {panel && (
        <SidePanel
          // At a phone's width the panel is a sheet over the lower part of the screen.
          className="h-full w-96 shrink-0 overflow-y-auto max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:h-[62%] max-md:w-full max-md:rounded-t-2xl max-md:border-t max-md:border-l-0 max-md:shadow-2xl"
          title={panel.kind === "list" ? `Comments · ${panel.open} open` : `Comment ${panel.row.n}`}
          hasMore={panel.kind === "list"}
          content={
            panel.kind === "list" ? (
              <CommentGroups groups={panel.groups} />
            ) : (
              <CommentThread
                row={panel.row}
                names={panel.names}
                captured={panel.captured}
                thread={panel.thread.map((entry, i) => ({ ...entry, key: String(i) }))}
                reply=""
                onReplyChange={none}
                onReply={none}
                onReopen={none}
                onDone={none}
                picture={<Picture n={panel.row.n} state={panel.row.state} />}
              />
            )
          }
          moreLabel="More"
          closeLabel="Close"
        />
      )}
      {dialog && <WeeklyClassForm hover={hover} composing={composing} pins={pins} />}
    </div>
  );
}
