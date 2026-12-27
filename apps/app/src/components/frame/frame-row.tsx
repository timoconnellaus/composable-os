// The row the whole signed-in shell stands in: the frame, and the assistant docked beside it. As
// high as the window, and never scrolled itself.
import type { ComponentProps } from "react";

export function FrameRow(props: Omit<ComponentProps<"div">, "className">) {
  return <div className="flex h-dvh w-full overflow-hidden" {...props} />;
}
