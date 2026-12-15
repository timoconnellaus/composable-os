// The test Worker: the real gatekeeper Worker plus a host-like harness standing in for the CRM's
// integration host (the Workshop side), and a fake SES (vitest.config.ts sends every outbound
// fetch to FakeSes).

import { DurableObject, RpcTarget, WorkerEntrypoint } from "cloudflare:workers";
import type {
  ActionDescription,
  ActionKind,
  ObservationDescription,
  ResourceDescription,
} from "@composable-os/gatekeeper-interface/gatekeeper";
import type { OutgoingEmail } from "../src/transport";
import type { EmailSendSession } from "../src/types";
import { EmailSendAccount, EmailSendGatekeeper } from "../src/worker";
import { fakeEmail, observations, sentEmails, submissions } from "./fakes";

/**
 * The real facet, plus a way for a test to seed its storage as an older version of it left it
 * (the idempotency keys remembered before keys were kept per class).
 */
export class SeedableEmailSendGatekeeper extends EmailSendGatekeeper {
  async seedStorage(key: string, value: unknown): Promise<void> {
    this.ctx.storage.kv.put(key, value);
  }
}

/** This Worker's env as a host of many clients has it (`SENDER_DOMAINS_PER_CLIENT`, stage 66). */
const perClient = (env: Cloudflare.Env): Cloudflare.Env =>
  ({ ...env, SENDER_DOMAINS_PER_CLIENT: "true" }) as Cloudflare.Env;

/** The real facet on a host of many clients: the same code, the deployment's flag set. */
export class PerClientEmailSendGatekeeper extends EmailSendGatekeeper {
  constructor(ctx: DurableObjectState<{ sender: string }>, env: Cloudflare.Env) {
    super(ctx, perClient(env));
  }
}

/** The real account on a host of many clients. */
export class PerClientEmailSendAccount extends EmailSendAccount {
  constructor(ctx: ExecutionContext, env: Cloudflare.Env) {
    super(ctx, perClient(env));
  }
}

// Named one by one: the Workers pool derives ctx.exports from the main module's own export names,
// and does not follow `export *`.
export { default, EmailSendVerifier, GatekeeperVendor } from "../src/worker";
export { EmailSendAccount, EmailSendGatekeeper };

/** The OutgoingEmail an SES v2 SendEmail body carries (transport.ts, sendEmailRequest). */
function fromSendEmail(body: SesSendEmail): OutgoingEmail {
  const simple = body.Content.Simple;
  const decode = (type: string, raw: string): string | Uint8Array => {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    return type.startsWith("text/") ? new TextDecoder().decode(bytes) : bytes;
  };
  return {
    from: body.FromEmailAddress,
    to: body.Destination.ToAddresses,
    ...(body.Destination.CcAddresses ? { cc: body.Destination.CcAddresses } : {}),
    ...(body.Destination.BccAddresses ? { bcc: body.Destination.BccAddresses } : {}),
    subject: simple.Subject.Data,
    ...(simple.Body.Text ? { text: simple.Body.Text.Data } : {}),
    ...(simple.Body.Html ? { html: simple.Body.Html.Data } : {}),
    ...(body.ReplyToAddresses?.[0] ? { replyTo: body.ReplyToAddresses[0] } : {}),
    ...(simple.Headers
      ? { headers: Object.fromEntries(simple.Headers.map((h) => [h.Name, h.Value])) }
      : {}),
    ...(simple.Attachments
      ? {
          attachments: simple.Attachments.map((a) => ({
            disposition: "attachment" as const,
            filename: a.FileName,
            type: a.ContentType,
            content: decode(a.ContentType, a.RawContent),
          })),
        }
      : {}),
  };
}

interface SesSendEmail {
  FromEmailAddress: string;
  Destination: { ToAddresses: string[]; CcAddresses?: string[]; BccAddresses?: string[] };
  ReplyToAddresses?: string[];
  Content: {
    Simple: {
      Subject: { Data: string };
      Body: { Text?: { Data: string }; Html?: { Data: string } };
      Headers?: { Name: string; Value: string }[];
      Attachments?: { FileName: string; ContentType: string; RawContent: string }[];
    };
  };
}

/** Stands in for SES v2 in Sydney: the gatekeeper's SES calls come here (SES_FETCHER). */
export class FakeSes extends WorkerEntrypoint {
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (
      request.method !== "POST" ||
      url.origin !== "https://email.ap-southeast-2.amazonaws.com" ||
      url.pathname !== "/v2/email/outbound-emails" ||
      !request.headers.get("authorization")?.includes("/ap-southeast-2/ses/aws4_request")
    ) {
      return new Response("not SES", { status: 404 });
    }
    if (fakeEmail.failNext) {
      fakeEmail.failNext = false;
      return new Response("internal failure", { status: 500 });
    }
    sentEmails.push(fromSendEmail((await request.json()) as SesSendEmail));
    return Response.json({ MessageId: `msg-${sentEmails.length}` });
  }
}

