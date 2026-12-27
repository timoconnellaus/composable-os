// The business's own posts on Home (stage 156): the ones still to come, then the ones people read,
// and one box to write or change one. No drawing had this screen, so it follows the pack's settings
// page and .kim/mockups/gym/home-feed/. It holds no data: posts-screen.tsx gives it.
import { t } from "@composable-os/pack-community/messages";
import { XIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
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
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RecordSection } from "../ui-record/record.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export interface PostRow {
  id: string;
  words: string;
  /** "Everyone · Thu 5 Mar, 6:00 pm · Pinned until Sun 8 Mar". */
  line: string;
}

function Rows({
  label,
  rows,
  onChange,
}: {
  label: string;
  rows: PostRow[];
  onChange: (id: string) => void;
}) {
  if (!rows.length) return null;
  return (
    <RecordSection
      label={label}
      content={
        <div className="grid w-full gap-2">
          {rows.map((row) => (
            <Item key={row.id} variant="outline">
              <ItemContent className="min-w-0">
                <ItemTitle className="line-clamp-2 break-words">{row.words}</ItemTitle>
                <ItemDescription>{row.line}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant="outline"
                  size="sm"
                  className="phone:h-11"
                  aria-label={`${t("community.posts.change")}: ${row.words}`}
                  onClick={() => onChange(row.id)}
                >
                  {t("community.posts.change")}
                </Button>
              </ItemActions>
            </Item>
          ))}
        </div>
      }
    />
  );
}

export interface PostsViewProps {
  /** Null while they load. */
  coming: PostRow[] | null;
  shown: PostRow[];
  /** What was just done. */
  said?: string | null;
  refused?: string | null;
  onNew: () => void;
  onChange: (id: string) => void;
  /** The box open over the page. */
  children?: ReactNode;
}

export function PostsView({
  coming,
  shown,
  said,
  refused,
  onNew,
  onChange,
  children,
}: PostsViewProps) {
  return (
    <>
      <PageHeader
        title={t("community.posts.title")}
        description={t("community.posts.line")}
        actions={
          <Button className="phone:h-11" onClick={onNew}>
            {t("community.posts.new")}
          </Button>
        }
      />
      <div className="grid gap-6 px-4 pt-4 pb-8 sm:px-6">
        {said ? (
          <p role="status" className="text-sm">
            {said}
          </p>
        ) : null}
        {refused ? <FieldError>{refused}</FieldError> : null}
        {coming === null ? (
          refused ? null : (
            <PageSkeleton shape="list" label={t("community.posts.title")} />
          )
        ) : coming.length + shown.length ? (
          <>
            <Rows label={t("community.posts.coming")} rows={coming} onChange={onChange} />
            <Rows label={t("community.posts.onHome")} rows={shown} onChange={onChange} />
          </>
        ) : (
          <EmptyState
            title={t("community.posts.none")}
            description={t("community.posts.noneLine")}
          />
        )}
      </div>
      {children}
    </>
  );
}

const EVERYONE = "everyone";

export interface PostDraft {
  words: string;
  photos: { id: string; url: string }[];
  /** Null: everyone. */
  group: string | null;
  later: boolean;
  date: string;
  time: string;
  pinUntil: string;
}

export interface PostBoxProps {
  /** Changing one there already: its photos and who sees it stay. */
  changing: boolean;
  draft: PostDraft;
  onDraft: (change: Partial<PostDraft>) => void;
  groups: { id: string; name: string }[];
  /** It may still be moved to another time: nobody has read it. */
  mayMove: boolean;
  today: string;
  /** Room for another photo. */
  mayAdd: boolean;
  adding: boolean;
  onAdd: (file: File) => void;
  busy: boolean;
  refused?: string | null;
  onSave: () => void;
  onTakeDown: () => void;
  onClose: () => void;
}

