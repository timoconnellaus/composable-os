// Members for a coach (stage 79 step 12, the owner's decisions of 2026-11-30): anyone by name, and
// one person's basics. The host decides what is here (`person.find`, `person.basics`): a name, an
// email and their primary phone, what they hold without a price, their bookings, and notes only
// for the people the coach looks after. Nothing on these pages asks the host for anything a coach is refused.
//
// The finder is a library (L1 search; L2 a row says name and email; L3 each opens on its own page;
// L6 an empty search says what it is for; L4, L5 and L7 do not apply: a coach keeps no people).
// The basics page is a record page (R1 who they are; R3 their training, for someone they look
// after; R4 their bookings, coming up and past; R5 each booking names its class; R2: three short
// sections on one page, no tabs). Booking someone in is in Classes, where the class is chosen.

import { formatClock, formatDay, say } from "@composable-os/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { PageFrameContext, pageWidthClass } from "@composable-os/ui/components/page-layout";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { SearchIcon, UsersIcon } from "lucide-react";
import { useContext, useDeferredValue, useState } from "react";
import { useOp } from "#/lib/query";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PersonPrivateChats } from "../inbox/private-chats.tsx";
import { useMyScreens } from "../screens/screens.tsx";
import { PersonOnHoldLine } from "./person-hold.tsx";

