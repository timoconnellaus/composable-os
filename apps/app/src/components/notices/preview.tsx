// What one person reads, beside the form that writes it (stage 188; mock-up:
// .kim/mockups/gym/tell-members/gym-screens.html, "Tell members"): staff's words, then for a new
// price the lines the host adds, which staff can't change (`notice.check`).
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import type { NoticeChecked } from "#/components/notices/words";

export function NoticePreview({
  message,
  text,
}: {
  message: NoticeChecked["message"] | null;
  /** It goes by text too, so the text is shown as it will read. */
  text: boolean;
}) {
  return (
    <Card data-cos="part:notice.preview">
      <CardHeader>
        <CardTitle>What they get</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm" aria-live="polite">
        {message ? (
          <>
            <div className="grid gap-2 rounded-md bg-muted p-3">
              <strong className="font-medium">{message.title}</strong>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.email}</p>
            </div>
            {text && (
              <div className="grid gap-1">
                <span className="text-muted-foreground">As a text</span>
                <p className="rounded-md bg-muted p-3 [overflow-wrap:anywhere]">{message.text}</p>
              </div>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">Your message shows here as you write it.</p>
        )}
      </CardContent>
    </Card>
  );
}
