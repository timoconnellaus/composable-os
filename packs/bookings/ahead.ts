// What the host will do by itself before a class (stage 173, ADR 2330), as state.ahead answers it:
// the classes with a number they need, and when each booking's place is given away. The tools and
// the messages both read it here, so what people are told is what the host does.
import type { ExtensionContext } from "@composable-os/sdk";

const PAGE = 200;

interface AheadItem {
  id: string;
  at: string;
  needs: number | null;
  has: number | null;
  byItself: boolean;
}

export interface Small {
  id: string;
  /** When it is looked at. */
  at: string;
  needs: number;
  has: number;
  /** True: the host cancels it then. False: staff are asked. */
  byItself: boolean;
}

async function ahead(
  ctx: ExtensionContext,
  object: string,
  ids: readonly string[],
): Promise<AheadItem[]> {
  const out: AheadItem[] = [];
  for (let i = 0; i < ids.length; i += PAGE) {
    const { items } = await ctx.ops.call<{ items: AheadItem[] }>("state.ahead", {
      object,
      ids: ids.slice(i, i + PAGE),
    });
    out.push(...items);
  }
  return out;
}

/** The classes that need so many people, and how many each has. */
export async function smallOf(ctx: ExtensionContext, ids: readonly string[]): Promise<Small[]> {
  return (await ahead(ctx, "bookings.class", ids)).flatMap(({ id, at, needs, has, byItself }) =>
    needs === null ? [] : [{ id, at, needs, has: has ?? 0, byItself }],
  );
}

/** When each booking's place is given away, unless they have checked in by then. */
export async function givenAwayAt(
  ctx: ExtensionContext,
  ids: readonly string[],
): Promise<Map<string, string>> {
  return new Map((await ahead(ctx, "bookings.booking", ids)).map(({ id, at }) => [id, at]));
}
