// Development only: one pack's web block mounted on its own, for the e2e specs and for a person
// trying a block before copying it (stage 41). `/blocks?block=programs-builder&component=
// ProgramBuilder&props={"programId":"rec_…"}` renders that export of the block with the pack's
// hooks (as the prop named for the pack: `programs`, `ticketing`) over a client that calls the
// host's HTTP surface from the browser, as a client app's would: signed in as staff, it is staff;
// with a customer's cookie, that customer; with neither, the public. A prop given as
// `"signIn": "customer"` is the host's own customer sign-in by code (the two calls a client app's
// sign-in block makes through its own routes), for a block that signs a guest in on the spot.
// `"packs": ["rostering"]` gives the block other packs' hooks too, each as the prop named for it
// (Jobs' schedule reads the roster through Rostering's).
// `"Turnstile": "test"` is a stand-in for the app's Turnstile widget (Forms' blocks, stage 29)
// that gives Cloudflare's test token at once, which the local runner's test secret accepts.
// `"next": {"block": "…", "component": "…", "props": {…}}` is a block of another pack named in
// `packs`, drawn where the block calls its `next` (what a form offers once it is sent), as a client
// app's page composes the two.
//
// The blocks are read where they sit (`packs/<id>/blocks/<block>/`), their base-layer imports
// joined to `blocks/` by pack-blocks-plugin.ts. A production build mounts nothing. Each pack's
// hooks come from the build's generated map (`PACK_HOOKS`, screens-plugin.ts), so the app's source
// names no pack (stage 47). The admin shows a shipped pack's declared staff screens in its own
// shell (`/s/<pack>/<screen>`); this page stays for blocks that are not screens and for specs that
// mount a block with props.
//
// The base layer's web blocks that call the host (`blocks/web-*`: the agreement blocks, stage 44)
// mount here too, and every block is also given the agreements hooks as `agreements`
// (createAgreementsHooks from @composable-os/client), for the inline agreement step, and the notes
// hooks as `notes` (createNotesHooks, stage 56), for the note composer a pack's screen opens.
// My account's blocks (`web-account*`, stage 48) are given the account hooks as `account`, and
// the shell (`web-account`) the packs' sections the host lists for the customer (`me.portal`),
// each the pack's own block with its hooks, as `cos add web-account` wires them in a client app,
// and `onFillForm`, which opens a form from Needs your attention in the block exporting
// `LinkedFormBlock` (ADR 0728), mounted here with the link's id.
import {
  ACCOUNT_HOOKS_CALL,
  type AccountClient,
  type AccountHooks,
  AGREEMENTS_HOOKS_CALL,
  type AgreementsClient,
  createAccountHooks,
  createAgreementsHooks,
  createNotesHooks,
  type HookCalls,
  NOTES_HOOKS_CALL,
  type NotesClient,
} from "@composable-os/client";

/** A client holding every operation (the `operations` is what the hooks read). */
type FullClient<C> = C & { operations: Record<string, unknown> };

import { PACK_HOOKS } from "virtual:cos-screens";
import { FieldError } from "@composable-os/ui/components/field";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type ComponentType, createElement, type ReactNode, useEffect, useState } from "react";
import { staffClient } from "#/lib/staff-client";

interface BlocksSearch {
  block?: string;
  component?: string;
  props?: string;
}

export const Route = createFileRoute("/blocks")({
  validateSearch: (search: Record<string, unknown>): BlocksSearch => ({
    ...(typeof search.block === "string" ? { block: search.block } : {}),
    ...(typeof search.component === "string" ? { component: search.component } : {}),
    ...(typeof search.props === "string"
      ? { props: search.props }
      : search.props && typeof search.props === "object"
        ? { props: JSON.stringify(search.props) }
        : {}),
  }),
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: BlocksPage,
});

/** Every pack's web block files, loaded when asked for (development only). */
const files: Record<string, () => Promise<Record<string, unknown>>> = import.meta.env.DEV
  ? import.meta.glob<Record<string, unknown>>([
      "../../../../packs/*/blocks/*/*.tsx",
      // Native blocks are React Native: a phone renders them, never this page.
      "!../../../../packs/*/blocks/*-native-*/*.tsx",
      // The base layer's web blocks that call the host (sign-in posts to the app's own routes).
      "../../../../blocks/web-*/*.tsx",
    ])
  : {};

