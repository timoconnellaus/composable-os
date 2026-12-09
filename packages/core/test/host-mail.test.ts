// The host's built-in mail on a host of many clients (ADR 0991): with no connection chosen, the
// host's mail goes from the sender the runner keeps (`no-reply@<verified domain>`), and its sign-in
// kind applies without review by the host's default until a human admin sets the switch. Only the
// integration host's flag gives that default, only for the sign-in kind the gatekeeper gave, and
// the approval policy and the floor still decide. The runner's side is
// apps/runner/test-two-clients/host-mail.test.ts.
import { flag } from "@composable-os/db";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  customerCodeTarget,
  HOST_MAIL_CONNECTION_ID,
  HOST_MAIL_NOT_SET_UP,
  type HostMailSender,
  hostMailAddress,
  hostMailSenderInUse,
  type IntegrationRuntime,
  invokeByName,
  loadHostMailSender,
  type OutboundSubmission,
  SYSTEM_USER,
  signInKindApplies,
  signInMailState,
  submitOutbound,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, setPreset } from "./helpers.ts";

const ready: HostMailSender = {
  address: "no-reply@mail.gym-a.test",
  resource: "f-host",
  problem: null,
};
const notYet: HostMailSender = { address: null, resource: null, problem: HOST_MAIL_NOT_SET_UP };

/** A runtime with only what these operations call: the built-in mail as given. */
function runtimeWith(sender: HostMailSender | null | Error): IntegrationRuntime {
  return {
    availableVendors: async () => ["email-send"],
    hostMail: async () => {
      if (sender instanceof Error) throw sender;
      return sender;
    },
  } as unknown as IntegrationRuntime;
}

let action = 0;

function signIn(overrides: Partial<OutboundSubmission> = {}, tag = "email.signin") {
  action += 1;
  return {
    connectionId: HOST_MAIL_CONNECTION_ID,
    connectionTitle: "Your host's mail",
    vendor: "email-send",
    facetKey: "f-host",
    resourceTitle: ready.address as string,
    action,
    description: {
      title: "Your The CRM sign-in code",
      description: "A sign-in code",
      fields: [],
      implementsRevert: false,
      autoApprovable: true,
      actionKind: { tag, label: "Send sign-in codes" },
    },
    actor: "automation",
    user: SYSTEM_USER,
    origin: { surface: "system", automationId: "system.customer-mail" },
    ...overrides,
  } satisfies OutboundSubmission;
}

// Storage is the file's: each test starts with the kind as migration 0491 leaves it.
beforeEach(async () => {
  await rawSql.run(
    "UPDATE core_outbound_kind SET auto_approve = false, updated_by = NULL WHERE tag = 'email.signin'",
  );
});

async function setKind(admin: ActingUser, enabled: boolean) {
  await invokeByName("outbound.setAutoApprove", { tag: "email.signin", enabled }, context(admin));
}

describe("the sign-in kind's switch", () => {
  it("is the host's default on the built-in mail until a human admin sets it either way", () => {
    const untouched = { auto_approve: 0, auto_approvable: 1, updated_by: null };
    expect(signInKindApplies(untouched, true)).toEqual({ enabled: true, byHost: true });
    expect(signInKindApplies(undefined, true)).toEqual({ enabled: true, byHost: true });
    // Anywhere else it is the admin's switch, as before (ADR 0456).
    expect(signInKindApplies(untouched, false)).toEqual({ enabled: false, byHost: false });
    expect(signInKindApplies(undefined, false)).toEqual({ enabled: false, byHost: false });
    // An admin's choice wins, on or off.
    const off = { auto_approve: 0, auto_approvable: 1, updated_by: "usr_admin" };
    expect(signInKindApplies(off, true)).toEqual({ enabled: false, byHost: false });
    const on = { auto_approve: 1, auto_approvable: 1, updated_by: "usr_admin" };
    expect(signInKindApplies(on, true)).toEqual({ enabled: true, byHost: false });
    // A kind its gatekeeper does not mark auto-approvable never applies.
    const never = { auto_approve: 0, auto_approvable: 0, updated_by: null };
    expect(signInKindApplies(never, true)).toEqual({ enabled: false, byHost: false });
  });

  it("is migration 0491's row, set by no admin", async () => {
    const row = await db.query
      .selectFrom("core_outbound_kind")
      .select(["auto_approve", "updated_by"])
      .where("tag", "=", "email.signin")
      .executeTakeFirstOrThrow();
    expect({ ...row, auto_approve: flag(row.auto_approve) }).toEqual({
      auto_approve: false,
      updated_by: null,
    });
  });
});

describe("the gate on the host's sign-in mail", () => {
  it("applies a sign-in code at once only when the integration host flags the built-in mail", async () => {
    expect((await submitOutbound(db, signIn({ hostSignInDefault: true }))).decision).toBe("auto");
    // Without the flag: the kind as it stands, reviewed until an admin turns it on.
    expect((await submitOutbound(db, signIn())).decision).toBe("review");
  });

  it("gives the default to the sign-in kind alone, and only as the gatekeeper marked it", async () => {
    expect(
      (await submitOutbound(db, signIn({ hostSignInDefault: true }, "email.send"))).decision,
    ).toBe("review");
    const plain = signIn({ hostSignInDefault: true });
    plain.description = { ...plain.description, autoApprovable: false };
    expect((await submitOutbound(db, plain)).decision).toBe("review");
  });

  it("obeys an admin who turned the kind off", async () => {
    const admin = await createUser("admin");
    await setKind(admin, false);
    expect((await submitOutbound(db, signIn({ hostSignInDefault: true }))).decision).toBe("review");
    await setKind(admin, true);
    expect((await submitOutbound(db, signIn())).decision).toBe("auto");
  });

  it("still follows the approval policy and the floor", async () => {
    await setPreset("cautious");
    try {
      expect((await submitOutbound(db, signIn({ hostSignInDefault: true }))).decision).toBe(
        "review",
      );
    } finally {
      await setPreset("balanced");
    }
    const floored = signIn({
      hostSignInDefault: true,
      floor: { automation: { outbound: "review" } },
    });
    expect((await submitOutbound(db, floored)).decision).toBe("review");
  });
});

