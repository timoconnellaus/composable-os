// A device as a caller (stage 51 step 2, ADR 0781): the pipeline's device check.
//
// A call from an enrolled device arrives only from the desk origin's own handler, which says no
// more than `{ kind: "device" }` and passes the request (its credential cookie). Here the host
// decides who it is and what it may do, from the rows and never from the adapter:
//   - the credential is an enrolled, unrevoked device's (`resolveDevice`: rotation, the grace
//     window, clones and lapsing as for every desk call, ADR 0780);
//   - the device's use is `role`: a signing tablet or a till holds no device role, so it calls
//     none of these operations;
//   - its device role is declared now by an installed, active, shipped pack (`loadDeviceRole`);
//   - the operation is one the role reaches (`deviceRoleReaches`): its own heartbeat, or a tool
//     of the role's pack, open to `device` only, whose permission the role lists.
// Everything else is refused before the input is looked at.
//
// A screen (use `screen`, stage 83 step 4, ADR 0781 rule 4 as amended by ADRs 1030 and 1032) holds
// no device role. It reaches `device.heartbeat`, `screen.current` and `screen.select`, and the
// read tool of the view it shows (`core_device.showing_view`) only when called with exactly the
// arguments it shows (`showing_args`), or the read of a view running over it (`over_view` with
// `over_args`, migration 1880): the one place the input is looked at, compared as canonical
// JSON before it is parsed. Whether staff or the screen itself chose the view does not matter here.
import { jsonColumn } from "@composable-os/db";
import type { Compilable } from "kysely";
import { ForbiddenError } from "../errors.ts";
import type { AnyOperation } from "../operation.ts";
import { deviceRoleReaches, type HeldDeviceRole, loadDeviceRole } from "../pack-roles.ts";
import type { DevicePrincipal } from "../principals.ts";
import { type DeskHost, type DeskRequest, notEnrolled, resolveDevice } from "./devices.ts";
import { canonicalJson, loadScreenView, SCREEN_CORE } from "./screens.ts";

type Db = Parameters<typeof resolveDevice>[0];

export interface DeviceCall {
  principal: DevicePrincipal;
  /** The device role it holds; none for a screen. */
  role: HeldDeviceRole | null;
  /** What records this call on the device (last seen, a rotation), for the call's own batch. */
  statements: Compilable[];
}

/** What a device is told for an operation outside its role, whatever the reason. */
export function outsideRole(operation: string): ForbiddenError {
  return new ForbiddenError("This device's role does not include that.", {
    operation,
    rule: "device_role",
  });
}

/** What a screen is told for anything but its own calls and the view it shows. */
export function outsideShowing(operation: string): ForbiddenError {
  return new ForbiddenError("This screen is not showing that.", {
    operation,
    rule: "screen_view",
  });
}

/** A call outside the device's role: refused, and audited as that device's. */
export interface DeviceRefusal {
  refused: ForbiddenError;
  deviceId: string;
}

/**
 * The enrolled device a desk request comes from, as a caller of `op`; or, for an enrolled device
 * whose role does not reach `op` (or that holds no device role), the refusal to audit and throw.
 * A browser that is not an enrolled device (no credential, revoked, lapsed, a clone) throws
 * `notEnrolled`.
 */
export async function resolveDeviceCall(
  db: Db,
  desk: DeskHost | undefined,
  request: DeskRequest | undefined,
  op: AnyOperation,
  now: string,
  /** The call's input as sent, for a screen's view read (compared, never parsed here). */
  rawInput?: unknown,
): Promise<DeviceCall | DeviceRefusal> {
  if (!desk || !request) throw notEnrolled();
  const resolved = await resolveDevice(db, desk, request, now);
  const device = resolved.device;
  if (device.use === "screen") {
    const audiences = op.audiences ?? [];
    const deviceOnly = audiences.length === 1 && audiences[0] === "device";
    let reaches = false;
    if (deviceOnly && op.packPermissions === undefined) {
      reaches = SCREEN_CORE.includes(op.name);
    } else if (deviceOnly) {
      // The view it shows, or the one running over it, each with exactly its arguments.
      const slots: [string | null, string | null][] = [
        [device.showing_view, device.showing_args],
        [device.over_view, device.over_args],
      ];
      for (const [key, args] of slots) {
        if (reaches || !key || args === null) continue;
        const view = await loadScreenView(db, key);
        reaches =
          view !== null &&
          view.read === op.name &&
          canonicalJson(rawInput ?? {}) === canonicalJson(jsonColumn(args));
      }
    }
    if (!reaches) return { refused: outsideShowing(op.name), deviceId: device.id };
    return {
      principal: Object.freeze({
        kind: "device",
        deviceId: device.id,
        name: device.name,
        use: "screen",
        role: null,
      }),
      role: null,
      statements: resolved.statements,
    };
  }
  // A signing tablet (stage 44) or a till holds no device role: it calls none of these.
  if (device.use !== "role" || !device.role) {
    return { refused: outsideRole(op.name), deviceId: device.id };
  }
  const role = await loadDeviceRole(db, device.role);
  if (!role || !deviceRoleReaches(role, op)) {
    return { refused: outsideRole(op.name), deviceId: device.id };
  }
  return {
    principal: Object.freeze({
      kind: "device",
      deviceId: device.id,
      name: device.name,
      use: "role",
      role: role.name,
    }),
    role,
    statements: resolved.statements,
  };
}
