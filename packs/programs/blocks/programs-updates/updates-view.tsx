// A coach's weekly updates as they are drawn (stage 176; .kim/mockups/gym/weekly-updates, and its
// words): the list with what waits first, one client's answers beside the ones before with a reply
// box, and a client who has missed several with a message ready to send. No score and no colour on
// how anyone feels. It holds no data: updates-screen.tsx gives it.
import { t } from "@composable-os/pack-programs/messages";
import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import {
  Item,
  ItemActions,
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "../ui-item/item.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { TodaySection } from "../ui-today/today.tsx";

export const BODY = "grid gap-6 px-4 pt-4 pb-8 sm:px-6";

/** A row that opens something; with `action`, a row that is not pressed and has a button. */
export interface UpdateRow {
  id: string;
  title: string;
  line: string;
  onPress?: () => void;
  action?: { label: string; name: string; busy: boolean; onPress: () => void };
}

const RowWords = ({ row }: { row: UpdateRow }) => (
  <ItemContent className="min-w-0">
    <ItemTitle className="break-words">{row.title}</ItemTitle>
    <ItemDescription>{row.line}</ItemDescription>
  </ItemContent>
);

export function UpdateRows({ rows }: { rows: UpdateRow[] }) {
  return (
    <div className="grid w-full gap-2">
      {rows.map((row) =>
        row.onPress ? (
          <ItemButton key={row.id} onClick={row.onPress}>
            <RowWords row={row} />
            <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </ItemButton>
        ) : (
          <Item key={row.id} variant="outline">
            <RowWords row={row} />
            {row.action ? (
              <ItemActions>
                <Button
                  variant="outline"
                  size="touch"
                  aria-label={row.action.name}
                  disabled={row.action.busy}
                  onClick={row.action.onPress}
                >
                  {row.action.label}
                </Button>
              </ItemActions>
            ) : null}
          </Item>
        ),
      )}
    </div>
  );
}

/** What was just done, with its way back. */
export interface Said {
  message: string;
  onUndo?: (() => void) | undefined;
}

export function Saying({ said, refused }: { said: Said | null; refused: string | null }) {
  return (
    <>
      {said ? (
        <p role="status" className="flex flex-wrap items-center gap-x-3 text-sm">
          {said.message}
          {said.onUndo ? (
            <Button variant="link" size="inline" className="min-h-11" onClick={said.onUndo}>
              {t("gym.updates.undo")}
            </Button>
          ) : null}
        </p>
      ) : null}
      {refused ? <FieldError>{refused}</FieldError> : null}
    </>
  );
}

export function BackTo({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <PageBack asChild>
      <Button variant="link" size="inline" onClick={onBack}>
        <PageBackMark />
        {label}
      </Button>
    </PageBack>
  );
}

export interface UpdatesListViewProps {
  /** Null while they load. */
  groups: { key: string; title: string; rows: UpdateRow[] }[] | null;
  off: boolean;
  said: Said | null;
  refused: string | null;
  onSetUp: () => void;
}

export function UpdatesListView({ groups, off, said, refused, onSetUp }: UpdatesListViewProps) {
  const shown = groups?.filter((group) => group.rows.length) ?? [];
  const setUp = (
    <Button variant="outline" onClick={onSetUp}>
      {t("gym.updates.setUp")}
    </Button>
  );
  const empty = off
    ? { title: t("gym.updates.offTitle"), description: t("gym.updates.offLine") }
    : {
        title: t("gym.updates.noneTitle"),
        description: t("gym.updates.noneLine"),
        action: setUp,
      };
  return (
    <>
      <PageHeader
        title={t("gym.updates.title")}
        description={t("gym.updates.line")}
        actions={off || !shown.length ? undefined : setUp}
      />
      <div className={BODY}>
        <Saying said={said} refused={refused} />
        {groups === null ? (
          refused ? null : (
            <p aria-busy="true">{t("gym.updates.loading")}</p>
          )
        ) : shown.length ? (
          shown.map((group) => (
            <TodaySection
              key={group.key}
              title={group.title}
              countLabel={String(group.rows.length)}
              hasAction={false}
              content={<UpdateRows rows={group.rows} />}
            />
          ))
        ) : (
          <EmptyState {...empty} />
        )}
      </div>
    </>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="text-sm font-semibold">{children}</h2>
);

/** One question of an update, with this time's answer and the one before. */
export interface AnswerRow {
  id: string;
  words: string;
  said: string;
  /** Null: it was not asked the time before. */
  before: string | null;
}

export interface UpdateReadViewProps {
  name: string;
  /** "Weekly update · Sent today, 8:12 am · Sent late". */
  line: string;
  answers: AnswerRow[];
  /** "Sun 22 Feb"; null: there was none before. */
  beforeDay: string | null;
  photo: { url: string | null; failed: boolean; onFailed: () => void; onReload: () => void } | null;
  /** The week's sessions; null where they are not read. */
  sessions: { key: string; name: string; line: string }[] | null;
  /** What was replied, once it was. */
  reply: string | null;
  writing: boolean;
  onWrite: () => void;
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  busy: boolean;
  refused: string | null;
  earlier: ReactNode;
  onBack: () => void;
}

export function UpdateReadView(props: UpdateReadViewProps) {
  const { photo, sessions, reply } = props;
  const first = props.name.split(/\s+/)[0] ?? props.name;
  return (
    <>
      <PageHeader
        back={<BackTo label={t("gym.updates.title")} onBack={props.onBack} />}
        title={props.name}
        description={props.line}
      />
      <div className={`${BODY} lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8`}>
        <div className="grid min-w-0 content-start gap-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("gym.updates.question")}</TableHead>
                <TableHead>{t("gym.updates.thisTime")}</TableHead>
                {props.beforeDay ? (
                  <TableHead className="whitespace-normal">
                    {t("gym.updates.lastTime", { day: props.beforeDay })}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {props.answers.map((answer) => (
                <TableRow key={answer.id}>
                  <TableCell className="align-top whitespace-normal text-muted-foreground">
                    {answer.words}
                  </TableCell>
                  <TableCell className="align-top break-words whitespace-pre-line">
                    {answer.said}
                  </TableCell>
                  {props.beforeDay ? (
                    <TableCell className="align-top break-words whitespace-pre-line text-muted-foreground">
                      {answer.before ?? ""}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {photo ? (
            photo.failed ? (
              <div className="grid gap-1 rounded-md border bg-card p-4 text-sm">
                <p role="status">{t("gym.updates.photoFailed")}</p>
                <Button
                  variant="link"
                  size="inline"
                  className="min-h-11 justify-self-start"
                  onClick={photo.onReload}
                >
                  {t("gym.updates.photoReload")}
                </Button>
              </div>
            ) : photo.url ? (
              <img
                src={photo.url}
                alt={t("gym.updates.photoOf", { name: first })}
                onError={photo.onFailed}
                className="max-h-[70vh] w-full rounded-md border bg-muted object-contain"
              />
            ) : null
          ) : null}
          {props.earlier}
        </div>
        <div className="grid content-start gap-6">
          {reply !== null && !props.writing ? (
            <section className="grid gap-2">
              <Heading>{t("gym.updates.yourReply")}</Heading>
              <p className="rounded-md border bg-card p-4 text-sm break-words whitespace-pre-line">
                {reply}
              </p>
              <Button
                variant="outline"
                size="touch"
                className="justify-self-start"
                onClick={props.onWrite}
              >
                {t("gym.updates.changeReply")}
              </Button>
            </section>
          ) : (
            <Form onSubmit={props.onSend} className="grid gap-3">
              <Field need="required" missing={t("gym.updates.replyMissing")}>
                <FieldLabel>{t("gym.updates.replyTo", { name: first })}</FieldLabel>
                <Textarea
                  rows={6}
                  maxLength={2000}
                  value={props.text}
                  onChange={(event) => props.onText(event.target.value)}
                />
              </Field>
              {props.refused ? <FieldError>{props.refused}</FieldError> : null}
              <Button type="submit" size="touch" disabled={props.busy}>
                {t(reply === null ? "gym.updates.sendReply" : "gym.updates.saveReply")}
              </Button>
            </Form>
          )}
          {sessions ? (
            <section className="grid gap-2">
              <Heading>{t("gym.updates.sessions")}</Heading>
              {sessions.length ? (
                <ul className="divide-y rounded-md border text-sm">
                  {sessions.map((session) => (
                    <li key={session.key} className="flex justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 break-words">{session.name}</span>
                      <span className="shrink-0 text-muted-foreground">{session.line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{t("gym.updates.noSessions")}</p>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** The ones a client sent before, whole, under the one being read. */
export function EarlierUpdates({
  updates,
  loading,
  onShow,
}: {
  /** Null until they are asked for. */
  updates: { id: string; title: string; answers: AnswerRow[]; reply: string | null }[] | null;
  loading: boolean;
  onShow: () => void;
}) {
  if (!updates)
    return (
      <Button
        variant="outline"
        size="touch"
        className="justify-self-start"
        disabled={loading}
        onClick={onShow}
      >
        {t("gym.updates.showEarlier")}
      </Button>
    );
  return (
    <section className="grid gap-3">
      <Heading>{t("gym.updates.earlier")}</Heading>
      {updates.length ? (
        updates.map((update) => (
          <div key={update.id} className="grid gap-2 rounded-md border p-4 text-sm">
            <h3 className="font-medium">{update.title}</h3>
            <dl className="grid gap-2">
              {update.answers.map((answer) => (
                <div key={answer.id} className="grid gap-0.5">
                  <dt className="text-muted-foreground">{answer.words}</dt>
                  <dd className="break-words whitespace-pre-line">{answer.said}</dd>
                </div>
              ))}
              {update.reply ? (
                <div className="grid gap-0.5">
                  <dt className="text-muted-foreground">{t("gym.updates.yourReply")}</dt>
                  <dd className="break-words whitespace-pre-line">{update.reply}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">{t("gym.updates.noEarlier")}</p>
      )}
    </section>
  );
}

export interface MissedViewProps {
  name: string;
  /** "Missed 2 in a row". */
  line: string;
  days: UpdateRow[];
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  onExcuseAll: () => void;
  busy: boolean;
  said: Said | null;
  refused: string | null;
  onBack: () => void;
}

export function MissedView(props: MissedViewProps) {
  const first = props.name.split(/\s+/)[0] ?? props.name;
  return (
    <>
      <PageHeader
        back={<BackTo label={t("gym.updates.title")} onBack={props.onBack} />}
        title={props.name}
        description={props.line}
      />
      <div className={`${BODY} max-w-2xl`}>
        <Saying said={props.said} refused={props.refused} />
        <Form onSubmit={props.onSend} className="grid gap-3">
          <Field need="required" missing={t("gym.updates.writeMissing")}>
            <FieldLabel>{t("gym.updates.writeTo", { name: first })}</FieldLabel>
            <Textarea
              rows={4}
              maxLength={300}
              value={props.text}
              onChange={(event) => props.onText(event.target.value)}
            />
            <FieldDescription>{t("gym.updates.writeLine")}</FieldDescription>
          </Field>
          <Button type="submit" size="touch" className="justify-self-start" disabled={props.busy}>
            {t("gym.updates.sendMessage")}
          </Button>
        </Form>
        <section className="grid gap-3">
          <Heading>{t("gym.updates.weeksMissed")}</Heading>
          <UpdateRows rows={props.days} />
          {props.days.length > 1 ? (
            <Button
              variant="outline"
              size="touch"
              className="justify-self-start"
              disabled={props.busy}
              onClick={props.onExcuseAll}
            >
              {t("gym.updates.excuseAll")}
            </Button>
          ) : null}
        </section>
      </div>
    </>
  );
}
