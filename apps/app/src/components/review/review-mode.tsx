// Review mode on the web (stage 105, ADR 1331; the mockups in .kim/mockups/platform/review/). For
// whoever may review (the Feedback pack installed, a test environment, feedback:review): the
// Review button in the top bar turns it on; then the element under the pointer is outlined with its
// name, a click pins a comment there instead of pressing, the pins already made on this screen
// show, and a side panel lists every comment not done. Its own parts are marked `data-review-ui`
// and are never pinned.

import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import {
  CommentGroups,
  type CommentRow,
  CommentThread,
  ReviewComposer,
  ReviewOutline,
  ReviewPinButton,
  ReviewToggle,
  type ThreadEntry,
} from "@composable-os/ui/components/review";
import { SidePanel } from "@composable-os/ui/components/side-panel";
import { COS_ATTRIBUTE, type CosName, nameChain, screenName } from "@composable-os/ui/lib/cos-name";
import { useRouter } from "@tanstack/react-router";
import { ChevronLeftIcon, MessageSquareIcon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  problemOf,
  type ReviewComment,
  type ReviewCommentFull,
  useAddComment,
  useDoneComment,
  useMoveComment,
  useReply,
  useReviewComment,
  useReviewComments,
} from "#/components/review/api";
import { captured, installCapture } from "#/components/review/capture";
import { takePicture } from "#/components/review/picture";
import { formatRelative } from "#/lib/format";
import { useHotkey } from "#/lib/hotkeys";
import { type SliceMenu, useSliceWhere } from "#/lib/slices";

/** Review mode's own parts carry this; nothing inside them is pinned. */
const UI = "data-review-ui";
const ON_KEY = "cos-review-on";

interface Review {
  /** Whoever may review: the Review button shows. */
  available: boolean;
  on: boolean;
  setOn: (on: boolean) => void;
  waiting: number;
}

/** The side panel: the list, one comment by id, or closed. */
type PanelState = "list" | "closed" | string;

const ReviewContext = createContext<Review>({
  available: false,
  on: false,
  setOn: () => {},
  waiting: 0,
});

/** Review mode for the page it wraps; `role` is the role the reviewer is signed in with. */
export function ReviewProvider({ role, children }: { role: string | null; children: ReactNode }) {
  useEffect(installCapture, []);
  const list = useReviewComments();
  const available = list.isSuccess;
  const [on, setOnState] = useState(false);
  useEffect(() => {
    if (available && sessionStorage.getItem(ON_KEY) === "1") setOnState(true);
  }, [available]);
  const setOn = useCallback((next: boolean) => {
    sessionStorage.setItem(ON_KEY, next ? "1" : "0");
    setOnState(next);
  }, []);
  // Cmd-. (Ctrl-. elsewhere) too: an open dialog takes the pointer from the top bar, and a
  // comment on a dialog is made with it open.
  useHotkey("mod+.", () => setOn(!on), { enabled: available, global: true });
  // An open dialog makes the rest of the page inert (Radix: no pointer, closed on a press outside).
  // Review mode's own parts stay usable: a press on them is not a press outside the dialog.
  useEffect(() => {
    if (!available) return;
    const own = (event: Event) => {
      if (inUi(event.target)) event.stopPropagation();
    };
    window.addEventListener("pointerdown", own, true);
    return () => window.removeEventListener("pointerdown", own, true);
  }, [available]);
  const value = useMemo(
    () => ({ available, on: available && on, setOn, waiting: list.data?.waiting ?? 0 }),
    [available, on, setOn, list.data?.waiting],
  );
  return (
    <ReviewContext.Provider value={value}>
      {children}
      {value.on && <ReviewLayer comments={list.data?.comments ?? []} role={role} />}
    </ReviewContext.Provider>
  );
}

/**
 * Whether whoever is signed in may review here. The top bar gets the Review button only then: its
 * slot takes the bar's room even when the button inside draws nothing.
 */
export function useReviewAvailable(): boolean {
  return useContext(ReviewContext).available;
}

/** The Review button for the top bar, for whoever may review. */
export function ReviewButton() {
  const { available, on, setOn, waiting } = useContext(ReviewContext);
  if (!available) return null;
  return (
    <ReviewToggle
      {...{ [UI]: "" }}
      // The bell's size beside it; usable while a dialog has made the page inert.
      className="pointer-events-auto size-9 place-self-center"
      on={on}
      waiting={waiting}
      keyShortcuts="Meta+. Control+."
      onToggle={() => setOn(!on)}
    />
  );
}