/**
 * Stands in for the overseer's approval queue. With `autoApply`, it applies an auto-approvable
 * action while the submission is still in flight, as a host with that kind enabled may.
 */
class FakeQueue extends RpcTarget {
  readonly #autoApply: ((id: number) => Promise<void>) | undefined;
  readonly #hostSignIn: boolean;
  readonly #routine: { siteOrigin: string | null; replyTo?: string | null } | null;
  readonly #hostAgreement: boolean;

  constructor(
    autoApply?: (id: number) => Promise<void>,
    hostSignIn = false,
    routine: { siteOrigin: string | null; replyTo?: string | null } | null = null,
    hostAgreement = false,
  ) {
    super();
    this.#autoApply = autoApply;
    this.#hostSignIn = hostSignIn;
    this.#routine = routine;
    this.#hostAgreement = hostAgreement;
  }

  /**
   * The client's verified sender domains, as a host of many clients answers from the client's
   * environment (stage 66). Undefined: the method is missing, as a single-client host's queue.
   */
  senderDomainsAnswer: unknown = undefined;
  async senderDomains(): Promise<unknown> {
    if (this.senderDomainsAnswer === undefined) throw new Error("senderDomains is not a method");
    return this.senderDomainsAnswer;
  }

  /** What the host says opened the queue (ADR 0645): one of its own purposes, or null. */
  hostPurposeAnswer: string | null | undefined = undefined;
  async hostPurpose(): Promise<string | null> {
    return this.hostPurposeAnswer ?? null;
  }

  /** Who the host says is calling (issue #286); empty, it does not say, as an older host. */
  callerKeySpaceAnswer = "";
  async callerKeySpace(): Promise<string> {
    return this.callerKeySpaceAnswer;
  }

  /** As the CRM's integration host answers: true only for its own agreements mail (ADR 0645). */
  async isHostAgreementMail(): Promise<boolean> {
    return this.#hostAgreement;
  }

  /** As the CRM's integration host answers: only for its own routine mail, decided routine (ADR 0590). */
  async hostRoutineMail(): Promise<{ siteOrigin: string | null; replyTo?: string | null } | null> {
    return this.#routine;
  }

  /** As the CRM's integration host answers: true only for its own sign-in mail (ADR 0456). */
  async isHostSignInMail(): Promise<boolean> {
    return this.#hostSignIn;
  }

  /**
   * As the CRM's integration host answers consent (ADR 0678): a fixed answer, `refuse` for the
   * host's one plain refusal, or undefined for a host older than it (the method is missing).
   */
  contactAnswer:
    | ((to: string[]) => { allowed: { to: string; stop: boolean }[]; dropped: number })
    | "refuse"
    | undefined = undefined;
  contactAsked: { to: string[]; purpose: unknown }[] = [];
  async contactCheck(input: { to: string[]; purpose?: unknown }) {
    if (this.contactAnswer === undefined) throw new Error("contactCheck is not a method");
    this.contactAsked.push({ to: input.to, purpose: input.purpose });
    if (this.contactAnswer === "refuse") {
      throw new Error("Refused: recipient_stopped. The recipient cannot be contacted this way.");
    }
    return this.contactAnswer(input.to);
  }

  async submitAction(action: number, description: ActionDescription): Promise<void> {
    submissions.push([action, description]);
    if (description.autoApprovable === true && this.#autoApply) await this.#autoApply(action);
  }

  async authorizeObservation(description: ObservationDescription): Promise<void> {
    observations.push(description);
  }
}

type SessionMethod = keyof EmailSendSession;

/** The host side: owns the facet, as the CRM's integration host DO does. */
export class TestHost extends DurableObject<Cloudflare.Env> {
  #facet: Fetcher<EmailSendGatekeeper> | undefined;
  #session: EmailSendSession | undefined;
  #queue: FakeQueue | undefined;

  /** What the gatekeeper asked the queue about consent (ADR 0678). */
  async contactAsked(): Promise<{ to: string[]; purpose: unknown }[]> {
    return this.#queue?.contactAsked ?? [];
  }

