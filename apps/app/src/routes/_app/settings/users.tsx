// Settings → Users and roles (admin): every user (user.list) with their role (user.updateRole),
// pack role (user.setPackRole, ADR 0436) and permissions granted one by one (user.setPermissions,
// ADR 0449); who is a manager and where each person works (user.places, ADR 2461); staff invites (user.invite, user.invites, user.revokeInvite, ADR 0455); and the
// connection the host's own mail goes out from (sign-in codes and invite notices). The last
// admin cannot be demoted; that refusal is shown inline on the row.

import type { CoreOutput } from "@composable-os/core";
import { CHANNEL_RESOURCE_PATTERNS, CHANNEL_VENDORS } from "@composable-os/core/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@composable-os/ui/components/avatar";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Switch } from "@composable-os/ui/components/switch";
import { createFileRoute } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { UnconfirmedEmailNotice } from "#/components/confirm-email";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import {
  packOfChoice,
  RoleChoice,
  STAFF_ROLES,
  type StaffRole,
  useStaffAccess,
  WorksAtDialog,
  WorksAtSwitches,
} from "#/components/settings/staff-access";
import { formatDate, initials } from "#/lib/format";
import { splitGrants, toggledGrants } from "#/lib/grants";
import { OperationCallError } from "#/lib/operations";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { ALL_USERS_INPUT } from "#/lib/users-adapter";

export const Route = createFileRoute("/_app/settings/users")({
  staticData: { pageWidth: "standard", skeleton: "list" },
  loader: (page) =>
    opensWith(page, [
      read("user.list", ALL_USERS_INPUT),
      read("user.packRoles", {}),
      read("user.grantablePermissions", {}),
      read("user.places", {}),
      read("location.list", {}),
      page.context.isAdmin && read("user.invites", {}),
      page.context.isAdmin && read("customer.settings.get", {}),
      page.context.isAdmin && read("connection.list", { scope: "org", includeDisconnected: false }),
    ]),
  component: UsersPage,
});

const NONE = "__none__";
/** The host's built-in sender in the host's mail list (ADR 0991): choosing it chooses none. */
const HOST_SENDER = "__host__";

/** A friendlier line for the refusals user.updateRole and user.setPackRole can give. */
function roleError(error: unknown): string {
  if (error instanceof OperationCallError) {
    if (error.code === "conflict") return error.message;
    if (error.code === "forbidden") return "Only admins can change roles.";
  }
  return errorMessage(error);
}

function UsersPage() {
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title="Users and roles"
      back={{ to: "/settings", label: "Settings" }}
      description="Everyone who can sign in. Admins invite people and set what each account may do."
    >
      {!isAdmin && (
        <p className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground">
          <LockIcon className="size-4" aria-hidden />
          Only admins can change roles and invite people.
        </p>
      )}
      {isAdmin && <InviteCard />}
      {isAdmin && <PendingInvites />}
      <UserList />
      <RoleWordsList />
      {isAdmin && <HostMailCard />}
      {isAdmin && <CustomerSignupCard />}
    </PageLayout>
  );
}

