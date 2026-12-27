// Campaigns (stage 103 step 7, ADR 1370 decision 13): one text written once for the people on a
// pipeline. The campaigns sent; a new one in three steps (who, the message, a check of each
// person); and a sent campaign with who it went to, who replied and who was left out.
//
// It holds no rules. The pack's `audience` lists the people on a pipeline; the host answers, for
// each, whether the text may go and why not (`campaign.check`), and decides again when it sends
// (`campaign.send`). This page chooses the people, writes the words and shows the answers.
import {
  formatDayTime,
  measureText,
  type ScreenLinks,
  TEXTS_MOST,
  type TextsHooks,
  withoutOddCharacters,
} from "@composable-os/client";
import {
  type CampaignChecked,
  type PipelinesHooks,
  refusalOf,
} from "@composable-os/pack-pipelines/client";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useId, useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { MessageWriter } from "../ui-message-writer/message-writer.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Step, StepTrack } from "../ui-step-track/step-track.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { PersonTexts } from "../web-conversation/person-texts.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "usePipelines"
  | "useAudience"
  | "useCampaignCheck"
  | "useSendCampaign"
  | "useCampaigns"
  | "useCampaign"
  | "useFollowUpPreview"
>;

type StepKey = "who" | "message" | "check";
const STEPS: { key: StepKey; name: string }[] = [
  { key: "who", name: "Who" },
  { key: "message", name: "Message" },
  { key: "check", name: "Check" },
];
/** The heading over the people a campaign does not go to. */
const LEFT_OUT = "Left out";
/** The select's value for every step of the pipeline. */
const ANY = "any";

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const when = (at: string | null) => formatDayTime(at, { weekday: "short", year: false });
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

/** What the conversation so far says about texting them now. */
function lastWith(person: CampaignChecked): string {
  if (person.recent === "replied") return "Replied, not answered";
  if (person.recent === "texted") return "Texted in the last two days";
  return person.lastTextAt ? `Last text ${when(person.lastTextAt)}` : "No texts yet";
}