describe("where the host's mail goes from", () => {
  it("is the built-in mail while no connection is chosen", async () => {
    expect(await customerCodeTarget(db.query, ready)).toEqual({
      target: { connectionId: HOST_MAIL_CONNECTION_ID, resource: "f-host" },
    });
    expect(await customerCodeTarget(db.query, notYet)).toEqual({ problem: HOST_MAIL_NOT_SET_UP });
    // A single-client deployment: as before.
    expect(await customerCodeTarget(db.query, null)).toEqual({
      problem: expect.stringMatching(/no email connection is chosen/),
    });
  });

  it("is ready at once on the built-in mail, by the host's default", async () => {
    expect(await signInMailState(db.query, {}, ready)).toEqual({
      kind: { tag: "email.signin", label: "Send sign-in codes" },
      autoApproved: true,
      byHost: true,
      ready: true,
      problem: null,
    });
    expect(await signInMailState(db.query, {}, notYet)).toMatchObject({
      ready: false,
      problem: HOST_MAIL_NOT_SET_UP,
    });
    expect(await signInMailState(db.query, {}, null)).toMatchObject({
      ready: false,
      byHost: false,
      problem: expect.stringMatching(/no email connection is chosen/),
    });
  });

  it("says what to turn on when an admin turned it off, with no deployment's words (U9)", async () => {
    const admin = await createUser("admin");
    await setKind(admin, false);
    const state = await signInMailState(db.query, {}, ready);
    expect(state).toMatchObject({ ready: false, autoApproved: false, byHost: false });
    expect(state.problem).toMatch(/an admin turns on "Send sign-in codes" on Settings → Users/);
    expect(state.problem).not.toMatch(/Integrations|APPROVAL_FLOOR/);
  });

  it("is a problem, never a sender, when the runner cannot be asked", async () => {
    expect(await loadHostMailSender(runtimeWith(new Error("down")))).toMatchObject({
      address: null,
      problem: expect.stringMatching(/could not be checked/),
    });
    expect(await loadHostMailSender(undefined)).toBeNull();
    expect(hostMailAddress("mail.gym-a.test")).toBe("no-reply@mail.gym-a.test");
  });

  it("is not asked for while an admin's connection is chosen", async () => {
    let asked = 0;
    const counting = {
      hostMail: async () => {
        asked += 1;
        return ready;
      },
    } as unknown as IntegrationRuntime;
    expect(await hostMailSenderInUse(db.query, counting)).toEqual(ready);
    expect(asked).toBe(1);
    await rawSql.run(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ('customer_email_connection', '\"con_chosen\"', ?)",
      new Date().toISOString(),
    );
    try {
      expect(await hostMailSenderInUse(db.query, counting)).toBeNull();
      expect(asked).toBe(1);
    } finally {
      await rawSql.run("DELETE FROM core_settings WHERE key = 'customer_email_connection'");
    }
  });
});

describe("the settings say so", () => {
  it("customer.settings.get names the built-in sender, in use while none is chosen", async () => {
    const admin = await createUser("admin");
    const ctx = { ...context(admin), integrations: runtimeWith(ready) };
    const settings = (await invokeByName("customer.settings.get", {}, ctx)) as {
      hostMail: unknown;
      signInMail: { ready: boolean; byHost: boolean };
    };
    expect(settings.hostMail).toEqual({ address: ready.address, problem: null, inUse: true });
    expect(settings.signInMail).toMatchObject({ ready: true, byHost: true });
    // On a single-client deployment there is none, and nothing changes.
    const single = (await invokeByName(
      "customer.settings.get",
      {},
      { ...context(admin), integrations: runtimeWith(null) },
    )) as { hostMail: unknown; signInMail: { ready: boolean } };
    expect(single.hostMail).toBeNull();
    expect(single.signInMail.ready).toBe(false);
  });

  it("outbound.kinds shows the sign-in kind on by the host's default, and the admin's choice after", async () => {
    const admin = await createUser("admin");
    const kinds = async () =>
      (
        (await invokeByName(
          "outbound.kinds",
          {},
          { ...context(admin), integrations: runtimeWith(ready) },
        )) as { items: { tag: string; autoApprove: boolean; byHost: boolean }[] }
      ).items.find((k) => k.tag === "email.signin");
    expect(await kinds()).toMatchObject({ autoApprove: true, byHost: true });
    await setKind(admin, false);
    expect(await kinds()).toMatchObject({ autoApprove: false, byHost: false });
  });

  it("choosing the built-in mail is choosing no connection: it cannot be chosen by id", async () => {
    const admin = await createUser("admin");
    await expect(
      invokeByName(
        "customer.settings.update",
        { emailConnectionId: HOST_MAIL_CONNECTION_ID },
        context(admin),
      ),
    ).rejects.toThrow(/cannot send customer mail/);
    await invokeByName("customer.settings.update", { emailConnectionId: null }, context(admin));
    expect(
      await rawSql.first<{ n: number }>(
        "SELECT COUNT(*) AS n FROM core_integration_connection WHERE id = ?",
        HOST_MAIL_CONNECTION_ID,
      ),
    ).toEqual({ n: 0 });
  });
});
