// Build (stage 87, ADR 1090; `the-builder.html`): the business's owner and admins change how their
// app is designed (its screens) by talking to the builder. A full-screen page of its own, outside the app's frame,
// reached from the Build link the frame draws for anyone with `extensions:manage` (so no menu can
// remove it). The top bar: Build, the business, the draft with its count, History, Changes, Back
// to the app, Publish, and Build's menu (the builder's allowance this month, step 7). The chat on the left; on the right, until the preview copy arrives (step 2),
// the draft's list of changes. An editor (docs/screen-standards.md): what is in the draft is
// always shown, and nothing is live until Publish.
//
// `?ask=` carries a request the Assistant handed over: it is sent as the first message.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, HistoryIcon, ListChecksIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { BuildChanges } from "#/components/build/build-changes";
import { BuildChat, type ChangeStateOf } from "#/components/build/build-chat";
import { BuildUsageMenu } from "#/components/build/build-usage-menu";
import { HistorySheet } from "#/components/build/history-sheet";
import { PublishDialog } from "#/components/build/publish-dialog";
import { useBuildChat } from "#/components/build/use-build-chat";
import { useOp } from "#/lib/query";
import { getSession } from "#/server/session.public";

export const Route = createFileRoute("/build")({
  ssr: false,
  validateSearch: z.object({ ask: z.string().max(4_000).optional() }),
  head: () => ({ meta: [{ title: "Build" }] }),
  beforeLoad: async ({ location }) => {
    const { principal, user, packRole } = await getSession();
    if (!principal || !user) {
      throw redirect({ to: "/sign-in", search: { redirect: location.href } });
    }
    // The owner and admins only (`extensions:manage`); a fixed-role account has no such page.
    if (packRole || user.role !== "admin") throw notFound();
    return { user };
  },
  component: BuildPage,
});

function BuildPage() {
  const { user } = Route.useRouteContext();
  const { ask } = Route.useSearch();
  const navigate = useNavigate();
  const settings = useOp("settings.get", {});
  const draftQuery = useOp("build.draft", {});
  const chat = useBuildChat();
  const [publishOpen, setPublishOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const asked = useRef(false);

  const draft = draftQuery.data;
  const count = draft?.changes.length ?? 0;
  const business = settings.data?.orgName?.trim() || "your business";

  // A request the Assistant handed over (Part B): sent once, then dropped from the address.
  useEffect(() => {
    if (!ask || asked.current || !chat.state) return;
    asked.current = true;
    void navigate({ to: "/build", search: {}, replace: true });
    void chat.send(ask);
  }, [ask, chat.state, chat.send, navigate]);

  const stateOf: ChangeStateOf = (id) => {
    const change = draft?.changes.find((c) => c.id === id);
    if (!change) return "gone";
    return change.state === "failed" ? "failed" : "draft";
  };

  return (
    <div className="flex h-dvh flex-col bg-background" data-testid="build-page">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h1 className="font-semibold" data-page-title tabIndex={-1}>
          Build
        </h1>
        <span className="hidden truncate text-sm text-muted-foreground sm:inline">{business}</span>
        {count ? (
          <Badge variant="secondary" data-testid="build-draft-pill">
            Draft · {count} {count === 1 ? "change" : "changes"}
          </Badge>
        ) : null}
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(true)}>
          <HistoryIcon /> <span className="hidden sm:inline">History</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="lg:hidden"
          onClick={() => setChangesOpen(true)}
          data-testid="build-open-changes"
        >
          <ListChecksIcon /> Changes {count ? <Badge variant="outline">{count}</Badge> : null}
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link to="/">
            <ArrowLeftIcon /> <span className="hidden sm:inline">Back to the app</span>
          </Link>
        </Button>
        <Button
          size="sm"
          disabled={!count}
          onClick={() => setPublishOpen(true)}
          data-testid="build-publish"
        >
          Publish
        </Button>
        <BuildUsageMenu />
      </header>
      {notice ? (
        <p className="border-b bg-muted px-4 py-2 text-sm" role="status" data-testid="build-notice">
          {notice}
        </p>
      ) : null}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[420px_1fr]">
        <div className="flex min-h-0 flex-col lg:border-r">
          <BuildChat
            state={chat.state}
            live={chat.live}
            error={chat.error}
            me={user.id}
            stateOf={stateOf}
            onSend={(text) => void chat.send(text)}
            onStop={() => void chat.stop()}
          />
        </div>
        <section
          className="hidden min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:flex"
          aria-label="Changes in the draft"
        >
          <h2 className="font-medium">Changes in the draft</h2>
          <p className="text-sm text-muted-foreground">
            The preview of your app on a copy of your data comes next. Until then, each change is
            tried against your data as it is made, and applied when you publish.
          </p>
          <BuildChanges draft={draft} />
        </section>
      </main>
      <Sheet open={changesOpen} onOpenChange={setChangesOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Changes in the draft</SheetTitle>
            <SheetDescription>Nothing here is live until someone presses Publish.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <BuildChanges draft={draft} />
          </div>
        </SheetContent>
      </Sheet>
      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        draftChanges={count}
        onDrafted={() => setPublishOpen(true)}
      />
      {draft ? (
        <PublishDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          draft={draft}
          business={business}
          onPublished={(published) => {
            if (published.version !== null) {
              setNotice(
                `Published version ${published.version}. Everyone sees it the next time they open a page.`,
              );
            }
            void settings.refetch();
          }}
        />
      ) : null}
    </div>
  );
}
