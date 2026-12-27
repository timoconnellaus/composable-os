// Community's settings (stage 149): whether people post at all, what they can do, and how it is
// kept friendly, with a small phone showing what they see. Drawn to match
// .kim/mockups/gym/community/gym-screens.html (Community, in Settings). The switch for children's
// photos is the host's own and covers every place a photo is shared, not only here. The age rule
// is a later piece. It holds no data: settings-screen.tsx gives it.
import { t } from "@composable-os/pack-community/messages";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { RecordSection } from "../ui-record/record.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export type SwitchName = "likeAndComment" | "postToHome" | "sharePhotos" | "holders";
export type EditName = "words" | "rules" | "contact";
export type TextName = "blockedWords" | "allowedWords" | "houseRules" | "contact";

export interface SettingsViewProps {
  on: boolean;
  switches: Record<SwitchName, boolean>;
  hideAfter: number;
  /** How many words the business added to the starter list. */
  added: number;
  contact: string;
  /** Whether children share photos, with the host's warning; null for someone who may not set it. */
  childPhotos: { on: boolean; warning: string } | null;
  onChildPhotos: (on: boolean) => void;
  /** Chat in groups, photos in a children's class's chat, and deleting what is old (stage 159). */
  chats: { on: boolean; childrenPhotos: boolean; clear: boolean; months: number };
  onChats: (on: boolean) => void;
  onChildrenChatPhotos: (on: boolean) => void;
  onClear: (on: boolean) => void;
  onMonths: (months: number) => void;
  onGroups?: (() => void) | undefined;
  /** Message the business, and private chats: core's, in Settings, Inbox. */
  onMessages?: (() => void) | undefined;
  refused?: string | null;
  onOn: (on: boolean) => void;
  onSwitch: (name: SwitchName, on: boolean) => void;
  onHideAfter: (reports: number) => void;
  onWho: () => void;
  onEdit: (what: EditName) => void;
  /** The box open over the page. */
  children?: ReactNode;
}

function Row({
  title,
  line,
  action,
  onAction,
}: {
  title: string;
  line: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="flex items-center gap-3 self-stretch py-2">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-sm">{title}</span>
        <span className="text-[13px] leading-4.5 break-words text-muted-foreground">{line}</span>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="phone:h-11"
        aria-label={`${action}: ${title}`}
        onClick={onAction}
      >
        {action}
      </Button>
    </div>
  );
}

function Warning({ title, line }: { title?: string; line: string }) {
  return (
    <Alert variant="warning" role="note">
      {title ? <AlertTitle className="line-clamp-none">{title}</AlertTitle> : null}
      <AlertDescription className="text-current">{line}</AlertDescription>
    </Alert>
  );
}

const MONTHS = [3, 6, 12, 24, 36, 60];

/** Group chats: on or off here, and turned on in each group that should have one. */
function ChatSettings({
  chats,
  onChats,
  onClear,
  onMonths,
  onGroups,
  onMessages,
}: Pick<
  SettingsViewProps,
  "chats" | "onChats" | "onClear" | "onMonths" | "onGroups" | "onMessages"
>) {
  const months = (count: number) =>
    count === 1 ? t("community.settings.month") : t("community.settings.months", { count });
  const offered = MONTHS.includes(chats.months)
    ? MONTHS
    : [...MONTHS, chats.months].sort((a, b) => a - b);
  return (
    <>
      <SettingSentence
        className="self-stretch"
        control="switch"
        before={t("community.settings.chatInGroups")}
        hasSays
        says={t("community.settings.chatInGroupsSays")}
        switchProps={{ checked: chats.on, onCheckedChange: onChats }}
      />
      {chats.on ? null : (
        <Warning
          title={t("community.settings.chatWarning")}
          line={t("community.settings.chatWarningLine")}
        />
      )}
      {chats.on && onGroups ? (
        <Row
          title={t("community.settings.groups")}
          line={t("community.settings.groupsSays")}
          action={t("community.settings.open")}
          onAction={onGroups}
        />
      ) : null}
      <SettingSentence
        className="self-stretch"
        control="switch"
        before={t("community.settings.clear")}
        hasSays
        says={t("community.settings.clearSays")}
        switchProps={{ checked: chats.clear, onCheckedChange: onClear }}
      />
      {chats.clear ? (
        <SettingSentence
          className="self-stretch"
          before={t("community.settings.clearAfter")}
          hasAfter={false}
          value={months(chats.months)}
          selectTriggerProps={{
            value: String(chats.months),
            onValueChange: (value: string) => onMonths(Number(value)),
          }}
          selectTriggerChildren={offered.map((count) => (
            <SelectItem key={count} value={String(count)}>
              {months(count)}
            </SelectItem>
          ))}
        />
      ) : (
        <Warning line={t("community.settings.clearWarning")} />
      )}
      {onMessages ? (
        <Row
          title={t("community.settings.messages")}
          line={t("community.settings.messagesSays")}
          action={t("community.settings.open")}
          onAction={onMessages}
        />
      ) : null}
    </>
  );
}

