// A pipeline's board: a column for each step with its cards, the endings drawn as their own
// columns, and a card dragged from one column to another. Shared by the two boards.
window.Board = {
  onDrop: () => {},
  before: () => {},
  // Days on a step with no contact by staff and no reply before a card counts as quiet (a follow-up
  // sent by itself is not contact). A step not named, or 0, never does.
  quiet: {},
  isQuiet: (c) => +(Board.quiet[c.step] ?? 0) > 0 && (c.idle ?? 0) >= +Board.quiet[c.step],
  days: (n) => `${n} ${n === 1 ? "day" : "days"}`,
  // The line a quiet card's sheet opens with.
  quietNote: (c) => (Board.isQuiet(c) ? `<p class="c-quiet-note" data-name="quiet note"><span class="c-quiet">Quiet ${Board.days(c.idle)}</span><span>No contact by staff and no reply since ${P.esc(c.since ?? "it reached this step")}.</span></p>` : ""),
  // A contact in either direction, or a move, and the card is no longer quiet.
  touch(c) { c.idle = 0; },
  // The button that shows only the quiet cards.
  quietToggle: (cards, on) => P.toggle("Quiet", { on, n: cards.filter(Board.isQuiet).length, do: "quietOnly", name: "quiet cards" }),
  draw({ steps, ends, cards, quietOnly }) {
    Board.before();
    if (quietOnly) cards = cards.filter(Board.isQuiet);
    const col = (name, end) => {
      const list = cards.filter((c) => c.step === name);
      return `<section class="c-col ${end ? "c-end" : ""}" data-col="${P.esc(name)}" data-name="${P.esc(name)} column"><div class="c-col-h"><span>${P.esc(name)}</span>${P.badge(list.length)}</div>${list.map(Board.card).join("")}</section>`;
    };
    return `<div class="c-board" data-name="board">${steps.map((s) => col(s)).join("")}<div class="c-ends">${ends.map((s) => col(s, true)).join("")}</div></div>`;
  },
  quietMark: (c) => (Board.isQuiet(c) ? `<span class="c-quiet" data-name="quiet">Quiet ${Board.days(c.idle)}</span>` : ""),
  card(c) {
    return `<button class="c-card ${c.moved ? "c-moved" : ""} ${Board.isQuiet(c) ? "c-is-quiet" : ""}" data-do="card" data-arg="${c.id}" data-card="${c.id}" data-name="${P.esc(c.name)}"><span class="c-name">${P.esc(c.name)}</span><span class="c-next">${P.esc(c.next)}</span>${Board.quietMark(c)}<span class="c-foot"><span class="c-grow">${P.esc(c.source)} · ${P.esc(c.days)}</span>${P.avatar(c.owner)}</span></button>`;
  },
};
// Dragging: past a few pixels the card lifts, the column under the pointer is marked, and letting go drops it there.
(function () {
  let from = null;
  let ghost = null;
  let x0 = 0;
  let y0 = 0;
  let dragged = false;
  const colAt = (x, y) => document.elementsFromPoint(x, y).find((e) => e.matches?.(".c-col"));
  document.addEventListener("mousedown", (e) => {
    const el = e.target.closest?.(".c-card");
    if (!el || e.button !== 0) return;
    from = el; x0 = e.clientX; y0 = e.clientY; dragged = false;
  });
  document.addEventListener("mousemove", (e) => {
    if (!from) return;
    if (!ghost && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) {
      ghost = from.cloneNode(true);
      ghost.classList.add("c-ghost");
      document.body.appendChild(ghost);
      from.classList.add("c-drag");
      dragged = true;
    }
    if (!ghost) return;
    ghost.style.left = e.clientX - 40 + "px";
    ghost.style.top = e.clientY - 16 + "px";
    document.querySelectorAll(".c-col.c-over").forEach((c) => c.classList.remove("c-over"));
    colAt(e.clientX, e.clientY)?.classList.add("c-over");
  });
  document.addEventListener("mouseup", (e) => {
    if (!from) return;
    const id = from.dataset.card;
    const col = ghost ? colAt(e.clientX, e.clientY) : null;
    ghost?.remove();
    from.classList.remove("c-drag");
    document.querySelectorAll(".c-col.c-over").forEach((c) => c.classList.remove("c-over"));
    from = null; ghost = null;
    if (col) Board.onDrop(id, col.dataset.col);
  });
  // The press that ends a drag is not a press on the card.
  document.addEventListener("click", (e) => { if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
})();