function Photos({ draft, onDraft, mayAdd, adding, onAdd }: PostBoxProps) {
  const pick = useRef<HTMLInputElement>(null);
  return (
    <Field>
      <FieldLabel>{t("community.posts.photos")}</FieldLabel>
      <div className="flex flex-wrap items-center gap-2">
        {draft.photos.map((photo, i) => (
          <div key={photo.id} className="relative">
            <img
              src={photo.url}
              alt={t("community.posts.photo", { at: i + 1 })}
              className="size-20 phone:size-24 rounded-md object-cover"
            />
            <Button
              variant="secondary"
              size="icon-sm"
              className="absolute top-1 right-1 phone:size-11"
              aria-label={t("community.posts.photoOff", { at: i + 1 })}
              onClick={() => onDraft({ photos: draft.photos.filter((one) => one !== photo) })}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        ))}
        {mayAdd ? (
          <Button
            variant="outline"
            className="phone:h-11"
            disabled={adding}
            onClick={() => pick.current?.click()}
          >
            {t(adding ? "community.posts.adding" : "community.app.addPhoto")}
          </Button>
        ) : null}
        <input
          ref={pick}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onAdd(file);
          }}
        />
      </div>
      <FieldDescription>{t("community.app.photoOk")}</FieldDescription>
    </Field>
  );
}

/** Writes a post, or changes one. */
export function PostBox(props: PostBoxProps) {
  const { changing, draft, onDraft, groups, mayMove, today, busy, refused } = props;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            props.onSave();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t(changing ? "community.posts.changeTitle" : "community.posts.new")}
            </DialogTitle>
            <DialogDescription>{t("community.posts.boxLine")}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel>{t("community.app.words")}</FieldLabel>
            <Textarea
              rows={4}
              maxLength={2000}
              value={draft.words}
              onChange={(e) => onDraft({ words: e.target.value })}
            />
          </Field>
          {changing ? null : (
            <>
              <Photos {...props} />
              {groups.length ? (
                <Field>
                  <FieldLabel>{t("community.app.whoSees")}</FieldLabel>
                  <Select
                    value={draft.group ?? EVERYONE}
                    onValueChange={(value) => onDraft({ group: value === EVERYONE ? null : value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EVERYONE}>{t("community.app.everyone")}</SelectItem>
                      {groups.map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <Field>
                <FieldLabel>{t("community.posts.when")}</FieldLabel>
                <Select
                  value={draft.later ? "later" : "now"}
                  onValueChange={(value) => onDraft({ later: value === "later" })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="now">{t("community.posts.now")}</SelectItem>
                    <SelectItem value="later">{t("community.posts.later")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          {draft.later && mayMove ? (
            <div className="grid grid-cols-2 gap-3">
              <Field need="required" missing={t("community.posts.dayMissing")}>
                <FieldLabel>{t("community.posts.day")}</FieldLabel>
                <Input
                  className="phone:h-11"
                  type="date"
                  min={today}
                  value={draft.date}
                  onChange={(e) => onDraft({ date: e.target.value })}
                />
              </Field>
              <Field need="required" missing={t("community.posts.timeMissing")}>
                <FieldLabel>{t("community.posts.time")}</FieldLabel>
                <Input
                  className="phone:h-11"
                  type="time"
                  value={draft.time}
                  onChange={(e) => onDraft({ time: e.target.value })}
                />
              </Field>
            </div>
          ) : null}
          <Field need="optional">
            <FieldLabel>{t("community.posts.pin")}</FieldLabel>
            <Input
              className="phone:h-11"
              type="date"
              min={today}
              value={draft.pinUntil}
              onChange={(e) => onDraft({ pinUntil: e.target.value })}
            />
            <FieldDescription>{t("community.posts.pinLine")}</FieldDescription>
          </Field>
          {refused ? <FieldError>{refused}</FieldError> : null}
          <DialogFooter>
            {changing ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive phone:h-11 sm:mr-auto"
                disabled={busy}
                onClick={props.onTakeDown}
              >
                {t("community.posts.takeDown")}
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="phone:h-11" onClick={props.onClose}>
              {t("community.settings.cancel")}
            </Button>
            <Button type="submit" className="phone:h-11" disabled={busy}>
              {t(
                changing
                  ? "community.settings.save"
                  : draft.later
                    ? "community.posts.schedule"
                    : "community.app.post",
              )}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
