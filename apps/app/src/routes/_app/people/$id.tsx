// Person record page, layout B: header with actions, the page's tabs (a member's in the gym
// preset: Overview, Bookings, Training, Payments, Messages, Paperwork; ADR 1000, U26), each
// holding core's sections and every installed pack's, and in the side column only what this
// member has (COS-16): Details, ending with an Add line for the empty panels, then family, who
// looks after them and organisations when there are some. Automation runs are in History. Deleted
// people stay viewable here with a Restore banner.
import { personObject } from "@composable-os/core/client";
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
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  EllipsisIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UserXIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PersonAgreements } from "#/components/agreements/person-agreements";
import { SimilarRecordsCard } from "#/components/ai/similar-records";
import { RecordSummaryCard } from "#/components/ai/summary";
import { useAppCommands } from "#/components/app-commands";
import { PendingChangesBadge } from "#/components/approvals/pending-badge";
import { AskAiButton } from "#/components/assistant/ask-buttons";
import {
  ManualAutomationButtons,
  useRecordRuns,
} from "#/components/automations/record-automations";
import { PersonCare } from "#/components/care/person-care";
import { PersonCreditCard } from "#/components/credit/person-credit-card";
import { PersonGettingIn } from "#/components/door/person-getting-in";
import { EmptyState } from "#/components/empty-state";
import { ExtensionFieldsCards } from "#/components/fields/fields-card";
import { PersonHealth } from "#/components/health/person-health";
import { useInboxAccess } from "#/components/inbox/access";
import { PersonConversations } from "#/components/inbox/person-conversations";
import { PersonPrivateChats, usePrivateChatAccess } from "#/components/inbox/private-chats";
import { useMergeAction } from "#/components/merge/merge-action";
import { PersonOwingCard } from "#/components/owing/person-owing-card";
import { BookingRules } from "#/components/people/booking-rules";
import { CoachPersonBasics } from "#/components/people/coach-members";
import { CustomerAccountCard } from "#/components/people/customer-account-card";
import { useHoldAccess } from "#/components/people/hold-access";
import { PersonAttention } from "#/components/people/person-attention";
import { PersonDetailsCard } from "#/components/people/person-details-card";
import { PersonHoldBanner } from "#/components/people/person-hold";
import {
  type ActivityType,
  type AffiliationItem,
  useAffiliations,
  useLogActivity,
  useRecordHistory,
  useRecordTasks,
  useTaskActions,
  useTimeline,
} from "#/components/record/adapters";
import { AddPanelsLine, NoAppAccountLine } from "#/components/record/add-panels-line";
import {
  AddAffiliationDialog,
  ChangeJobDialog,
  EndAffiliationDialog,
} from "#/components/record/affiliation-dialogs";
import { AffiliationsCard } from "#/components/record/affiliations-card";
import { CarersCard } from "#/components/record/carers-card";
import { FamilyCard } from "#/components/record/family-card";
import { familyCount } from "#/components/record/family-checks";
import { HistoryList } from "#/components/record/history";
import { RecordLayout, RecordLayoutSkeleton } from "#/components/record/record-layout";
import { recordReads } from "#/components/record/record-reads";
import {
  type CoreSections,
  isRecordTabValue,
  useRecordTabs,
} from "#/components/record/record-tabs";
import { personSidePanels } from "#/components/record/side-panels";
import { ActivityComposer, Timeline, TimelineFilter } from "#/components/record/timeline";
import { PersonSubscriptionsCard } from "#/components/subscriptions/person-subscriptions-card";
import { PersonWarnings } from "#/components/warnings/person-warnings";
import { formatDate } from "#/lib/format";
import { OperationCallError } from "#/lib/operations";
import { opensWith, read, readDrawn, usePageComing } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/people/$id")({
  staticData: { pageWidth: "standard", skeleton: "record" },
  // A tab key (`payments`), or a value from before named tabs, which opens the tab holding it.
  validateSearch: (search: Record<string, unknown>): { tab?: string } =>
    isRecordTabValue(search.tab) ? { tab: search.tab } : {},
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: (page) => {
    const { packRole, isAdmin, navPermissions } = page.context;
    const { id } = page.params;
    const person = read("person.get", { id, includeDeleted: true });
    // A coach reads a person's basics only (stage 79 step 12).
    if (packRole) return opensWith(page, [read("person.basics", { id })]);
    return opensWith(page, [
      person,
      read("approval.pendingForRecord", { object: "person", ids: [id] }),
      recordReads(page.context, "person", id, page.deps.tab, {
        attention: readDrawn(() => (
          <PersonAttention personId={id} tasks={NO_TASKS} onAddTask={null} />
        )),
        "getting-in": readDrawn(() => <PersonGettingIn personId={id} name="" />),
        ...(navPermissions.includes("inbox:read")
          ? { conversations: readDrawn(() => <PersonConversations personId={id} />) }
          : {}),
        subscriptions: readDrawn(() => <PersonPayments personId={id} name="" />),
        agreements: readDrawn(() => <PersonPaperwork personId={id} name="" />),
      }),
      readDrawn(() => <PersonHoldBanner personId={id} name="" />),
      async (client) => {
        const found = await person(client);
        await readDrawn(() => <PersonDetailsCard person={found} />)(client);
      },
      readDrawn(() => <ExtensionFieldsCards object="person" id={id} />),
      navPermissions.includes("people:hold") && read("person.limit.get", { personId: id }),
      // The side column.
      read("affiliation.list", { personId: id }),
      read("person.link.list", { personId: id }),
      read("family.get", { personId: id }),
      read("carer.list", { personId: id }),
      isAdmin && read("customer.list", { personId: id, limit: 1 }, { staleTime: 30_000 }),
    ]);
  },
  component: PersonRoute,
});

