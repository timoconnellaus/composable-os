// Follow-ups coming up, sent and not sent (stage 103 step 5, ADR 1370): what the host has lined
// up for every card, what went, and what did not go with why. A text waiting for a person is sent
// from here or from its card.
import { formatDayTime, type ScreenLinks } from "@composable-os/client";
import {
  capital,
  type FollowUp,
  followUpWords,
  type PipelinesHooks,
  type PipelinesWords,
  pipelinesWords,
  whyWords,
} from "@composable-os/pack-pipelines/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";

type Hooks = Pick<PipelinesHooks, "useFollowUps" | "useSendFollowUp" | "useSkipFollowUp">;
type Tab = "coming" | "sent" | "not_sent";

const when = (at: string | null) => formatDayTime(at, { weekday: "short", year: false });
const brief = (words: string) => (words.length > 70 ? `${words.slice(0, 69).trimEnd()}…` : words);

function last(item: FollowUp, tab: Tab, words: PipelinesWords): string {
  if (tab === "sent") return when(item.settledAt);
  if (tab === "not_sent") return whyWords(item, words);
  return item.held ? "Waiting to be sent" : when(item.waitUntil ?? item.dueAt);
}

export function FollowUpsLog({
  pipelines,
  links,
  words: given,
}: {
  pipelines: Hooks;
  links?: ScreenLinks;
  /** The product's own words for this pack's screens (`pipelines.<key>`). */
  words?: Readonly<Record<string, string>>;
}) {
  const words = pipelinesWords(given);
  const [tab, setTab] = useState<Tab>("coming");
  const list = pipelines.useFollowUps({ tab, limit: 100 });
  const send = pipelines.useSendFollowUp();
  const skip = pipelines.useSkipFollowUp();
  const [refused, setRefused] = useState<string | null>(null);
  const items = list.data?.items ?? [];
  const busy = send.isPending || skip.isPending;

  async function run(what: () => Promise<{ why?: string | null; status?: string }>) {
    setRefused(null);
    try {
      const done = await what();
      if (done.status === "not_sent") setRefused(done.why ?? "It was not sent.");
      await list.refetch?.();
    } catch {
      setRefused("That could not be done. Try again soon.");
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Follow-ups"
        count={<PageCount value={list.data ? items.length : undefined} capped={list.data?.more} />}
        back={
          links ? (
            <PageBack href={links.screen("board")}>
              <PageBackMark />
              {words.title}
            </PageBack>
          ) : undefined
        }
        tabs={
          <Tabs
            value={tab}
            onValueChange={(next) => {
              setTab(next as Tab);
              setRefused(null);
            }}
          >
            <TabsList variant="line">
              <TabsTrigger value="coming">Coming up</TabsTrigger>
              <TabsTrigger value="sent">Sent</TabsTrigger>
              <TabsTrigger value="not_sent">Not sent</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <div className="grid gap-3 p-4 sm:p-6">
        {list.isPending && <PageSkeleton shape="table" label="follow-ups" />}
        {!list.isPending && !list.data && (
          <FieldError>The follow-ups could not be loaded. Try again soon.</FieldError>
        )}
        {refused && <FieldError>{refused}</FieldError>}
        {list.data && !items.length && <EmptyState title="Nothing here" />}
        {items.length > 0 && (
          <Table data-cos="list:pipelines.followUpsLog">
            <TableHeader>
              <TableRow>
                <TableHead>{capital(words.person)}</TableHead>
                <TableHead>Follow-up</TableHead>
                <TableHead>Step</TableHead>
                <TableHead>{tab === "coming" ? "Due" : tab === "sent" ? "Sent" : "Why"}</TableHead>
                {tab === "coming" && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.personName}</TableCell>
                  <TableCell className="whitespace-normal">
                    {item.kind === "text" ? "Text" : "Task"}: {brief(followUpWords(item))}
                  </TableCell>
                  <TableCell>{item.label}</TableCell>
                  <TableCell className="whitespace-normal">{last(item, tab, words)}</TableCell>
                  {tab === "coming" && (
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        {item.held && item.kind === "text" && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void run(() => send.mutateAsync({ id: item.id }))}
                          >
                            Send
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await skip.mutateAsync({ id: item.id });
                              return {};
                            })
                          }
                        >
                          Skip
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
