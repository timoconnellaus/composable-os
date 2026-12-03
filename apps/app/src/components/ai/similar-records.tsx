// "Similar records" on person, organisation and deal pages (ADR 0155): record.similar's nearest
// neighbours by meaning, linked like search hits. Says so when the record is not embedded yet
// (it is indexed a moment after each write) or semantic search is not configured.
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useNavigate } from "@tanstack/react-router";
import {
  BoxIcon,
  Building2Icon,
  CheckSquareIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  SparklesIcon,
  UserIcon,
} from "lucide-react";
import { type MouseEvent, type ReactNode, useRef } from "react";
import { EmptyState } from "#/components/empty-state";
import { errorMessage, useOp } from "#/lib/query";
import { hrefFor } from "#/lib/search-adapter";

const ICON: Record<string, LucideIcon> = {
  person: UserIcon,
  organisation: Building2Icon,
  activity: MessageSquareTextIcon,
  task: CheckSquareIcon,
};

/** A link to a search hit's page, navigating in-app on a plain click. */
export function HitLink({
  hit,
  children,
}: {
  hit: { object: string; id: string };
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const href = hrefFor(hit);
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    void navigate({ href });
  }
  return (
    <a
      href={href}
      onClick={onClick}
      className="min-w-0 truncate underline-offset-2 hover:underline"
    >
      {children}
    </a>
  );
}

/** How often the card looks again while its record is not indexed, and for how long. */
export const SIMILAR_POLL_MS = 5_000;
export const SIMILAR_POLL_FOR_MS = 60_000;

/**
 * Embeddings are written just after each save: look again shortly while not indexed, for a
 * minute from when this card first saw it so. A record that is never indexed (no text, or its
 * embedding gave up) would otherwise be asked for every 5 seconds for as long as its page is
 * open (docs/cloudflare-costs.md). The minute starts again when the card is shown again.
 */
export function similarPollInterval(status: string | undefined, waitedMs: number): number | false {
  return status === "not_indexed" && waitedMs < SIMILAR_POLL_FOR_MS ? SIMILAR_POLL_MS : false;
}

export function SimilarRecordsCard({ object, id }: { object: string; id: string }) {
  // When this card (this mount) first saw the record not indexed; null while it is indexed.
  const notIndexedSince = useRef<number | null>(null);
  const similar = useOp(
    "record.similar",
    { object, id, limit: 5 },
    {
      staleTime: 30_000,
      refetchInterval: (query) => {
        const status = query.state.data?.status;
        if (status !== "not_indexed") {
          notIndexedSince.current = null;
          return false;
        }
        notIndexedSince.current ??= Date.now();
        return similarPollInterval(status, Date.now() - notIndexedSince.current);
      },
    },
  );
  const data = similar.data;
  return (
    <Card className="gap-3 py-4" data-testid="similar-records" data-status={data?.status}>
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Similar records</CardTitle>
        <CardAction>
          <SparklesIcon className="size-4 text-muted-foreground" aria-hidden />
        </CardAction>
      </CardHeader>
      <CardContent className="px-4 text-sm">
        {similar.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : similar.isError || !data ? (
          <FieldError>{errorMessage(similar.error)}</FieldError>
        ) : data.status === "unavailable" ? (
          <p className="text-muted-foreground">
            Semantic search is not configured, so similar records can't be found.
          </p>
        ) : data.status === "not_indexed" ? (
          <p className="text-muted-foreground">Not indexed yet. Check back in a moment.</p>
        ) : data.hits.length === 0 ? (
          <EmptyState
            title="Nothing similar yet"
            noFirstStep="made-elsewhere"
            description="Records like this one show here as more are added."
            className="border-0 p-2 md:p-2"
          />
        ) : (
          <ul className="grid gap-2" aria-label="Similar records">
            {data.hits.map((hit) => {
              const Icon = ICON[hit.object] ?? BoxIcon;
              return (
                <li key={`${hit.object}:${hit.id}`} className="flex min-w-0 items-start gap-2">
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="grid min-w-0">
                    <HitLink hit={hit}>{hit.title}</HitLink>
                    {hit.subtitle && (
                      <span className="truncate text-xs text-muted-foreground">{hit.subtitle}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
