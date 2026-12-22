// One section of Today: its heading, how much is left in it, a way to the full page, its content.
// The part is packages/ui's (TodaySection, from the design library); this names it for the page:
// the section's id, its heading's (which a tile jumps to and focuses), and its count's test id.
import { TodaySection as TodaySectionPart } from "@composable-os/ui/components/today";
import type { ReactNode } from "react";

export function TodaySection({
  id,
  title,
  count,
  action,
  children,
}: {
  id: string;
  title: string;
  /** What is left (and done), in words: "2 left · 1 done". */
  count?: string | undefined;
  /** A link to the place this section is part of. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <TodaySectionPart
      id={id}
      className="scroll-mt-4"
      aria-labelledby={`${id}-title`}
      title={title}
      titleProps={{ id: `${id}-title`, tabIndex: -1, className: "outline-none" }}
      hasCount={Boolean(count)}
      countLabel={count ?? ""}
      countProps={{ "data-testid": `${id}-count` }}
      hasAction={Boolean(action)}
      action={action}
      // The section's content fills its width, whatever it is (a list, a card, a pack's screen).
      content={<div className="grid w-full min-w-0 gap-3">{children}</div>}
    />
  );
}
