// What was reported, waiting for someone to look (stage 149): the list, and one opened with what
// is around it and the three answers. Drawn to match .kim/mockups/gym/community/gym-screens.html
// (To check). It holds no data: check-screen.tsx gives it.
import { initials } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import {
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "../ui-item/item.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface CheckRow {
  key: string;
  name: string;
  /** Why: "Unkind or bullying", "Asked for another look". */
  why: string;
  /** "Dean Harrow · Run Club · 20 minutes ago". */
  line: string;
}

function Face({ name }: { name: string }) {
  return (
    <Avatar size="lg" aria-hidden>
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function CheckRows({ rows, onOpen }: { rows: CheckRow[]; onOpen: (key: string) => void }) {
  return (
    <div className="grid w-full gap-2">
      {rows.map((row) => (
        <ItemButton key={row.key} onClick={() => onOpen(row.key)}>
          <ItemMedia>
            <Face name={row.name} />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle>{row.why}</ItemTitle>
            <ItemDescription>{row.line}</ItemDescription>
          </ItemContent>
          <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </ItemButton>
      ))}
    </div>
  );
}

const BODY = "grid gap-4 px-4 pt-4 pb-8 sm:px-6";

/** The last answer given, with the way back from a removal. */
export interface Said {
  message: string;
  onPutBack?: (() => void) | undefined;
}

export function CheckListView({
  rows,
  more,
  said,
  refused,
  onOpen,
}: {
  /** Null while they load. */
  rows: CheckRow[] | null;
  more: boolean;
  said?: Said | null;
  refused?: string | null;
  onOpen: (key: string) => void;
}) {
  return (
    <>
      <PageHeader title={t("community.check.title")} description={t("community.check.line")} />
      <div className={BODY}>
        {said ? (
          <p role="status" className="flex flex-wrap items-center gap-x-3 text-sm">
            {said.message}
            {said.onPutBack ? (
              <Button variant="link" size="inline" className="min-h-11" onClick={said.onPutBack}>
                {t("community.check.putBack")}
              </Button>
            ) : null}
          </p>
        ) : null}
        {refused ? <FieldError>{refused}</FieldError> : null}
        {rows === null ? (
          refused ? null : (
            <PageSkeleton shape="list" label={t("community.check.title")} />
          )
        ) : rows.length ? (
          <CheckRows rows={rows} onOpen={onOpen} />
        ) : (
          <EmptyState
            title={t("community.check.none")}
            description={t("community.check.noneLine")}
          />
        )}
        {more ? <p className="text-sm text-muted-foreground">{t("community.check.more")}</p> : null}
      </div>
    </>
  );
}

export interface CheckItemViewProps {
  onBack: () => void;
  /** Where it was said: "Run Club", "Everyone". */
  where: string;
  /** Who reported it and why, a line each; or that its author asked again. */
  why: string[];
  around: { id: string; name: string; when: string; words: string; reported: boolean }[];
  /** Null: the business's own post. */
  author: { name: string; first: string; before: string; paused: string | null } | null;
  onPerson?: (() => void) | undefined;
  /** It was removed, and its author asked for another look. */
  removed: boolean;
  busy: "remove" | "back" | "pause" | null;
  refused?: string | null;
  onRemove: () => void;
  onPutBack: () => void;
  onPause: () => void;
}

export function CheckItemView(props: CheckItemViewProps) {
  const { author, busy } = props;
  return (
    <>
      <PageHeader
        back={
          <PageBack asChild>
            <Button variant="link" size="inline" onClick={props.onBack}>
              <PageBackMark />
              {t("community.check.title")}
            </Button>
          </PageBack>
        }
        title={props.where}
      />
      <div className={cn(BODY, "lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8")}>
        <div className="grid content-start gap-4">
          <div className="grid gap-1 text-sm">
            {props.why.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <ul className="grid gap-4 rounded-md border bg-card p-4">
            {props.around.map((said) => (
              <li
                key={said.id}
                aria-current={said.reported || undefined}
                className={cn(
                  "flex items-start gap-3 rounded-md",
                  said.reported && "bg-warning-bg p-3 text-warning-foreground",
                )}
              >
                <Avatar aria-hidden>
                  <AvatarFallback>{initials(said.name)}</AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 gap-0.5 text-sm">
                  <span className="text-xs">{`${said.name} · ${said.when}`}</span>
                  <span className="break-words whitespace-pre-line">{said.words}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid content-start gap-4">
          <div className="flex items-center gap-3 rounded-md border bg-card p-4">
            {author ? (
              <>
                <Face name={author.name} />
                <div className="grid min-w-0 gap-0.5 text-sm">
                  <span className="font-medium break-words">{author.name}</span>
                  <span className="text-muted-foreground">{author.before}</span>
                  {author.paused ? (
                    <span className="text-muted-foreground">{author.paused}</span>
                  ) : null}
                  {props.onPerson ? (
                    <Button
                      variant="link"
                      size="inline"
                      className="min-h-11 justify-self-start"
                      onClick={props.onPerson}
                    >
                      {t("community.check.openPerson", { name: author.first })}
                    </Button>
                  ) : null}
                </div>
              </>
            ) : (
              <span className="text-sm">{t("community.check.business")}</span>
            )}
          </div>
          {props.refused ? <FieldError>{props.refused}</FieldError> : null}
          <div className="grid gap-2">
            <Button size="touch" disabled={busy !== null} onClick={props.onRemove}>
              {t(props.removed ? "community.check.keepRemoved" : "community.check.removeIt")}
            </Button>
            <Button
              size="touch"
              variant="outline"
              disabled={busy !== null}
              onClick={props.onPutBack}
            >
              {t("community.check.putBack")}
            </Button>
            {author && !props.removed ? (
              <>
                <Button
                  size="touch"
                  variant="outline"
                  className="mt-2 text-destructive"
                  disabled={busy !== null}
                  onClick={props.onPause}
                >
                  {t("community.check.pause", { name: author.first })}
                </Button>
                <p className="text-sm text-muted-foreground">
                  {t("community.check.pauseLine", { name: author.first })}
                </p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

export interface PhotoViewProps {
  onBack: () => void;
  picture: string;
  /** The picture did not load: its address lapsed, or there is no signal. */
  broken: boolean;
  onBroken: () => void;
  onReload: () => void;
  /** Who asked and when, and whether it is hidden. */
  why: string[];
  /** Null: the team added it. */
  addedBy: { name: string; first: string } | null;
  onPerson?: (() => void) | undefined;
  /** The record it is on. */
  onWhere?: (() => void) | undefined;
  /** Asked whether to delete it, which cannot be undone. */
  asking: boolean;
  onAsk: (asking: boolean) => void;
  busy: "remove" | "back" | null;
  refused?: string | null;
  onRemove: () => void;
  onPutBack: () => void;
}

/** A photo someone in it asked to be taken down. */
export function CheckPhotoView(props: PhotoViewProps) {
  const { addedBy, busy } = props;
  const link = (label: string, onClick: () => void): ReactNode => (
    <Button variant="link" size="inline" className="min-h-11 justify-self-start" onClick={onClick}>
      {label}
    </Button>
  );
  return (
    <>
      <PageHeader
        back={
          <PageBack asChild>
            <Button variant="link" size="inline" onClick={props.onBack}>
              <PageBackMark />
              {t("community.check.title")}
            </Button>
          </PageBack>
        }
        title={t("community.check.photo")}
      />
      <div className={cn(BODY, "lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8")}>
        <div className="grid content-start gap-4">
          <div className="grid gap-1 text-sm">
            {props.why.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          {props.broken ? (
            <div className="grid gap-1 rounded-md border bg-card p-4 text-sm">
              <p role="status">{t("community.check.photoBroken")}</p>
              {link(t("community.check.photoReload"), props.onReload)}
            </div>
          ) : (
            <img
              src={props.picture}
              alt={t("community.check.photoOf")}
              onError={props.onBroken}
              className="max-h-[70vh] w-full rounded-md border bg-muted object-contain"
            />
          )}
        </div>
        <div className="grid content-start gap-4">
          <div className="flex items-center gap-3 rounded-md border bg-card p-4">
            {addedBy ? <Face name={addedBy.name} /> : null}
            <div className="grid min-w-0 gap-0.5 text-sm">
              <span className="font-medium break-words">
                {addedBy?.name ?? t("community.check.yourPhoto")}
              </span>
              {addedBy && props.onPerson
                ? link(t("community.check.openPerson", { name: addedBy.first }), props.onPerson)
                : null}
              {props.onWhere ? link(t("community.check.photoOn"), props.onWhere) : null}
            </div>
          </div>
          {props.refused && !props.asking ? <FieldError>{props.refused}</FieldError> : null}
          <div className="grid gap-2">
            <Button size="touch" disabled={busy !== null} onClick={() => props.onAsk(true)}>
              {t("community.check.photoRemove")}
            </Button>
            <Button
              size="touch"
              variant="outline"
              disabled={busy !== null}
              onClick={props.onPutBack}
            >
              {t("community.check.putBack")}
            </Button>
          </div>
        </div>
      </div>
      <Dialog open={props.asking} onOpenChange={props.onAsk}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("community.check.photoRemoveTitle")}</DialogTitle>
            <DialogDescription>{t("community.check.photoRemoveLine")}</DialogDescription>
          </DialogHeader>
          {props.refused ? <FieldError>{props.refused}</FieldError> : null}
          <DialogFooter>
            <Button variant="outline" size="touch" onClick={() => props.onAsk(false)}>
              {t("community.check.photoCancel")}
            </Button>
            <Button
              variant="destructive"
              size="touch"
              disabled={busy !== null}
              onClick={props.onRemove}
            >
              {t("community.check.photoRemove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
