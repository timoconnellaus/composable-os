// The workbench: every shared part, each drawn in its scenarios at every width and in every look,
// with the owner's comments pinned to what is drawn. Pick a part on the left; press C (or the
// Comment button) and click anything in a drawing to comment on it.
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LOOKS, partById, WIDTHS } from "../catalog.ts";
import { type PartDefinition, scenarioOptions } from "../define.ts";
import {
  api,
  type ConversationMessage,
  type PartStatus,
  type Review,
  type Target,
  type Thread,
} from "./api.ts";
import { FrameCard } from "./frame-card.tsx";
import "./shell.css";

const LAYER_NAMES = { ui: "Web primitives", native: "Native base", app: "App parts" } as const;

function readPrefs<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`workbench:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function usePref<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readPrefs(key, fallback));
  useEffect(() => {
    try {
      localStorage.setItem(`workbench:${key}`, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}

const readHash = () => decodeURIComponent(window.location.hash.slice(1)) || null;

function useHashPart(): [string | null, (id: string) => void] {
  const read = readHash;
  const [part, setPart] = useState(read);
  useEffect(() => {
    const on = () => setPart(readHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [part, (id) => (window.location.hash = encodeURIComponent(id))];
}

function StateDot({ state }: { state: PartStatus["state"] }) {
  return <span className={`wb-dot wb-dot-${state}`} title={state} />;
}

function Sidebar(props: {
  parts: PartStatus[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = props.parts.filter(
    (p) => !query || `${p.name} ${p.id} ${p.category}`.toLowerCase().includes(query.toLowerCase()),
  );
  const count = (s: PartStatus["state"]) => props.parts.filter((p) => p.state === s).length;
  return (
    <nav className="wb-sidebar">
      <div className="wb-brand">Workbench</div>
      <div className="wb-totals">
        <span>
          <StateDot state="approved" /> {count("approved")}
        </span>
        <span>
          <StateDot state="stale" /> {count("stale")}
        </span>
        <span>
          <StateDot state="unapproved" /> {count("unapproved")}
        </span>
      </div>
      <input
        className="wb-search"
        placeholder="Find a part"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {(["ui", "native", "app"] as const).map((layer) => {
        const inLayer = shown.filter((p) => p.layer === layer);
        if (!inLayer.length) return null;
        const categories = [...new Set(inLayer.map((p) => p.category))].sort();
        return (
          <section key={layer}>
            <h2>{LAYER_NAMES[layer]}</h2>
            {categories.map((category) => (
              <div key={category}>
                <h3>{category}</h3>
                {inLayer
                  .filter((p) => p.category === category)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      className={`wb-part${p.id === props.selected ? " wb-part-on" : ""}`}
                      onClick={() => props.onSelect(p.id)}
                    >
                      <StateDot state={p.state} />
                      <span className="wb-part-name">{p.name}</span>
                      {p.open > 0 && <span className="wb-count">{p.open}</span>}
                    </button>
                  ))}
              </div>
            ))}
          </section>
        );
      })}
    </nav>
  );
}

function Composer(props: {
  pending: {
    scenario: string | null;
    width: number | null;
    look: string | null;
    target: Target | null;
  };
  onSend: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { pending } = props;
  const where = pending.scenario
    ? `${pending.scenario} · ${pending.width}px · ${pending.look}`
    : "The part as a whole";
  return (
    <div className="wb-composer">
      <div className="wb-where">{where}</div>
      {pending.target && (
        <div className="wb-element">
          &lt;{pending.target.tag}&gt; {pending.target.text && `“${pending.target.text}”`}
        </div>
      )}
      <textarea
        // biome-ignore lint/a11y/noAutofocus: the comment box opens because the owner clicked to comment.
        autoFocus
        rows={4}
        value={text}
        placeholder="What should change?"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) {
            setBusy(true);
            void props.onSend(text.trim()).finally(() => setBusy(false));
          }
          if (e.key === "Escape") props.onCancel();
        }}
      />
      <div className="wb-row">
        <button
          type="button"
          className="wb-button wb-primary"
          disabled={!text.trim() || busy}
          onClick={() => {
            setBusy(true);
            void props.onSend(text.trim()).finally(() => setBusy(false));
          }}
        >
          Comment
        </button>
        <button type="button" className="wb-button" onClick={props.onCancel}>
          Cancel
        </button>
        <span className="wb-hint">⌘↵ to send</span>
      </div>
    </div>
  );
}

function ThreadCard(props: {
  thread: Thread;
  focused: boolean;
  onFocus: () => void;
  onChange: () => void;
}) {
  const { thread } = props;
  const [reply, setReply] = useState("");
  const where = thread.scenario
    ? `${thread.scenario} · ${thread.width}px · ${thread.look}`
    : "The part as a whole";
  const send = async () => {
    if (!reply.trim()) return;
    await api.reply(thread.id, reply.trim());
    setReply("");
    props.onChange();
  };
  return (
    <article
      className={`wb-thread wb-thread-${thread.state}${props.focused ? " wb-thread-focused" : ""}`}
      onClick={props.onFocus}
      onKeyDown={() => {}}
    >
      <header>
        <span className="wb-thread-n">#{thread.id.split("#")[1]}</span>
        <span className={`wb-state wb-state-${thread.state}`}>{thread.state}</span>
        <span className="wb-where">{where}</span>
      </header>
      {thread.target && (
        <div className="wb-element">
          &lt;{thread.target.tag}&gt; {thread.target.text && `“${thread.target.text}”`}
        </div>
      )}
      {thread.messages.map((m) => (
        <p key={m.at + m.by} className={`wb-message wb-by-${m.by}`}>
          <b>{m.by === "owner" ? "You" : "Agent"}</b> {m.text}
        </p>
      ))}
      <div className="wb-row">
        <input
          className="wb-reply"
          placeholder={thread.state === "closed" ? "Reply reopens it" : "Reply"}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
        />
      </div>
      <div className="wb-row">
        {thread.state !== "closed" ? (
          <button
            type="button"
            className="wb-button"
            onClick={async (e) => {
              e.stopPropagation();
              await api.state(thread.id, "closed");
              props.onChange();
            }}
          >
            {thread.state === "fixed" ? "Looks right, close" : "Close"}
          </button>
        ) : null}
        {thread.state === "fixed" || thread.state === "closed" ? (
          <button
            type="button"
            className="wb-button"
            onClick={async (e) => {
              e.stopPropagation();
              await api.state(thread.id, "open");
              props.onChange();
            }}
          >
            Reopen
          </button>
        ) : null}
      </div>
    </article>
  );
}

const approvalText = (status: PartStatus) =>
  `Approved: ${status.id} (${status.name}), as it looks now at ${status.fingerprint}.`;

function Shell() {
  const [parts, setParts] = useState<PartStatus[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [selected, select] = useHashPart();
  const [definition, setDefinition] = useState<PartDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [widths, setWidths] = usePref<number[]>("widths", [...WIDTHS]);
  const [hiddenLooks, setHiddenLooks] = usePref<string[]>("hiddenLooks", ["client"]);
  const [zoom, setZoom] = usePref<number>("zoom", 0.75);
  const [showClosed, setShowClosed] = usePref<boolean>("showClosed", false);
  const [onlyScenario, setOnlyScenario] = useState<string | null>(null);
  const [commentMode, setCommentMode] = useState(false);
  const [pending, setPending] = useState<{
    scenario: string | null;
    width: number | null;
    look: string | null;
    target: Target | null;
  } | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [message, setMessage] = useState("");

  const refreshStatus = useCallback(() => {
    api
      .status()
      .then((s) => {
        setParts(s.parts);
        setReview(s.review);
      })
      .catch(() => {});
  }, []);
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);
  const lastAgent = useRef("");
  const refreshConversation = useCallback(() => {
    api
      .conversation()
      .then((c) => {
        setConversation(c.messages);
        setReview(c.review);
        // The agent said something (it recorded an approval, say): the parts' states may have moved.
        const last = c.messages.filter((m) => m.by === "agent").at(-1)?.at ?? "";
        if (last !== lastAgent.current) {
          if (lastAgent.current) refreshStatus();
          lastAgent.current = last;
        }
      })
      .catch(() => {});
  }, [refreshStatus]);
  useEffect(() => {
    refreshConversation();
    const timer = setInterval(refreshConversation, 2000);
    return () => clearInterval(timer);
  }, [refreshConversation]);
  const refreshThreads = useCallback(() => {
    if (!selected) return;
    api
      .threads(selected)
      .then((t) => setThreads(t.threads))
      .catch(() => {});
  }, [selected]);

  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 15000);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  useEffect(() => {
    refreshThreads();
    const timer = setInterval(refreshThreads, 3000);
    return () => clearInterval(timer);
  }, [refreshThreads]);

  // The agent's command wrote a record or a comment: refetch.
  useEffect(() => {
    if (!import.meta.hot) return;
    const on = () => {
      refreshStatus();
      refreshThreads();
    };
    import.meta.hot.on("workbench:changed", on);
    return () => import.meta.hot?.off("workbench:changed", on);
  }, [refreshStatus, refreshThreads]);

  useEffect(() => {
    if (!selected && parts[0]) select(parts[0].id);
  }, [selected, parts, select]);

  useEffect(() => {
    setDefinition(null);
    setLoadError(null);
    setOnlyScenario(null);
    setFocused(null);
    const entry = selected ? partById.get(selected) : undefined;
    if (!entry) return;
    entry
      .load()
      .then(setDefinition)
      .catch((error: unknown) => setLoadError(String(error)));
  }, [selected]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea");
      if (typing) return;
      if (e.key === "c" || e.key === "C") setCommentMode((m) => !m);
      if (e.key === "Escape") {
        setCommentMode(false);
        setPending(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const status = parts.find((p) => p.id === selected);
  const approvalSent = status
    ? conversation.find((m) => m.by === "owner" && m.text === approvalText(status))
    : undefined;
  const layer = (selected?.split("/")[0] ?? "ui") as keyof typeof LOOKS;
  const looks = LOOKS[layer].filter((l) => !hiddenLooks.includes(l));
  const scenarioNames = useMemo(
    () => (definition ? Object.keys(definition.scenarios) : []),
    [definition],
  );
  const visibleThreads = threads.filter((t) => showClosed || t.state !== "closed");

  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <div className="wb-shell">
      <Sidebar parts={parts} selected={selected} onSelect={select} />
      <main className="wb-main">
        <div className="wb-toolbar">
          <div className="wb-group">
            {WIDTHS.map((w) => (
              <label key={w} className="wb-toggle">
                <input
                  type="checkbox"
                  checked={widths.includes(w)}
                  onChange={() => setWidths(toggle(widths, w).sort((a, b) => a - b))}
                />
                {w}
              </label>
            ))}
          </div>
          <div className="wb-group">
            {LOOKS[layer].map((l) => (
              <label key={l} className="wb-toggle">
                <input
                  type="checkbox"
                  checked={!hiddenLooks.includes(l)}
                  onChange={() => setHiddenLooks(toggle(hiddenLooks, l))}
                />
                {l}
              </label>
            ))}
          </div>
          <div className="wb-group">
            <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
              {[1, 0.75, 0.5, 0.35].map((z) => (
                <option key={z} value={z}>
                  {Math.round(z * 100)}%
                </option>
              ))}
            </select>
            <button
              type="button"
              className="wb-button"
              onClick={() => setReloadToken((n) => n + 1)}
              title="Draw every frame again"
            >
              Redraw
            </button>
            <button
              type="button"
              className={`wb-button${commentMode ? " wb-comment-on" : ""}`}
              onClick={() => setCommentMode((m) => !m)}
              title="Click anything in a drawing to comment on it (C)"
            >
              {commentMode ? "Commenting: click an element" : "Comment (C)"}
            </button>
          </div>
        </div>

        {status && (
          <header className="wb-part-header">
            <h1>
              {status.name} <StateDot state={status.state} />{" "}
              <span className="wb-state-word">{status.state}</span>
            </h1>
            <div className="wb-meta">
              <code>{status.source}</code> · fingerprint <code>{status.fingerprint}</code>
              {status.approval && (
                <>
                  {" "}
                  · approved {new Date(status.approval.at).toLocaleDateString()} at{" "}
                  <code>{status.approval.fingerprint}</code>
                  {status.approval.words && <> (“{status.approval.words}”)</>}
                </>
              )}
            </div>
            {scenarioNames.length > 1 && (
              <div className="wb-scenario-tabs">
                <button
                  type="button"
                  className={`wb-tab${onlyScenario === null ? " wb-tab-on" : ""}`}
                  onClick={() => setOnlyScenario(null)}
                >
                  All {scenarioNames.length}
                </button>
                {scenarioNames.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={`wb-tab${onlyScenario === s ? " wb-tab-on" : ""}`}
                    onClick={() => setOnlyScenario(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </header>
        )}
        {loadError && <pre className="wb-error">The scenarios did not load: {loadError}</pre>}
        {definition &&
          selected &&
          scenarioNames
            .filter((s) => !onlyScenario || s === onlyScenario)
            .map((name) => {
              const options = scenarioOptions(definition.scenarios[name] as never);
              const scenarioWidths = widths.filter(
                (w) => !options.widths || options.widths.includes(w),
              );
              return (
                <section key={name} className="wb-scenario">
                  <h2>
                    {name}
                    {options.note && <span className="wb-note"> — {options.note}</span>}
                  </h2>
                  {looks.map((look) => (
                    <div key={look} className="wb-look">
                      <div className="wb-look-name">{look}</div>
                      <div className="wb-frames">
                        {scenarioWidths.map((width) => (
                          <FrameCard
                            key={width}
                            part={selected}
                            scenario={name}
                            look={look}
                            width={width}
                            zoom={zoom}
                            commentMode={commentMode}
                            threads={threads}
                            focused={focused}
                            reloadToken={reloadToken}
                            onFocusThread={setFocused}
                            onPick={(target) => {
                              setCommentMode(false);
                              setPending({ scenario: name, width, look, target });
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              );
            })}
      </main>
      <aside className="wb-comments">
        <div className={`wb-review ${review?.sessionId ? "wb-review-live" : ""}`}>
          {review
            ? review.sessionId
              ? "● The agent is listening: comments reach it as you write them."
              : "● A review is open; comments reach the agent when it next looks."
            : "○ No review open. Comments are saved; the agent gets them when it starts a review (pnpm workbench review start)."}
        </div>
        <div className="wb-conversation">
          {conversation.slice(-6).map((m) => (
            <p key={`${m.at}${m.by}`} className={`wb-message wb-by-${m.by}`}>
              <b>{m.by === "owner" ? "You" : "Agent"}</b> {m.text}
              {m.by === "owner" && (
                <span className="wb-delivery">
                  {m.delivered
                    ? " · the agent has it"
                    : review
                      ? " · sent, waiting for the agent"
                      : " · saved; no review open"}
                </span>
              )}
            </p>
          ))}
        </div>
        <div className="wb-row">
          <input
            className="wb-reply"
            placeholder="Message the agent about anything"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === "Enter" && message.trim()) {
                await api.say(message.trim());
                setMessage("");
                refreshConversation();
              }
            }}
          />
        </div>
        {status && (
          <div className="wb-row">
            <button
              type="button"
              className="wb-button"
              onClick={() => setPending({ scenario: null, width: null, look: null, target: null })}
            >
              Comment on {status.name}
            </button>
            {status.state === "approved" ? (
              <span className="wb-approved">✓ Approved as it looks now</span>
            ) : approvalSent ? (
              <span className="wb-approval-sent">
                {approvalSent.delivered
                  ? "Approval sent; the agent is recording it…"
                  : "Approval sent; waiting for the agent…"}
              </span>
            ) : (
              <button
                type="button"
                className="wb-button wb-approve"
                title="Tells the agent you approve this part as it looks now; it records the approval."
                onClick={async () => {
                  await api.say(approvalText(status));
                  refreshConversation();
                }}
              >
                Tell the agent: approved
              </button>
            )}
          </div>
        )}
        {pending && selected && (
          <Composer
            pending={pending}
            onCancel={() => setPending(null)}
            onSend={async (text) => {
              const { thread } = await api.comment(selected, { ...pending, text });
              setPending(null);
              setFocused(thread.id);
              refreshThreads();
              refreshStatus();
            }}
          />
        )}
        <div className="wb-row wb-thread-filter">
          <b>Comments</b>
          <label className="wb-toggle">
            <input
              type="checkbox"
              checked={showClosed}
              onChange={() => setShowClosed(!showClosed)}
            />{" "}
            closed too
          </label>
        </div>
        {visibleThreads.length === 0 && (
          <p className="wb-empty">No comments{showClosed ? "" : " open"} on this part.</p>
        )}
        {[...visibleThreads].reverse().map((t) => (
          <ThreadCard
            key={t.id}
            thread={t}
            focused={t.id === focused}
            onFocus={() => {
              setFocused(t.id);
              if (t.scenario && onlyScenario && onlyScenario !== t.scenario)
                setOnlyScenario(t.scenario);
            }}
            onChange={() => {
              refreshThreads();
              refreshStatus();
            }}
          />
        ))}
      </aside>
    </div>
  );
}

const root = document.getElementById("root");
if (root)
  mountOnce(root).render(
    <StrictMode>
      <Shell />
    </StrictMode>,
  );

/** One React root per page, however often Vite runs this entry. */
function mountOnce(element: HTMLElement) {
  const w = window as { __workbenchRoot?: ReturnType<typeof createRoot> };
  w.__workbenchRoot ??= createRoot(element);
  return w.__workbenchRoot;
}

// A scenario or part changed: Vite runs this entry again. Draw afresh rather than mount twice.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