  /** Resolves `url` through a fresh account, creates the facet and opens a session. */
  async open(
    url: string,
    options: {
      autoApply?: boolean;
      hostSignIn?: boolean;
      hostRoutine?: { siteOrigin: string | null; replyTo?: string | null };
      hostAgreement?: boolean;
      /** The host's purpose the queue answers (`agreements`, `routine-mail`, …). */
      hostPurpose?: string;
      /** Who the host says is calling (`callerKeySpace`); absent, the queue does not say. */
      callerKeySpace?: string;
      /** A facet whose storage the test may seed (`seed`). */
      seedable?: boolean;
      /**
       * How the queue answers consent (ADR 0678): who it drops and each address's stop link, or
       * its plain refusal. Absent: a host older than it.
       */
      contact?: { drop: string[]; stops: Record<string, string> } | "refuse";
      /**
       * A host of many clients (stage 66): the facet with the deployment's flag set, and how its
       * queue answers the client's sender domains (absent: the method is missing).
       */
      perClient?: { domains?: unknown };
    } = {},
  ): Promise<ResourceDescription> {
    const exported = this.ctx.exports as unknown as Record<
      string,
      (o: { props: unknown }) => unknown
    >;
    const sender = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
    const { class: gatekeeperClass } = options.perClient
      ? { class: exported.PerClientEmailSendGatekeeper?.({ props: { sender } }) }
      : await this.ctx.exports.EmailSendAccount({}).getGatekeeperClassFor(url);
    const facet = this.ctx.facets.get<SeedableEmailSendGatekeeper>("gatekeeper", () => ({
      // The real class, with a seeding method for tests; the sender is the URL's, as the
      // account's class would have it.
      class: (options.seedable
        ? // A test-only export: the generated types know the Worker's main module only.
          exported.SeedableEmailSendGatekeeper?.({ props: { sender } })
        : gatekeeperClass) as unknown as DurableObjectClass<SeedableEmailSendGatekeeper>,
    }));
    this.#facet = facet;
    const queue = new FakeQueue(
      options.autoApply ? (id) => facet.applyAction(id) : undefined,
      options.hostSignIn === true,
      options.hostRoutine ?? null,
      options.hostAgreement === true,
    );
    queue.hostPurposeAnswer = options.hostPurpose;
    if (options.perClient && "domains" in options.perClient) {
      queue.senderDomainsAnswer = options.perClient.domains;
    }
    queue.callerKeySpaceAnswer = options.callerKeySpace ?? "";
    if (options.contact === "refuse") queue.contactAnswer = "refuse";
    else if (options.contact) {
      const { stops, drop } = options.contact;
      queue.contactAnswer = (to) => {
        const allowed = to.filter((a) => !drop.includes(a));
        return {
          allowed: allowed.map((a) => ({ to: a, stop: stops[a] !== undefined })),
          dropped: to.length - allowed.length,
        };
      };
    }
    this.#queue = queue;

    this.#session = (await facet.startSession(queue as never)) as unknown as EmailSendSession;
    return facet.describe();
  }

  /** Writes `value` at `key` in the facet's storage (a facet opened `seedable`). */
  async seed(key: string, value: unknown): Promise<void> {
    await (this.#requireFacet() as unknown as Fetcher<SeedableEmailSendGatekeeper>).seedStorage(
      key,
      value,
    );
  }

  /** Calls a session method with arguments that may be anything, as extension code can. */

  async call(method: SessionMethod, args: unknown[]): Promise<unknown> {
    const session = this.#requireSession() as unknown as Record<
      SessionMethod,
      (...args: unknown[]) => Promise<unknown>
    >;
    // Called as a method: `.apply` on an RPC stub would itself be an RPC call.
    return session[method](...args);
  }

  async apply(id: number): Promise<void> {
    await this.#requireFacet().applyAction(id);
  }

  /** Applies a stoppable send with the host's stop links (ADR 0678). */
  async applyStoppable(id: number, links: unknown): Promise<void> {
    await (
      this.#requireFacet() as unknown as {
        applyStoppable(id: number, links: unknown): Promise<void>;
      }
    ).applyStoppable(id, links);
  }

  /** Applies on a host of many clients, with the client's sender domains (stage 66). */
  async applyForClient(id: number, input: unknown): Promise<void> {
    await (
      this.#requireFacet() as unknown as {
        applyForClient(id: number, input: unknown): Promise<void>;
      }
    ).applyForClient(id, input);
  }

  async reject(id: number): Promise<void> {
    await this.#requireFacet().rejectAction(id);
  }

  async revert(id: number): Promise<unknown> {
    return this.#requireFacet().revertAction(id);
  }

  async autoApprovable(): Promise<ActionKind[]> {
    return this.#requireFacet().getAutoApprovableActions();
  }

  async types(): Promise<string> {
    return this.#requireFacet().getTypeScriptTypes();
  }

  #requireFacet(): Fetcher<EmailSendGatekeeper> {
    if (!this.#facet) throw new Error("open() first");
    return this.#facet;
  }

  #requireSession(): EmailSendSession {
    if (!this.#session) throw new Error("open() first");
    return this.#session;
  }
}
