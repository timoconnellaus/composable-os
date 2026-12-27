// @vitest-environment happy-dom
// Where focus goes when a dialog, a sheet or an alert dialog closes (WCAG 2.4.3, useReturnFocus):
// back to what had it when it opened, though it was opened from code and not by its own Trigger;
// a caller's own onCloseAutoFocus is still called, and may send focus elsewhere; one opened with
// nothing focused, or whose opener has left the page, opens and closes without throwing and
// without pulling focus onto anything. And a menu: its trigger gets focus back when it closes, but
// not from something the person has moved to since (a popover opened straight after an item is
// picked closed itself when the trigger took focus). Pressed as a person presses it, in happy-dom
// under Node.
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../ui-sheet/sheet.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function render(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(node));
}

/** Radix gives focus back a tick after the content unmounts. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function pressEscape() {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}

type Kind = "dialog" | "sheet" | "alert";

/** A page whose New button opens the part from state, as the app's pages do: no Trigger. */
function Page({
  kind,
  onCloseAutoFocus,
}: {
  kind: Kind;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <input aria-label="Name" />
    </>
  );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        New
      </button>
      <button type="button">Elsewhere</button>
      {kind === "dialog" ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
            <DialogTitle>New person</DialogTitle>
            <DialogDescription>A name is enough.</DialogDescription>
            {body}
          </DialogContent>
        </Dialog>
      ) : kind === "sheet" ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent onCloseAutoFocus={onCloseAutoFocus}>
            <SheetTitle>New person</SheetTitle>
            <SheetDescription>A name is enough.</SheetDescription>
            {body}
          </SheetContent>
        </Sheet>
      ) : (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
            <AlertDialogTitle>Delete it?</AlertDialogTitle>
            <AlertDialogDescription>It goes to the bin.</AlertDialogDescription>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

/** A dialog open from its first render, with nothing focused: opened from code. */
function Opened() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button">Elsewhere</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Welcome</DialogTitle>
          <DialogDescription>Opened on load.</DialogDescription>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A New button that leaves the page once it has opened the dialog (a menu's item does). */
function Gone() {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? null : (
        <button type="button" onClick={() => setOpen(true)}>
          New
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>New person</DialogTitle>
          <DialogDescription>A name is enough.</DialogDescription>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A phone's menu drawer whose Search closes it and opens search, as the app's does. */
function DrawerToSearch({ onLeave }: { onLeave: () => void }) {
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setDrawer(true)}>
        New
      </button>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent>
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription>Places.</SheetDescription>
          <button
            type="button"
            onClick={() => {
              setDrawer(false);
              setSearch(true);
            }}
          >
            Search
          </button>
        </SheetContent>
      </Sheet>
      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent>
          <DialogTitle>Search</DialogTitle>
          <DialogDescription>Search or jump to.</DialogDescription>
          <input aria-label="Search for" onBlur={onLeave} />
        </DialogContent>
      </Dialog>
    </>
  );
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLElement;

async function openFrom(name: string) {
  const opener = button(name);
  opener.focus();
  await act(async () => opener.click());
  await settle();
}

const dialogOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

describe("focus when a dialog closes", () => {
  for (const kind of ["dialog", "sheet", "alert"] as const) {
    it(`${kind}: goes back to the button that opened it from state`, async () => {
      render(<Page kind={kind} />);
      await openFrom("New");
      expect(dialogOpen()).toBe(true);
      // Focus moved into it.
      expect(
        document
          .querySelector('[role="dialog"], [role="alertdialog"]')
          ?.contains(document.activeElement),
      ).toBe(true);
      await pressEscape();
      expect(dialogOpen()).toBe(false);
      expect(document.activeElement).toBe(button("New"));
    });
  }

  it("calls the caller's own onCloseAutoFocus, which may send focus elsewhere", async () => {
    const own = vi.fn((event: Event) => {
      event.preventDefault();
      button("Elsewhere").focus();
    });
    render(<Page kind="dialog" onCloseAutoFocus={own} />);
    await openFrom("New");
    await pressEscape();
    expect(own).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button("Elsewhere"));
  });

  it("a caller's handler that does not prevent it still gets focus back to the opener", async () => {
    const own = vi.fn();
    render(<Page kind="sheet" onCloseAutoFocus={own} />);
    await openFrom("New");
    await pressEscape();
    expect(own).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button("New"));
  });

  it("opened from code with nothing focused: opens, closes, and pulls focus onto nothing", async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    expect(() => render(<Opened />)).not.toThrow();
    await settle();
    expect(dialogOpen()).toBe(true);
    await pressEscape();
    expect(dialogOpen()).toBe(false);
    expect(document.activeElement === document.body || document.activeElement === null).toBe(true);
  });

  it("stays in a dialog opened from one that is closing, without leaving it for a moment", async () => {
    const left = vi.fn();
    render(<DrawerToSearch onLeave={left} />);
    await openFrom("New");
    await act(async () => button("Search").click());
    const box = document.querySelector('[aria-label="Search for"]') as HTMLElement;
    box.focus();
    await settle();
    expect(document.activeElement).toBe(box);
    expect(left).not.toHaveBeenCalled();
  });

  it("an opener that has left the page is not focused, and nothing throws", async () => {
    render(<Gone />);
    const opener = button("New");
    await openFrom("New");
    expect(opener.isConnected).toBe(false);
    await pressEscape();
    expect(dialogOpen()).toBe(false);
    expect(document.activeElement).not.toBe(opener);
  });
});

/** A card's menu beside another control, as the program builder's card has its rest clock. */
function Menu({ onPick }: { onPick?: () => void }) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>More</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onPick}>Rounds</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button">Rest</button>
    </>
  );
}

const key = (name: string) =>
  act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    );
  });

async function openMenu() {
  button("More").focus();
  await key("Enter");
  await settle();
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
}

/** A menu inside a dialog that is open from the first render. */
function MenuInDialog() {
  return (
    <Dialog open>
      <DialogContent>
        <DialogTitle>A row</DialogTitle>
        <DialogDescription>Its actions.</DialogDescription>
        <Menu />
      </DialogContent>
    </Dialog>
  );
}

describe("focus when a menu closes", () => {
  it("inside a dialog, goes back to its trigger too", async () => {
    render(<MenuInDialog />);
    await settle();
    await openMenu();
    await pressEscape();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button("More"));
    // The dialog is still open: Escape closed the menu alone.
    expect(dialogOpen()).toBe(true);
  });

  it("goes back to its trigger when nothing else has taken it", async () => {
    render(<Menu />);
    await openMenu();
    await pressEscape();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button("More"));
  });

  it("stays on what the person moved to straight after picking an item", async () => {
    const picked = vi.fn();
    render(<Menu onPick={picked} />);
    await openMenu();
    const item = document.querySelector('[role="menuitem"]') as HTMLElement;
    item.focus();
    // The clock held, so the menu's giving back of focus waits as it does in a browser.
    vi.useFakeTimers();
    try {
      await key("Enter");
      expect(picked).toHaveBeenCalledTimes(1);
      expect(document.querySelector('[role="menu"]')).toBeNull();
      // Before the menu has given focus back: the next control is pressed.
      button("Rest").focus();
      await act(async () => {
        vi.advanceTimersByTime(50);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(document.activeElement).toBe(button("Rest"));
  });
});
