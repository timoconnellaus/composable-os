// Who is in a group, on the group's own page (stage 159): added by name, and taken out. A child is
// never offered: finding one offers their parents, who are then in the group for that child. The
// host finds, adds and refuses.
import type { ScreenLinks } from "@composable-os/client";
import { type CommunityHooks, refusalOf } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useDeferredValue, useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";

type Hooks = Pick<
  CommunityHooks,
  "useGroupPeople" | "useFindPeople" | "useAddPerson" | "useTakeOut"
>;
type Person = { memberId: string; name: string };

export function GroupPeople({
  community,
  groupId,
  links,
}: {
  community: Hooks;
  groupId: string;
  links?: ScreenLinks;
}) {
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<Person | null>(null);
  const [cursors, setCursors] = useState<readonly string[]>([]);
  const first = community.useGroupPeople(groupId);
  const reread = () => {
    setCursors([]);
    void first.refetch?.();
  };
  if (first.isPending) return <p aria-busy="true">{t("community.people.loading")}</p>;
  if (!first.data) return <FieldError>{refusalOf(first.error).message}</FieldError>;
  if (first.data.everyone) return <p className="text-sm">{t("community.people.everyone")}</p>;
  const pages = [undefined, ...cursors];
  return (
    <div className="grid gap-3">
      <Button
        variant="outline"
        size="touch"
        className="justify-self-start"
        onClick={() => setAdding(true)}
      >
        {t("community.people.add")}
      </Button>
      {first.data.people.length ? (
        pages.map((cursor, i) => (
          <PeoplePage
            key={cursor ?? "first"}
            community={community}
            groupId={groupId}
            cursor={cursor}
            links={links}
            onTakeOut={setLeaving}
            onMore={
              i === pages.length - 1 ? (next) => setCursors((all) => [...all, next]) : undefined
            }
          />
        ))
      ) : (
        <EmptyState
          title={t("community.people.none")}
          description={t("community.people.noneLine")}
        />
      )}
      {adding ? (
        <AddBox
          community={community}
          groupId={groupId}
          onAdded={reread}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {leaving ? (
        <TakeOutBox
          community={community}
          person={leaving}
          onDone={() => {
            setLeaving(null);
            reread();
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </div>
  );
}

function PeoplePage({
  community,
  groupId,
  cursor,
  links,
  onTakeOut,
  onMore,
}: {
  community: Hooks;
  groupId: string;
  cursor: string | undefined;
  links?: ScreenLinks | undefined;
  onTakeOut: (person: Person) => void;
  onMore?: ((cursor: string) => void) | undefined;
}) {
  const page = community.useGroupPeople(groupId, cursor);
  const next = page.data?.nextCursor;
  return (
    <>
      {(page.data?.people ?? []).map((person) => (
        <Item key={person.memberId} variant="outline" size="sm">
          <ItemContent className="min-w-0">
            <ItemTitle>
              {links ? (
                <Button
                  variant="link"
                  size="inline"
                  className="phone:min-h-11"
                  onClick={() => links.go(links.record("person", person.personId))}
                >
                  {person.name}
                </Button>
              ) : (
                person.name
              )}
            </ItemTitle>
            {person.forChild ? (
              <ItemDescription>
                {t("community.people.forChild", { name: person.forChild })}
              </ItemDescription>
            ) : null}
          </ItemContent>
          <ItemActions>
            <Button
              variant="outline"
              size="sm"
              className="phone:h-11"
              aria-label={t("community.people.takeOutLabel", { name: person.name })}
              onClick={() => onTakeOut(person)}
            >
              {t("community.people.takeOut")}
            </Button>
          </ItemActions>
        </Item>
      ))}
      {page.error && !page.data ? <FieldError>{refusalOf(page.error).message}</FieldError> : null}
      {next && onMore ? (
        <Button variant="ghost" size="touch" onClick={() => onMore(next)}>
          {t("community.people.more")}
        </Button>
      ) : null}
    </>
  );
}

function AddBox({
  community,
  groupId,
  onAdded,
  onClose,
}: {
  community: Hooks;
  groupId: string;
  onAdded: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const find = useDeferredValue(text.trim());
  const found = community.useFindPeople(groupId, find);
  const add = community.useAddPerson();
  const [refused, setRefused] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: other words, another try.
  useEffect(() => setRefused(null), [find]);
  const looking = find.length > 1;
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("community.people.add")}</DialogTitle>
        </DialogHeader>
        <Field>
          <FieldLabel>{t("community.people.find")}</FieldLabel>
          <Input
            type="search"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <FieldDescription>{t("community.people.findHelp")}</FieldDescription>
        </Field>
        <div className="grid max-h-72 gap-2 overflow-y-auto" aria-live="polite">
          {looking && found.data
            ? found.data.people.map((person) => (
                <Item
                  key={`${person.personId}-${person.child?.id ?? ""}`}
                  variant="outline"
                  size="sm"
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>{person.name}</ItemTitle>
                    {person.child ? (
                      <ItemDescription>
                        {t("community.people.forChild", { name: person.child.name })}
                      </ItemDescription>
                    ) : null}
                  </ItemContent>
                  <ItemActions>
                    <Button
                      variant="outline"
                      size="sm"
                      className="phone:h-11"
                      disabled={add.isPending}
                      aria-label={t("community.people.addLabel", { name: person.name })}
                      onClick={() => {
                        setRefused(null);
                        add
                          .mutateAsync({
                            groupId,
                            personId: person.personId,
                            ...(person.child ? { childId: person.child.id } : {}),
                          })
                          .then(
                            () => {
                              void found.refetch?.();
                              onAdded();
                            },
                            (error: unknown) => setRefused(refusalOf(error).message),
                          );
                      }}
                    >
                      {t("community.people.addOne")}
                    </Button>
                  </ItemActions>
                </Item>
              ))
            : null}
          {looking
            ? found.data?.noParent.map((name) => (
                <p key={name} className="text-sm">
                  {t("community.people.noParent", { name })}
                </p>
              ))
            : null}
          {looking && found.data && !found.data.people.length && !found.data.noParent.length ? (
            <p className="text-sm">{t("community.people.nobody")}</p>
          ) : null}
        </div>
        {refused || (looking && found.error) ? (
          <FieldError>{refused ?? refusalOf(found.error).message}</FieldError>
        ) : null}
        <DialogFooter>
          <Button size="touch" onClick={onClose}>
            {t("community.people.done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TakeOutBox({
  community,
  person,
  onDone,
  onClose,
}: {
  community: Hooks;
  person: Person;
  onDone: () => void;
  onClose: () => void;
}) {
  const takeOut = community.useTakeOut();
  const [refused, setRefused] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("community.people.takeOutTitle", { name: person.name })}</DialogTitle>
          <DialogDescription>{t("community.people.takeOutLine")}</DialogDescription>
        </DialogHeader>
        {refused ? <FieldError>{refused}</FieldError> : null}
        <DialogFooter>
          <Button variant="outline" size="touch" onClick={onClose}>
            {t("community.people.cancel")}
          </Button>
          <Button
            size="touch"
            disabled={takeOut.isPending}
            onClick={() => {
              takeOut
                .mutateAsync({ memberId: person.memberId })
                .then(onDone, (error: unknown) => setRefused(refusalOf(error).message));
            }}
          >
            {t("community.people.takeOut")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
