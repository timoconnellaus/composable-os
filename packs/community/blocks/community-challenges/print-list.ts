// A list on paper (stage 184): the names alone, with a box to tick, printed from a page of its own
// so the admin around it is not. The words go in as text, never as markup.

export interface PrintedList {
  title: string;
  line: string;
  heads: string[];
  rows: string[][];
}

export function printList({ title, line, heads, rows }: PrintedList): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: "fixed", width: "0", height: "0", border: "0" });
  document.body.append(frame);
  const page = frame.contentDocument;
  if (!page) {
    frame.remove();
    return;
  }
  page.title = title;
  const put = (tag: string, words: string, into: HTMLElement) => {
    const el = page.createElement(tag);
    el.textContent = words;
    into.append(el);
    return el;
  };
  page.body.style.fontFamily = "system-ui, sans-serif";
  put("h1", title, page.body).style.fontSize = "20px";
  put("p", line, page.body);
  const table = page.createElement("table");
  Object.assign(table.style, { width: "100%", borderCollapse: "collapse", fontSize: "14px" });
  page.body.append(table);
  const lineOf = (cells: string[], tag: "th" | "td") => {
    const tr = page.createElement("tr");
    for (const cell of cells) {
      Object.assign(put(tag, cell, tr).style, {
        textAlign: "left",
        padding: "6px 8px 6px 0",
        borderBottom: "1px solid",
      });
    }
    table.append(tr);
  };
  lineOf(heads, "th");
  for (const row of rows) lineOf(row, "td");
  const view = frame.contentWindow;
  view?.addEventListener("afterprint", () => frame.remove());
  view?.focus();
  view?.print();
}
