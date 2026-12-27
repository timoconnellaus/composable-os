// The Inbox's texts (stage 98 step 4, ADR 1320): everyone the business has texts with, and the
// open person's whole history with the box under it. The page is the shared block
// (blocks/web-conversation, `TextsInbox`), the same one a product places in its own menu; the
// person open lives in `?person=`, so a link lands on their chat.
// Kind: list and detail (docs/screen-standards.md); rules U6 (plain words), U13 (empty states).
import { Button } from "@composable-os/ui/components/button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookmarkIcon, UserIcon } from "lucide-react";
import { NoInboxAccess, useTextsAccess } from "#/components/inbox/access";
import { InboxTabs } from "#/components/inbox/tabs";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, readDrawn } from "#/lib/page-reads";
import { textsHooks } from "#/lib/texts";
import { TextsInbox } from "../../../../../../blocks/web-conversation/texts-inbox.tsx";

export const Route = createFileRoute("/_app/inbox/texts")({
  staticData: { pageWidth: "wide", skeleton: "list" },
  validateSearch: (search: Record<string, unknown>): { person?: string } =>
    typeof search.person === "string" && search.person.startsWith("per_")
      ? { person: search.person }
      : {},
  loaderDeps: ({ search }) => ({ person: search.person }),
  loader: (page) =>
    opensWith(page, [
      page.context.navPermissions.includes("texts:read") &&
        readDrawn(() => (
          <TextsInbox texts={textsHooks} personId={page.deps.person ?? null} onOpen={() => {}} />
        )),
    ]),
  component: TextsPage,
});

function TextsPage() {
  const { person } = Route.useSearch();
  const navigate = useNavigate({ from: "/inbox/texts" });
  const { reads, sends } = useTextsAccess();

  if (!reads) {
    return (
      <PageLayout title="Inbox" tabs={<InboxTabs value="texts" />}>
        <NoInboxAccess what="texts" description="Admins and members read and send texts." />
      </PageLayout>
    );
  }
  return (
    <PageLayout
      title="Inbox"
      scroll="none"
      tabs={<InboxTabs value="texts" />}
      actions={
        sends ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/inbox/saved-messages">
              <BookmarkIcon />
              Saved messages
            </Link>
          </Button>
        ) : undefined
      }
    >
      <TextsInbox
        texts={textsHooks}
        personId={person ?? null}
        onOpen={(id) => void navigate({ search: id ? { person: id } : {} })}
        onEditSaved={sends ? () => void navigate({ to: "/inbox/saved-messages" }) : undefined}
        personActions={(id) => (
          <Button asChild variant="ghost" size="icon-sm">
            <Link
              to="/people/$id"
              params={{ id }}
              aria-label="Open this person"
              title="Open this person"
            >
              <UserIcon />
            </Link>
          </Button>
        )}
      />
    </PageLayout>
  );
}
