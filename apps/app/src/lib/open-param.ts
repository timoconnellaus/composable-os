// A list opened on one of its records (stage 86 Part E): `?open=<id>` opens that record's sheet
// over the list, as search opens an order to send on Orders (`/x/shop.shipment?view=…&open=<id>`).
// Read from the URL as written, so a list whose route does not declare `open` still sees it;
// closing the sheet takes it off the URL without a new history entry.
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";

/** The record id `?open=` names, if any. */
export function openParamOf(search: unknown): string | null {
  const open = (search as { open?: unknown } | null)?.open;
  return typeof open === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(open) ? open : null;
}

/**
 * The record the URL asks a list to open (`?open=<id>`), and `setOpen` to change it: an id opens
 * that record's sheet, null closes it. The list draws the sheet; this only keeps the URL.
 */
export function useOpenParam(): { open: string | null; setOpen: (id: string | null) => void } {
  const search = useRouterState({ select: (s) => s.location.search });
  const navigate = useNavigate();
  const open = openParamOf(search);
  const setOpen = useCallback(
    (id: string | null) => {
      void navigate({
        to: ".",
        search: ((current: Record<string, unknown>) => {
          const { open: _open, ...rest } = current;
          return id ? { ...rest, open: id } : rest;
        }) as never,
        replace: true,
      });
    },
    [navigate],
  );
  return { open, setOpen };
}
