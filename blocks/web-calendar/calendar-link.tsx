// "Keep my phone calendar up to date" (stage 142, ADR 0890), for the web: a private link a calendar
// app follows, made, copied and turned off here. The link is a secret the host shows once, when it
// is made, so it is held only while this is on the page.
import {
  CALENDAR_LINK_SAYS,
  type CalendarHooks,
  calendarLinkOpen,
  calendarLinkUrl,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type Hooks = Pick<
  CalendarHooks,
  "useCalendarLink" | "useMakeCalendarLink" | "useTurnOffCalendarLink"
>;

export function CalendarLink({
  calendar,
  hostUrl,
}: {
  calendar: Hooks;
  /** The host's own address, which the link starts with (`https://admin.example.com`). */
  hostUrl: string;
}) {
  const link = calendar.useCalendarLink();
  const make = calendar.useMakeCalendarLink();
  const turnOff = calendar.useTurnOffCalendarLink();
  const [url, setUrl] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  if (link.isPending) return <PageSkeleton inPage shape="form" label="your calendar link" />;
  if (link.error || !link.data) return <FieldError>{CALENDAR_LINK_SAYS.failed}</FieldError>;

  async function act(what: () => Promise<void>) {
    setProblem(false);
    setSaid(null);
    try {
      await what();
    } catch {
      setProblem(true);
    }
  }
  const newLink = () =>
    act(async () => {
      const made = await make.mutateAsync({});
      setUrl(calendarLinkUrl(made.path, hostUrl));
      link.refetch?.();
    });
  const off = () =>
    act(async () => {
      await turnOff.mutateAsync({});
      setUrl(null);
      setSaid(CALENDAR_LINK_SAYS.isOff);
      link.refetch?.();
    });
  const copy = (made: string) =>
    act(async () => {
      await navigator.clipboard.writeText(made);
      setSaid(CALENDAR_LINK_SAYS.copied);
    });
  return (
    <CalendarLinkView
      url={url}
      active={link.data.active}
      said={said}
      problem={problem}
      making={make.isPending}
      turningOff={turnOff.isPending}
      onMake={() => void newLink()}
      onTurnOff={() => void off()}
      onCopy={(made) => void copy(made)}
    />
  );
}

/** The link's part of the account as it is drawn: none yet, one just made, or one already going. */
export function CalendarLinkView({
  url,
  active,
  said,
  problem,
  making,
  turningOff,
  onMake,
  onTurnOff,
  onCopy,
}: {
  /** The link just made, which the host shows once. */
  url: string | null;
  active: boolean;
  said: string | null;
  problem: boolean;
  making: boolean;
  turningOff: boolean;
  onMake: () => void;
  onTurnOff: () => void;
  onCopy: (url: string) => void;
}) {
  const offButton = (
    <Button type="button" variant="outline" size="touch" disabled={turningOff} onClick={onTurnOff}>
      {CALENDAR_LINK_SAYS.off}
    </Button>
  );

  return (
    <div className="grid justify-items-start gap-3">
      {url ? (
        <>
          <p>{CALENDAR_LINK_SAYS.secret}</p>
          <code className="bg-muted max-w-full rounded-md p-3 text-sm break-all">{url}</code>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="touch">
              <a href={calendarLinkOpen(url)}>{CALENDAR_LINK_SAYS.open}</a>
            </Button>
            <Button type="button" variant="outline" size="touch" onClick={() => onCopy(url)}>
              {CALENDAR_LINK_SAYS.copy}
            </Button>
            {offButton}
          </div>
        </>
      ) : active ? (
        <>
          <p>{CALENDAR_LINK_SAYS.on}</p>
          <p className="text-muted-foreground text-sm">
            {CALENDAR_LINK_SAYS.replaceAbout} {CALENDAR_LINK_SAYS.offAbout}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="touch" disabled={making} onClick={onMake}>
              {CALENDAR_LINK_SAYS.replace}
            </Button>
            {offButton}
          </div>
        </>
      ) : (
        <>
          <p>{CALENDAR_LINK_SAYS.about}</p>
          <Button type="button" size="touch" disabled={making} onClick={onMake}>
            {CALENDAR_LINK_SAYS.make}
          </Button>
        </>
      )}
      <p role="status" className={said ? "text-sm" : "sr-only"}>
        {said}
      </p>
      {problem ? <FieldError>{CALENDAR_LINK_SAYS.failed}</FieldError> : null}
    </div>
  );
}
