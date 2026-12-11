// The staff app's theme (ADR 1041 as amended 2026-12-11; design/README.md, A product's theme): the
// product names it once (`theme` in products/<id>/product.ts, `Gym`), the host reads it per
// request with the rest of the product (`currentProductTheme`, the client's own product on a host
// of many), and the server writes it on <html> as `data-brand`, so the first paint wears it. The
// library's Brand modes are design/tokens/tokens.css, which styles.css loads once, as the frames
// check's page does (apps/screens/frames/frames.css). Light or dark stays the person's choice
// (theme.tsx), which sets `data-theme` beside the `.dark` class.
//
// A client's own brand is never a `data-brand` here: the staff app takes only its logo and accent
// (ADR 1041), over the product's theme.

import { currentProductTheme } from "@composable-os/core";
import { createIsomorphicFn } from "@tanstack/react-start";
import type { ReactNode } from "react";

/**
 * The theme the page wears: on the server, the product's for this request; in the browser, what
 * the server wrote on <html> (the page never asks for it again).
 */
export const staffTheme = createIsomorphicFn()
  .server((): string | null => currentProductTheme())
  .client((): string | null => document.documentElement.dataset.brand ?? null);

/** The document's root, wearing `theme` (none: the default look, Composable OS). */
export function ThemedHtml({ theme, children }: { theme: string | null; children: ReactNode }) {
  return (
    <html lang="en" data-brand={theme ?? undefined} suppressHydrationWarning>
      {children}
    </html>
  );
}
