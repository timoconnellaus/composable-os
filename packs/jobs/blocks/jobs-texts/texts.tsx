// The office's texts with customers and tenants (stage 98 step 5, ADR 1320): everyone the
// business has texts with and each person's whole history, and the page its saved messages are
// edited on. Both are the shared conversation block (blocks/web-conversation); this names the
// moments a Jobs screen starts the box written, and nothing here knows the trade: no message
// names a plumber or an electrician.
//
// The host gives every staff screen the texts hooks as `texts` (the host decides each call:
// admins and members read and send; a technician's account is refused).
import type { ScreenLinks, TextsHooks } from "@composable-os/client";
import { JOBS_TEXT_MOMENTS } from "@composable-os/pack-jobs/client";
import { UserIcon } from "lucide-react";
import { Button } from "../ui-button/button.tsx";
import { SavedTexts } from "../web-conversation/saved-texts.tsx";
import { TextsInbox } from "../web-conversation/texts-inbox.tsx";

/** Everyone the business has texts with, and the open person's chat. */
export function JobsTexts({ texts, links }: { texts: TextsHooks; links?: ScreenLinks }) {
  return (
    <TextsInbox
      className="h-[calc(100dvh-12rem)] min-h-96"
      texts={texts}
      onEditSaved={links ? () => links.go(links.screen("savedMessages")) : undefined}
      personActions={
        links
          ? (id) => (
              <Button asChild variant="ghost" size="icon-sm">
                <a
                  href={links.record("person", id)}
                  aria-label="Open this person"
                  title="Open this person"
                >
                  <UserIcon />
                </a>
              </Button>
            )
          : undefined
      }
    />
  );
}

/** Saved messages, in Jobs settings: the business's own and the starters, with their moments. */
export function JobsSavedMessages({ texts }: { texts: TextsHooks }) {
  return <SavedTexts texts={texts} sample="Sam" moments={[...JOBS_TEXT_MOMENTS]} />;
}