/** The page reads the tasks itself; the box is drawn without them to find the rest. */
const NO_TASKS = { tasks: [], isPending: false, error: null, onToggle: null };

/** The Payments tab's core section. */
function PersonPayments({
  personId,
  name,
  readOnly = false,
}: {
  personId: string;
  name: string;
  readOnly?: boolean;
}) {
  return (
    <div className="grid content-start gap-4">
      <PersonCreditCard personId={personId} personName={name} readOnly={readOnly} />
      <PersonOwingCard personId={personId} personName={name} readOnly={readOnly} />
      <PersonSubscriptionsCard personId={personId} showNone />
    </div>
  );
}

/** The Paperwork tab's core section. */
function PersonPaperwork({
  personId,
  name,
  givenName,
  readOnly = false,
}: {
  personId: string;
  name: string;
  givenName?: string | null;
  readOnly?: boolean;
}) {
  return (
    <div className="grid gap-4">
      {readOnly ? null : <PersonHealth personId={personId} />}
      <PersonAgreements personId={personId} personName={name} readOnly={readOnly} />
      <PersonCare personId={personId} name={givenName || name} readOnly={readOnly} />
    </div>
  );
}

/** A person's page, or for a fixed-role account their basics (`person.basics`). */
function PersonRoute() {
  const coming = usePageComing();
  const { packRole } = Route.useRouteContext();
  const { id } = Route.useParams();
  if (coming) return <RecordLayoutSkeleton />;
  return packRole ? <CoachPersonBasics id={id} /> : <PersonPage />;
}

function PersonPage() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: "/people/$id" });
  const person = useOp("person.get", { id, includeDeleted: true });

  if (person.isPending) return <RecordLayoutSkeleton />;
  if (person.isError) {
    const notFound =
      person.error instanceof OperationCallError && person.error.code === "not_found";
    return (
      <EmptyState
        icon={UserXIcon}
        title={notFound ? "Person not found" : "Could not load this person"}
        description={
          notFound ? "They may have been purged from Trash." : errorMessage(person.error)
        }
        action={
          <Button asChild variant="outline">
            <Link to="/people">Back to People</Link>
          </Button>
        }
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }

  return (
    <PersonRecord
      person={person.data}
      tab={tab}
      onTabChange={(next, first) =>
        navigate({ search: next === first ? {} : { tab: next }, replace: true })
      }
    />
  );
}

type PersonData = NonNullable<ReturnType<typeof useOp<"person.get">>["data"]>;

