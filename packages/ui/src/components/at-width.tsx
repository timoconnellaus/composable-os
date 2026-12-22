// What a screen draws at one width only where a class cannot hide it: a part open in a portal (a
// sheet, a dialog) is drawn outside the screen, beyond the reach of md:hidden on the screen. The
// generator (design/tools/gen.mjs) wraps such a part in it when a screen's phone and desk frames
// draw it differently, so only the one for the window's width is open.
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import type { ReactNode } from "react";

export interface AtWidthProps {
  /** Drawn on a phone's width (under md) when true, on a wider window when false. */
  phone: boolean;
  children?: ReactNode;
}

export function AtWidth({ phone, children }: AtWidthProps) {
  return useIsMobile() === phone ? children : null;
}
