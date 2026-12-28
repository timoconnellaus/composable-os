// The check-in tablet (stage 169, ADR 2293): someone holds up the code in their app, or a card, or
// types their name and PIN, and is checked in. The person's code comes from the camera where the
// browser can read codes, and from a scanner that types like a keyboard anywhere.
//
// Someone who may not come in is told to see the desk and nothing more: whoever is behind them can
// read this screen. Why is on their own phone and in the staff's list. It shows a first name only,
// lists nobody, and goes back to the start by itself. Built from
// .kim/mockups/gym/getting-in/index.html and the drawn tablet (apps/screens/waiting/bookings/kiosk.tsx).
import { formatClock } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { deskCall, deskRule } from "#/lib/desk-api";

export interface Arrival {
  result: "welcome" | "desk" | "not_found" | "locked";
  firstName: string | null;
  booked: { title: string; startsAt: string } | null;
  timezone: string;
  /** The door beside the tablet: opened, or it could not be; null where it opens none. */
  door: "open" | "closed" | null;
  locked: "name" | "code" | null;
}

type Screen =
  | { kind: "ready"; notice: string | null }
  | { kind: "name"; notice: string | null }
  | { kind: "answer"; arrival: Arrival }
  | { kind: "not_working" };

/** An answer stays this long, then the tablet is ready for the next person. */
const ANSWER_MS = 5_000;
/** A name half typed is cleared after this long untouched. */
const TYPING_MS = 45_000;
/** How often the tablet says it is still here. */
const HEARTBEAT_MS = 5 * 60_000;

const NOT_FOUND = "Not found. Try again, or see the desk.";
const LOCKED = {
  name: "Name and PIN are off for a few minutes. Use your code, or see the desk.",
  code: "Codes are off for a minute. Use your name and PIN, or see the desk.",
};