/** Members, as a coach finds them: by name or email. */
export function CoachMemberFinder() {
  const [query, setQuery] = useState("");
  const text = useDeferredValue(query.trim());
  const found = useOp("person.find", { query: text }, { enabled: text.length >= 2 });
  const { name } = useContext(PageFrameContext);
  return (
    <div className={cn(pageWidthClass("narrow"), "grid gap-4 px-4 py-6 sm:px-6")}>
      <h1 className="text-xl font-semibold" data-page-title tabIndex={-1}>
        {name?.label ?? say("{Term:customers}")}
      </h1>
      <Field className="gap-1">
        <FieldLabel htmlFor="member-find">Find someone</FieldLabel>
        <Input
          id="member-find"
          type="search"
          autoComplete="off"
          placeholder="A name or an email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </Field>
      {text.length < 2 ? (
        <EmptyState
          icon={SearchIcon}
          title={say("Find a {term:customer}")}
          description="Type at least two letters of their name or email to see what they hold and their bookings."
        />
      ) : found.isPending ? (
        <Skeleton className="h-24" />
      ) : found.isError ? (
        <ErrorState title="Could not search" error={found.error} onRetry={() => found.refetch()} />
      ) : found.data.items.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="Nobody found"
          description={`No one on file has a name or email with "${text}".`}
        />
      ) : (
        <ItemGroup className="gap-2" aria-label="People found" data-testid="members-found">
          {found.data.items.map((person) => (
            <Item key={person.id} asChild variant="outline" size="sm">
              <Link to="/people/$id" params={{ id: person.id }}>
                <ItemContent>
                  <ItemTitle>{person.name ?? person.email ?? "No name"}</ItemTitle>
                  {person.email ? <ItemDescription>{person.email}</ItemDescription> : null}
                </ItemContent>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  );
}

const STATE_WORDS: Record<string, string> = {
  booked: "Booked",
  attended: "Came",
  no_show: "Did not come",
  waiting: "Waiting list",
  cancelled: "Cancelled",
  late_cancelled: "Cancelled late",
  lost: "Cancelled",
  cancelled_by_us: "Class cancelled",
  excused: "Excused",
  moved: "Moved",
  active: "Active",
  trialing: "Trial",
  past_due: "Payment due",
};
const words = (state: string | null) =>
  state ? (STATE_WORDS[state] ?? state.replaceAll("_", " ")) : null;

/** One person's basics, as a coach reads them. */
export function CoachPersonBasics({ id }: { id: string }) {
  const basics = useOp("person.basics", { id });
  const screens = useMyScreens();
  // Their training: the record screen on a Person the host lists for this account (Programs'
  // client view), shown only for someone the coach looks after.
  const training = (screens.data?.screens ?? []).find((s) => s.record?.object === "person");
  if (basics.isPending) return <Skeleton className="m-6 h-64" />;
  if (basics.isError) {
    return (
      <ErrorState
        title={say("Could not load this {term:customer}")}
        error={basics.error}
        onRetry={() => basics.refetch()}
        className="mx-4 my-6"
      />
    );
  }
  const person = basics.data;
  const now = Date.now();
  const coming = person.bookings.filter((b) => !b.at || Date.parse(b.at) >= now);
  const past = person.bookings.filter((b) => b.at && Date.parse(b.at) < now);
  return (
    <div className={cn(pageWidthClass("narrow"), "grid gap-6 px-4 py-6 sm:px-6")}>
      <header className="grid gap-1">
        <h1 className="text-xl font-semibold" data-page-title tabIndex={-1}>
          {person.name ?? person.email ?? "No name"}
        </h1>
        {person.email ? <p className="text-sm text-muted-foreground">{person.email}</p> : null}
        {person.phone ? (
          <p className="text-sm text-muted-foreground" data-testid="basics-phone">
            {person.phone}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-2">
          {person.looksAfter && training ? (
            <Button asChild variant="outline">
              <Link
                to="/s/$pack/$screen"
                params={{ pack: training.pack, screen: training.key }}
                search={{ record: person.id }}
              >
                Training
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      {person.onHold ? (
        <PersonOnHoldLine
          book={person.onHold.book}
          until={person.onHold.until}
          zone={person.onHold.timezone}
        />
      ) : null}

      {person.looksAfter ? (
        <PersonPrivateChats personId={person.id} name={person.name ?? "them"} />
      ) : null}

      <section className="grid gap-2" aria-labelledby="basics-holds">
        <h2 id="basics-holds" className="text-sm font-medium text-muted-foreground">
          What they hold
        </h2>
        {person.holds.length === 0 ? (
          <p className="text-sm text-muted-foreground">No membership or pass now.</p>
        ) : (
          <ItemGroup className="gap-2" data-testid="basics-holds">
            {person.holds.map((h) => (
              <Item key={h.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{h.title ?? h.kind}</ItemTitle>
                  <ItemDescription>
                    {[h.kind, words(h.state), h.left === null ? "Unlimited" : `${h.left} left`]
                      .filter(Boolean)
                      .join(" · ")}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="basics-bookings">
        <h2 id="basics-bookings" className="text-sm font-medium text-muted-foreground">
          Bookings
        </h2>
        {person.bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bookings this last month or coming up.</p>
        ) : (
          <ItemGroup className="gap-2" data-testid="basics-bookings">
            {[...coming, ...past].map((b) => (
              <Item key={b.id} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle>{b.title ?? b.kind}</ItemTitle>
                  <ItemDescription>
                    {b.at ? `${formatDay(b.at, { weekday: "short" })}, ${formatClock(b.at)}` : ""}
                  </ItemDescription>
                </ItemContent>
                {b.state ? <Badge variant="outline">{words(b.state)}</Badge> : null}
              </Item>
            ))}
          </ItemGroup>
        )}
      </section>

      {person.notes ? (
        <section className="grid gap-2" aria-labelledby="basics-notes">
          <h2 id="basics-notes" className="text-sm font-medium text-muted-foreground">
            Notes
          </h2>
          {person.notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notes about them yet.</p>
          ) : (
            <ItemGroup className="gap-2" data-testid="basics-notes">
              {person.notes.map((n) => (
                <Item key={n.id} variant="outline" size="sm">
                  <ItemContent>
                    {n.subject ? <ItemTitle>{n.subject}</ItemTitle> : null}
                    <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                    <ItemDescription>
                      {[n.author, formatDay(n.at)].filter(Boolean).join(" · ")}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          )}
        </section>
      ) : null}
    </div>
  );
}