function PhonePost({ name, words, likes }: { name: string; words: string; likes: boolean }) {
  return (
    <div className="grid gap-1 rounded-md bg-card p-2.5 text-xs">
      <span className="font-medium">{name}</span>
      <span>{words}</span>
      {likes ? (
        <span className="text-muted-foreground">
          {t("community.app.likes", { count: 4 })} · {t("community.app.comments", { count: 2 })}
        </span>
      ) : null}
    </div>
  );
}

/** The feed as the switches leave it. */
function Phone({ on, likes, post }: { on: boolean; likes: boolean; post: boolean }) {
  return (
    <aside
      aria-label={t("community.settings.preview")}
      className="grid w-full max-w-60 content-start gap-2 self-start rounded-xl border bg-muted p-3"
    >
      <span className="text-sm font-semibold">{t("community.app.title")}</span>
      {on && post ? (
        <span className="rounded-md bg-card p-2.5 text-xs text-muted-foreground">
          {t("community.app.share")}
        </span>
      ) : null}
      <PhonePost
        name={t("community.settings.previewBusiness")}
        words={t("community.settings.previewNews")}
        likes={on && likes}
      />
      {on ? (
        <PhonePost
          name={t("community.settings.previewPerson")}
          words={t("community.settings.previewPost")}
          likes={likes}
        />
      ) : null}
    </aside>
  );
}

const SWITCHES: { name: SwitchName; before: string; says?: string }[] = [
  { name: "likeAndComment", before: "community.settings.likeAndComment" },
  {
    name: "postToHome",
    before: "community.settings.postToHome",
    says: "community.settings.postToHomeSays",
  },
  {
    name: "sharePhotos",
    before: "community.settings.sharePhotos",
    says: "community.settings.sharePhotosSays",
  },
  { name: "holders", before: "community.settings.holders" },
];

