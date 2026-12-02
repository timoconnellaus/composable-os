// Build's preview (stage 87 step 2, ADR 1090 decision 4 and Part C, `the-builder.html`): the
// business's real app, on its draft's copy of its data, in a frame on its preview hostname. Above
// it: who to see it as (Owner, Staff, Customer: the admin, and a sample staff member and customer
// that exist only in the copy), desktop or phone width, and Refresh (a new copy from today's data,
// the draft replayed on it). What the draft made is outlined in the frame until it is published,
// and what the preview would have sent is listed under it: nothing sends from a draft.
//
// Point (step 6, Part I): the 📍 toggle over the frame turns pointing on. The frame outlines what
// can be pointed at, by the names the page knows, and a click there comes back here as those names
// (`onPointed`), for a chip in the message box.
//
// The frame talks to this page by `postMessage` between the two known origins only: this page
// sends the frame the ids to outline, a new ticket before the last one lapses and pointing on or
// off, always to the frame's own origin; it takes what was pointed at only from the frame's window
// at that origin, and only in the shape `pointedSchema` allows.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Toggle } from "@composable-os/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { MapPinIcon, MonitorIcon, RefreshCwIcon, SmartphoneIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Pointed, pointedSchema } from "#/lib/point";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

/** What the preview frame's bridge (`PreviewBridge`) accepts from Build. */
export const PREVIEW_MESSAGE = "cos-build-preview";

const VIEWERS = [
  { value: "owner", label: "Owner" },
  { value: "staff", label: "Staff" },
  { value: "customer", label: "Customer" },
] as const;
type Viewer = (typeof VIEWERS)[number]["value"];

/** A ticket is good for 15 minutes: a new one is sent to the frame well before. */
const RENEW_MS = 10 * 60_000;

/**
 * What the frame sent, when it is from the frame's window at the frame's origin and in our shape:
 * something pointed at, pointing ended there (Escape), or the frame's page is listening. Anything
 * else is ignored.
 */
export function fromFrame(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: MessageEventSource | null | undefined,
  origin: string | null,
): { pointed: Pointed } | { pointing: false } | { ready: true } | null {
  if (!frame || !origin || event.source !== frame || event.origin !== origin) return null;
  const data = event.data as {
    type?: unknown;
    pointed?: unknown;
    pointing?: unknown;
    ready?: unknown;
  } | null;
  if (data?.type !== PREVIEW_MESSAGE) return null;
  if (data.ready === true) return { ready: true };
  if (data.pointing === false) return { pointing: false };
  const pointed = pointedSchema.safeParse(data.pointed);
  return pointed.success ? { pointed: pointed.data } : null;
}