function PersonRecord({
  person,
  tab,
  onTabChange,
}: {
  person: PersonData;
  tab: string | undefined;
  onTabChange: (tab: string, first: string | undefined) => void;
}) {
  const deleted = Boolean(person.deletedAt);
  // customer.list is admins only: other users never see the customer account card.
  const { isAdmin } = Route.useRouteContext();
  const inbox = useInboxAccess();
  const chats = usePrivateChatAccess();
  const { holds } = useHoldAccess();
  const firstName = person.givenName || person.displayName;
  // What there is to book here: nothing where no pack takes bookings, and the section is not shown.
  const canBook = useOp(
    "person.limit.get",
    { personId: person.id },
    { enabled: holds && !deleted },
  );
  const [types, setTypes] = useState<ActivityType[]>([]);
  const timeline = useTimeline("person", person.id, { types });
  const composer = useLogActivity("person", person.id);
  const tasks = useRecordTasks("person", person.id);
  const taskActions = useTaskActions("person", person.id);
  const affiliations = useAffiliations("person", person.id);
  const history = useRecordHistory("person", person.id);
  const runs = useRecordRuns("person", person.id);
  // The side column's panels, read here so it shows them together, once all have loaded (COS-16).
  const familyLinks = useOp("person.link.list", { personId: person.id });
  const familyChecks = useOp("family.get", { personId: person.id });
  const carers = useOp("carer.list", { personId: person.id });
  const account = useOp(
    "customer.list",
    { personId: person.id, limit: 1 },
    { staleTime: 30_000, enabled: isAdmin },
  );
  const [adding, setAdding] = useState({ family: false, carers: false });
  const side = personSidePanels({
    family: {
      isPending: familyLinks.isPending || familyChecks.isPending,
      error: familyLinks.error,
      count: (familyLinks.data?.items.length ?? 0) + familyCount(familyChecks.data),
    },
    carers: {
      isPending: carers.isPending,
      error: carers.error,
      count: carers.data?.items.length ?? 0,
    },
    organisations: {
      isPending: affiliations.isPending,
      error: affiliations.error,
      count: affiliations.data.length,
    },
    account: isAdmin
      ? {
          isPending: account.isPending,
          error: account.error,
          count: account.data?.items.length ?? 0,
        }
      : null,
    readOnly: deleted,
    adding,
  });
  const restore = useOpMutation("person.restore", { invalidates: ["affiliation."] });
  const { create } = useAppCommands();
  const [dialog, setDialog] = useState<"add" | "changeJob" | null>(null);
  const [ending, setEnding] = useState<AffiliationItem | null>(null);
  const addTask = deleted
    ? null
    : () =>
        create("task", { link: { object: "person", id: person.id, title: person.displayName } });
  const primary = affiliations.data.find((a) => a.primary) ?? null;
  const currentOrg =
    primary?.current && primary.organisationName
      ? {
          object: "organisation" as const,
          id: primary.organisationId,
          title: primary.organisationName,
        }
      : null;
  const toggle = deleted ? null : taskActions.setDone;
  const timelinePanel = () => (
    <>
      {!deleted && (
        <ActivityComposer
          onSubmit={composer.log}
          isPending={composer.isPending}
          on={{ object: "person", id: person.id }}
          alsoOn={currentOrg}
        />
      )}
      <TimelineFilter value={types} onChange={setTypes} />
      <Timeline
        items={timeline.data}
        isPending={timeline.isPending}
        error={timeline.error}
        hasMore={timeline.hasMore}
        onLoadMore={timeline.loadMore}
        isLoadingMore={timeline.isLoadingMore}
        loadMoreFailed={timeline.loadMoreFailed}
        emptyTitle={types.length ? "No matching activity" : "No activity yet"}
      />
    </>
  );

  const subtitle =
    person.primaryAffiliation &&
    [person.primaryAffiliation.title, person.primaryAffiliation.organisationName]
      .filter(Boolean)
      .join(" at ");

  async function onRestore() {
    try {
      await restore.mutateAsync({ id: person.id });
      toast.success(`Restored ${person.displayName}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const openTasks = tasks.data.filter((t) => t.status === "open").length;
  // Core's own sections, by the id the host places in a tab (CORE_RECORD_SECTIONS).
  const core: CoreSections = {
    summary: { content: <RecordSummaryCard object="person" id={person.id} />, titled: true },
    attention: {
      titled: true,
      count: openTasks,
      content: (
        <PersonAttention
          personId={person.id}
          tasks={{
            tasks: tasks.data,
            isPending: tasks.isPending,
            error: tasks.error,
            onToggle: toggle,
          }}
          onAddTask={addTask}
        />
      ),
    },
    "booking-rules":
      holds && !deleted && canBook.data?.choices.length
        ? { content: <BookingRules personId={person.id} name={firstName} /> }
        : null,
    warnings:
      holds && !deleted
        ? { titled: true, content: <PersonWarnings personId={person.id} name={firstName} /> }
        : null,
    // Not on a page in the Trash: the host answers for nobody there.
    "getting-in": deleted
      ? null
      : { content: <PersonGettingIn personId={person.id} name={firstName} /> },
    timeline: { content: timelinePanel() },
    // The inbox's section, for an account that reads the inbox.
    conversations:
      inbox.reads || chats.own
        ? {
            content: (
              <div className="grid gap-6">
                {inbox.reads ? <PersonConversations personId={person.id} /> : null}
                <PersonPrivateChats personId={person.id} name={person.displayName} />
              </div>
            ),
          }
        : null,
    subscriptions: {
      titled: true,
      content: <PersonPayments personId={person.id} name={person.displayName} readOnly={deleted} />,
    },
    agreements: {
      content: (
        <PersonPaperwork
          personId={person.id}
          name={person.displayName}
          givenName={person.givenName}
          readOnly={deleted}
        />
      ),
    },
    history: {
      content: (
        <HistoryList
          object={personObject}
          entries={history.data}
          isPending={history.isPending}
          error={history.error}
          hasMore={history.hasMore}
          onLoadMore={history.loadMore}
          isLoadingMore={history.isLoadingMore}
          loadMoreFailed={history.loadMoreFailed}
          runs={runs}
        />
      ),
    },
  };
  const page = useRecordTabs("person", person.id, core);

  return (
    <>
      <RecordLayout
        back={{ to: "/people", label: "People" }}
        record={{ object: "person", id: person.id }}
        badge={<PendingChangesBadge object="person" id={person.id} />}
        title={person.displayName}
        subtitle={subtitle || person.emails.find((e) => e.primary)?.email}
        actions={
          <>
            {!deleted && <ManualAutomationButtons object="person" id={person.id} />}
            <AskAiButton record={{ object: "person", id: person.id, label: person.displayName }} />
            {addTask && (
              <Button variant="outline" size="sm" onClick={addTask} aria-keyshortcuts="c">
                <PlusIcon />
                Task
              </Button>
            )}
            {!deleted && <DeleteAction id={person.id} name={person.displayName} />}
          </>
        }
        banner={
          deleted ? (
            <div
              className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
              role="status"
              data-testid="trash-banner"
            >
              <Trash2Icon className="size-4 text-destructive" aria-hidden />
              <span className="flex-1">
                In Trash since {formatDate(person.deletedAt)}. Restore within 30 days to keep them.
              </span>
              <Button size="sm" variant="outline" onClick={onRestore} disabled={restore.isPending}>
                <RotateCcwIcon />
                Restore
              </Button>
            </div>
          ) : (
            <PersonHoldBanner personId={person.id} name={firstName} />
          )
        }
        tab={page.resolve(tab)}
        onTabChange={(next) => onTabChange(next, page.tabs[0]?.value)}
        tabs={page.tabs}
        tabsPending={page.isPending}
        side={
          <>
            <PersonDetailsCard
              person={person}
              readOnly={deleted}
              footer={
                <>
                  <AddPanelsLine
                    add={side.add}
                    onAdd={(panel) =>
                      panel === "organisation"
                        ? setDialog("add")
                        : setAdding((a) => ({ ...a, [panel]: true }))
                    }
                  />
                  {side.noAppAccount && <NoAppAccountLine />}
                </>
              }
            />
            {side.show.account && <CustomerAccountCard personId={person.id} />}
            {side.show.family && (
              <FamilyCard
                personId={person.id}
                personName={person.displayName}
                readOnly={deleted}
                adding={adding.family && !deleted}
                onAddingChange={(family) => setAdding((a) => ({ ...a, family }))}
              />
            )}
            {side.show.carers && (
              <CarersCard
                personId={person.id}
                personName={person.displayName}
                readOnly={deleted}
                adding={adding.carers && !deleted}
                onAddingChange={(carers) => setAdding((a) => ({ ...a, carers }))}
              />
            )}
            {page.panels}
            <ExtensionFieldsCards object="person" id={person.id} readOnly={deleted} />
            {side.show.organisations && (
              <AffiliationsCard
                object="person"
                affiliations={affiliations.data}
                isPending={affiliations.isPending}
                error={affiliations.error}
                onAdd={deleted ? null : () => setDialog("add")}
                onChangeJob={deleted ? null : () => setDialog("changeJob")}
                onEnd={deleted ? null : setEnding}
              />
            )}
            <SimilarRecordsCard object="person" id={person.id} />
          </>
        }
      />
      <AddAffiliationDialog
        personId={person.id}
        personName={person.displayName}
        open={dialog === "add"}
        onOpenChange={(open) => setDialog(open ? "add" : null)}
      />
      <ChangeJobDialog
        personId={person.id}
        personName={person.displayName}
        current={primary}
        open={dialog === "changeJob"}
        onOpenChange={(open) => setDialog(open ? "changeJob" : null)}
      />
      <EndAffiliationDialog
        affiliation={ending}
        onOpenChange={(open) => !open && setEnding(null)}
      />
    </>
  );
}

function DeleteAction({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const remove = useOpMutation("person.delete");
  const restore = useOpMutation("person.restore", { invalidates: ["affiliation."] });
  const merge = useMergeAction("person", id);

  async function run() {
    try {
      await remove.mutateAsync({ id });
      setOpen(false);
      toast.success(`Moved ${name} to Trash`, {
        action: { label: "Undo", onClick: () => restore.mutate({ id }) },
      });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="More actions"
            className="ml-auto sm:ml-0"
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {merge.item}
          <DropdownMenuItem asChild>
            <Link to="/people/$id/accident" params={{ id }}>
              <TriangleAlertIcon />
              Write down an accident
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setOpen(true)}>
            <Trash2Icon />
            Delete person
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {merge.dialog}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They move to Trash and can be restored for 30 days. Their activities and tasks are
              kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void run();
              }}
              disabled={remove.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
