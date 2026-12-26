// The photo of a card someone sent with their proof (stage 170, ADR 2301), for staff who check them:
// the picture, opened large in a new tab, or the file's link when it is a PDF. The host gives an
// address for this person alone, for a few minutes, and deletes the photo once it is answered.
import { useOp } from "#/lib/query";

export function ProofCard({ id, whose }: { id: string; whose: string }) {
  const opened = useOp("photo.open", { ids: [id] }, { staleTime: 4 * 60_000 });
  const photo = opened.data?.items[0];
  if (opened.isPending) return null;
  if (!photo) {
    return (
      <p className="text-sm text-muted-foreground">
        The photo can't be opened. Ask to see the card.
      </p>
    );
  }
  return (
    <a
      href={photo.url}
      target="_blank"
      rel="noreferrer"
      className="w-fit font-medium underline-offset-4 hover:underline max-md:py-2"
    >
      {photo.smallUrl ? (
        <img
          src={photo.smallUrl}
          alt={`${whose} card. Open it larger`}
          className="max-h-64 rounded-md border border-border"
        />
      ) : (
        "Open the file they sent"
      )}
    </a>
  );
}