/** A typed client's shape over the browser's own calls (#/lib/staff-client), holding every
 * operation a pack's hooks call (`calls`, the pack's `*_HOOKS_CALL`): this page shows every block
 * (ADR 0453). */
function browserClient<C>(calls: Readonly<Record<string, HookCalls>>): C {
  return staffClient<C>(calls, "blocks");
}

// biome-ignore lint/suspicious/noExplicitAny: the hooks are typed by each pack; this passes them through.
type AnyHooks = any;

function customerAuth(path: string, body: unknown): Promise<Response> {
  return fetch(`/api/customer-auth${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The host's customer sign-in by code, from the browser (it sets the customer's cookie). */
const customerSignIn = {
  requestCode: async (email: string) =>
    (await customerAuth("/email-otp/send-verification-otp", { email, type: "sign-in" })).ok,
  // The host's answer says whether the account is ready or waits for staff to merge people.
  confirm: async (email: string, otp: string) => {
    const response = await customerAuth("/sign-in/email-otp", { email, otp });
    if (!response.ok) return null;
    const { account } = (await response.json()) as { account?: unknown };
    return account === "ready" ? ("ready" as const) : ("needs_attention" as const);
  },
};

/**
 * The pack's hooks over the browser's client, loaded with its headless entry. Every pack's is in
 * the build's generated map (screens-plugin.ts): this page names no pack.
 */
function usePackHooks(pack: string, onFail: (message: string) => void): AnyHooks {
  const [hooks, setHooks] = useState<{ pack: string; hooks: AnyHooks } | null>(null);
  useEffect(() => {
    let live = true;
    const load = PACK_HOOKS[pack];
    if (!load) return;
    load()
      .then(({ createHooks, calls }) => {
        if (!live) return;
        // The app's own React Query: a query is refetched when the block asks, as a client app's is.
        const react = { useQuery, useMutation, useState, useEffect };
        const make = createHooks as (react: unknown, client: unknown) => AnyHooks;
        setHooks({
          pack,
          hooks: make(react, browserClient(calls as Record<string, HookCalls>)),
        });
      })
      .catch((error: unknown) => {
        if (live) onFail(String(error));
      });
    return () => {
      live = false;
    };
  }, [pack, onFail]);
  return hooks?.pack === pack ? hooks.hooks : null;
}

/**
 * Other packs' hooks a block takes beside its own, named in its props (`"packs": ["rostering"]`):
 * Jobs' schedule reads who goes where through Rostering's. Null until every one has loaded.
 */
function useMorePackHooks(
  packs: readonly string[],
  onFail: (message: string) => void,
): Record<string, AnyHooks> | null {
  const key = packs.join(",");
  const [loaded, setLoaded] = useState<{ key: string; hooks: Record<string, AnyHooks> } | null>(
    null,
  );
  useEffect(() => {
    let live = true;
    const names = key ? key.split(",") : [];
    Promise.all(
      names.map(async (name) => {
        const load = PACK_HOOKS[name];
        if (!load) throw new Error(`No pack ${name}`);
        const { createHooks, calls } = await load();
        const make = createHooks as (react: unknown, client: unknown) => AnyHooks;
        const react = { useQuery, useMutation, useState, useEffect };
        return [name, make(react, browserClient(calls as Record<string, HookCalls>))] as const;
      }),
    )
      .then((pairs) => {
        if (live) setLoaded({ key, hooks: Object.fromEntries(pairs) });
      })
      .catch((error: unknown) => {
        if (live) onFail(String(error));
      });
    return () => {
      live = false;
    };
  }, [key, onFail]);
  return loaded?.key === key ? loaded.hooks : null;
}

/** Cloudflare's test widget's token, at once: what its always-passing test site key gives. */
function TestTurnstile({ onToken }: { onToken: (token: string | null) => void }) {
  useEffect(() => onToken("XXXX.DUMMY.TOKEN.XXXX"), [onToken]);
  return <p className="text-xs text-muted-foreground">Spam check: Cloudflare's test widget</p>;
}

/** A pack's section of My account, as the shell takes it (`PackSection` in web-account). */
interface PackSection {
  key: string;
  label: string;
  order: number;
  render: () => ReactNode;
}

/**
 * The packs' sections the host lists for this customer (`me.portal`), each the pack's declared web
 * block and export, given the pack's hooks: what `account-sections.gen.ts` names in a client app.
 */
function usePortalSections(account: AccountHooks, returnUrl: string): PackSection[] {
  const portal = account.usePortal();
  const [sections, setSections] = useState<PackSection[]>([]);
  const wanted = (portal?.data?.sections ?? []).filter((s) => s.pack && s.web);
  const key = wanted.map((s) => s.key).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the listed sections' keys say when to load.
  useEffect(() => {
    let live = true;
    void Promise.all(
      wanted.map(async (section): Promise<PackSection | null> => {
        const pack = section.pack ?? "";
        const web = section.web;
        const load = PACK_HOOKS[pack];
        // The block's files: the section's export is in one of them (a block holds its views too).
        const paths = Object.keys(files).filter((p) =>
          p.includes(`/packs/${pack}/blocks/${web?.block}/`),
        );
        if (!load || !paths.length || !web) return null;
        const [modules, { createHooks, calls }] = await Promise.all([
          Promise.all(paths.map((p) => files[p]?.())),
          load(),
        ]);
        const component = modules.map((m) => m?.[web.export]).find(Boolean) as
          | ComponentType<Record<string, unknown>>
          | undefined;
        if (!component) return null;
        const make = createHooks as (react: unknown, client: unknown) => AnyHooks;
        const hooks = make(
          { useQuery, useMutation, useState, useEffect },
          browserClient(calls as Record<string, HookCalls>),
        );
        return {
          key: section.key,
          label: section.label,
          order: section.order,
          render: () => createElement(component, { [pack]: hooks, returnUrl }),
        };
      }),
    ).then((found) => {
      if (live) setSections(found.filter((s): s is PackSection => s !== null));
    });
    return () => {
      live = false;
    };
  }, [key, returnUrl]);
  return sections;
}

/**
 * Where a form a customer was asked to fill in opens (`onFillForm(linkId)`, a `form_to_fill`
 * item of Needs your attention): the block that exports `LinkedFormBlock` (ADR 0728), mounted
 * here with that link's id, as a client app with Forms opens it on a page of its own. Found by
 * its export, so this page names no pack; null when no installed pack's block has it.
 */
let linkedFormBlock: Promise<string | null> | null = null;
function findLinkedFormBlock(): Promise<string | null> {
  linkedFormBlock ??= (async () => {
    for (const [path, load] of Object.entries(files)) {
      if (!path.includes("/packs/")) continue;
      const module = await load();
      if (typeof module.LinkedFormBlock === "function") {
        return /\/blocks\/([^/]+)\/[^/]+$/.exec(path)?.[1] ?? null;
      }
    }
    return null;
  })();
  return linkedFormBlock;
}

async function openLinkedForm(linkId: string) {
  const block = await findLinkedFormBlock();
  if (!block) return;
  const props = encodeURIComponent(JSON.stringify({ linkId }));
  window.location.assign(`/blocks?block=${block}&component=LinkedFormBlock&props=${props}`);
}

/** What `next` in a block's props names: another pack's block, drawn in the block's own slot. */
interface NextBlock {
  block: string;
  component: string;
  props?: Record<string, unknown>;
}

/** Another pack's block in a slot, with the hooks the page gives and what the slot passes it. */
function InSlot({
  spec,
  hooks,
  given,
}: {
  spec: NextBlock;
  hooks: Record<string, AnyHooks>;
  given: Record<string, unknown>;
}) {
  const [Found, setFound] = useState<ComponentType<Record<string, unknown>> | null>(null);
  const pack = spec.block.split("-")[0] ?? "";
  useEffect(() => {
    const paths = Object.keys(files).filter((p) =>
      p.includes(`/packs/${pack}/blocks/${spec.block}/`),
    );
    void Promise.all(paths.map((p) => files[p]?.())).then((modules) => {
      const found = modules.map((m) => m?.[spec.component]).find(Boolean);
      if (found) setFound(() => found as ComponentType<Record<string, unknown>>);
    });
  }, [pack, spec.block, spec.component]);
  return Found ? <Found {...{ [pack]: hooks[pack] }} {...given} {...spec.props} /> : null;
}

/** The account shell with the packs' sections the host lists for the signed-in customer. */
function WithPackSections({
  account,
  children,
}: {
  account: AccountHooks;
  children: (sections: PackSection[]) => ReactNode;
}) {
  return children(usePortalSections(account, `${window.location.origin}/blocks`));
}

/** The other packs a block's props name for their hooks (`"packs": […]`). */
function morePacks(props: string | undefined): string[] {
  if (!props) return [];
  try {
    const { packs } = JSON.parse(props) as { packs?: unknown };
    return Array.isArray(packs) ? packs.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

function BlocksPage() {
  const { block, component, props } = Route.useSearch();
  const [Component, setComponent] = useState<ComponentType<Record<string, unknown>> | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A base-layer block (`web-…`) belongs to no pack.
  const base = block?.startsWith("web-") ?? false;
  const pack = base ? "" : (block?.split("-")[0] ?? "");
  const hooks = usePackHooks(pack, setFailed);
  const more = useMorePackHooks(morePacks(props), setFailed);
  const [agreements] = useState(() =>
    createAgreementsHooks(
      { useQuery, useMutation } as never,
      browserClient<FullClient<AgreementsClient>>(AGREEMENTS_HOOKS_CALL),
    ),
  );
  const [account] = useState(
    () =>
      createAccountHooks(
        { useQuery, useMutation } as never,
        browserClient<FullClient<AccountClient>>(ACCOUNT_HOOKS_CALL),
      ) as unknown as AccountHooks,
  );
  const [notes] = useState(() =>
    createNotesHooks(
      { useQuery, useMutation } as never,
      browserClient<FullClient<NotesClient>>(NOTES_HOOKS_CALL),
    ),
  );
  useEffect(() => {
    if (!block || !component) return;
    // A block may have several files (the roster week and its assign panel): the export is looked
    // for in each.
    const keys = Object.keys(files).filter((path) =>
      path.includes(base ? `/blocks/${block}/` : `/packs/${pack}/blocks/${block}/`),
    );
    if (!keys.length) {
      setFailed(`No web block ${block}`);
      return;
    }
    Promise.all(keys.map((key) => files[key]?.()))
      .then((modules) => {
        const found = modules.map((module) => module?.[component]).find((f) => f !== undefined);
        if (typeof found !== "function") setFailed(`${block} has no export ${component}`);
        else setComponent(() => found as ComponentType<Record<string, unknown>>);
      })
      .catch((error: unknown) => setFailed(String(error)));
  }, [block, component, pack, base]);
  if (!import.meta.env.DEV) return <p>Blocks are mounted here in development only.</p>;
  if (!block || !component) return <p>Name a block and its export: /blocks?block=…&component=…</p>;
  if (failed) return <FieldError>{failed}</FieldError>;
  if (!Component || (!hooks && !base) || !more) return <PageSkeleton shape="list" label={block} />;
  const { packs: _packs, ...extra } = props ? (JSON.parse(props) as Record<string, unknown>) : {};
  if (extra.signIn === "customer") extra.signIn = customerSignIn;
  if (extra.Turnstile === "test") extra.Turnstile = TestTurnstile;
  if (extra.next) {
    const spec = extra.next as NextBlock;
    extra.next = (slot: Record<string, unknown>) => (
      <InSlot spec={spec} hooks={more} given={slot} />
    );
  }
  const given = {
    // The host's own media route, as a client app's serves a published picture.
    mediaUrl: (id: string, width: number) => `/api/media/${id}?w=${width}`,
    ...(base ? { account } : { [pack]: hooks }),
    ...more,
    agreements,
    notes,
    // What a client app gives My account: leaving after sign-out or deleting the account.
    onSignOut: () => window.location.assign("/blocks"),
    onDeleted: () => window.location.assign("/blocks"),
    // A form from Needs your attention, opened as a client app with Forms opens it (ADR 0728).
    onFillForm: (linkId: string) => void openLinkedForm(linkId),
    ...extra,
  };
  return (
    <main className="mx-auto max-w-5xl p-6" data-block={block}>
      {block === "web-account" ? (
        <WithPackSections account={account}>
          {(sections) => <Component {...given} sections={sections} />}
        </WithPackSections>
      ) : (
        <Component {...given} />
      )}
    </main>
  );
}