/** What each role may do, in the business's own words for them. */
function RoleWordsList() {
  const { roles } = useStaffAccess();
  if (!roles) return null;
  return (
    <dl className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-[6rem_1fr]">
      {STAFF_ROLES.map((r) => (
        <div key={r} className="contents">
          <dt className="font-medium">{roles[r].label}</dt>
          <dd>{roles[r].description}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The listed role a stored pack role is (ADR 0990): by its key, whichever pack's spelling the
 * account holds (`programs.staffmember` is the one Coach, listed as `bookings.staffmember` while Bookings is
 * installed).
 */
function listedPackRole<T extends { name: string }>(
  roles: readonly T[],
  name: string | null | undefined,
): T | undefined {
  if (!name) return undefined;
  const key = (n: string) => n.slice(n.indexOf(".") + 1);
  return roles.find((r) => key(r.name) === key(name));
}

/** The pack roles and grantable permissions an admin can choose from. */
function useAccessChoices() {
  const packRoles = useOp("user.packRoles", {});
  const grantable = useOp("user.grantablePermissions", {});
  return { packRoles: packRoles.data?.items ?? [], grantable: grantable.data?.items ?? [] };
}

function PermissionChecks({
  idPrefix,
  value,
  onChange,
  fixedRole = false,
}: {
  idPrefix: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** For an account with a fixed role: only what may be added to one (a pack's, ADR 0600). */
  fixedRole?: boolean;
}) {
  const { grantable: all } = useAccessChoices();
  const grantable = fixedRole ? all.filter((g) => g.forFixedRole) : all;
  if (!grantable.length) return null;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Also allowed</legend>
      {grantable.map((g) => {
        const id = `${idPrefix}-${g.permission}`;
        return (
          <div key={g.permission} className="flex items-center gap-2 text-sm">
            <Checkbox
              id={id}
              checked={value.includes(g.permission)}
              onCheckedChange={(checked) =>
                onChange(
                  checked ? [...value, g.permission] : value.filter((p) => p !== g.permission),
                )
              }
            />
            <FieldLabel htmlFor={id} className="font-normal">
              {g.label}
            </FieldLabel>
          </div>
        );
      })}
    </fieldset>
  );
}

function InviteCard() {
  const { packRoles, grantable } = useAccessChoices();
  const invite = useOpMutation("user.invite", { invalidates: ["user.invites"] });
  const [email, setEmail] = useState("");
  const { roles, locations } = useStaffAccess();
  // One choice of every role there is: a pack's fixed role, or core's.
  const [choice, setChoice] = useState<string>("member");
  const packRole = packOfChoice(choice);
  const role = packRole ? "member" : (choice as StaffRole);
  const [worksAt, setWorksAt] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const result = await invite.mutateAsync({
        email,
        role: role === "manager" ? "member" : role,
        manager: role === "manager",
        packRole,
        // An admin works everywhere.
        locations: role === "admin" ? [] : worksAt,
        // A fixed role's account may be granted a pack's permissions only (ADR 0600).
        permissions:
          packRole === null
            ? permissions
            : permissions.filter((p) =>
                grantable.some((g) => g.permission === p && g.forFixedRole),
              ),
      });
      toast.success(
        result.invitationEmail === "sent"
          ? `${result.email} is invited and has an email saying how to sign in.`
          : result.invitationEmail === "pending"
            ? `${result.email} is invited. The invite email waits in Approvals; they can sign in with “Email me a code” now.`
            : `${result.email} is invited. No email went out: tell them to sign in with “Email me a code”.`,
      );
      setEmail("");
      setPermissions([]);
      setChoice("member");
      setWorksAt([]);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite someone</CardTitle>
        <CardDescription>
          They accept by signing in with a code emailed to this address. Nobody else can sign up.
          The invite works for 7 days.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form className="grid gap-4" onSubmit={submit} aria-label="Invite someone">
          <Field need="required" missing="Add an email" className="grid gap-1.5">
            <FieldLabel htmlFor="invite-email">Email</FieldLabel>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {roles ? (
            <RoleChoice value={choice} onChange={setChoice} roles={roles} packRoles={packRoles} />
          ) : (
            <Skeleton className="h-28" />
          )}
          {locations.length > 0 && role !== "admin" && (
            <WorksAtSwitches locations={locations} value={worksAt} onChange={setWorksAt} />
          )}
          {packRole && (
            <p className="text-xs text-muted-foreground">
              What the role says, and what you tick below, is all the account may do.
            </p>
          )}
          <PermissionChecks
            idPrefix="invite"
            value={permissions}
            onChange={setPermissions}
            fixedRole={packRole !== null}
          />
          {error && <FieldError>{error}</FieldError>}
          <Button type="submit" className="justify-self-start" disabled={invite.isPending}>
            {invite.isPending ? "Inviting…" : "Send invite"}
          </Button>
        </Form>
      </CardContent>
    </Card>
  );
}

function PendingInvites() {
  const invites = useOp("user.invites", {});
  const { packRoles } = useAccessChoices();
  const access = useStaffAccess();
  const revoke = useOpMutation("user.revokeInvite", { invalidates: ["user.invites"] });
  if (invites.isPending) return <Skeleton className="h-16" />;
  if (invites.isError) {
    return (
      <ErrorState
        title="Could not load invites"
        error={invites.error}
        onRetry={() => void invites.refetch()}
      />
    );
  }
  if (!invites.data.items.length) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-sm font-medium">Pending invites</h2>
      <ul className="grid divide-y rounded-md border" aria-label="Pending invites">
        {invites.data.items.map((invite) => (
          <li
            key={invite.id}
            className="flex flex-wrap items-center gap-3 px-3 py-3 text-sm"
            data-testid="invite-row"
            data-email={invite.email}
          >
            <div className="grid min-w-0 flex-1">
              <span className="truncate font-medium">{invite.email}</span>
              <span className="text-xs text-muted-foreground">
                {invite.status === "expired"
                  ? `Expired ${formatDate(invite.expiresAt)}`
                  : `Expires ${formatDate(invite.expiresAt)}`}
                {invite.locations.length > 0 &&
                  ` · Works at ${access.placeNames(invite.locations)}`}
              </span>
            </div>
            <Badge variant="outline">
              {invite.packRole
                ? (listedPackRole(packRoles, invite.packRole)?.label ?? "Fixed role")
                : access.roles?.[invite.manager ? "manager" : invite.role].label}
            </Badge>
            {invite.permissions.map((p) => (
              <Badge key={p} variant="secondary">
                {p}
              </Badge>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={revoke.isPending}
              onClick={async () => {
                try {
                  await revoke.mutateAsync({ id: invite.id });
                  toast.success(`The invite for ${invite.email} is revoked`);
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ListedUser = CoreOutput<"user.list">["items"][number];

function UserList() {
  const { isAdmin, user: me } = Route.useRouteContext();
  const users = useOp("user.list", ALL_USERS_INPUT);
  const { packRoles } = useAccessChoices();
  const access = useStaffAccess();
  const update = useOpMutation("user.updateRole");
  const setPack = useOpMutation("user.setPackRole");
  const setManager = useOpMutation("user.setManager");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [granting, setGranting] = useState<ListedUser | null>(null);
  const [placing, setPlacing] = useState<ListedUser | null>(null);
  const [leaving, setLeaving] = useState<ListedUser | null>(null);
  const reactivate = useOpMutation("user.reactivate", { invalidates: ["user.list"] });

  async function run(id: string, action: () => Promise<string>) {
    setErrors(({ [id]: _, ...rest }) => rest);
    try {
      toast.success(await action());
    } catch (error) {
      const message = roleError(error);
      setErrors((current) => ({ ...current, [id]: message }));
      toast.error(message);
    }
  }

  /** Gives the role: a manager is a member first, so an admin or a viewer is made one before. */
  async function giveRole(user: ListedUser, next: StaffRole) {
    if (next !== "manager") {
      await update.mutateAsync({ id: user.id, role: next });
      return;
    }
    if (user.role === "admin") await update.mutateAsync({ id: user.id, role: "member" });
    await setManager.mutateAsync({ id: user.id, manager: true });
  }

  if (users.isPending || (!access.ready && !access.error)) return <Skeleton className="h-40" />;
  if (users.isError) {
    return (
      <ErrorState
        title="Could not load users"
        error={users.error}
        onRetry={() => void users.refetch()}
      />
    );
  }
  const roles = access.roles;
  if (!roles) {
    return <ErrorState title="Could not load roles" error={access.error} onRetry={access.retry} />;
  }
  return (
    <>
      <ul className="grid divide-y rounded-md border" aria-label="Users">
        {users.data.items.map((u) => {
          const name = u.name ?? u.email ?? u.id;
          const role = access.roleOf(u);
          const worksAt = access.worksAt(u.id);
          return (
            <li
              key={u.id}
              className="flex flex-wrap items-center gap-3 px-3 py-3 text-sm"
              data-testid="user-row"
              data-email={u.email}
            >
              <Avatar className="size-8">
                {u.image && <AvatarImage src={u.image} alt="" />}
                <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
              </Avatar>
              <div className="grid min-w-0 flex-1">
                <span className="flex items-center gap-2 truncate font-medium">
                  {name}
                  {u.id === me.id && <Badge variant="secondary">You</Badge>}
                  {u.deactivatedAt && <Badge variant="secondary">Can't sign in</Badge>}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {u.email}
                  {u.createdAt ? ` · joined ${formatDate(u.createdAt)}` : ""}
                </span>
                {access.locations.length > 0 && worksAt.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    Works at {access.placeNames(worksAt)}
                  </span>
                )}
                {(u.permissions ?? []).length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    Also: {(u.permissions ?? []).join(", ")}
                  </span>
                )}
                {errors[u.id] && <FieldError className="text-xs">{errors[u.id]}</FieldError>}
              </div>
              {isAdmin && u.deactivatedAt ? (
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Let ${name} sign in again`}
                  disabled={reactivate.isPending}
                  onClick={() =>
                    void run(u.id, async () => {
                      await reactivate.mutateAsync({ id: u.id });
                      return `${name} can sign in again`;
                    })
                  }
                >
                  Let them sign in again
                </Button>
              ) : isAdmin ? (
                <>
                  {packRoles.length > 0 && role !== "admin" && (
                    <Select
                      value={listedPackRole(packRoles, u.packRole)?.name ?? NONE}
                      onValueChange={(next) =>
                        void run(u.id, async () => {
                          const result = await setPack.mutateAsync({
                            id: u.id,
                            role: next === NONE ? null : next,
                          });
                          return result.packRole
                            ? `${name} is now ${listedPackRole(packRoles, result.packRole)?.label ?? "on a fixed role"} only`
                            : `${name} no longer holds a fixed role`;
                        })
                      }
                      disabled={setPack.isPending}
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-40"
                        aria-label={`Fixed role for ${name}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>No fixed role</SelectItem>
                        {packRoles.map((r) => (
                          <SelectItem key={r.name} value={r.name}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {!u.packRole && (
                    <Select
                      value={role}
                      onValueChange={(next) =>
                        void run(u.id, async () => {
                          await giveRole(u, next as StaffRole);
                          return `${name}'s role is now ${roles[next as StaffRole].label}`;
                        })
                      }
                      disabled={update.isPending || setManager.isPending}
                    >
                      <SelectTrigger size="sm" className="w-32" aria-label={`Role for ${name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STAFF_ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {roles[r].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {!u.packRole && role !== "admin" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Permissions for ${name}`}
                      onClick={() => setGranting(u)}
                    >
                      Permissions
                    </Button>
                  )}
                  {access.locations.length > 0 && role !== "admin" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Where ${name} works`}
                      onClick={() => setPlacing(u)}
                    >
                      Works at
                    </Button>
                  )}
                  {u.id !== me.id && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Turn off ${name}'s sign-in`}
                      onClick={() => setLeaving(u)}
                    >
                      Turn off sign-in
                    </Button>
                  )}
                  {u.packRole && <FixedRoleGrants user={u} />}
                </>
              ) : (
                <Badge variant="outline">
                  {u.packRole
                    ? (listedPackRole(packRoles, u.packRole)?.label ?? "Fixed role")
                    : roles[role].label}
                </Badge>
              )}
            </li>
          );
        })}
      </ul>
      {placing && (
        <WorksAtDialog
          user={placing.id}
          name={placing.name ?? placing.email ?? placing.id}
          locations={access.locations}
          current={access.worksAt(placing.id)}
          onClose={() => setPlacing(null)}
        />
      )}
      {granting && <GrantsDialog user={granting} onClose={() => setGranting(null)} />}
      {leaving && <LeavingDialog user={leaving} onClose={() => setLeaving(null)} />}
    </>
  );
}

/** The shifts a refusal counted, when that is why it refused (`deactivate_confirm`, ADR 0624). */
function shiftsLeft(error: unknown): number | null {
  if (!(error instanceof OperationCallError)) return null;
  const details = error.details as { rule?: unknown; count?: unknown } | undefined;
  return details?.rule === "deactivate_confirm" && typeof details.count === "number"
    ? details.count
    : null;
}

/**
 * Somebody left (`user.deactivate`): asked first, and asked again with the number when they are on
 * shifts to come, since each is left with nobody on it.
 */
function LeavingDialog({ user, onClose }: { user: ListedUser; onClose: () => void }) {
  const turnOff = useOpMutation("user.deactivate", { invalidates: ["user."] });
  const [shifts, setShifts] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const name = user.name ?? user.email ?? user.id;
  async function go() {
    setProblem(null);
    try {
      await turnOff.mutateAsync({ id: user.id, ...(shifts ? { confirm: shifts } : {}) });
      toast.success(`${name} can't sign in any more`);
      onClose();
    } catch (error) {
      const count = shiftsLeft(error);
      if (count) setShifts(count);
      else setProblem(errorMessage(error));
    }
  }
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Turn off {name}'s sign-in?</AlertDialogTitle>
          <AlertDialogDescription>
            {shifts
              ? `They are on ${shifts === 1 ? "1 shift" : `${shifts} shifts`} to come, counting each one that repeats once. ${shifts === 1 ? "It is" : "They are"} left with nobody on, and whoever does the roster is told.`
              : "They are signed out everywhere and can't sign in until you let them again. What they did stays on record."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it on</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={turnOff.isPending}
            onClick={(event) => {
              event.preventDefault();
              void go();
            }}
          >
            {shifts ? "Take them off and turn it off" : "Turn it off"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * What an account with a fixed role may be given on top of it (ADR 0600): a pack's permissions,
 * each one tick on the account's row, in the pack's own words (a coach given the Bookings desk).
 * Saved at once with user.setPermissions; the host counts it from the account's next call.
 */
function FixedRoleGrants({ user }: { user: ListedUser }) {
  const { grantable } = useAccessChoices();
  const save = useOpMutation("user.setPermissions", { invalidates: ["user.list"] });
  const choices = grantable.filter((g) => g.forFixedRole);
  const allowed = choices.map((g) => g.permission);
  const name = user.name ?? user.email ?? user.id;
  // Only what the account may hold is sent; a stored grant that no longer applies (its pack was
  // removed) is shown so an admin can take it away, and never makes a tick fail.
  const stored = user.permissions ?? [];
  const { held, stale: unheld } = splitGrants(stored, allowed);
  const stale = grantable.length ? unheld : [];
  if (!choices.length && !stale.length) return null;
  return (
    <fieldset className="grid w-full gap-2 sm:pl-11" aria-label={`Also allowed for ${name}`}>
      {stale.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>No longer applies: {stale.join(", ")}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ id: user.id, permissions: held });
                toast.success(`Removed ${stale.join(", ")} from ${name}`);
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
          >
            Remove
          </Button>
        </div>
      )}
      {choices.map((g) => {
        const id = `fixed-${user.id}-${g.permission}`;
        return (
          <div key={g.permission} className="flex items-start gap-2 text-sm">
            <Checkbox
              id={id}
              className="mt-0.5"
              checked={held.includes(g.permission)}
              disabled={save.isPending}
              onCheckedChange={async (checked) => {
                const next = toggledGrants(stored, allowed, g.permission, checked === true);
                try {
                  await save.mutateAsync({ id: user.id, permissions: next });
                  toast.success(
                    checked
                      ? `${name} may now also: ${g.label}`
                      : `${name} no longer has: ${g.label}`,
                  );
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            />
            <FieldLabel htmlFor={id} className="font-normal leading-snug">
              {g.label}
            </FieldLabel>
          </div>
        );
      })}
    </fieldset>
  );
}

/** Permissions granted one by one (ADR 0449), set whole with user.setPermissions. */
function GrantsDialog({ user, onClose }: { user: ListedUser; onClose: () => void }) {
  const save = useOpMutation("user.setPermissions", { invalidates: ["user.list"] });
  const { grantable } = useAccessChoices();
  const [value, setValue] = useState<string[]>(user.permissions ?? []);
  const name = user.name ?? user.email ?? user.id;
  // A stored grant that is no longer grantable is shown and dropped on save (ADR 0600).
  const split = splitGrants(
    value,
    grantable.map((g) => g.permission),
  );
  const stale = grantable.length ? split.stale : [];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Permissions for {name}</DialogTitle>
          <DialogDescription>
            On top of their role. A grant never lets the assistant or an MCP client do what only a
            person may.
          </DialogDescription>
        </DialogHeader>
        <PermissionChecks idPrefix={`grant-${user.id}`} value={value} onChange={setValue} />
        {stale.length > 0 && (
          <p className="text-xs text-muted-foreground">
            No longer applies, and saving removes it: {stale.join(", ")}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({
                  id: user.id,
                  permissions: grantable.length ? split.held : value,
                });
                toast.success(`Saved ${name}'s permissions`);
                onClose();
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The connection the host's own mail goes out from: sign-in codes and invite notices. */
function HostMailCard() {
  const settings = useOp("customer.settings.get", {});
  const connections = useOp("connection.list", { scope: "org", includeDisconnected: false });
  const save = useOpMutation("customer.settings.update", {
    invalidates: ["customer.settings.get", "user.emailStatus", "outbound.kinds"],
  });
  const options = (connections.data?.items ?? []).filter(
    (c) =>
      c.scope === "org" &&
      CHANNEL_VENDORS.email.includes(c.vendor) &&
      c.resources.some((r) => CHANNEL_RESOURCE_PATTERNS.email.includes(r.pattern)),
  );
  const selected = settings.data?.emailConnectionId ?? null;
  // On a host of many clients the host sets up its own mail (ADR 0991): no-reply@ the domain it
  // verified for this business, used while no other connection is chosen.
  const hostMail = settings.data?.hostMail ?? null;
  // Which card this is depends on the host: none until the settings say.
  if (settings.isPending) return <Skeleton className="h-40" />;
  if (hostMail) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>The host's mail</CardTitle>
          <CardDescription>
            Sign-in codes, for staff and customers, and invite emails, sent by the host itself. This
            is also customer sign-in's mail.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-1.5">
          {hostMail.address ? (
            <p className="text-sm" data-testid="host-mail-sender">
              {hostMail.inUse ? "Sign-in emails go from " : "Your host set up "}
              <span className="font-medium">{hostMail.address}</span>
              {hostMail.inUse
                ? " (set up by your host). Nobody can reply to it: it has no inbox."
                : ", which has no inbox. Sign-in emails go from the connection chosen below."}
            </p>
          ) : (
            <FieldError data-testid="host-mail-sender">
              Your host has not set up email for this business yet. Ask your provider to set it up.
            </FieldError>
          )}
          {(options.length > 0 || selected) && (
            <>
              <FieldLabel htmlFor="host-mail" className="mt-2">
                Send from
              </FieldLabel>
              <Select
                value={selected ?? HOST_SENDER}
                disabled={settings.isPending || save.isPending}
                onValueChange={async (v) => {
                  try {
                    await save.mutateAsync({ emailConnectionId: v === HOST_SENDER ? null : v });
                    toast.success(
                      v === HOST_SENDER
                        ? "The host's mail goes from your host's address again"
                        : "The host's mail connection is saved",
                    );
                  } catch (error) {
                    toast.error(errorMessage(error));
                  }
                }}
              >
                <SelectTrigger id="host-mail" className="w-full sm:w-96">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={HOST_SENDER}>
                    {hostMail.address
                      ? `${hostMail.address} (set up by your host)`
                      : "Your host's address (not set up yet)"}
                  </SelectItem>
                  {selected && !options.some((o) => o.id === selected) && (
                    <SelectItem value={selected}>{selected} (unavailable)</SelectItem>
                  )}
                  {options.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                      {c.accountLabel ? ` · ${c.accountLabel}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
          {settings.data && <SignInMailState state={settings.data.signInMail} />}
          <UnconfirmedEmailNotice />
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>The host's mail</CardTitle>
        <CardDescription>
          Sign-in codes, for staff and customers, and invite emails go out from this org email
          connection, sent by the host itself. This is also customer sign-in's mail.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1.5">
        <FieldLabel htmlFor="host-mail">Mail connection</FieldLabel>
        <Select
          value={selected ?? NONE}
          disabled={settings.isPending || save.isPending}
          onValueChange={async (v) => {
            if (v === NONE) return;
            try {
              await save.mutateAsync({ emailConnectionId: v });
              toast.success("The host's mail connection is saved");
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          <SelectTrigger id="host-mail" className="w-full sm:w-96">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Not chosen</SelectItem>
            {selected && !options.some((o) => o.id === selected) && (
              <SelectItem value={selected}>{selected} (unavailable)</SelectItem>
            )}
            {options.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
                {c.accountLabel ? ` · ${c.accountLabel}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!options.length && (
          <p className="text-xs text-muted-foreground">No org connection can send email yet.</p>
        )}
        {settings.data && <SignInMailState state={settings.data.signInMail} />}
        <UnconfirmedEmailNotice />
      </CardContent>
    </Card>
  );
}

type SignInMail = CoreOutput<"customer.settings.get">["signInMail"];

/**
 * Whether sign-in codes go out now (ADR 0456), and the one switch that lets them: the sign-in
 * kind applying without review. It loosens the approval policy for that kind only, so it asks
 * first; it is a human admin's (outbound.setAutoApprove).
 */
function SignInMailState({ state }: { state: SignInMail }) {
  const [confirming, setConfirming] = useState(false);
  const set = useOpMutation("outbound.setAutoApprove", {
    invalidates: ["customer.settings.get", "outbound.kinds", "user.emailStatus"],
  });
  const kind = state.kind;

  async function apply(enabled: boolean) {
    if (!kind) return;
    try {
      await set.mutateAsync({ tag: kind.tag, enabled });
      setConfirming(false);
      toast.success(
        enabled ? "Sign-in codes now go out without review" : "Sign-in codes need review again",
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="mt-2 grid gap-2" data-testid="sign-in-mail" data-ready={String(state.ready)}>
      <p className={state.ready ? "text-sm" : "text-sm text-destructive"} role="status">
        {state.ready
          ? "Sign-in codes go out at once, for staff and customers."
          : `Nobody can sign in by code yet: ${state.problem}.`}
      </p>
      {kind && (
        <div className="flex items-center gap-2 text-sm">
          <Switch
            id="sign-in-mail-auto"
            checked={state.autoApproved}
            disabled={set.isPending}
            onCheckedChange={(checked) => {
              if (checked) setConfirming(true);
              else void apply(false);
            }}
          />
          <FieldLabel htmlFor="sign-in-mail-auto" className="font-normal">
            Send sign-in codes without review
          </FieldLabel>
        </div>
      )}
      {kind && state.byHost && (
        <p className="text-xs text-muted-foreground" data-testid="sign-in-mail-by-host">
          Turned on by your host when it set up this email. Turning it off stops sign-in by code.
        </p>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send sign-in codes without review?</AlertDialogTitle>
            <AlertDialogDescription>
              Only the host's own sign-in code email, word for word, goes out this way, to the
              address that asked for it. Every other email still follows the approval policy. A code
              that waited for review could be read by whoever approves it, so codes that would wait
              are never sent. The change is audited, and you can turn it off at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void apply(true);
              }}
              disabled={set.isPending}
            >
              Send without review
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type CustomerSignup = CoreOutput<"customer.settings.get">["signup"];

const SIGNUP_COPY: Record<CustomerSignup, { label: string; description: string }> = {
  invite_only: {
    label: "Only people you invite",
    description: "A customer account for an address you invited, or one that already has one.",
  },
  buyers: {
    label: "People you invite, and anyone who has bought",
    description:
      "Also anyone who has paid for an order with their address, so a guest buyer can sign in " +
      "later to see their tickets and orders. Starting a checkout without paying does not count.",
  },
  open: {
    label: "Anyone",
    description: "Anyone who confirms their address with the code we email them.",
  },
};

/**
 * Who may sign in as a customer (ADR 0458): a human admin's choice (customer.settings.update),
 * audited. Whatever it is, the sign-in form answers every address the same.
 */
function CustomerSignupCard() {
  const settings = useOp("customer.settings.get", {});
  const save = useOpMutation("customer.settings.update", {
    invalidates: ["customer.settings.get"],
  });
  const value: CustomerSignup = settings.data?.signup ?? "invite_only";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who can sign in as a customer</CardTitle>
        <CardDescription>
          On your site and app. Everyone is told a code is on its way; only these get one.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <RadioGroup
          value={value}
          disabled={settings.isPending || save.isPending}
          aria-label="Who can sign in as a customer"
          onValueChange={async (next) => {
            try {
              await save.mutateAsync({ signup: next as CustomerSignup });
              toast.success(`Customer sign-in: ${SIGNUP_COPY[next as CustomerSignup].label}`);
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
          className="grid gap-3"
        >
          {(Object.keys(SIGNUP_COPY) as CustomerSignup[]).map((mode) => (
            <div key={mode} className="flex items-start gap-2">
              <RadioGroupItem id={`signup-${mode}`} value={mode} className="mt-1" />
              <FieldLabel htmlFor={`signup-${mode}`} className="grid gap-0.5 font-normal">
                <span className="font-medium">{SIGNUP_COPY[mode].label}</span>
                <span className="text-xs text-muted-foreground">
                  {SIGNUP_COPY[mode].description}
                </span>
              </FieldLabel>
            </div>
          ))}
        </RadioGroup>
        {/* On top of the mode (ADR 0459): a new visitor confirms their address to start a plan. */}
        <div className="mt-4 flex items-start gap-2 border-t pt-4">
          <Checkbox
            id="signup-starting-subscription"
            checked={settings.data?.startingSubscription ?? false}
            disabled={settings.isPending || save.isPending || value === "open"}
            onCheckedChange={async (checked) => {
              const on = checked === true;
              try {
                await save.mutateAsync({ startingSubscription: on });
                toast.success(
                  on
                    ? "Customer sign-in: also anyone starting a subscription"
                    : "Customer sign-in: no longer anyone starting a subscription",
                );
              } catch (error) {
                toast.error(errorMessage(error));
              }
            }}
            className="mt-1"
          />
          <FieldLabel htmlFor="signup-starting-subscription" className="grid gap-0.5 font-normal">
            <span className="font-medium">Also anyone starting a subscription</span>
            <span className="text-xs text-muted-foreground">
              A new visitor confirms their address with a code, then starts a plan signed in, with
              its free trial (one per person). While a plan is on sale this means anyone can make a
              customer account, including people already in your records, who then see their own
              orders, tickets and subscriptions. Sign-up opens to anyone the moment a plan goes on
              sale, whoever publishes or prices it; admins are told when it does.
            </span>
            {value === "open" ? (
              <span
                className="text-xs text-muted-foreground"
                data-testid="starting-subscription-kept"
              >
                {settings.data?.startingSubscription
                  ? "On, and kept: anyone can sign in now, and this applies again if you change who can sign in back."
                  : "Anyone can sign in now; this applies only to the other choices."}
              </span>
            ) : settings.data?.startingSubscription ? (
              <span className="text-xs text-muted-foreground">
                {settings.data.planOnSale
                  ? "A plan is on sale now, so anyone can get a code."
                  : "No plan is on sale now; the moment one is, anyone can get a code."}
              </span>
            ) : null}
          </FieldLabel>
        </div>
      </CardContent>
    </Card>
  );
}