export function CheckIn({ onNotEnrolled }: { onNotEnrolled: () => void }) {
  const [screen, setScreen] = useState<Screen>({ kind: "ready", notice: null });
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  const arrive = useCallback(
    async (input: { code: string } | { name: string; pin: string }) => {
      // The camera reads the same code many times a second: one call at a time.
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      try {
        const arrival = await deskCall<Arrival>("visit.arrive", input);
        if (arrival.result === "not_found") {
          setScreen({ kind: "code" in input ? "ready" : "name", notice: NOT_FOUND });
        } else if (arrival.result === "locked") {
          setScreen({
            kind: arrival.locked === "name" ? "ready" : "name",
            notice: LOCKED[arrival.locked ?? "code"],
          });
        } else {
          setScreen({ kind: "answer", arrival });
        }
      } catch (error) {
        if (deskRule(error) === "device_not_enrolled") onNotEnrolled();
        else setScreen({ kind: "not_working" });
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
    [onNotEnrolled],
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      deskCall("device.heartbeat").catch((error) => {
        if (deskRule(error) === "device_not_enrolled") onNotEnrolled();
      });
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [onNotEnrolled]);

  // An answer, or a tablet that could not reach the business, clears itself.
  useEffect(() => {
    if (screen.kind !== "answer" && screen.kind !== "not_working") return;
    const timer = window.setTimeout(() => setScreen({ kind: "ready", notice: null }), ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [screen]);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-8 p-6 text-center">
      {screen.kind === "ready" && (
        <Ready
          notice={screen.notice}
          busy={busy}
          onCode={(code) => void arrive({ code })}
          onName={() => setScreen({ kind: "name", notice: null })}
        />
      )}
      {screen.kind === "name" && (
        <NameAndPin
          notice={screen.notice}
          busy={busy}
          onSubmit={(name, pin) => void arrive({ name, pin })}
          onBack={() => setScreen({ kind: "ready", notice: null })}
        />
      )}
      {screen.kind === "answer" && <Answer arrival={screen.arrival} />}
      {screen.kind === "not_working" && (
        <section className="grid gap-4" role="status">
          <h1 className="text-5xl font-semibold">Check-in is not working</h1>
          <p className="text-2xl text-muted-foreground">Please see the desk</p>
        </section>
      )}
    </main>
  );
}

function Answer({ arrival }: { arrival: Arrival }) {
  return (
    <section className="grid gap-4" role="status">
      {arrival.result === "welcome" ? (
        <>
          <h1 className="text-5xl font-semibold">
            {arrival.firstName ? `Welcome, ${arrival.firstName}` : "Welcome"}
          </h1>
          {arrival.door && (
            <p className="text-4xl font-medium">
              {arrival.door === "open" ? "Door open" : "The door didn't open. Please see the desk."}
            </p>
          )}
          {arrival.booked && (
            <p className="text-2xl text-muted-foreground">
              {arrival.booked.title}, {formatClock(arrival.booked.startsAt, arrival.timezone)}
            </p>
          )}
        </>
      ) : (
        <h1 className="text-5xl font-semibold">Please see the desk</h1>
      )}
    </section>
  );
}

function Notice({ children }: { children: string | null }) {
  return children ? <FieldError className="text-xl">{children}</FieldError> : null;
}

function Ready({
  notice,
  busy,
  onCode,
  onName,
}: {
  notice: string | null;
  busy: boolean;
  onCode: (code: string) => void;
  onName: () => void;
}) {
  const camera = canReadCodes();
  const typed = useRef("");
  // A scanner on a cable types the code and presses Enter. What was typed is held here for a
  // moment and never shown.
  useEffect(() => {
    let timer = 0;
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      window.clearTimeout(timer);
      if (event.key === "Enter" && typed.current.length >= 6) {
        // Not the button that happens to be focused.
        event.preventDefault();
        const code = typed.current;
        typed.current = "";
        onCode(code);
        return;
      }
      if (event.key.length === 1 && typed.current.length < 200) typed.current += event.key;
      timer = window.setTimeout(() => {
        typed.current = "";
      }, 500);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.clearTimeout(timer);
    };
  }, [onCode]);

  return (
    <>
      <h1 className="text-5xl font-semibold">Check in</h1>
      {camera && <Camera onCode={onCode} />}
      <p className="text-2xl text-muted-foreground" aria-live="polite">
        {busy
          ? "Checking…"
          : camera
            ? "Hold your code to the camera"
            : "Hold your code to the scanner, or use your name and PIN"}
      </p>
      <Notice>{notice}</Notice>
      <Button size="lg" variant="outline" className="h-16 px-8 text-xl" onClick={onName}>
        Use my name and PIN
      </Button>
    </>
  );
}

interface CodeReader {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type CodeReaderClass = new (options: { formats: string[] }) => CodeReader;

const codeReader = () => (globalThis as { BarcodeDetector?: CodeReaderClass }).BarcodeDetector;

/** Whether this browser reads codes from its camera itself. */
const canReadCodes = () => Boolean(codeReader() && navigator.mediaDevices?.getUserMedia);

function Camera({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [off, setOff] = useState(false);
  useEffect(() => {
    const Reader = codeReader();
    if (!Reader) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let gone = false;
    const reader = new Reader({ formats: ["qr_code"] });
    const look = async () => {
      if (gone || !video.current) return;
      try {
        const [found] = await reader.detect(video.current);
        if (found?.rawValue && !gone) onCode(found.rawValue);
      } catch {
        // A frame that could not be read: the next one is tried.
      }
      if (!gone) timer = window.setTimeout(look, 300);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then(async (opened) => {
        if (gone || !video.current) return stop(opened);
        stream = opened;
        video.current.srcObject = opened;
        await video.current.play();
        void look();
      })
      .catch(() => setOff(true));
    return () => {
      gone = true;
      window.clearTimeout(timer);
      if (stream) stop(stream);
    };
  }, [onCode]);
  if (off) {
    return (
      <p className="max-w-md text-xl">
        The camera is off. Turn it on for this page in the browser's settings.
      </p>
    );
  }
  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label="What the camera sees"
      className="size-80 -scale-x-100 rounded-2xl bg-muted object-cover"
    />
  );
}

const stop = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop();
};

function NameAndPin({
  notice,
  busy,
  onSubmit,
  onBack,
}: {
  notice: string | null;
  busy: boolean;
  onSubmit: (name: string, pin: string) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // What someone started typing does not wait for the next person.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each key starts the wait again
  useEffect(() => {
    const timer = window.setTimeout(onBack, TYPING_MS);
    return () => window.clearTimeout(timer);
  }, [name, pin, onBack]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !pin) {
      setProblem(name.trim() ? "Enter your PIN" : "Enter your full name");
      return;
    }
    setProblem(null);
    onSubmit(name.trim(), pin);
    setPin("");
  }
  return (
    <Form onSubmit={submit} className="grid w-full max-w-md gap-6 text-left">
      <h1 className="text-center text-4xl font-semibold">Your name and PIN</h1>
      <Notice>{notice}</Notice>
      <Field className="grid gap-2">
        <FieldLabel htmlFor="check-in-name">Full name</FieldLabel>
        <Input
          id="check-in-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={200}
          className="h-16 text-2xl md:text-2xl"
        />
      </Field>
      <Field className="grid gap-2">
        <FieldLabel htmlFor="check-in-pin">PIN</FieldLabel>
        <Input
          id="check-in-pin"
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          autoComplete="off"
          maxLength={4}
          className="h-16 text-2xl tracking-widest md:text-2xl"
        />
        <FieldError>{problem}</FieldError>
      </Field>
      <Button type="submit" size="lg" className="h-16 text-xl" disabled={busy}>
        {busy ? "Checking…" : "Check in"}
      </Button>
      <Button
        type="button"
        size="lg"
        variant="ghost"
        className="h-14 text-lg"
        onClick={onBack}
        disabled={busy}
      >
        Back
      </Button>
    </Form>
  );
}
