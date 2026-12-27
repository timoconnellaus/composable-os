// Saved messages for texts (stage 98 step 4, ADR 1320 decision 15): the business's own starting
// texts and its product's starters, edited on one page. The page is the shared block
// (blocks/web-conversation): the same one a product places in its own settings.
// Kind: editor (docs/screen-standards.md, E2: each field says required or optional).
import { createFileRoute } from "@tanstack/react-router";
import { NoInboxAccess, useTextsAccess } from "#/components/inbox/access";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, readDrawn } from "#/lib/page-reads";
import { textsHooks } from "#/lib/texts";
import { SavedTexts } from "../../../../../../blocks/web-conversation/saved-texts.tsx";

export const Route = createFileRoute("/_app/inbox/saved-messages")({
  staticData: { pageWidth: "standard", skeleton: "form" },
  loader: (page) =>
    opensWith(page, [
      page.context.navPermissions.includes("texts:send") &&
        readDrawn(() => <SavedTexts texts={textsHooks} sample="Aroha" />),
    ]),
  component: SavedMessagesPage,
});

const BACK = { to: "/inbox/texts", label: "Inbox" } as const;

function SavedMessagesPage() {
  const { sends } = useTextsAccess();
  if (!sends) {
    return (
      <PageLayout title="Saved messages" back={BACK}>
        <NoInboxAccess
          what="saved messages"
          description="Admins and members read and send texts."
        />
      </PageLayout>
    );
  }
  return (
    <PageLayout title="Saved messages" back={BACK}>
      <SavedTexts texts={textsHooks} sample="Aroha" />
    </PageLayout>
  );
}
