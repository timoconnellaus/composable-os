// The builder's hand-drawn places (stage 96, step 11): the document of an open week, the side panel
// on what is chosen in it (on a phone, the sheet's content), and the session on a phone. Drawn from
// the library's parts as the design lays them out (design/apps/gym.figcraft#152300: the document,
// the panel and the phone's session are the view's places, BuilderView). They hold no rules and no
// reads: what they show comes from the pack's client (`itemRow`, `setCells`, `otherWeeksOf`…)
// and every change is one of `layoutEdits`, handed to `change`.
import {
  type At,
  type BankNames,
  type CheckData,
  dayName,
  exerciseName,
  faultsUnder,
  type Item,
  itemRow,
  type Layout,
  type Level,
  layoutEdits,
  levelExercises,
  notInBank,
  otherWeeksOf,
  type Prescription,
  pathOf,
  prescriptionAt,
  readCell,
  roundsWords,
  type SetTarget,
  sameSets,
  sessionChoice,
  sessionWhen,
  setCells,
  setFacts,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { BodyPhoneGap16 } from "../programs-parts/body-phone-gap-16.tsx";
import { ProgramSession } from "../programs-parts/program-session.tsx";
import { SessionTitle } from "../programs-parts/session-title.tsx";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../ui-command/command.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { InlineEdit, InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { OutlineGroup, OutlineRow, OutlineSubRow, OutlineText } from "../ui-outline/outline.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "../ui-popover/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SetCell, SetLine } from "../ui-set-line/set-line.tsx";
import {
  PanelGroup,
  PanelNote,
  PanelRow,
  PanelStack,
  PanelText,
  SidePanel,
} from "../ui-side-panel/side-panel.tsx";
import { ToCheck, ToCheckItem } from "../ui-to-check/to-check.tsx";

/** One exercise of the bank as a picker lists it. */
export interface BankEntry {
  id: string;
  name: string;
  measure?: string | null;
}

/**
 * The bank searched as the coach types: a hook (it reads the host), called once a picker. A frames
 * fixture gives a plain function over its sample bank.
 */
export type UseBankSearch = (query: string) => BankEntry[];

/** What the builder chose in its document: an item, a session (its panel) or a week's (its panel). */
export type Chosen =
  | { kind: "item"; at: At }
  | { kind: "session"; at: At }
  | { kind: "week"; week: number };

type Change = (next: Layout) => void;

const sameAt = (a: At | null | undefined, b: At) =>
  Boolean(a) &&
  a?.week === b.week &&
  a?.session === b.session &&
  a?.block === b.block &&
  a?.item === b.item;

// --- Picking an exercise from the bank --------------------------------------------------------------

/** The bank, searched: Enter takes the first match. A list in a popover or a panel (the design's Command). */
export function BankPicker({
  useBankSearch,
  onPick,
  label,
  query: initial = "",
  onQueryChange,
}: {
  useBankSearch: UseBankSearch;
  onPick: (entry: BankEntry) => void;
  label: string;
  query?: string;
  onQueryChange?: (query: string) => void;
}) {
  const [query, setQuery] = useState(initial);
  const found = useBankSearch(query).slice(0, 8);
  return (
    <Command className="self-stretch" shouldFilter={false}>
      <CommandInput
        className="h-9 self-stretch text-foreground"
        aria-label={label}
        placeholder={t("gym.programs.searchTheExerciseBank")}
        value={query}
        onValueChange={(value) => {
          setQuery(value);
          onQueryChange?.(value);
        }}
      />
      <CommandList>
        <CommandEmpty>{t("gym.programs.noExerciseInTheBankMatches")}</CommandEmpty>
        {found.length ? (
          <CommandGroup heading={t("gym.programs.exerciseBank")}>
            {found.map((entry) => (
              <CommandItem
                key={entry.id}
                className="self-stretch"
                value={entry.id}
                onSelect={() => onPick(entry)}
              >
                {entry.name}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
    </Command>
  );
}

/** The design's "+ Exercise" at the end of a block, its bank picker open over it when pressed. */
function AddExercise({
  useBankSearch,
  label,
  onPick,
}: {
  useBankSearch: UseBankSearch;
  label: string;
  onPick: (entry: BankEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="self-stretch">
          <InsertPoint label={t("gym.programs.exercise")} onPress={() => setOpen(true)} />
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-80 p-0">
        <BankPicker
          useBankSearch={useBankSearch}
          label={label}
          onPick={(entry) => {
            onPick(entry);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

// --- The document -----------------------------------------------------------------------------------

/** A menu opened by a part's own more button: anchored at the part's top right. */
function AnchoredMenu({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" tabIndex={-1} className="absolute top-2 right-2 size-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The row's menu (the design's "A row's menu"): swap, duplicate, move, copy on, remove. */
function RowMenu({
  layout,
  at,
  change,
  onSwap,
  onClose,
}: {
  layout: Layout;
  at: At;
  change: Change;
  onSwap: () => void;
  onClose: () => void;
}) {
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  const index = at.item ?? 0;
  const other = otherWeeksOf(layout, at);
  const run = (next: Layout) => {
    change(next);
    onClose();
  };
  return (
    <>
      <DropdownMenuItem onSelect={onSwap}>{t("gym.programs.swapTheExercise")}</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => run(layoutEdits.duplicateItem(layout, at))}>
        {t("gym.programs.duplicate")}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={index === 0 && (at.block ?? 0) === 0}
        onSelect={() => run(moveBy(layout, at, -1))}
      >
        {t("gym.programs.moveUp")}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={
          index === (block?.items.length ?? 1) - 1 &&
          (at.block ?? 0) ===
            (layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks.length ?? 1) - 1
        }
        onSelect={() => run(moveBy(layout, at, 1))}
      >
        {t("gym.programs.moveDown")}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={!other.later.length}
        onSelect={() => run(layoutEdits.copyItemToWeeks(layout, at, other.later))}
      >
        {t("gym.programs.copyToOtherWeeks")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onSelect={() => run(layoutEdits.removeItem(layout, at))}
      >
        {t("gym.programs.remove")}
      </DropdownMenuItem>
    </>
  );
}

/** An item one place up or down: within its block, or over into the block before or after it. */
export function moveBy(layout: Layout, at: At, by: -1 | 1): Layout {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const b = at.block ?? 0;
  const i = at.item ?? 0;
  const block = session?.blocks[b];
  if (!session || !block) return layout;
  if (by < 0 && i > 0) return layoutEdits.moveItem(layout, at, { block: b, item: i - 1 });
  if (by > 0 && i < block.items.length - 1)
    return layoutEdits.moveItem(layout, at, { block: b, item: i + 1 });
  const to = b + by;
  const target = session.blocks[to];
  if (!target) return layout;
  return layoutEdits.moveItem(layout, at, { block: to, item: by < 0 ? target.items.length : 0 });
}

/** One item of a block: its row, chosen by pressing it, moved by drag or Alt and an arrow key. */
function ItemLine({
  layout,
  at,
  item,
  names,
  faults,
  chosen,
  onChoose,
  change,
  dragging,
  onDrag,
  onSwap,
}: {
  layout: Layout;
  at: At;
  item: Item;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  chosen: boolean;
  onChoose: () => void;
  change: Change;
  dragging: At | null;
  onDrag: (at: At | null) => void;
  onSwap: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const row = itemRow(item, names, faultsUnder(faults, pathOf(at)));
  const keys = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    change(moveBy(layout, at, e.key === "ArrowUp" ? -1 : 1));
  };
  return (
    // A row is moved by dragging it onto another, or by Alt and an arrow key where it has the focus.
    // biome-ignore lint/a11y/noStaticElementInteractions: the row inside is the control; this holds its drag and keys
    <div
      className="relative self-stretch"
      data-testid="item"
      data-label={item.label}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDrag(at);
      }}
      onDragEnd={() => onDrag(null)}
      onDragOver={(e) => {
        if (dragging) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (dragging && !sameAt(dragging, at) && dragging.session === at.session)
          change(
            layoutEdits.moveItem(layout, dragging, { block: at.block ?? 0, item: at.item ?? 0 }),
          );
        onDrag(null);
      }}
      onKeyDown={keys}
    >
      <OutlineRow
        className={row.tone === "check" ? "self-stretch w-full" : "w-full"}
        state={chosen ? "selected" : "rest"}
        tone={row.tone}
        label={row.label}
        title={row.title}
        hasTag={Boolean(row.tag)}
        tag={row.tag}
        hasFacts={Boolean(row.facts)}
        facts={row.facts}
        hasUnder={row.under.length > 0}
        under={row.under.map((u) => (
          <OutlineSubRow
            key={u.id}
            className="self-stretch"
            label={u.label}
            title={u.title}
            facts={u.facts}
          />
        ))}
        hasNote={Boolean(row.note)}
        note={row.note}
        hasNoteFor={Boolean(row.noteFor)}
        noteFor={row.noteFor}
        hasMore
        moreLabel={t("gym.programs.moreFor", { name: item.label })}
        onMore={() => setMenu(true)}
        onPress={onChoose}
      />
      <AnchoredMenu open={menu} onOpenChange={setMenu}>
        <RowMenu
          layout={layout}
          at={at}
          change={change}
          onSwap={onSwap}
          onClose={() => setMenu(false)}
        />
      </AnchoredMenu>
    </div>
  );
}

/** A session's menu (no design of its own: the row menu's pattern): what the old editor offered. */
function SessionMenu({
  layout,
  at,
  change,
  onEdit,
  onClose,
}: {
  layout: Layout;
  at: At;
  change: Change;
  onEdit: () => void;
  onClose: () => void;
}) {
  const count = layout.weeks[at.week]?.sessions.length ?? 0;
  const later = layout.weeks.length - at.week - 1;
  const run = (next: Layout) => {
    change(next);
    onClose();
  };
  return (
    <>
      <DropdownMenuItem onSelect={onEdit}>{t("gym.programs.editTheSession")}</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => run(layoutEdits.copySession(layout, at))}>
        {t("gym.programs.copyTheSession")}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={!later}
        onSelect={() => {
          let next = layout;
          for (let w = at.week + 1; w < layout.weeks.length; w += 1)
            next = layoutEdits.copySession(next, at, w);
          run(next);
        }}
      >
        {later === 1
          ? t("gym.programs.copyToTheNextWeek")
          : t("gym.programs.copyToTheFollowingWeeks", { count: later })}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={(at.session ?? 0) === 0}
        onSelect={() =>
          run(layoutEdits.moveSession(layout, at.week, at.session ?? 0, (at.session ?? 0) - 1))
        }
      >
        {t("gym.programs.moveUp")}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={(at.session ?? 0) >= count - 1}
        onSelect={() =>
          run(layoutEdits.moveSession(layout, at.week, at.session ?? 0, (at.session ?? 0) + 1))
        }
      >
        {t("gym.programs.moveDown")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => run(layoutEdits.addSession(layout, at.week))}>
        {t("gym.programs.addASession")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onSelect={() => run(layoutEdits.removeSession(layout, at))}
      >
        {t("gym.programs.removeTheSession")}
      </DropdownMenuItem>
    </>
  );
}

/** One session of the open week: its title, warm-up, blocks of items and "+ Block". */
function SessionPart({
  layout,
  at,
  names,
  faults,
  chosen,
  onChoose,
  change,
  useBankSearch,
  dragging,
  onDrag,
}: {
  layout: Layout;
  at: At;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  chosen: Chosen | null;
  onChoose: (chosen: Chosen) => void;
  change: Change;
  useBankSearch: UseBankSearch;
  dragging: At | null;
  onDrag: (at: At | null) => void;
}) {
  const [menu, setMenu] = useState(false);
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  if (!session) return null;
  const warmup = session.warmup?.text?.trim();
  const id = `session-${at.week}-${at.session}`;
  return (
    <div className="relative self-stretch" id={id} data-testid="session">
      <ProgramSession
        className="self-stretch"
        title={
          <SessionTitle
            className="self-stretch max-w-190"
            when={sessionWhen(layout, at.week, at.session ?? 0)}
            title={session.name}
            hasFocus={Boolean(session.focus)}
            focus={session.focus}
            hasMore
            gymProgramsBookClassPress={{
              "aria-label": t("gym.programs.moreFor", { name: session.name }),
              onClick: () => setMenu(true),
            }}
          />
        }
        warmUp={
          warmup ? (
            <OutlineGroup
              className="self-stretch max-w-190"
              label={t("gym.programs.warmUp")}
              hasNote={false}
              rows={<OutlineText className="self-stretch" text={warmup} />}
            />
          ) : null
        }
        blocks={session.blocks.map((block, b) => {
          const blockAt = { ...at, block: b };
          return (
            <OutlineGroup
              key={block.label}
              className="self-stretch max-w-190"
              label={block.label}
              hasNote={Boolean(roundsWords(block))}
              note={roundsWords(block)}
              rows={
                <>
                  {block.items.map((item, i) => {
                    const itemAt = { ...blockAt, item: i };
                    return (
                      <ItemLine
                        key={item.label}
                        layout={layout}
                        at={itemAt}
                        item={item}
                        names={names}
                        faults={faults}
                        chosen={chosen?.kind === "item" && sameAt(chosen.at, itemAt)}
                        onChoose={() => onChoose({ kind: "item", at: itemAt })}
                        change={change}
                        dragging={dragging}
                        onDrag={onDrag}
                        onSwap={() => onChoose({ kind: "item", at: itemAt })}
                      />
                    );
                  })}
                  <AddExercise
                    useBankSearch={useBankSearch}
                    label={t("gym.programs.addAnItemToBlock", { block: block.label })}
                    onPick={(entry) =>
                      change(layoutEdits.addItem(layout, blockAt, entry.id, entry.measure))
                    }
                  />
                </>
              }
            />
          );
        })}
        insertPointPress={{ onPress: () => change(layoutEdits.addBlock(layout, at)) }}
      />
      <AnchoredMenu open={menu} onOpenChange={setMenu}>
        <SessionMenu
          layout={layout}
          at={at}
          change={change}
          onEdit={() => {
            setMenu(false);
            onChoose({ kind: "session", at });
          }}
          onClose={() => setMenu(false)}
        />
      </AnchoredMenu>
    </div>
  );
}

/** "No sessions yet": the design's empty program (no weeks yet), for a week with nothing in it. */
function EmptyWeek({ layout, week, change }: { layout: Layout; week: number; change: Change }) {
  return (
    <PanelStack
      className="w-100"
      content={
        <>
          <PanelNote className="self-stretch" text={t("gym.programs.noSessionsYet")} />
          <PanelRow
            className="self-stretch"
            content={
              <Button
                className="h-8"
                variant="outline"
                size="sm"
                onClick={() => change(layoutEdits.addSession(layout, week))}
              >
                {t("gym.programs.addSession")}
              </Button>
            }
          />
        </>
      }
    />
  );
}

export interface ProgramDocumentProps {
  layout: Layout;
  week: number;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  checks: CheckData[];
  chosen: Chosen | null;
  onChoose: (chosen: Chosen) => void;
  onCheck: (check: CheckData) => void;
  change: Change;
  useBankSearch: UseBankSearch;
  /** The last change could not be saved for a reason the host gave no place for (or none). */
  notSaved: { message: string; onRetry: () => void } | null;
}

/** The open week as the desk draws it: what is still to check, then each session in turn. */
export function ProgramDocument({
  layout,
  week,
  names,
  faults,
  checks,
  chosen,
  onChoose,
  onCheck,
  change,
  useBankSearch,
  notSaved,
}: ProgramDocumentProps) {
  const [dragging, setDragging] = useState<At | null>(null);
  const sessions = layout.weeks[week]?.sessions ?? [];
  return (
    <>
      {notSaved ? (
        <Alert className="self-stretch max-w-190" variant="destructive" data-testid="save-refused">
          <AlertTitle>{t("gym.programs.yourLastChangeIsNotSaved")}</AlertTitle>
          <AlertDescription>{notSaved.message}</AlertDescription>
          <AlertAction>
            <Button className="h-8" variant="outline" size="sm" onClick={notSaved.onRetry}>
              {t("gym.programs.tryAgain")}
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      {checks.length ? (
        <ToCheck
          className="self-stretch max-w-190"
          title={t("gym.programs.toCheck")}
          value={checks.length}
          items={checks.map((c) => (
            <ToCheckItem
              key={c.id}
              className="self-stretch"
              where={c.where}
              what={c.problem}
              hasAction={Boolean(c.action)}
              action={c.action}
              onAction={() => onCheck(c)}
            />
          ))}
        />
      ) : null}
      {sessions.length ? (
        sessions.map((_, s) => (
          <SessionPart
            // biome-ignore lint/suspicious/noArrayIndexKey: a week's sessions have no id: their place is theirs
            key={`${week}-${s}`}
            layout={layout}
            at={{ week, session: s }}
            names={names}
            faults={faults}
            chosen={chosen}
            onChoose={onChoose}
            change={change}
            useBankSearch={useBankSearch}
            dragging={dragging}
            onDrag={setDragging}
          />
        ))
      ) : (
        <EmptyWeek layout={layout} week={week} change={change} />
      )}
    </>
  );
}

// --- The phone's session ----------------------------------------------------------------------------

export interface PhoneSessionProps {
  layout: Layout;
  /** The session shown, and where it is. */
  at: At;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  onShow: (at: At) => void;
  onChoose: (at: At) => void;
  change: Change;
}

/**
 * The phone's program (the design's "A program · phone"): one session at a time, chosen from a
 * list, its warm-up and its blocks; a row opens its item in a sheet.
 */
export function PhoneSession({
  layout,
  at,
  names,
  faults,
  onShow,
  onChoose,
  change,
}: PhoneSessionProps) {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const all = layout.weeks.flatMap((w, wi) =>
    w.sessions.map((_, si) => ({ week: wi, session: si })),
  );
  const value = `${at.week}:${at.session ?? 0}`;
  if (!session)
    return (
      <PanelStack
        className="self-stretch"
        content={
          <>
            <PanelNote className="self-stretch" text={t("gym.programs.noSessionsYet")} />
            <Button
              className="h-11 self-stretch w-auto"
              variant="outline"
              size="touch"
              onClick={() => change(layoutEdits.addSession(layout, at.week))}
            >
              {t("gym.programs.addSession")}
            </Button>
          </>
        }
      />
    );
  const warmup = session.warmup?.text?.trim();
  return (
    <ProgramSession
      className="self-stretch"
      addBlock={false}
      title={
        <Select
          value={value}
          onValueChange={(v) => {
            const [w, s] = v.split(":").map(Number);
            onShow({ week: w ?? 0, session: s ?? 0 });
          }}
        >
          <SelectTrigger className="h-11 self-stretch" size="touch" aria-label="Session">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {all.map((x) => (
              <SelectItem key={`${x.week}:${x.session}`} value={`${x.week}:${x.session}`}>
                {sessionChoice(layout, x.week, x.session)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      warmUp={
        warmup ? (
          <OutlineGroup
            className="self-stretch"
            label={t("gym.programs.warmUp")}
            hasNote={false}
            rows={<OutlineText className="self-stretch" text={warmup} />}
          />
        ) : null
      }
      blocks={session.blocks.map((block, b) => (
        <OutlineGroup
          key={block.label}
          className="self-stretch"
          label={block.label}
          hasNote={Boolean(roundsWords(block))}
          note={roundsWords(block)}
          rows={block.items.map((item, i) => {
            const itemAt = { ...at, block: b, item: i };
            const row = itemRow(item, names, faultsUnder(faults, pathOf(itemAt)));
            return (
              <div
                key={item.label}
                className="self-stretch"
                data-testid="item"
                data-label={item.label}
              >
                <OutlineRow
                  className="w-full"
                  state="rest"
                  tone={row.tone}
                  label={row.label}
                  title={row.title}
                  hasTag={Boolean(row.tag)}
                  tag={row.tag}
                  hasFacts={Boolean(row.facts)}
                  facts={row.facts}
                  hasUnder={row.under.length > 0}
                  under={row.under.map((u) => (
                    <OutlineSubRow
                      key={u.id}
                      className="self-stretch"
                      label={u.label}
                      title={u.title}
                      facts={u.facts}
                    />
                  ))}
                  hasNote={Boolean(row.note)}
                  note={row.note}
                  hasNoteFor={false}
                  hasMore={false}
                  onPress={() => onChoose(itemAt)}
                />
              </div>
            );
          })}
        />
      ))}
    />
  );
}

// --- The side panel ---------------------------------------------------------------------------------

/** A set line's cells, each typed in place; a value that cannot be read is kept and shown as such. */
function SetCells({
  set,
  count,
  setNumber,
  onSet,
  onCount,
}: {
  set: SetTarget;
  count?: number;
  setNumber?: number;
  onSet: (values: Record<string, number | string | undefined>) => void;
  onCount?: (count: number) => void;
}) {
  const [wrong, setWrong] = useState<{ key: string; value: string; message: string } | null>(null);
  return (
    <>
      {setCells(set, count).map((cell) => {
        const bad = wrong?.key === cell.key ? wrong : null;
        return (
          <SetCell
            key={cell.key}
            className="min-w-0 flex-1"
            state={bad ? "invalid" : cell.value ? "rest" : "none"}
            hasLabel={setNumber === undefined || setNumber === 1}
            label={cell.label}
            hasUnit={Boolean(cell.unit)}
            unit={cell.unit}
            value={bad ? bad.value : cell.value || "—"}
            whole={cell.whole}
            name={
              setNumber
                ? t("gym.programs.cellOfSet", { cell: cell.label, n: setNumber })
                : cell.label
            }
            onValueChange={(text) => {
              const read = readCell(cell.key, text === "—" ? "" : text);
              if (!read.ok) {
                setWrong({ key: cell.key, value: text, message: read.message });
                return;
              }
              setWrong(null);
              if (read.count !== undefined) onCount?.(read.count);
              else onSet(read.values);
            }}
          />
        );
      })}
      {wrong ? (
        <FieldError className="basis-full" data-testid="fault">
          {wrong.message}
        </FieldError>
      ) : null}
    </>
  );
}

/** A prescription's sets: one line for them all when they are the same, else a line each. */
function SetsGroup({
  layout,
  at,
  p,
  change,
  each,
  onEach,
}: {
  layout: Layout;
  at: At;
  p: Prescription;
  change: Change;
  each: boolean;
  onEach: (each: boolean) => void;
}) {
  const same = sameSets(p.sets) && !each;
  const first = p.sets[0];
  if (!first) return null;
  const setAll = (values: Record<string, number | string | undefined>) =>
    change(
      layoutEdits.setSets(
        layout,
        at,
        p.sets.map((s) => ({ ...s, ...values }) as SetTarget),
      ),
    );
  if (same)
    return (
      <>
        <SetLine
          className="self-stretch"
          data-testid="sets"
          cells={
            <SetCells
              set={first}
              count={p.sets.length}
              onSet={setAll}
              onCount={(n) =>
                change(
                  layoutEdits.setSets(
                    layout,
                    at,
                    Array.from({ length: n }, () => ({ ...first })),
                  ),
                )
              }
            />
          }
        />
        <PanelRow
          className="self-stretch"
          content={
            <>
              <PanelText
                className="min-w-0 flex-1"
                text={
                  p.sets.length === 1
                    ? t("gym.programs.oneSet")
                    : t("gym.programs.allSetsAreTheSame", { count: p.sets.length })
                }
              />
              {p.sets.length > 1 ? (
                <Button variant="link" size="inline" onClick={() => onEach(true)}>
                  {t("gym.programs.setEachOne")}
                </Button>
              ) : null}
            </>
          }
        />
      </>
    );
  return (
    <>
      {p.sets.map((set, n) => (
        <SetLine
          // biome-ignore lint/suspicious/noArrayIndexKey: a set is its place in the prescription
          key={`set-${n}`}
          className="self-stretch"
          data-testid="sets"
          hasSet
          set={String(n + 1)}
          cells={
            <SetCells
              set={set}
              setNumber={n + 1}
              onSet={(values) =>
                change(layoutEdits.setSet(layout, { ...at, set: n }, values as Partial<SetTarget>))
              }
            />
          }
        />
      ))}
      <PanelRow
        className="self-stretch"
        content={
          <>
            <Button
              variant="link"
              size="inline"
              onClick={() => change(layoutEdits.addSet(layout, at))}
            >
              {t("gym.programs.addASet")}
            </Button>
            {p.sets.length > 1 ? (
              <Button
                variant="link"
                size="inline"
                onClick={() =>
                  change(layoutEdits.removeSet(layout, { ...at, set: p.sets.length - 1 }))
                }
              >
                {t("gym.programs.removeTheLastSet")}
              </Button>
            ) : null}
            <span className="min-w-0 flex-1" />
            <Button
              variant="link"
              size="inline"
              onClick={() => {
                change(
                  layoutEdits.setSets(
                    layout,
                    at,
                    p.sets.map(() => ({ ...first })),
                  ),
                );
                onEach(false);
              }}
            >
              {t("gym.programs.makeThemTheSame")}
            </Button>
          </>
        }
      />
    </>
  );
}

/** The sets of the prescription at `at` (a weeks cell's): one line, or a line each. */
export function PrescriptionSets({
  layout,
  at,
  change,
}: {
  layout: Layout;
  at: At;
  change: Change;
}) {
  const [each, setEach] = useState(false);
  let p: Prescription;
  try {
    p = prescriptionAt(layout, { ...at, exercise: at.exercise ?? 0 });
  } catch {
    return null;
  }
  return (
    <SetsGroup
      layout={layout}
      at={{ ...at, exercise: at.exercise ?? 0 }}
      p={p}
      change={change}
      each={each}
      onEach={setEach}
    />
  );
}

/** A note on the item, for coaches unless shown to members: its words edited in place. */
function NoteGroup({
  layout,
  at,
  item,
  change,
}: {
  layout: Layout;
  at: At;
  item: Item;
  change: Change;
}) {
  const note = item.notes?.[0];
  const label = note?.members ? t("gym.programs.noteForMembers") : t("gym.programs.noteForCoaches");
  return (
    <PanelGroup
      className="self-stretch"
      label={label}
      content={
        <InlineEdit
          size="text"
          label={label}
          value={note?.text ?? ""}
          onValueChange={(text) =>
            change(
              note
                ? layoutEdits.setNote(layout, at, 0, text.trim() ? { ...note, text } : null)
                : text.trim()
                  ? layoutEdits.addNote(layout, at, text)
                  : layout,
            )
          }
        />
      }
    />
  );
}

/** The design's "Other weeks": whether the item is the same in the weeks after, and copying it on. */
function OtherWeeks({
  layout,
  at,
  change,
  touch,
}: {
  layout: Layout;
  at: At;
  change: Change;
  touch?: boolean;
}) {
  const other = otherWeeksOf(layout, at);
  return (
    <PanelGroup
      className="self-stretch"
      label={t("gym.programs.otherWeeks")}
      content={
        <>
          <PanelText className="self-stretch" text={other.text} />
          {other.later.length && other.same.length < other.later.length ? (
            <Button
              className={touch ? "h-11" : "h-8"}
              variant="outline"
              size={touch ? "touch" : "sm"}
              onClick={() => change(layoutEdits.copyItemToWeeks(layout, at, other.later))}
            >
              {other.copy}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

/** An exercise the bank does not have: what was written, and choosing one (or adding it to the bank). */
function NotInBankGroups({
  layout,
  at,
  p,
  change,
  useBankSearch,
  onAddToBank,
}: {
  layout: Layout;
  at: At;
  p: Prescription;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: (name: string) => Promise<BankEntry | null>;
}) {
  const [query, setQuery] = useState(p.rx ?? "");
  return (
    <>
      {p.rx ? (
        <PanelGroup
          className="self-stretch"
          label={t("gym.programs.theAssistantWrote")}
          content={<PanelNote className="self-stretch" text={`“${p.rx}”`} />}
        />
      ) : null}
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.chooseAnExercise")}
        content={
          <>
            <BankPicker
              useBankSearch={useBankSearch}
              label={t("gym.programs.chooseAnExercise")}
              query={query}
              onQueryChange={setQuery}
              onPick={(entry) => change(layoutEdits.swapExercise(layout, at, entry.id))}
            />
            {onAddToBank && query.trim() ? (
              <Button
                className="h-8"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const made = await onAddToBank(query.trim());
                  if (made) change(layoutEdits.swapExercise(layout, at, made.id));
                }}
              >
                {t("gym.programs.addItToTheExerciseBank")}
              </Button>
            ) : null}
          </>
        }
      />
    </>
  );
}

/** A level of an item: its row, and when open its exercises' sets and what may be done to it. */
function LevelGroup({
  layout,
  at,
  level,
  names,
  open,
  onOpen,
  change,
  useBankSearch,
  each,
  onEach,
}: {
  layout: Layout;
  at: At;
  level: Level;
  names: BankNames | null;
  open: boolean;
  onOpen: () => void;
  change: Change;
  useBankSearch: UseBankSearch;
  each: boolean;
  onEach: (each: boolean) => void;
}) {
  const list = levelExercises(level);
  const title = list
    .map((p) => exerciseName(p, names))
    .join(level.mode === "alternatives" ? " or " : " + ");
  const row = (
    <OutlineSubRow
      className="self-stretch cursor-pointer"
      label={`L${level.level}`}
      title={title}
      facts={open ? "" : setFacts(list[0]?.sets ?? [])}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    />
  );
  if (!open) return row;
  return (
    <PanelStack
      className="self-stretch"
      data-testid="level"
      content={
        <>
          {row}
          {list.map((p, e) => (
            <SetsGroup
              // biome-ignore lint/suspicious/noArrayIndexKey: an exercise may be named twice: its place is its own
              key={`${p.exercise}-${e}`}
              layout={layout}
              at={{ ...at, exercise: e }}
              p={p}
              change={change}
              each={each}
              onEach={onEach}
            />
          ))}
          <PanelRow
            className="self-stretch"
            content={
              <LevelMenu
                layout={layout}
                at={at}
                level={level}
                change={change}
                useBankSearch={useBankSearch}
              />
            }
          />
        </>
      }
    />
  );
}

/** What else a level may be given (no design of its own: a menu, as the row's): its number and shape. */
function LevelMenu({
  layout,
  at,
  level,
  change,
  useBankSearch,
}: {
  layout: Layout;
  at: At;
  level: Level;
  change: Change;
  useBankSearch: UseBankSearch;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <Popover open={adding} onOpenChange={setAdding}>
      <DropdownMenu modal={false}>
        <PopoverAnchor asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="link" size="inline">
              {t("gym.programs.moreForLevel", { n: level.level })}
            </Button>
          </DropdownMenuTrigger>
        </PopoverAnchor>
        <DropdownMenuContent align="start">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{t("gym.programs.levelNumber")}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {[1, 2, 3, 4, 5].map((n) => (
                <DropdownMenuItem
                  key={n}
                  disabled={n === level.level}
                  onSelect={() => change(layoutEdits.setLevelNumber(layout, at, n))}
                >
                  {t("gym.programs.levelN", { n })}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{t("gym.programs.itsExercises")}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem
                disabled={level.mode === "one"}
                onSelect={() => change(layoutEdits.setLevelMode(layout, at, "one"))}
              >
                {t("gym.programs.oneExercise")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={level.mode === "together"}
                onSelect={() => change(layoutEdits.setLevelMode(layout, at, "together"))}
              >
                {t("gym.programs.doneTogether")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={level.mode === "alternatives"}
                onSelect={() => change(layoutEdits.setLevelMode(layout, at, "alternatives"))}
              >
                {t("gym.programs.oneOfThese")}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onSelect={() => setAdding(true)}>
            {t("gym.programs.addAnExerciseToIt")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => change(layoutEdits.removeLevel(layout, at))}
          >
            {t("gym.programs.removeTheLevel")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PopoverContent align="start" className="w-80 p-0">
        <BankPicker
          useBankSearch={useBankSearch}
          label={t("gym.programs.addAnExerciseToLevel", { n: level.level })}
          onPick={(entry) => {
            change(
              layoutEdits.addExercise(layout, { ...at, exercise: 0 }, entry.id, entry.measure),
            );
            setAdding(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export interface ItemPanelProps {
  layout: Layout;
  at: At;
  names: BankNames | null;
  change: Change;
  useBankSearch: UseBankSearch;
  /** Adds an exercise of this name to the bank (when the person may), for one it does not have. */
  onAddToBank?: (name: string) => Promise<BankEntry | null>;
  /** On a phone: the controls a finger presses. */
  touch?: boolean;
  /** The panel opens on the bank's search, to swap the item's exercise (the row menu's Swap). */
  swapping?: boolean;
  /** Each set on its own line from the start (a frames fixture's "each set" state). */
  eachSet?: boolean;
  /** The level open from the start (by its place in the item). */
  level?: number;
}

/** What the panel shows of an item: its kind, its sets or levels, its note and the other weeks. */
export function ItemPanelContent({
  layout,
  at,
  names,
  change,
  useBankSearch,
  onAddToBank,
  touch,
  swapping,
  eachSet = false,
  level = 0,
}: ItemPanelProps) {
  const [openLevel, setOpenLevel] = useState(level);
  const [each, setEach] = useState(eachSet);
  const [adding, setAdding] = useState(false);
  const item =
    layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[at.item ?? -1];
  if (!item) return null;
  const first = item.kind === "all" ? item.exercises[0] : undefined;
  if (first && notInBank(first, names))
    return (
      <>
        <NotInBankGroups
          layout={layout}
          at={{ ...at, exercise: 0 }}
          p={first}
          change={change}
          useBankSearch={useBankSearch}
          onAddToBank={onAddToBank}
        />
        <OtherWeeks layout={layout} at={at} change={change} touch={touch} />
      </>
    );
  return (
    <>
      {/* On a phone the sheet's description says who does what (the design draws no choice there). */}
      {touch ? null : (
        <Select
          value={item.kind}
          onValueChange={(kind) =>
            change(layoutEdits.setItemKind(layout, at, kind as Item["kind"]))
          }
        >
          <SelectTrigger
            className="h-8 self-stretch"
            size="sm"
            aria-label={t("gym.programs.whoDoesWhat")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("gym.programs.everyoneDoesTheSame")}</SelectItem>
            <SelectItem value="levels">{t("gym.programs.anExerciseForEachLevel")}</SelectItem>
          </SelectContent>
        </Select>
      )}
      {swapping ? (
        <PanelGroup
          className="self-stretch"
          label={t("gym.programs.swapTheExercise")}
          content={
            <BankPicker
              useBankSearch={useBankSearch}
              label={t("gym.programs.swapTheExercise")}
              onPick={(entry) =>
                change(
                  layoutEdits.swapExercise(
                    layout,
                    { ...at, exercise: 0, ...(item.kind === "levels" ? { level: openLevel } : {}) },
                    entry.id,
                  ),
                )
              }
            />
          }
        />
      ) : null}
      {item.kind === "all" ? (
        item.exercises.map((p, e) => (
          <PanelGroup
            // biome-ignore lint/suspicious/noArrayIndexKey: an exercise may be named twice: its place is its own
            key={`${p.exercise}-${e}`}
            className="self-stretch"
            label={item.exercises.length > 1 ? exerciseName(p, names) : "Sets"}
            content={
              <SetsGroup
                layout={layout}
                at={{ ...at, exercise: e }}
                p={p}
                change={change}
                each={each}
                onEach={setEach}
              />
            }
          />
        ))
      ) : (
        <PanelGroup
          className="self-stretch"
          label="Levels"
          content={
            <>
              {item.levels.map((level, l) => (
                <LevelGroup
                  key={`level-${level.level}`}
                  layout={layout}
                  at={{ ...at, level: l }}
                  level={level}
                  names={names}
                  open={openLevel === l}
                  onOpen={() => setOpenLevel(l)}
                  change={change}
                  useBankSearch={useBankSearch}
                  each={each}
                  onEach={setEach}
                />
              ))}
              {item.levels.length < 5 ? (
                <Popover open={adding} onOpenChange={setAdding}>
                  <PopoverAnchor asChild>
                    <div className="self-stretch">
                      <InsertPoint label="Level" onPress={() => setAdding(true)} />
                    </div>
                  </PopoverAnchor>
                  <PopoverContent align="start" className="w-80 p-0">
                    <BankPicker
                      useBankSearch={useBankSearch}
                      label={t("gym.programs.anExerciseForTheNewLevel")}
                      onPick={(entry) => {
                        change(layoutEdits.addLevel(layout, at, entry.id, entry.measure));
                        setAdding(false);
                        setOpenLevel(item.levels.length);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              ) : null}
            </>
          }
        />
      )}
      <NoteGroup layout={layout} at={at} item={item} change={change} />
      <OtherWeeks layout={layout} at={at} change={change} touch={touch} />
    </>
  );
}

/** An item's title in its panel: `B2 · Dip`, or what the bank does not have. */
export function itemTitle(layout: Layout, at: At, names: BankNames | null): string {
  const item =
    layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[at.item ?? -1];
  if (!item) return "";
  const p = prescriptionAt(layout, {
    ...at,
    exercise: 0,
    ...(item.kind === "levels" ? { level: 0 } : {}),
  });
  if (item.kind === "all" && notInBank(p, names))
    return t("gym.programs.labelNotInTheBank", { label: item.label });
  return `${item.label} · ${itemRow(item, names).title}`;
}

/** The item's own menu in the panel (no design of its own): its label, its note's reader, an exercise beside it. */
function ItemMenu({
  layout,
  at,
  change,
  onSwap,
}: {
  layout: Layout;
  at: At;
  change: Change;
  onSwap: () => void;
}) {
  const item =
    layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[at.item ?? -1];
  const note = item?.notes?.[0];
  return (
    <>
      <DropdownMenuItem onSelect={onSwap}>{t("gym.programs.swapTheExercise")}</DropdownMenuItem>
      {note ? (
        <DropdownMenuItem
          onSelect={() =>
            change(layoutEdits.setNote(layout, at, 0, { ...note, members: !note.members }))
          }
        >
          {note.members
            ? t("gym.programs.makeTheNoteForCoachesOnly")
            : t("gym.programs.showTheNoteToMembers")}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onSelect={() => change(layoutEdits.removeItem(layout, at))}
      >
        {t("gym.programs.remove")}
      </DropdownMenuItem>
    </>
  );
}

/** The side panel on a chosen item (desk). */
export function ItemPanel(props: ItemPanelProps & { onClose: () => void }) {
  const [menu, setMenu] = useState(false);
  const [swapping, setSwapping] = useState(Boolean(props.swapping));
  return (
    <div className="relative flex shrink-0 self-stretch">
      <SidePanel
        className="w-86 shrink-0 self-stretch"
        data-testid="item-panel"
        title={itemTitle(props.layout, props.at, props.names)}
        hasMore
        moreLabel={t("gym.programs.moreForThisItem")}
        onMore={() => setMenu(true)}
        hasClose
        closeLabel={t("gym.programs.close")}
        onClose={props.onClose}
        content={<ItemPanelContent {...props} swapping={swapping} />}
      />
      <AnchoredMenu open={menu} onOpenChange={setMenu}>
        <ItemMenu
          layout={props.layout}
          at={props.at}
          change={props.change}
          onSwap={() => {
            setSwapping(true);
            setMenu(false);
          }}
        />
      </AnchoredMenu>
    </div>
  );
}

/**
 * A session in the panel (no design of its own; the panel's groups): its name, day, focus,
 * warm-up and its blocks' labels and rounds, the old editor's session card.
 */
export function SessionPanelContent({
  layout,
  at,
  change,
}: {
  layout: Layout;
  at: At;
  change: Change;
}) {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  if (!session) return null;
  return (
    <>
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.name")}
        content={
          <InlineEdit
            size="text"
            label={t("gym.programs.sessionName")}
            value={session.name}
            onValueChange={(name) => change(layoutEdits.setSession(layout, at, { name }))}
          />
        }
      />
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.day")}
        content={
          <Select
            value={String(session.day)}
            onValueChange={(d) => change(layoutEdits.setSession(layout, at, { day: Number(d) }))}
          >
            <SelectTrigger
              className="h-8 self-stretch"
              size="sm"
              aria-label={t("gym.programs.day")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <SelectItem key={day} value={String(day)}>
                  {dayName(day)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.focus")}
        content={
          <InlineEdit
            size="text"
            label={t("gym.programs.focus")}
            value={session.focus ?? ""}
            onValueChange={(focus) => change(layoutEdits.setSession(layout, at, { focus }))}
          />
        }
      />
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.warmUp")}
        content={
          <InlineEdit
            size="text"
            label={t("gym.programs.warmUp")}
            value={session.warmup?.text ?? ""}
            onValueChange={(text) => change(layoutEdits.setWarmup(layout, at, text))}
          />
        }
      />
      {session.blocks.map((block, b) => (
        <PanelGroup
          key={block.label}
          className="self-stretch"
          label={t("gym.programs.blockN", { block: block.label })}
          content={
            <>
              <PanelRow
                className="self-stretch"
                content={
                  <>
                    <InlineEdit
                      size="text"
                      label={t("gym.programs.blockLabel", { block: block.label })}
                      value={block.label}
                      onValueChange={(label) =>
                        change(layoutEdits.setBlock(layout, { ...at, block: b }, { label }))
                      }
                    />
                    <InlineEdit
                      size="text"
                      label={t("gym.programs.blockRounds", { block: block.label })}
                      value={block.rounds ? String(block.rounds) : "1"}
                      onValueChange={(text) => {
                        const n = Number(text);
                        change(
                          layoutEdits.setBlock(
                            layout,
                            { ...at, block: b },
                            { rounds: Number.isInteger(n) && n > 1 ? n : null },
                          ),
                        );
                      }}
                    />
                    <PanelText className="min-w-0 flex-1" text="rounds" />
                  </>
                }
              />
              <PanelRow
                className="self-stretch"
                content={
                  <>
                    <Button
                      variant="link"
                      size="inline"
                      disabled={b === 0}
                      onClick={() => change(layoutEdits.moveBlock(layout, at, b, b - 1))}
                    >
                      {t("gym.programs.moveUp")}
                    </Button>
                    <Button
                      variant="link"
                      size="inline"
                      disabled={b === session.blocks.length - 1}
                      onClick={() => change(layoutEdits.moveBlock(layout, at, b, b + 1))}
                    >
                      {t("gym.programs.moveDown")}
                    </Button>
                    <span className="min-w-0 flex-1" />
                    <Button
                      variant="link"
                      size="inline"
                      onClick={() => change(layoutEdits.removeBlock(layout, { ...at, block: b }))}
                    >
                      {t("gym.programs.removeBlock", { block: block.label })}
                    </Button>
                  </>
                }
              />
            </>
          }
        />
      ))}
    </>
  );
}

/** A week in the panel (no design of its own): its phase, copying it and taking it out; the program's title. */
export function WeekPanelContent({
  layout,
  week,
  title,
  onRename,
  change,
  onWeek,
}: {
  layout: Layout;
  week: number;
  title: string;
  onRename: (title: string) => void;
  change: Change;
  onWeek: (week: number) => void;
}) {
  return (
    <>
      <PanelGroup
        className="self-stretch"
        label="Program"
        content={
          <InlineEdit
            size="text"
            label={t("gym.programs.title")}
            value={title}
            onValueChange={onRename}
          />
        }
      />
      <PanelGroup
        className="self-stretch"
        label={t("gym.programs.phase")}
        content={
          <InlineEdit
            size="text"
            label={t("gym.programs.weekPhase", { n: week + 1 })}
            value={layout.weeks[week]?.label ?? ""}
            onValueChange={(label) => change(layoutEdits.setWeekLabel(layout, week, label))}
          />
        }
      />
      <PanelRow
        className="self-stretch"
        content={
          <>
            <Button
              className="h-8"
              variant="outline"
              size="sm"
              onClick={() => {
                change(layoutEdits.copyWeek(layout, week));
                onWeek(week + 1);
              }}
            >
              {t("gym.programs.copyThisWeek")}
            </Button>
            <Button
              className="h-8"
              variant="outline"
              size="sm"
              disabled={layout.weeks.length <= 1}
              onClick={() => {
                change(layoutEdits.removeWeek(layout, week));
                onWeek(Math.max(0, week - 1));
              }}
            >
              {t("gym.programs.removeThisWeek")}
            </Button>
          </>
        }
      />
    </>
  );
}

/** The panel's title for a session or a week. */
export function panelTitle(layout: Layout, chosen: Chosen): string {
  if (chosen.kind === "week") return t("gym.programs.weekN", { n: chosen.week + 1 });
  const s = layout.weeks[chosen.at.week]?.sessions[chosen.at.session ?? -1];
  return s ? `${dayName(s.day)} · ${s.name}` : "";
}

/** The phone's session list as it opens on a phone (body padding as the design's). */
export function PhoneBody({ children }: { children: ReactNode }) {
  return <BodyPhoneGap16 className="self-stretch" content={children} />;
}