export function CommunitySettingsView(props: SettingsViewProps) {
  const { on, switches, hideAfter } = props;
  const reports = (count: number) =>
    count === 1 ? t("community.settings.report") : t("community.settings.reports", { count });
  return (
    <>
      <PageHeader title={t("community.settings.title")} />
      <div className="grid gap-8 px-4 pt-4 pb-8 sm:px-6 desk:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="grid content-start gap-6">
          {props.refused ? <FieldError>{props.refused}</FieldError> : null}
          <SettingSentence
            control="switch"
            before={t("community.settings.on")}
            hasSays
            says={t("community.settings.onSays")}
            switchProps={{ checked: on, onCheckedChange: props.onOn }}
          />
          {on ? null : (
            <Alert variant="warning" role="note">
              <AlertTitle className="line-clamp-none">{t("community.settings.warning")}</AlertTitle>
              <AlertDescription className="text-current">
                {t("community.settings.warningLine")}
              </AlertDescription>
            </Alert>
          )}
          <RecordSection
            label={t("community.settings.can")}
            content={SWITCHES.map(({ name, before, says }) => (
              <SettingSentence
                key={name}
                className="self-stretch"
                control="switch"
                before={t(before)}
                hasSays={says !== undefined}
                says={says ? t(says) : ""}
                switchProps={{
                  checked: switches[name],
                  onCheckedChange: (next: boolean) => props.onSwitch(name, next),
                }}
              />
            ))}
          />
          <RecordSection
            label={t("community.settings.chats")}
            content={<ChatSettings {...props} />}
          />
          <RecordSection
            label={t("community.settings.friendly")}
            content={
              <>
                <SettingSentence
                  className="self-stretch"
                  before={t("community.settings.hideBefore")}
                  after={t("community.settings.hideAfter")}
                  value={reports(hideAfter)}
                  selectTriggerProps={{
                    value: String(hideAfter),
                    onValueChange: (value: string) => props.onHideAfter(Number(value)),
                  }}
                  selectTriggerChildren={[1, 2, 3].map((count) => (
                    <SelectItem key={count} value={String(count)}>
                      {reports(count)}
                    </SelectItem>
                  ))}
                />
                <Row
                  title={t("community.settings.who")}
                  line={t("community.settings.whoSays")}
                  action={t("community.settings.change")}
                  onAction={props.onWho}
                />
                <Row
                  title={t("community.settings.words")}
                  line={
                    props.added
                      ? t("community.settings.wordsAdded", { count: props.added })
                      : t("community.settings.wordsSays")
                  }
                  action={t("community.settings.edit")}
                  onAction={() => props.onEdit("words")}
                />
                <Row
                  title={t("community.settings.rules")}
                  line={t("community.settings.rulesSays")}
                  action={t("community.settings.edit")}
                  onAction={() => props.onEdit("rules")}
                />
                <Row
                  title={t("community.settings.contact")}
                  line={props.contact || t("community.settings.contactNone")}
                  action={t("community.settings.edit")}
                  onAction={() => props.onEdit("contact")}
                />
              </>
            }
          />
          <RecordSection
            label={t("community.settings.children")}
            content={
              <>
                <p className="text-sm">{t("community.settings.childrenSays")}</p>
                <SettingSentence
                  className="self-stretch"
                  control="switch"
                  before={t("community.settings.childrenChatPhotos")}
                  hasSays
                  says={t("community.settings.childrenChatPhotosSays")}
                  switchProps={{
                    checked: props.chats.childrenPhotos,
                    onCheckedChange: props.onChildrenChatPhotos,
                  }}
                />
                <Warning line={t("community.settings.childrenChatPhotosWarning")} />
                {props.childPhotos ? (
                  <>
                    <SettingSentence
                      className="self-stretch"
                      control="switch"
                      before={t("community.settings.childPhotos")}
                      hasSays
                      says={t("community.settings.childPhotosSays")}
                      switchProps={{
                        checked: props.childPhotos.on,
                        onCheckedChange: props.onChildPhotos,
                      }}
                    />
                    <Alert variant="warning" role="note">
                      <AlertDescription className="text-current">
                        {props.childPhotos.warning}
                      </AlertDescription>
                    </Alert>
                  </>
                ) : null}
              </>
            }
          />
        </div>
        <Phone on={on} likes={switches.likeAndComment} post={switches.postToHome} />
      </div>
      {props.children}
    </>
  );
}