// --- The layer over the page -----------------------------------------------------------------------

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Target {
  element: Element;
  chain: CosName[];
  box: Box;
}

interface Draft {
  target: Target;
  /** Where on the element, 0 to 1 from its top left. */
  pin: { x: number; y: number };
  /** Where the click was, in the window. */
  at: { x: number; y: number };
}

const inUi = (node: EventTarget | null) =>
  node instanceof Element && node.closest(`[${UI}]`) !== null;

const boxOf = (element: Element): Box => {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** The element a pointer is on, as review mode names it: the nearest named element around it. */
function targetOf(node: EventTarget | null): Target | null {
  if (!(node instanceof Element) || inUi(node)) return null;
  const element = node.closest(`[${COS_ATTRIBUTE}]`) ?? node;
  let chain = nameChain(element, screenName(document));
  // A page with no menu place has no screen name: its address stands for it.
  if (chain.length === 0) chain = [`screen:${location.pathname}` as CosName];
  return { element, chain, box: boxOf(element) };
}

interface Place {
  element: Element;
  box: Box;
}

/** Where a comment's element is on this screen now, if it is here. */
function placeOf(comment: ReviewComment): Place | null {
  if (!comment.address || !comment.element) return null;
  try {
    if (new URL(comment.address).pathname !== location.pathname) return null;
  } catch {
    return null;
  }
  const found = [
    ...document.querySelectorAll(`[${COS_ATTRIBUTE}="${CSS.escape(comment.element)}"]`),
  ];
  if (found.length === 0) return null;
  const screen = screenName(document);
  const wanted = comment.chain.join(" ");
  const element =
    found.find((el) => nameChain(el, screen).join(" ") === wanted && !inUi(el)) ?? found[0];
  if (!element) return null;
  const box = boxOf(element);
  return box.width === 0 && box.height === 0 ? null : { element, box };
}

/** Ask to draw again when the page moves under the pins. */
function usePageTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    let frame = 0;
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((n) => n + 1));
    };
    window.addEventListener("scroll", again, true);
    window.addEventListener("resize", again);
    const observer = new MutationObserver(again);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", again, true);
      window.removeEventListener("resize", again);
      observer.disconnect();
    };
  }, []);
}

/** The modal dialog open on the page, if any: the page behind it is out of reach. */
const openDialog = () =>
  [
    ...document.querySelectorAll(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
    ),
  ].find((el) => !inUi(el)) ?? null;

/** Whether the screen is a phone's (the side panel is a sheet over its lower part). */
const narrow = () => window.innerWidth < 768;

const PANEL_WIDTH = 384;
const TOP_BAR = 56;