export function BuildPreview({
  made,
  onPointed,
}: {
  made: readonly string[];
  /** Something pointed at in the frame, for a chip in the message box. */
  onPointed: (pointed: Pointed) => void;
}) {
  const [viewer, setViewer] = useState<Viewer>("owner");
  const [pointing, setPointing] = useState(false);
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  // The frame's address, kept while the viewer stays: a renewed ticket is posted to the frame,
  // which signs itself in again without leaving its page.
  const [src, setSrc] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const preview = useOp(
    "build.preview",
    { viewer, to: "/" },
    { refetchInterval: RENEW_MS, refetchOnWindowFocus: false, staleTime: RENEW_MS },
  );
  const sent = useOp("build.wouldHaveSent", {}, { refetchInterval: 15_000 });
  const refresh = useOpMutation("build.refresh", { invalidates: ["build."] });

  const url = preview.data?.url ?? null;
  // A new copy (after Publish, Refresh or Undo filled one) is opened afresh; otherwise the frame
  // keeps its page and only its ticket is renewed.
  const filledAt = preview.data?.filledAt ?? null;
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    if (filledAt !== shown) {
      setShown(filledAt);
      setSrc(url);
      return;
    }
    setSrc((current) => current ?? url);
  }, [url, filledAt, shown]);

  const origin = src ? new URL(src).origin : null;
  const post = useCallback(
    (message: Record<string, unknown>) => {
      if (!origin) return;
      frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, ...message }, origin);
    },
    [origin],
  );
  // A renewed ticket for the same viewer, to the frame, before the one it holds lapses.
  useEffect(() => {
    if (url && src && url !== src) post({ ticket: url });
  }, [url, src, post]);
  const outline = useCallback(() => post({ outline: [...made] }), [post, made]);
  useEffect(outline, [outline]);
  // Pointing on or off, to the frame (and again when a new page loads in it).
  const point = useCallback(() => post({ point: pointing }), [post, pointing]);
  useEffect(point, [point]);
  const loaded = useCallback(() => {
    outline();
    point();
  }, [outline, point]);
  // What the frame sent: from the frame's window at its origin only. A page that has started
  // listening is sent the outlines and pointing again.
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      const message = fromFrame(event, frame.current?.contentWindow, origin);
      if (!message) return;
      if ("ready" in message) return loaded();
      setPointing(false);
      if ("pointed" in message) onPointed(message.pointed);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [origin, onPointed, loaded]);
  // Escape on this page stops pointing too (the frame hears it only when it has the focus).
  useEffect(() => {
    if (!pointing) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPointing(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pointing]);

  const choose = (next: string) => {
    if (!next || next === viewer) return;
    setPointing(false);
    setSrc(null);
    setViewer(next as Viewer);
  };
  const again = () => {
    refresh.mutate(
      {},
      {
        onSuccess: () => {
          setSrc(null);
          void preview.refetch();
        },
      },
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="build-preview">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={viewer}
          onValueChange={choose}
          aria-label="See the preview as"
        >
          {VIEWERS.map((v) => (
            <ToggleGroupItem key={v.value} value={v.value} data-testid={`build-viewer-${v.value}`}>
              {v.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={width}
          onValueChange={(next) => next && setWidth(next as "desktop" | "phone")}
          aria-label="Width"
        >
          <ToggleGroupItem value="desktop" aria-label="Desktop" data-testid="build-width-desktop">
            <MonitorIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="phone" aria-label="Phone" data-testid="build-width-phone">
            <SmartphoneIcon />
          </ToggleGroupItem>
        </ToggleGroup>
        <Toggle
          size="sm"
          variant="outline"
          pressed={pointing}
          onPressedChange={setPointing}
          disabled={!src}
          aria-label="Point at something"
          title="Point at something in the preview to talk about it"
          data-testid="build-point"
        >
          <MapPinIcon /> <span className="max-sm:sr-only">Point</span>
        </Toggle>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={again}
          disabled={refresh.isPending}
          data-testid="build-refresh"
        >
          <RefreshCwIcon className={cn(refresh.isPending && "animate-spin")} />
          Refresh
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" data-testid="build-preview-hint">
        {pointing
          ? "Click what you want to talk about. Esc stops pointing."
          : "Your app on a copy of your data. New things are outlined until you publish; nothing sends from here."}
      </p>
      {preview.error ? (
        <p className="text-sm text-muted-foreground" data-testid="build-preview-unavailable">
          {errorMessage(preview.error)}
        </p>
      ) : null}
      {refresh.error ? (
        <p className="text-sm text-muted-foreground">{errorMessage(refresh.error)}</p>
      ) : null}
      <div className="flex min-h-[24rem] flex-1 justify-center overflow-auto rounded-lg border bg-muted">
        {src ? (
          <iframe
            ref={frame}
            key={src}
            src={src}
            title={`Your app as ${VIEWERS.find((v) => v.value === viewer)?.label}`}
            onLoad={loaded}
            className={cn(
              "h-full min-h-[24rem] bg-background",
              width === "phone" ? "w-[390px] max-w-full border-x" : "w-full",
            )}
            data-testid="build-preview-frame"
            data-width={width}
          />
        ) : (
          <p className="self-center text-sm text-muted-foreground">Making the preview…</p>
        )}
      </div>
      {sent.data?.items.length ? (
        <section aria-label="Would have sent" data-testid="build-would-have-sent">
          <ul className="space-y-1 text-sm">
            {sent.data.items.slice(0, 5).map((item) => (
              <li key={`${item.at}-${item.words}`} className="flex items-start gap-2">
                <Badge variant="outline" className="shrink-0">
                  Not sent
                </Badge>
                <span className="text-muted-foreground">{item.words}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