function Box({
  title,
  line,
  children,
  save,
  busy,
  refused,
  onSave,
  onClose,
}: {
  title: string;
  line?: ReactNode;
  children?: ReactNode;
  save: string;
  busy: boolean;
  refused?: string | null;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent {...(line ? {} : { "aria-describedby": undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {line ? <DialogDescription>{line}</DialogDescription> : null}
        </DialogHeader>
        {children}
        {refused ? <FieldError>{refused}</FieldError> : null}
        <DialogFooter>
          <Button variant="outline" size="touch" onClick={onClose}>
            {t("community.settings.cancel")}
          </Button>
          <Button size="touch" disabled={busy} onClick={onSave}>
            {save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type BoxProps = {
  busy: boolean;
  refused?: string | null;
  onSave: () => void;
  onClose: () => void;
};

/** Before posts are switched on: what happens, and what to have checked first. */
export function TurnOnBox(props: BoxProps) {
  return (
    <Box
      title={t("community.settings.turnOn")}
      line={t("community.settings.turnOnLine")}
      save={t("community.settings.turnOnButton")}
      {...props}
    >
      <Alert variant="warning" role="note">
        <AlertTitle className="line-clamp-none">{t("community.settings.warning")}</AlertTitle>
        <AlertDescription className="text-current">
          {t("community.settings.warningLine")}
        </AlertDescription>
      </Alert>
    </Box>
  );
}

/** Before chats are switched on, or off again. */
export function ChatsBox({ on, ...props }: BoxProps & { on: boolean }) {
  return (
    <Box
      title={t(on ? "community.settings.chatsOn" : "community.settings.chatsOff")}
      line={t(on ? "community.settings.chatsOnLine" : "community.settings.chatsOffLine")}
      save={t(on ? "community.settings.turnOnButton" : "community.settings.turnOffButton")}
      {...props}
    >
      {on ? (
        <Warning
          title={t("community.settings.chatWarning")}
          line={t("community.settings.chatWarningLine")}
        />
      ) : null}
    </Box>
  );
}

/** Before old messages are deleted for good. */
export function ClearBox({ months, ...props }: BoxProps & { months: number }) {
  return (
    <Box
      title={t("community.settings.clearOn")}
      line={t("community.settings.clearOnLine", { count: months })}
      save={t("community.settings.clearButton")}
      {...props}
    >
      <Warning line={t("community.settings.clearWarning")} />
    </Box>
  );
}

export function EditBox({
  what,
  values,
  onValue,
  starter,
  onStarter,
  ...box
}: BoxProps & {
  what: EditName;
  values: Record<TextName, string>;
  onValue: (name: TextName, value: string) => void;
  /** The starter list once asked for: it holds words nobody wants to meet by surprise. */
  starter: string | null;
  onStarter: () => void;
}) {
  const save = t("community.settings.save");
  if (what === "contact") {
    return (
      <Box
        title={t("community.settings.contact")}
        line={t("community.settings.contactSays")}
        save={save}
        {...box}
      >
        <Field>
          <FieldLabel>{t("community.settings.contactField")}</FieldLabel>
          <Input value={values.contact} onChange={(e) => onValue("contact", e.target.value)} />
        </Field>
      </Box>
    );
  }
  if (what === "rules") {
    return (
      <Box
        title={t("community.settings.rules")}
        line={t("community.settings.rulesSays")}
        save={save}
        {...box}
      >
        <Field>
          <FieldLabel>{t("community.settings.rules")}</FieldLabel>
          <Textarea
            rows={6}
            value={values.houseRules}
            onChange={(e) => onValue("houseRules", e.target.value)}
          />
          <FieldDescription>{t("community.settings.rulesHelp")}</FieldDescription>
        </Field>
      </Box>
    );
  }
  return (
    <Box title={t("community.settings.words")} save={save} {...box}>
      <Field>
        <FieldLabel>{t("community.settings.addWords")}</FieldLabel>
        <Textarea
          rows={3}
          value={values.blockedWords}
          onChange={(e) => onValue("blockedWords", e.target.value)}
        />
        <FieldDescription>{t("community.settings.addWordsHelp")}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>{t("community.settings.allowWords")}</FieldLabel>
        <Textarea
          rows={2}
          value={values.allowedWords}
          onChange={(e) => onValue("allowedWords", e.target.value)}
        />
        <FieldDescription>{t("community.settings.addWordsHelp")}</FieldDescription>
      </Field>
      {starter === null ? (
        <Button
          variant="link"
          size="inline"
          className="min-h-11 justify-self-start"
          onClick={onStarter}
        >
          {t("community.settings.showStarter")}
        </Button>
      ) : (
        <p className="max-h-32 overflow-y-auto text-sm break-words text-muted-foreground">
          {starter}
        </p>
      )}
    </Box>
  );
}
