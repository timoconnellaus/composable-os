// Build (stage 87, ADR 1090; `the-builder.html`): the business's owner and admins change how their
// app is designed (its screens) by talking to the builder. A full-screen page of its own, outside the app's frame,
// reached from the Build link the frame draws for anyone with `extensions:manage` (so no menu can
// remove it). The top bar: Build, the business and the product it started from, the draft with its
// count, History, Changes, Back to the app, Publish, and Build's menu (the builder's allowance this
// month, step 7); on a phone one row of Build, the draft and Publish, the rest in the menu. The chat on
// the left; on the right the preview, the business's app on its draft's copy (step 2,
// `BuildPreview`). On a phone Chat and Preview are two tabs. Pointing at something in the preview
// (step 6) puts a chip in the message box, and on a phone goes back to the chat. An editor
// (docs/screen-standards.md): what is in the draft is always shown, and nothing is live until
// Publish.
//
// `?ask=` carries a request the Assistant handed over: it is sent as the first message.

import { plural } from "@composable-os/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { DropdownMenuItem } from "@composable-os/ui/components/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, HistoryIcon, ListChecksIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { BuildChanges } from "#/components/build/build-changes";
import { BuildChat, type ChangeStateOf } from "#/components/build/build-chat";
import { BuildPreview } from "#/components/build/build-preview";
import { BuildUsageMenu } from "#/components/build/build-usage-menu";
import { HistorySheet } from "#/components/build/history-sheet";
import { PublishDialog } from "#/components/build/publish-dialog";
import { useBuildChat } from "#/components/build/use-build-chat";
import { currentProductName } from "#/components/product-name";
import { MAX_POINTED, type Pointed } from "#/lib/point";
import { useOp } from "#/lib/query";
import { getSession } from "#/server/session.public";

export const Route = createFileRoute("/build")({
  ssr: false,
  validateSearch: z.object({ ask: z.string().max(4_000).optional() }),
  head: () => ({ meta: [{ title: "Build" }] }),
  beforeLoad: async ({ location }) => {
    const { principal, user, build } = await getSession();
    if (!principal || !user) {
      throw redirect({ to: "/sign-in", search: { redirect: location.href } });
    }
    // The owner and admins only (`extensions:manage`), where the product has Build (ADR 1420); a
    // fixed-role account, and a business whose product turns Build off, has no such page.
    if (!build) throw notFound();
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
  const [tab, setTab] = useState<"chat" | "preview">("chat");
  const [pointed, setPointed] = useState<Pointed[]>([]);
  const asked = useRef(false);
  const onPointed = useCallback((next: Pointed) => {
    setPointed((current) =>
      current.some((p) => p.label === next.label)
        ? current
        : [...current, next].slice(-MAX_POINTED),
    );
    setTab("chat");
  }, []);

  const draft = draftQuery.data;
  const count = draft?.changes.length ?? 0;
  // The business's name (Settings' organisation name, else the deployment's label) and the product
  // it started from, as `build.draft` answers them; the settings' name while the draft loads.
  const business = draft?.business.name ?? (settings.data?.orgName?.trim() || currentProductName());
  const startedFrom = draft?.business.startedFrom ?? null;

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
      {/* One row at every width: on a phone, Build, the draft and Publish, with History, Changes
          and Back to the app in the menu (`the-builder-on-a-phone.html`). */}
      <header className="flex shrink-0 items-center gap-2 border-b px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h1 className="font-semibold" data-page-title tabIndex={-1}>
          Build
        </h1>
        <span
          className="hidden min-w-0 truncate text-sm text-muted-foreground sm:inline"
          data-testid="build-business"
        >
          {business}
          {startedFrom ? ` · started from ${startedFrom}` : ""}
        </span>
        {count ? (
          <Badge variant="secondary" className="shrink-0" data-testid="build-draft-pill">
            <span className="max-sm:hidden">Draft · </span>
            {plural(count, "change")}
          </Badge>
        ) : null}
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          className="max-sm:hidden"
          onClick={() => setHistoryOpen(true)}
        >
          <HistoryIcon /> History
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="max-sm:hidden"
          onClick={() => setChangesOpen(true)}
          data-testid="build-open-changes"
        >
          <ListChecksIcon /> Changes {count ? <Badge variant="outline">{count}</Badge> : null}
        </Button>
        <Button variant="outline" size="sm" className="max-sm:hidden" asChild>
          <Link to="/">
            <ArrowLeftIcon /> Back to the app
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
        <BuildUsageMenu
          phoneItems={
            <>
              <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
                <HistoryIcon /> History
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setChangesOpen(true)}>
                <ListChecksIcon /> Changes{count ? ` (${count})` : ""}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/">
                  <ArrowLeftIcon /> Back to the app
                </Link>
              </DropdownMenuItem>
            </>
          }
        />
      </header>
      {notice ? (
        <p className="border-b bg-muted px-4 py-2 text-sm" role="status" data-testid="build-notice">
          {notice}
        </p>
      ) : null}
      {/* On a phone, Chat and Preview are two tabs under the top bar (Publish stays in it). */}
      <Tabs
        value={tab}
        onValueChange={(next) => setTab(next as "chat" | "preview")}
        className="shrink-0 border-b px-4 py-2 lg:hidden"
      >
        <TabsList className="w-full">
          <TabsTrigger value="chat" data-testid="build-tab-chat">
            Chat
          </TabsTrigger>
          <TabsTrigger value="preview" data-testid="build-tab-preview">
            Preview
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[420px_1fr]">
        <div
          className={cn("min-h-0 flex-col lg:flex lg:border-r", tab === "chat" ? "flex" : "hidden")}
        >
          <BuildChat
            state={chat.state}
            live={chat.live}
            error={chat.error}
            me={user.id}
            stateOf={stateOf}
            pointed={pointed}
            onUnpoint={(index) => setPointed((current) => current.filter((_, i) => i !== index))}
            onSend={(text) => {
              void chat.send(text, pointed);
              setPointed([]);
            }}
            onStop={() => void chat.stop()}
            onSeePreview={() => setTab("preview")}
          />
        </div>
        <section
          className={cn(
            "min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:flex",
            tab === "preview" ? "flex" : "hidden",
          )}
          aria-label="Preview"
        >
          <BuildPreview made={draft?.draft?.copy?.made ?? []} onPointed={onPointed} />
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