function Names({
  title,
  list,
  name,
  cell,
  onOpen,
  action,
}: {
  title: string;
  list: CampaignChecked[];
  name: string;
  cell: (person: CampaignChecked) => string;
  onOpen?: (person: CampaignChecked) => void;
  /** What the button on a row says; "Look" without it. */
  action?: (person: CampaignChecked) => string;
}) {
  if (!list.length) return null;
  return (
    <section className="grid gap-2">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        {title}
        <Badge variant="secondary">{list.length}</Badge>
      </h2>
      <Table data-cos={name}>
        <TableBody>
          {list.map((person) => (
            <TableRow key={person.personId}>
              <TableCell className="font-medium">{person.name}</TableCell>
              <TableCell className="whitespace-normal text-muted-foreground">
                {cell(person)}
              </TableCell>
              {onOpen && (
                <TableCell>
                  <div className="flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => onOpen(person)}>
                      {action?.(person) ?? "Look"}
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function NewCampaign({
  pipelines,
  texts,
  onBack,
  onSent,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  onBack: () => void;
  onSent: (id: string) => void;
}) {
  const [step, setStep] = useState<StepKey>("who");
  const [name, setName] = useState("");
  const [pipelineId, setPipelineId] = useState("");
  const [stepId, setStepId] = useState(ANY);
  const [words, setWords] = useState("");
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const [look, setLook] = useState<CampaignChecked | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const nameId = useId();
  const wordsId = useId();
  const formId = useId();

  const list = pipelines.usePipelines();
  const boards = list.data?.items ?? [];
  const pipeline = boards.find((p) => p.id === pipelineId) ?? boards[0];
  const audience = pipelines.useAudience(
    {
      ...(pipeline ? { pipelineId: pipeline.id } : {}),
      ...(stepId !== ANY ? { stepId } : {}),
    },
    !!pipeline,
  );
  const named = audience.data?.people ?? [];
  const ids = named.map((p) => p.id);
  const about = new Map(named.map((p) => [p.id, p.about]));
  const withMobile = named.filter((p) => p.mobile);
  const shown = withMobile.length ? withMobile[at % withMobile.length] : undefined;
  const preview = pipelines.useFollowUpPreview(step === "message" ? words : "", shown?.id);
  const saved = texts.useSavedTexts?.();
  const check = pipelines.useCampaignCheck(
    { words, people: ids, leaveOut: leftOut },
    step === "check",
  );
  const send = pipelines.useSendCampaign();

  const checked = check.data?.people ?? [];
  const going = checked.filter((p) => p.goes);
  const inConversation = going.filter((p) => p.recent);
  const rest = going.filter((p) => !p.recent);
  const out = checked.filter((p) => !p.goes);
  const quietUntil = check.data?.quietUntil ?? null;

  const why =
    step === "who"
      ? !named.length
        ? "No one is on this step"
        : ""
      : step === "message"
        ? preview.data?.tooLong
          ? "Shorten the text"
          : ""
        : !check.data
          ? ""
          : quietUntil
            ? `It is quiet hours for texts until ${when(quietUntil)}`
            : !going.length
              ? "No one can get it"
              : "";

  async function onSend() {
    setRefused(null);
    try {
      const sent = await send.mutateAsync({
        name: name.trim(),
        words: words.trim(),
        people: ids,
        leaveOut: leftOut,
      });
      onSent(sent.id);
    } catch (error) {
      const refusal = refusalOf(error);
      setRefused(
        refusal?.code === "conflict" && refusal.message
          ? refusal.message
          : "The campaign could not be sent. Try again soon.",
      );
    }
  }

  const index = STEPS.findIndex((s) => s.key === step);
  return (
    <div className="flex flex-col">
      <PageHeader
        title={name.trim() || "New campaign"}
        back={
          <PageBack onClick={onBack}>
            <PageBackMark />
            Campaigns
          </PageBack>
        }
      />
      <div className="grid gap-5 p-4 sm:p-6">
        <StepTrack
          data-cos="part:pipelines.campaign.steps"
          steps={STEPS.map((s, i) => (
            <Step
              key={s.key}
              number={String(i + 1)}
              name={s.name}
              state={i < index ? "done" : i === index ? "current" : "planned"}
            />
          ))}
        />
        {step === "who" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Form
              id={formId}
              className="grid content-start gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setStep("message");
              }}
            >
              <Field need="required" missing="Name the campaign">
                <FieldLabel htmlFor={nameId}>Campaign name</FieldLabel>
                <Input
                  id={nameId}
                  value={name}
                  maxLength={120}
                  placeholder="Only you see this"
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Send to</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  <Select
                    value={pipeline?.id ?? ""}
                    onValueChange={(next) => {
                      setPipelineId(next);
                      setStepId(ANY);
                      setLeftOut([]);
                    }}
                  >
                    <SelectTrigger aria-label="Pipeline" className="min-w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {boards.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={stepId}
                    onValueChange={(next) => {
                      setStepId(next);
                      setLeftOut([]);
                    }}
                  >
                    <SelectTrigger aria-label="Step" className="min-w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Any step</SelectItem>
                      {(pipeline?.steps ?? [])
                        .filter((s) => s.type === "open")
                        .map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </Field>
            </Form>
            <section className="grid content-start gap-2">
              <h2 className="flex items-center gap-2 text-sm font-medium">
                On it now
                <Badge variant="secondary">{named.length}</Badge>
              </h2>
              {audience.data && !named.length && <EmptyState title="No one is on this step" />}
              {named.length > 0 && (
                <Table data-cos="list:pipelines.campaign.audience">
                  <TableBody>
                    {named.map((person) => (
                      <TableRow key={person.id}>
                        <TableCell className="font-medium">{person.name}</TableCell>
                        <TableCell className="text-muted-foreground">{person.about}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {audience.data?.more && (
                <p className="text-[0.8125rem] text-muted-foreground">
                  More people are on it than one campaign takes. Choose a step.
                </p>
              )}
            </section>
          </div>
        )}
        {step === "message" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Form
              id={formId}
              onSubmit={(event) => {
                event.preventDefault();
                setStep("check");
              }}
            >
              <Field need="required" missing="Write the text" empty={!words.trim()}>
                <FieldLabel htmlFor={wordsId}>Text</FieldLabel>
                <MessageWriter
                  alone
                  fieldId={wordsId}
                  value={words}
                  onValueChange={setWords}
                  label="Text"
                  placeholder="Write the text"
                  count={measureText(preview.data?.text ?? words)}
                  most={TEXTS_MOST}
                  many
                  onTakeOut={() => setWords(withoutOddCharacters(words))}
                  details={saved?.data?.details ?? [{ key: "first name" }]}
                  saved={(saved?.data?.items ?? []).map((s) => ({
                    id: s.id,
                    name: s.name,
                    words: s.words,
                  }))}
                />
              </Field>
            </Form>
            {shown && (
              <section className="grid content-start gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-medium">As {first(shown.name)} gets it</h2>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {(at % withMobile.length) + 1} of {withMobile.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Person before"
                    onClick={() => setAt((n) => (n - 1 + withMobile.length) % withMobile.length)}
                  >
                    <ChevronLeftIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Next person"
                    onClick={() => setAt((n) => (n + 1) % withMobile.length)}
                  >
                    <ChevronRightIcon />
                  </Button>
                </div>
                {preview.data && (
                  <p
                    className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line"
                    data-cos="part:pipelines.campaign.preview"
                  >
                    {preview.data.text}
                  </p>
                )}
                {preview.data && preview.data.missing.length > 0 && (
                  <FieldError>
                    There is no {preview.data.missing.join(" or ")} to put in this text.
                  </FieldError>
                )}
              </section>
            )}
          </div>
        )}
        {step === "check" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="grid content-start gap-5">
              {check.isPending && <PageSkeleton inPage shape="list" label="the check" />}
              {!check.isPending && !check.data && (
                <FieldError>The people could not be checked. Try again soon.</FieldError>
              )}
              <Names
                title="In a conversation with you now"
                list={inConversation}
                name="list:pipelines.campaign.inConversation"
                cell={lastWith}
                onOpen={setLook}
              />
              <Names
                title={inConversation.length ? "Everyone else it goes to" : "Goes to"}
                list={rest}
                name="list:pipelines.campaign.goesTo"
                cell={lastWith}
                onOpen={setLook}
              />
              <Names
                title={LEFT_OUT}
                list={out}
                name="list:pipelines.campaign.leftOut"
                cell={(person) => person.why ?? ""}
                action={(person) => (person.reason === "left_out" ? "Put back" : "Look")}
                onOpen={(person) =>
                  person.reason === "left_out"
                    ? setLeftOut((ids) => ids.filter((id) => id !== person.personId))
                    : setLook(person)
                }
              />
            </div>
            {check.data && going.length > 0 && (
              <section className="grid content-start gap-3">
                <h2 className="text-sm font-medium">The text</h2>
                <p
                  className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line"
                  data-cos="part:pipelines.campaign.text"
                >
                  {going[0]?.text}
                </p>
                <DetailItem label="Goes to" value={people(going.length)} />
                <DetailItem
                  label="Each"
                  value={`${check.data.texts} ${check.data.texts === 1 ? "text" : "texts"} at most`}
                />
              </section>
            )}
          </div>
        )}
        {refused && <FieldError>{refused}</FieldError>}
      </div>
      <div
        className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-background px-4 py-3 sm:px-6"
        data-cos="part:pipelines.saveBar"
      >
        <span className="text-sm text-muted-foreground" data-cos="part:pipelines.missing">
          {why || (step === "check" ? "A sent campaign cannot be taken back." : "")}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {step !== "who" && (
            <Button variant="outline" onClick={() => setStep(step === "check" ? "message" : "who")}>
              Back
            </Button>
          )}
          {step === "check" ? (
            <Button disabled={!!why || !check.data || send.isPending} onClick={() => void onSend()}>
              Send text to {people(going.length)}
            </Button>
          ) : (
            <Button type="submit" form={formId} disabled={!!why}>
              {step === "who" ? "Next: message" : "Next: check"}
            </Button>
          )}
        </div>
      </div>
      {look && (
        <ItemSheet
          open
          onOpenChange={(open) => !open && setLook(null)}
          title={look.name}
          className="sm:max-w-120"
          footer={
            look.goes ? (
              <Button
                variant="outline"
                onClick={() => {
                  setLeftOut((ids) => [...ids, look.personId]);
                  setLook(null);
                }}
              >
                Leave {first(look.name)} out
              </Button>
            ) : undefined
          }
        >
          <PersonTexts
            className="min-h-0 flex-1"
            texts={texts}
            personId={look.personId}
            detail={about.get(look.personId) ?? ""}
            head={false}
          />
        </ItemSheet>
      )}
    </div>
  );
}

function SentCampaign({
  pipelines,
  id,
  onBack,
}: {
  pipelines: Hooks;
  id: string;
  onBack: () => void;
}) {
  const campaign = pipelines.useCampaign(id);
  const data = campaign.data;
  const went = data?.people.filter((p) => p.outcome === "sent" || p.outcome === "pending") ?? [];
  const out = data?.people.filter((p) => p.outcome === "left_out" || p.outcome === "failed") ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title={data?.name ?? "Campaign"}
        description={
          data
            ? `Text, sent ${when(data.sentAt)}${data.sentBy ? ` by ${data.sentBy}` : ""}`
            : undefined
        }
        back={
          <PageBack onClick={onBack}>
            <PageBackMark />
            Campaigns
          </PageBack>
        }
      />
      <div className="grid gap-5 p-4 sm:p-6">
        {campaign.isPending && <PageSkeleton shape="record" label="the campaign" />}
        {!campaign.isPending && !data && (
          <FieldError>The campaign could not be loaded. Try again soon.</FieldError>
        )}
        {data && (
          <>
            <div
              className="grid grid-cols-2 gap-4 sm:grid-cols-4"
              data-cos="part:pipelines.campaign.stats"
            >
              <DetailItem label="Sent" value={String(data.sent)} />
              {data.pending > 0 && <DetailItem label="Still going" value={String(data.pending)} />}
              <DetailItem label="Replied" value={String(data.replied)} />
              <DetailItem label="Asked for no texts" value={String(data.stopped)} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="grid content-start gap-5">
                {went.length > 0 && (
                  <section className="grid gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-medium">
                      Sent to
                      <Badge variant="secondary">{went.length}</Badge>
                    </h2>
                    <Table data-cos="list:pipelines.campaign.sentTo">
                      <TableBody>
                        {went.map((person) => (
                          <TableRow key={person.personId}>
                            <TableCell className="font-medium">{person.name}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {person.outcome === "pending"
                                ? "Still going"
                                : person.replied
                                  ? "Replied"
                                  : ""}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </section>
                )}
                {out.length > 0 && (
                  <section className="grid gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-medium">
                      {LEFT_OUT}
                      <Badge variant="secondary">{out.length}</Badge>
                    </h2>
                    <Table data-cos="list:pipelines.campaign.leftOut">
                      <TableBody>
                        {out.map((person) => (
                          <TableRow key={person.personId}>
                            <TableCell className="font-medium">{person.name}</TableCell>
                            <TableCell className="whitespace-normal text-muted-foreground">
                              {person.why}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </section>
                )}
              </div>
              <section className="grid content-start gap-2">
                <h2 className="text-sm font-medium">The text</h2>
                <p
                  className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line"
                  data-cos="part:pipelines.campaign.text"
                >
                  {data.words}
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function PipelinesCampaigns({
  pipelines,
  texts,
  links,
  recordId,
}: {
  pipelines: Hooks;
  texts: TextsHooks;
  links?: ScreenLinks;
  /** The campaign shown (`?record=`); the list without one. */
  recordId?: string;
}) {
  const [view, setView] = useState<"list" | "new" | { id: string }>(
    recordId ? { id: recordId } : "list",
  );
  const list = pipelines.useCampaigns();
  if (view === "new") {
    return (
      <NewCampaign
        pipelines={pipelines}
        texts={texts}
        onBack={() => setView("list")}
        onSent={(id) => {
          void list.refetch?.();
          setView({ id });
        }}
      />
    );
  }
  if (view !== "list") {
    return <SentCampaign pipelines={pipelines} id={view.id} onBack={() => setView("list")} />;
  }
  const items = list.data?.items ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Campaigns"
        count={<PageCount value={list.data ? items.length : undefined} />}
        actions={<Button onClick={() => setView("new")}>New campaign</Button>}
      />
      <div className="grid gap-3 p-4 sm:p-6">
        {list.isPending && <PageSkeleton shape="table" label="campaigns" />}
        {!list.isPending && !list.data && (
          <FieldError>The campaigns could not be loaded. Try again soon.</FieldError>
        )}
        {list.data && !items.length && (
          <EmptyState
            title="No campaigns yet"
            action={
              links ? (
                <Button asChild variant="outline">
                  <a href={links.screen("board")}>Open the pipelines</a>
                </Button>
              ) : undefined
            }
          />
        )}
        {items.length > 0 && (
          <Table data-cos="list:pipelines.campaigns">
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Went to</TableHead>
                <TableHead>{LEFT_OUT}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell>{when(item.sentAt)}</TableCell>
                  <TableCell>{people(item.sent + item.pending)}</TableCell>
                  <TableCell>{item.leftOut + item.failed}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button size="sm" variant="outline" onClick={() => setView({ id: item.id })}>
                        Open
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
