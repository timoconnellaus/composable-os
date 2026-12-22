// The message writer: one way to write a text, for every product. A conversation is the texts to
// and from one person, oldest first, with the box to write the next one under them. A page gives
// it the person, their texts, the details that can be put in and the saved messages to start from;
// it draws the rest. Loaded after kit.js and base.js.
//
//   MW.chat(key, o)     the conversation and the box, filling the space it is given
//   MW.thread(c, o)     the conversation alone (a draft can be shown in place at the end)
//   MW.writer(key, o)   the box alone, for a message written once for many people
//   MW.count(text)      how many characters and how many texts
//
// State is in App.S.chats[key]: { person, msgs, draft, details, saved, footer, blocked }.
(function () {
  const esc = P.esc;
  const ic = P.ic;

  // What plain SMS can hold. A character outside these makes the whole text hold 70, not 160.
  const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  const GSM_TWO = "^{}\\[~]|€";
  // Curly quotes, long dashes and the like are swapped for plain ones as the text is sent, so
  // pasting from a document never costs a second text.
  const plain = (t) => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/\u00A0/g, " ");
  function count(text) {
    const t = plain(text);
    let n = 0;
    const odd = [];
    for (const ch of t) {
      if (GSM.includes(ch)) n += 1;
      else if (GSM_TWO.includes(ch)) n += 2;
      else if (!odd.includes(ch)) odd.push(ch);
    }
    const uni = odd.length > 0;
    if (uni) n = t.length;
    const one = uni ? 70 : 160;
    const texts = n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / (uni ? 67 : 153));
    return { n, one, texts, uni, odd };
  }
  const without = (text, odd) => [...text].filter((ch) => !odd.includes(ch)).join("").replace(/ {2,}/g, " ");

  const fill = (text, details) => text.replace(/\{([^{}]+)\}/g, (all, k) => (details && k in details ? details[k].v ?? details[k] : all));
  const first = (name) => name.split(" ")[0];
  const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const chat = (key) => App.S.chats[key];
  const split = (arg) => [arg.slice(0, arg.indexOf("|")), arg.slice(arg.indexOf("|") + 1)];
  // What the person gets: the details filled in, and the line a campaign adds.
  // A campaign text starts with the business's name and ends with the line that stops them, as the
  // host writes every text that is not one person answering another (ADR 0670).
  const asSent = (c) => (c.draft?.trim() ? (c.lead ?? "") + fill(c.draft, c.details).trim() + (c.footer ? ` ${c.footer}` : "") : "");

  function bubble(m, c) {
    if (m.note) return `<div class="mw-note">${esc(m.note)}</div>`;
    const out = m.dir === "out";
    const mark = m.kind === "auto" ? ic("zap") : m.kind === "campaign" ? ic("megaphone") : "";
    const who = out ? (m.kind === "hand" ? m.by : m.from) : "";
    const failed = m.status === "Not sent";
    const meta = [who ? `${mark}<span>${esc(who)}</span>` : "", `<span>${esc(m.time)}</span>`, m.status && (failed || m.last) ? `<span class="${failed ? "mw-bad" : ""}">${esc(m.status)}</span>` : ""].filter(Boolean).join('<span aria-hidden="true">·</span>');
    return `<div class="mw-msg ${out ? "mw-out" : "mw-in"} ${failed ? "mw-failed" : ""} ${m.kind && m.kind !== "hand" ? "mw-made" : ""} ${m.fresh ? "mw-fresh" : ""}" data-name="${out ? "text sent" : "text received"}"><div class="mw-bubble">${esc(m.text)}</div><div class="mw-meta">${meta}</div>${failed && m.why ? `<div class="mw-why">${esc(m.why)}</div>` : ""}</div>`;
  }

  const MW = {
    count,
    fill,
    first,
    initials,
    asSent,
    // The conversation. o.draft shows the text being written in its place at the end.
    thread(c, o = {}) {
      let day = "";
      const lastOut = [...c.msgs].reverse().find((m) => m.dir === "out");
      const rows = c.msgs
        .map((m) => {
          const head = m.day !== day ? `<div class="mw-day">${esc(m.day)}</div>` : "";
          day = m.day;
          return head + bubble({ ...m, last: m === lastOut }, c);
        })
        .join("");
      const sent = asSent(c);
      const draft = o.draft && sent ? `<div class="mw-msg mw-out mw-draft" data-name="text not sent yet"><div class="mw-bubble">${esc(sent)}</div><div class="mw-meta"><span>Not sent yet</span></div></div>` : "";
      const none = !c.msgs.length && !draft ? `<div class="mw-none">No texts with ${esc(first(c.person.name))} yet</div>` : "";
      return `<div class="mw-thread" data-name="conversation">${none}${rows}${draft}</div>`;
    },
    // The top of a conversation: who it is with, and a call.
    head(c, o = {}) {
      return `<div class="mw-head">${o.back ? `<button type="button" class="mw-tool mw-back" data-do="${esc(o.back)}" aria-label="Back">${ic("arrow-left")}</button>` : ""}${P.avatar(initials(c.person.name))}<div class="mw-who"><b>${esc(c.person.name)}</b><span>${esc([c.person.mobile, c.person.about].filter(Boolean).join(" · "))}</span></div>${c.person.mobile ? `<a class="mw-tool" aria-label="Call ${esc(c.person.name)}" title="Call">${ic("phone")}</a>` : ""}${o.actions ?? ""}</div>`;
    },
    // The box. o.send: the words on the button ("" for no button, when the page sends).
    writer(key, o = {}) {
      const c = chat(key);
      if (c.blocked) return `<div class="mw-blocked" data-name="cannot text">${ic("lock")}<span>${esc(c.blocked)}</span>${o.blockedAction ?? ""}</div>`;
      const open = (name) => UI.open === `${key}:${name}`;
      const tool = (name, icon, label, pop) => `<span class="c-select"><button type="button" class="mw-tool" aria-expanded="${open(name)}" data-do="open" data-arg="${key}:${name}" aria-label="${label}" title="${label}" data-name="${label.toLowerCase()}">${ic(icon)}</button>${open(name) ? pop() : ""}</span>`;
      const emoji = () => `<div class="c-menu c-up mw-emoji" role="listbox" aria-label="Emoji">${MW.emoji.map((e) => `<button type="button" data-do="mwPut" data-arg="${key}|${e}" aria-label="${e}">${e}</button>`).join("")}</div>`;
      const groups = [...new Set(Object.values(c.details).map((d) => d.group))];
      const details = () =>
        `<div class="c-menu c-up mw-list" role="listbox" aria-label="Details">${groups
          .map((g) => `<div class="mw-group">${esc(g)}</div>${Object.entries(c.details).filter(([, d]) => d.group === g).map(([k, d]) => `<div class="c-opt" role="option" data-do="mwPut" data-arg="${key}|{${esc(k)}}"><span>${esc(k[0].toUpperCase() + k.slice(1))}</span><span class="c-n">${esc(d.v)}</span></div>`).join("")}`)
          .join("")}</div>`;
      const saved = () =>
        `<div class="c-menu c-up mw-list mw-saved" role="listbox" aria-label="Saved messages"><div class="mw-scroll">${c.saved.map((s, i) => `<div class="c-opt" role="option" data-do="mwSaved" data-arg="${key}|${i}"><span><b>${esc(s.name)}</b><span>${esc(s.text)}</span></span></div>`).join("")}</div><div class="c-opt-sep"></div><div class="c-opt" role="option" data-do="mwKeep" data-arg="${key}" aria-disabled="${!c.draft.trim()}">${ic("plus", "size-4")}<span>Save this message</span></div>${App.actions.mwManage ? `<div class="c-opt" role="option" data-do="mwManage" data-arg="${key}" data-name="edit saved messages">${ic("settings", "size-4")}<span>Edit saved messages</span></div>` : ""}</div>`;
      const marked = esc(c.draft).replace(/\{([^{}]+)\}/g, (all, k) => (k in c.details ? `<mark>${all}</mark>` : all));
      const sent = asSent(c);
      const k = count(sent);
      const lean = k.uni ? count(without(sent, k.odd)) : k;
      const costly = !o.email && k.uni && lean.texts < k.texts;
      const many = o.people > 1;
      // The host sends a text of two parts at most (ADR 0670); the box says so and will not send a longer one.
      const most = o.most ?? 2;
      const long = !o.email && k.texts > most;
      const tally = !c.draft.trim() || o.email ? "" : k.texts <= 1 ? `${k.n} / ${k.one}` : `${k.n} characters · ${k.texts} texts${many ? " each" : ""}`;
      const why = long ? `<div class="mw-cost mw-bad" data-name="too long"><span>This is ${k.texts} texts long. The most is ${most}.</span></div>` : costly ? `<div class="mw-cost" data-name="what the emoji costs"><span>${k.texts} texts${many ? " each" : ""}. Without ${esc(k.odd.slice(0, 3).join(" "))} it fits in ${lean.texts}.</span><button type="button" class="c-link" data-do="mwLean" data-arg="${key}">Take ${k.odd.length > 1 ? "them" : "it"} out</button></div>` : "";
      const can = c.draft.trim() && !o.disabled && !long;
      return `<div class="mw-writer" data-name="message box">${o.above ?? ""}<div class="mw-box"><div class="mw-input"><div class="mw-marks" aria-hidden="true">${marked}\u200b</div><textarea id="${esc(o.id ?? `mw-${key}`)}" data-bind="chats.${key}.draft" data-mw="${key}" rows="1" aria-label="${esc(o.label ?? `Text to ${c.person.name}`)}" placeholder="${esc(o.placeholder ?? `Text ${first(c.person.name)}`)}">${esc(c.draft)}</textarea></div><div class="mw-bar">${tool("emoji", "smile", "Emoji", emoji)}${tool("details", "braces", "Add a detail", details)}${c.saved?.length ? tool("saved", "bookmark", "Saved messages", saved) : ""}<span class="mw-tally ${k.texts > 1 ? "mw-over" : ""}" data-name="character count">${tally}</span>${o.send === "" ? "" : `<button type="button" data-slot="button" data-variant="default" data-size="sm" class="${esc(KIT.cls["button/default/sm"])}" data-do="${esc(o.sendDo ?? "mwSend")}" data-arg="${key}" data-name="send"${can ? "" : " disabled"}>${esc(o.send ?? "Send")}</button>`}</div></div>${why}</div>`;
    },
    chat(key, o = {}) {
      const c = chat(key);
      // The text is shown in its place only when what arrives differs from what was typed.
      const differs = !!c.draft.trim() && asSent(c) !== c.draft.trim();
      return `<div class="mw-chat" data-name="chat with ${esc(c.person.name)}">${o.head === false ? "" : MW.head(c, o)}${MW.thread(c, { draft: o.draft ?? differs })}${MW.writer(key, o)}</div>`;
    },
    emoji: ["👍", "🙏", "😊", "😀", "😂", "🎉", "💪", "🔥", "❤️", "👏", "🙌", "👋", "✅", "⭐", "📅", "⏰", "📍", "📞", "🏋️", "🧘", "🥊", "🏃", "🔧", "🚐", "🏠", "💧", "⚡", "🔑", "☀️", "🌧️", "🎁", "🤝"],
    carets: {},
    focus: null,
    put(key, words) {
      const c = chat(key);
      const at = MW.carets[key] ?? c.draft.length;
      c.draft = c.draft.slice(0, at) + words + c.draft.slice(at);
      MW.carets[key] = at + words.length;
      MW.focus = key;
    },
    // A text arrives or goes: the page calls these.
    add(key, m) {
      const c = chat(key);
      c.msgs.forEach((x) => delete x.fresh);
      c.msgs.push({ fresh: true, ...m });
    },
  };

  Object.assign(App.actions, {
    mwPut(arg) {
      const [key, words] = split(arg);
      MW.put(key, words);
    },
    mwSaved(arg) {
      const [key, i] = split(arg);
      const c = chat(key);
      c.draft = c.saved[+i].text;
      MW.carets[key] = c.draft.length;
      MW.focus = key;
    },
    mwKeep(key) {
      const c = chat(key);
      if (!c.draft.trim()) return;
      c.saved.push({ name: c.draft.trim().split(/\s+/).slice(0, 4).join(" "), text: c.draft.trim() });
      App.S.toast = { title: "Message saved", desc: "It is in Saved messages for everyone on the team." };
    },
    mwLean(key) {
      const c = chat(key);
      c.draft = without(c.draft, count(asSent(c)).odd);
      MW.focus = key;
      MW.carets[key] = c.draft.length;
    },
    mwSend(key) {
      const c = chat(key);
      if (!c.draft.trim()) return;
      MW.add(key, { dir: "out", kind: "hand", by: App.S.me ?? "You", text: asSent(c), day: "Today", time: App.S.now ?? "9:02 am", status: "Delivered" });
      c.draft = "";
      MW.carets[key] = 0;
      App.actions.sent?.(key);
    },
  });

  // After each redraw: the conversation sits at its newest text, and the box keeps its place.
  const draw = App.draw;
  App.draw = function () {
    draw.call(App);
    for (const t of document.querySelectorAll(".mw-thread")) t.scrollTop = t.scrollHeight;
    if (MW.focus) {
      const box = document.querySelector(`textarea[data-mw="${MW.focus}"]`);
      const at = MW.carets[MW.focus] ?? 0;
      MW.focus = null;
      if (box) { box.focus(); try { box.setSelectionRange(at, at); } catch {} }
    }
  };
  const keep = (e) => { const key = e.target?.dataset?.mw; if (key) MW.carets[key] = e.target.selectionStart; };
  for (const ev of ["keyup", "click", "focusout", "input"]) document.addEventListener(ev, keep, true);
  window.MW = MW;
})();