function ReviewLayer({ comments, role }: { comments: ReviewComment[]; role: string | null }) {
  const [hover, setHover] = useState<Target | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // On a phone the sheet would cover the screen being reviewed: it starts closed there.
  const [panel, setPanel] = useState<PanelState>(() => (narrow() ? "closed" : "list"));
  const draftRef = useRef(draft);
  draftRef.current = draft;
  usePageTick();

  // While review mode is on, the pins and the panel show and the page works as usual. Held
  // down, Option (Alt) pins: the element under the pointer is outlined with its name, and a click
  // pins a comment there instead of pressing. On a touch screen, with no such key, a tap pins.
  // Review mode's own parts always work, and a dialog open on the page neither closes nor takes
  // their focus back (Radix listens on the document; these run first, on the window).
  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const pinning = (event: { altKey: boolean }) => touch || event.altKey;
    let last: EventTarget | null = null;
    const block = (event: Event) => {
      if (inUi(event.target)) {
        event.stopPropagation();
        return;
      }
      if (!pinning(event as MouseEvent)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const ownOnly = (event: Event) => {
      if (inUi(event.target)) event.stopPropagation();
    };
    const focusOut = (event: FocusEvent) => {
      if (inUi(event.relatedTarget)) event.stopPropagation();
    };
    // Option pressed or let go: the outline follows it, where the pointer already is.
    const alt = (event: KeyboardEvent) => {
      if (event.key !== "Alt" || draftRef.current) return;
      setHover(event.type === "keydown" ? targetOf(last) : null);
    };
    const away = () => setHover(null);
    // Escape in review mode's parts closes the comment box, and nothing under it (a dialog).
    const key = (event: KeyboardEvent) => {
      alt(event);
      if (event.key !== "Escape" || !inUi(event.target)) return;
      event.stopPropagation();
      event.preventDefault();
      if (draftRef.current) setDraft(null);
    };
    const move = (event: PointerEvent) => {
      last = event.target;
      if (draftRef.current) return;
      setHover(pinning(event) ? targetOf(event.target) : null);
    };
    const click = (event: MouseEvent) => {
      if (inUi(event.target) || !pinning(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const target = targetOf(event.target);
      if (!target) return;
      const { box } = target;
      // A click from the keyboard (Space, Enter) has no place: the pin goes in the middle.
      const keyboard = event.detail === 0;
      const x = keyboard ? box.left + box.width / 2 : event.clientX;
      const y = keyboard ? box.top + box.height / 2 : event.clientY;
      setHover(null);
      setDraft({
        target,
        pin: {
          x: box.width ? Math.min(1, Math.max(0, (x - box.left) / box.width)) : 0,
          y: box.height ? Math.min(1, Math.max(0, (y - box.top) / box.height)) : 0,
        },
        at: { x, y },
      });
    };
    const options = { capture: true } as const;
    const blocked = ["pointerdown", "mousedown", "pointerup", "mouseup", "dblclick", "contextmenu"];
    const own = ["focusin", "wheel", "touchmove"];
    for (const type of blocked) window.addEventListener(type, block, options);
    for (const type of own) window.addEventListener(type, ownOnly, options);
    window.addEventListener("focusout", focusOut, options);
    window.addEventListener("keydown", key, options);
    window.addEventListener("keyup", alt, options);
    window.addEventListener("blur", away);
    window.addEventListener("pointermove", move, options);
    window.addEventListener("click", click, options);
    return () => {
      for (const type of blocked) window.removeEventListener(type, block, options);
      for (const type of own) window.removeEventListener(type, ownOnly, options);
      window.removeEventListener("focusout", focusOut, options);
      window.removeEventListener("keydown", key, options);
      window.removeEventListener("keyup", alt, options);
      window.removeEventListener("blur", away);
      window.removeEventListener("pointermove", move, options);
      window.removeEventListener("click", click, options);
    };
  }, []);

  // Beside the page, under the top bar (the mockups): the page gives the panel its width. On a
  // phone the panel is a sheet over the lower part of the screen, and gives way to the comment box.
  const panelOpen = panel !== "closed";
  useEffect(() => {
    const page = document.querySelector<HTMLElement>("main#main") ?? document.querySelector("main");
    if (!page || !panelOpen) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const room = () => {
      page.style.marginRight = wide.matches ? `${PANEL_WIDTH}px` : "";
    };
    room();
    wide.addEventListener("change", room);
    return () => {
      wide.removeEventListener("change", room);
      page.style.marginRight = "";
    };
  }, [panelOpen]);

  // With a dialog open, only its own pins: the page behind it is out of reach.
  const dialog = openDialog();
  const here = comments
    .map((comment) => ({ comment, place: placeOf(comment) }))
    .filter((p): p is { comment: ReviewComment; place: Place } => p.place !== null)
    .filter(({ place }) => !dialog || dialog.contains(place.element));

  return createPortal(
    <div {...{ [UI]: "" }} className="pointer-events-none fixed inset-0 z-[1000]">
      {hover && !draft && <ReviewOutline box={boxOf(hover.element)} name={hover.chain.at(-1)} />}
      {here.map(({ comment, place: { box } }) => (
        <ReviewPinButton
          key={comment.id}
          n={comment.number ?? 0}
          state={comment.state}
          waiting={comment.waiting}
          onOpen={() => setPanel(comment.id)}
          className="pointer-events-auto fixed"
          style={{
            left: box.left + (comment.pin?.x ?? 1) * box.width - 4,
            top: box.top + (comment.pin?.y ?? 0) * box.height - 20,
          }}
        />
      ))}
      {draft && (
        <Composer
          draft={draft}
          role={role}
          panelOpen={panelOpen}
          onClose={() => setDraft(null)}
          onPinned={(comment) => {
            setDraft(null);
            setPanel(comment.id);
          }}
        />
      )}
      {panelOpen && !(draft && narrow()) && (
        <Panel
          comments={comments}
          open={panel === "list" ? null : panel}
          onOpen={setPanel}
          onClose={() => setPanel("closed")}
        />
      )}
      {!panelOpen && (
        <Button
          size="sm"
          variant="outline"
          className="pointer-events-auto fixed right-4 bottom-4 shadow-lg"
          onClick={() => setPanel("list")}
        >
          <MessageSquareIcon />
          Comments
        </Button>
      )}
    </div>,
    document.body,
  );
}

// --- A new comment -------------------------------------------------------------------------------

const COMPOSER_WIDTH = 352;
const COMPOSER_HEIGHT = 240;

/**
 * Where the comment box goes: beside what is pinned (beside its dialog when it is in one), on the
 * right when there is room, else on the left, else over it; never under the side panel or the top
 * bar. On a phone, across the top of the screen.
 */
function composerPlace(draft: Draft, panelOpen: boolean): { left: number; top: number } {
  if (narrow()) return { left: 8, top: TOP_BAR + 8 };
  const right = window.innerWidth - (panelOpen ? PANEL_WIDTH : 0) - 8;
  const around = boxOf(draft.target.element.closest('[role="dialog"]') ?? draft.target.element);
  const after = around.left + around.width + 12;
  const before = around.left - COMPOSER_WIDTH - 12;
  const left =
    after + COMPOSER_WIDTH <= right
      ? after
      : before >= 8
        ? before
        : Math.min(Math.max(8, draft.at.x + 12), right - COMPOSER_WIDTH);
  const top = Math.min(
    Math.max(TOP_BAR + 8, draft.at.y - 24),
    window.innerHeight - COMPOSER_HEIGHT - 8,
  );
  return { left, top };
}

function Composer({
  draft,
  role,
  panelOpen,
  onClose,
  onPinned,
}: {
  draft: Draft;
  role: string | null;
  panelOpen: boolean;
  onClose: () => void;
  onPinned: (comment: ReviewComment) => void;
}) {
  const [words, setWords] = useState("");
  const add = useAddComment();
  const box = boxOf(draft.target.element);
  const { left, top } = composerPlace(draft, panelOpen);
  const [pinning, setPinning] = useState(false);
  const pin = async () => {
    if (pinning) return;
    setPinning(true);
    const picture = await takePicture({ x: draft.at.x, y: draft.at.y });
    const { consoleErrors, failedRequests } = captured();
    const comment = await add.mutateAsync({
      words: words.trim(),
      chain: draft.target.chain,
      pin: draft.pin,
      address: location.href,
      width: window.innerWidth,
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      platform: "web",
      ...(role ? { role } : {}),
      consoleErrors,
      failedRequests,
      ...(picture ? { picture } : {}),
    });
    onPinned(comment);
  };
  const pinOnce = () =>
    void pin()
      .catch(() => {})
      .finally(() => setPinning(false));
  return (
    <>
      <ReviewOutline box={box} />
      <ReviewComposer
        role="dialog"
        aria-label="New comment"
        className="pointer-events-auto fixed max-md:w-[calc(100vw-1rem)]"
        style={{ left, top }}
        names={draft.target.chain}
        value={words}
        onValueChange={setWords}
        onCancel={onClose}
        onPin={pinOnce}
        busy={pinning}
        error={problemOf(add.error)}
      />
    </>
  );
}

// --- The side panel ------------------------------------------------------------------------------

const rowOf = (comment: ReviewComment): CommentRow => ({
  n: comment.number ?? 0,
  state: comment.state,
  words: comment.words ?? comment.title ?? "",
  name: comment.element ?? "",
  who: comment.madeByName ?? "Someone",
  when: formatRelative(comment.changedAt),
  waiting: comment.waiting,
});

/** A screen's name as the menu says it (`Classes › Weekly classes`), else as it is written. */
function screenLabel(screen: string | null, menu: SliceMenu | null): string {
  if (!screen) return "Other screens";
  const [where = "", placeKey] = screen.replace(/^screen:/, "").split("/");
  const place = (key: string | undefined) => menu?.places.find((p) => p.key === key)?.label;
  if (where === "landing" || where === "across") return place(placeKey) ?? screen;
  const slice = menu?.slices.find((s) => s.key === where);
  if (!slice) return screen;
  if (placeKey === "settings") return `${slice.label} › ${slice.settingsLabel}`;
  const label = place(placeKey);
  return label ? `${slice.label} › ${label}` : slice.label;
}

function Panel({
  comments,
  open,
  onOpen,
  onClose,
}: {
  comments: ReviewComment[];
  open: string | null;
  onOpen: (state: PanelState) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const { menu } = useSliceWhere();
  const groups = useMemo(() => {
    // Those waiting for you first, then by screen.
    const waiting = comments.filter((c) => c.waiting);
    const byScreen = new Map<string, ReviewComment[]>();
    for (const c of comments.filter((c) => !c.waiting)) {
      const screen = screenLabel(c.screen, menu);
      byScreen.set(screen, [...(byScreen.get(screen) ?? []), c]);
    }
    return [
      ...(waiting.length ? [{ screen: "Waiting for you", rows: waiting.map(rowOf) }] : []),
      ...[...byScreen].map(([screen, list]) => ({
        screen,
        rows: list.sort((a, b) => (a.number ?? 0) - (b.number ?? 0)).map(rowOf),
      })),
    ];
  }, [comments, menu]);
  const openComment = (n: number) => {
    const comment = comments.find((c) => c.number === n);
    if (!comment) return;
    onOpen(comment.id);
    // A comment on another screen opens that screen, with its pin.
    if (comment.address) {
      const url = new URL(comment.address);
      if (url.pathname !== location.pathname) router.history.push(url.pathname + url.search);
    }
  };
  const current = comments.find((c) => c.id === open);
  return (
    <aside aria-label="Review comments">
      <SidePanel
        className="pointer-events-auto fixed top-14 right-0 h-[calc(100dvh-3.5rem)] w-96 overflow-y-auto shadow-xl max-md:top-auto max-md:bottom-0 max-md:h-[62dvh] max-md:w-full max-md:rounded-t-2xl max-md:border-t max-md:border-l-0"
        title={open ? `Comment ${current?.number ?? ""}` : `Comments · ${comments.length} open`}
        hasMore={false}
        onClose={onClose}
        closeLabel="Close comments"
        content={
          open ? (
            <>
              <Button variant="ghost" size="sm" className="-ml-2" onClick={() => onOpen("list")}>
                <ChevronLeftIcon />
                All comments
              </Button>
              <OpenComment id={open} />
            </>
          ) : comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          ) : (
            <CommentGroups groups={groups} onOpen={openComment} />
          )
        }
      />
    </aside>
  );
}

function OpenComment({ id }: { id: string }) {
  const comment = useReviewComment(id);
  const [reply, setReply] = useState("");
  const send = useReply();
  const move = useMoveComment();
  const done = useDoneComment();
  const data = comment.data;
  if (!data) {
    return comment.isError ? (
      <Alert variant="destructive">
        <AlertDescription>{problemOf(comment.error)}</AlertDescription>
      </Alert>
    ) : (
      <PageSkeleton inPage shape="list" label="the comment" />
    );
  }
  const busy = send.isPending || move.isPending || done.isPending;
  return (
    <CommentThread
      row={rowOf(data)}
      names={data.chain}
      captured={capturedOf(data)}
      picture={
        data.picture ? (
          <img src={`/api/files/${data.picture}`} alt="The screen when the comment was made" />
        ) : undefined
      }
      thread={threadOf(data)}
      reply={reply}
      onReplyChange={setReply}
      onReply={() =>
        send
          .mutateAsync({ commentId: data.id, words: reply.trim() })
          .then(() => setReply(""))
          .catch(() => {})
      }
      onReopen={() => move.mutate({ commentId: data.id, to: "open", from: data.state })}
      onDone={() => done.mutate({ commentId: data.id, from: data.state })}
      busy={busy}
      error={problemOf(send.error ?? move.error ?? done.error)}
    />
  );
}

/** What the comment kept of the screen, as the mockups write it. */
function capturedOf(c: ReviewCommentFull): { label: string; value: string }[] {
  const errors = c.consoleErrors.length + c.failedRequests.length;
  return [
    {
      label: "Seen at",
      value: [c.width ? `${c.width} wide` : "", c.theme ?? ""].filter(Boolean).join(" · "),
    },
    { label: "Signed in", value: [c.madeByName, c.role].filter(Boolean).join(" · ") },
    { label: "Address", value: c.address ? addressOf(c.address) : "" },
    { label: "Errors", value: errors ? `${errors}` : "None" },
  ].filter((row) => row.value);
}

const addressOf = (href: string) => {
  try {
    const url = new URL(href);
    return url.pathname + url.search;
  } catch {
    return href;
  }
};

function threadOf(c: ReviewCommentFull): ThreadEntry[] {
  return c.replies.map((r) => ({
    key: r.id,
    who: r.byAgent ? "Agent" : (r.authorName ?? "Someone"),
    role: r.byAgent ? "agent" : "owner",
    when: formatRelative(r.at),
    words: r.words ?? undefined,
    moved: r.moved ?? undefined,
    asks: r.asks,
  }));
}
