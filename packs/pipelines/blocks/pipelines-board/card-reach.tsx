// How staff reach the person from a card: call, email, note and the rest of it. A call or an email
// leaves the app, so the number or address stays in sight with the button that writes it down.
import type { CardDetail } from "@composable-os/pack-pipelines/client";
import { ContactIcon, MailIcon, NotebookPenIcon, PhoneIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "../ui-button/button.tsx";

export type Contact = "call" | "email" | "message";

export const LOG_WORDS: Record<Contact, string> = {
  call: "Log a call",
  email: "Log an email",
  message: "Log a message",
};

export const LOGGED_WORDS: Record<Contact, string> = {
  call: "Call logged",
  email: "Email logged",
  message: "Message logged",
};

const ACT = "min-h-11 min-w-0 flex-1 gap-1.5 px-1.5";

/** One way to reach the person, with what staff do with it. */
export function Reach({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value}</span>
      {children}
    </div>
  );
}

export function CardActs({
  person,
  reached,
  logged,
  busy,
  detailsRef,
  onReach,
  onLog,
  onNote,
  onDetails,
}: {
  person: CardDetail["card"]["person"];
  /** What was pressed last: its number or address is shown until it is logged. */
  reached: "call" | "email" | null;
  /** What was just written down. */
  logged: Contact | null;
  busy: boolean;
  detailsRef: Ref<HTMLButtonElement>;
  onReach: (kind: "call" | "email") => void;
  onLog: (kind: Contact) => void;
  onNote: () => void;
  onDetails: () => void;
}) {
  const value = reached === "call" ? person.mobile : reached === "email" ? person.email : null;
  return (
    <div className="grid gap-3">
      <div className="flex gap-1.5 md:gap-2" data-cos="part:pipelines.card.reach">
        {person.mobile && (
          <Button asChild variant="outline" className={ACT}>
            <a href={`tel:${person.mobile.replace(/[^\d+]/g, "")}`} onClick={() => onReach("call")}>
              <PhoneIcon aria-hidden />
              Call
            </a>
          </Button>
        )}
        {person.email && (
          <Button asChild variant="outline" className={ACT}>
            <a href={`mailto:${person.email}`} onClick={() => onReach("email")}>
              <MailIcon aria-hidden />
              Email
            </a>
          </Button>
        )}
        <Button variant="outline" className={ACT} onClick={onNote}>
          <NotebookPenIcon aria-hidden />
          Note
        </Button>
        <Button ref={detailsRef} variant="outline" className={ACT} onClick={onDetails}>
          <ContactIcon aria-hidden />
          Details
        </Button>
      </div>
      {reached && value && (
        <Reach label={reached === "call" ? "Mobile" : "Email"} value={value}>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onLog(reached)}>
            {LOG_WORDS[reached]}
          </Button>
        </Reach>
      )}
      {logged && (
        <p role="status" className="text-sm text-muted-foreground">
          {LOGGED_WORDS[logged]}
        </p>
      )}
    </div>
  );
}
