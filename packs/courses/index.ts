// Courses (stage 42): video courses a studio sells, one at a time or in fixed bundles, which a
// buyer watches lesson by lesson on the web and in the app. It requires no other pack; beside
// Programs a lesson can also be a training session (the `sessionLesson` part). A product that does
// not list it has none of this.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a course and a bundle are `publishable` with a public half (ADRs 0446, 0442): staff and the
//     assistant edit the working copy; a person publishes; the public reads the published version;
//   - both are `sellable` (ADR 0435): the host prices an order from the record, and a paid line
//     grants one enrolment in the paid batch; a full refund voids it in the refund's batch;
//   - who holds access to a course is `access` (ADR 0477): an enrolment of theirs that is active
//     and inside its `until`, pointing at the course or at a bundle whose published version lists
//     it. The outline's lesson material is for holders (the `holders` flag in outline.ts), so the
//     host removes it for everyone else, and `media.play` plays a lesson's video only to a holder;
//   - an enrolment and a lesson's progress are their student's (`customer`); progress is written
//     only while the student holds access to its course (`requireAccess`, ADR 0478);
//   - a course plan is `sellable` with `recurring` (stage 32a, ADR 0485): a subscription to it,
//     which the payment provider charges every month, gives every live course through the host's
//     `subscription` access source (ADR 0488), to its holder, while the host's record says it
//     runs. One free trial per person per plan object is the host's rule (ADR 0489).
// The tools in tools.ts compose the host's operations and hold no rule of their own.
import { type AgreementsSpec, defineExtension } from "@composable-os/sdk";
import { coursesAutomations } from "./automations.ts";
import { coursesDashboards } from "./dashboards.ts";
import { OUTLINE_MAX_BYTES, OUTLINE_SCHEMA, SESSION_LESSON } from "./outline.ts";
import {
  buy,
  catalogue,
  course,
  draft,
  endEnrolment,
  enrol,
  lesson,
  myCourses,
  plans,
  progress,
  reviews,
  reviewWrite,
  startSession,
  stats,
} from "./tools.ts";

const ACTIVE = { states: ["active"], until: "until" };
// Where agreement may be needed to buy a course, a bundle or a plan (stage 44, ADR 0641): nothing
// is attached by default, so each sells as before until the business attaches a document (its
// terms) to "course". The course page and subscribe blocks show what is due and let the buyer
// agree on the way (issue #292).
const BUYING: AgreementsSpec = {
  point: "course",
  label: "Buying a course",
  suggests: ["terms"],
  inlineStep: true,
};

export default defineExtension({
  id: "courses",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Courses",
  description:
    "Video courses sold one at a time or in bundles, watched lesson by lesson, with progress.",
  permissions: {
    // person.get: a student's name in the stats.
    read: ["person"],
    write: [],
    // record.* and my.* are not listed: listed, they would reach every object. Courses' own
    // objects need no grant.
    operations: [
      "public.list",
      "public.get",
      "access.check",
      "order.start",
      "media.list",
      "order.settings.get",
      "query.sql",
      // The organisation's time zone: the weeks staff read lessons done by (`stats`), and the
      // day a student's sessions start from.
      "settings.get",
      // A review is shown under its writer's first name (reviewWrite), and read by everyone as
      // a person published it.
      "me.get",
      "content.list",
    ],
    modules: ["ops", "ai"],
  },
  objects: {
    theme: {
      label: "Theme",
      plural: "Themes",
      icon: "shapes",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New theme", fields: ["name"] },
      description: "What courses are grouped by in the catalogue: handstands, mobility.",
      navigation: "settings",
      place: { key: "courses" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        slug: { type: "slug", label: "Slug" },
        order: { type: "number", label: "Order", min: 0, max: 1000, step: 1 },
        summary: { type: "text", label: "Short description" },
        picture: { type: "image", label: "Picture" },
      },
      // Every live theme is the catalogue's.
      public: { read: ["name", "slug", "order", "summary", "picture"] },
    },
    course: {
      label: "Course",
      plural: "Courses",
      icon: "graduation-cap",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New course", fields: ["title", "price"] },
      description: "A course of lessons a studio sells: its outline, price, trailer and cover.",
      place: { key: "courses", order: 15 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        slug: { type: "slug", label: "Slug" },
        theme: { type: "relation", label: "Theme", to: "courses.theme" },
        level: {
          type: "number",
          label: "Level",
          min: 1,
          max: 3,
          step: 1,
          description: "1 to 3: beginner, intermediate, advanced.",
        },
        summary: { type: "text", label: "Summary" },
        description: { type: "richText", label: "Description" },
        cover: { type: "image", label: "Cover" },
        trailer: { type: "video", label: "Trailer" },
        // Its sales page (stage 101, ADR 1360): every one optional, and the page reads without it.
        whoFor: { type: "longText", label: "Who it's for" },
        byTheEnd: {
          type: "longText",
          label: "By the end",
          description: "What they will be able to do by the end, one to a line.",
        },
        equipment: { type: "text", label: "Equipment" },
        minutes: {
          type: "number",
          label: "Minutes a session",
          min: 1,
          max: 600,
          step: 1,
        },
        coachName: { type: "text", label: "{Term:staffmember}" },
        coachAbout: { type: "text", label: "About the {term:staffmember}" },
        showReviews: {
          type: "boolean",
          label: "Show {term:customers}' reviews",
          description: "On: the reviews {term:customers} have written show on its page.",
        },
        price: { type: "currency", label: "Price", required: true },
        onSaleFrom: { type: "datetime", label: "On sale from" },
        // After it the course is no longer bought on its own (stage 101): a membership that
        // includes online programs still gives it.
        onSaleUntil: { type: "datetime", label: "On sale until" },
        outline: {
          type: "document",
          label: "Outline",
          schema: OUTLINE_SCHEMA,
          maxBytes: OUTLINE_MAX_BYTES,
        },
      },
      publishable: {
        content: [
          "title",
          "theme",
          "level",
          "summary",
          "description",
          "cover",
          "trailer",
          "outline",
        ],
        slug: "slug",
      },
      public: {
        read: [
          "title",
          "slug",
          "theme",
          "level",
          "summary",
          "description",
          "cover",
          "trailer",
          "price",
          "onSaleFrom",
          "onSaleUntil",
          "outline",
          "whoFor",
          "byTheEnd",
          "equipment",
          "minutes",
          "coachName",
          "coachAbout",
          "showReviews",
        ],
      },
      agreements: BUYING,
      sellable: {
        price: "price",
        // Used online: sold on the website, never in the app (stage 171, ADR 2310).
        usedIn: "online",
        saleWindow: { from: "onSaleFrom", until: "onSaleUntil" },
        // On-demand online courses, no place (ADR 0479): taxed only once an admin turns tax on.
        tax: { code: "txcd_20060158" },
        // In the finance reports (ADR 0792): earned when it is bought.
        finance: { category: { key: "courses", label: "Courses" }, earned: "at_sale" },
        grants: {
          object: "enrolment",
          set: {
            holder: "order.person",
            course: "item",
            order: "order",
            code: "code",
            title: "line.title",
          },
          void: "void",
        },
      },
      access: {
        sources: [
          { via: "courses.enrolment", field: "course", ...ACTIVE },
          { via: "courses.enrolment", field: "bundle", through: "courses", ...ACTIVE },
          // A running course subscription (stage 32a, ADR 0488): every live course, including
          // ones published later, while the host's subscription record says it gives access.
          { kind: "subscription", options: { plans: "courses.plan", covers: "all" } },
          // A membership whose plan includes online programs (stage 93 step 19, ADR 1280): the
          // business ticks the plans; with no Memberships installed it gives nothing.
          {
            kind: "subscription",
            options: { plans: "memberships.plan", where: "includesOnline", covers: "all" },
          },
        ],
      },
      indexes: [["theme"]],
    },
    bundle: {
      label: "Bundle",
      plural: "Bundles",
      icon: "package",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New bundle", fields: ["title", "price"] },
      description: "A fixed set of courses sold together at one price.",
      place: { key: "courses", order: 16 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        slug: { type: "slug", label: "Slug" },
        summary: { type: "text", label: "Summary" },
        description: { type: "richText", label: "Description" },
        cover: { type: "image", label: "Cover" },
        courses: {
          type: "document",
          label: "Courses",
          schema: {
            root: {
              type: "object",
              fields: {
                items: {
                  type: "array",
                  min: 2,
                  max: 10,
                  of: { type: "ref", to: "courses.course" },
                },
              },
            },
          },
        },
        price: { type: "currency", label: "Price", required: true },
      },
      publishable: {
        content: ["title", "summary", "description", "cover", "courses"],
        slug: "slug",
      },
      public: { read: ["title", "slug", "summary", "description", "cover", "courses", "price"] },
      agreements: BUYING,
      sellable: {
        price: "price",
        // Used online: sold on the website, never in the app (stage 171, ADR 2310).
        usedIn: "online",
        tax: { code: "txcd_20060158" },
        // In the finance reports (ADR 0792): earned when it is bought.
        finance: { category: { key: "courses", label: "Courses" }, earned: "at_sale" },
        grants: {
          object: "enrolment",
          set: {
            holder: "order.person",
            bundle: "item",
            order: "order",
            code: "code",
            title: "line.title",
          },
          void: "void",
        },
      },
    },
    plan: {
      label: "Course plan",
      plural: "Course plans",
      icon: "repeat",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New subscription plan", fields: ["title", "price"] },
      description:
        "A subscription to every published course, paid every month, with a free trial when it " +
        "has trial days. One trial per person per plan; the payment provider charges each month.",
      place: { key: "courses", order: 18 },
      fields: {
        title: { type: "text", label: "Title", required: true },
        description: { type: "text", label: "Description" },
        price: { type: "currency", label: "Price per month", required: true },
        trialDays: {
          type: "number",
          label: "Free trial (days)",
          min: 0,
          max: 90,
          step: 1,
          description: "Empty or 0: charged from the start. A person gets one trial on any plan.",
        },
      },
      // Every live plan is offered on the site.
      public: { read: ["title", "description", "price", "trialDays"] },
      agreements: BUYING,
      sellable: {
        price: "price",
        // Used online: sold on the website, never in the app (stage 171, ADR 2310).
        usedIn: "online",
        // As its courses (ADR 0479): taxed only once a human admin turns tax on.
        tax: { code: "txcd_20060158" },
        // In the finance reports (ADR 0792): courses, but a paid month is earned over the month.
        finance: { category: { key: "courses", label: "Courses" }, earned: "over_period" },
        // A plan (ADR 0485): subscribed to with subscription.start, never put on an order.
        recurring: { interval: "month", trialDays: "trialDays" },
      },
    },
    enrolment: {
      label: "Enrolment",
      plural: "Enrolments",
      icon: "badge-check",
      // Named after its course or bundle (U14): the grant copies the line's title, and one made
      // by staff or an import is named by `titleDefault`. The code is the host's own.
      titleField: "title",
      titleDefault: { from: ["course", "bundle"] },
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "Give a course",
        help: "Gives someone a course or a bundle without paying, recorded as given by staff.",
        fields: ["holder", "course", "bundle", "until", "reason"],
        set: { source: "staff" },
      },
      description:
        "A student's access to a course or a bundle: bought (granted by a paid order), given by " +
        "staff, or imported. Voided when its order is refunded in full.",
      place: { key: "courses", order: 17 },
      fields: {
        title: {
          type: "text",
          label: "Name",
          description:
            "Its course's or bundle's name, filled by the host when it is made (and for enrolments " +
            "made before it had one), unless someone writes another.",
        },
        code: { type: "text", label: "Code", readOnly: true, internal: true },
        holder: { type: "relation", label: "Student", to: "person" },
        course: { type: "relation", label: "Course", to: "courses.course" },
        bundle: { type: "relation", label: "Bundle", to: "courses.bundle" },
        // Which order granted it, set by the host's grant (ADR 0590, the fourth review).
        order: {
          type: "text",
          label: "Order",
          format: "order",
          readOnly: true,
          description: "The order that granted this enrolment, set by the host.",
        },
        source: {
          type: "select",
          label: "Where it came from",
          default: "purchase",
          options: [
            { value: "purchase", label: "Bought" },
            { value: "staff", label: "Given by staff" },
            { value: "import", label: "Imported" },
          ],
        },
        reason: { type: "text", label: "Why it was given or ended" },
        from: { type: "datetime", label: "From" },
        until: {
          type: "datetime",
          label: "Until",
          description: "Empty: for as long as the course is offered.",
        },
        completed: {
          type: "boolean",
          label: "Completed (imported)",
          description: "Marked done on the old platform: the course shows as complete.",
        },
        status: {
          type: "select",
          label: "Status",
          track: "timeline",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
            { value: "void", label: "Void" },
          ],
        },
      },
      states: {
        field: "status",
        initial: "active",
        moves: [
          { from: "active", to: "ended", by: ["staff"] },
          { from: "ended", to: "active", by: ["staff"] },
          // A full refund of its order (the host, ADR 0435); never a customer.
          { from: ["active", "ended"], to: "void", by: ["host"], final: true },
        ],
      },
      // An enrolment staff give (`enrol`, or a record made by hand) starts access as buying one
      // does: the same point, asked by the engine when a caller makes one active or makes an ended
      // one active again (stage 44, issue #281). One a paid order grants is the host's, asked when
      // the order started; one the courses import writes is a student moving over, not asked.
      agreements: {
        point: "course",
        label: "Buying a course",
        suggests: ["terms"],
        enter: ["active"],
        person: "holder",
        importMovesOver: true,
        // The same point as buying one, so the course page's step answers it too (issue #292).
        inlineStep: true,
      },
      customer: {
        field: "holder",
        read: ["course", "bundle", "source", "from", "until", "completed", "status"],
        write: [],
      },
      timelineLinks: ["holder"],
      indexes: [["holder"], ["course"], ["bundle"], ["order"]],
    },
    // A member's review of a course they hold (stage 101, ADR 1360). Only a member writes one
    // (`reviewWrite`: they hold the course and have done a third of it), one each; the gym hides
    // one, and a hidden one is nobody's but staff's and its writer's.
    // A member's review (stage 101, ADR 1360): its author's record, which the public reads only
    // as a person at the business published it (publishable with an author, ADR 0810). Nobody on
    // the staff side changes its words; publishing shows it and unpublishing hides it.
    review: {
      label: "Review",
      plural: "Reviews",
      icon: "star",
      titleField: "by",
      description:
        "What a {term:customer} who has a course says of it: stars and a few words, under their first " +
        "name. Shown on the course's page once someone at the business publishes it.",
      // In no menu: a program's reviews are shown and hidden on its Sales page (Programs).
      fields: {
        by: {
          type: "text",
          label: "By",
          description: "The first name it is shown under.",
        },
        course: { type: "relation", label: "Course", to: "courses.course" },
        holder: { type: "relation", label: "{Term:customer}", to: "person" },
        stars: { type: "number", label: "Stars", min: 1, max: 5, step: 1 },
        words: { type: "longText", label: "Review" },
      },
      unique: [{ fields: ["holder", "course"] }],
      customer: {
        field: "holder",
        read: ["by", "course", "stars", "words"],
        // The writer's own fields (ADR 0810): naming them here is what keeps staff from changing
        // a member's words. A member writes them only through reviewWrite, which holds the rules.
        write: ["by", "course", "stars", "words"],
      },
      publishable: { content: ["by", "course", "stars", "words"] },
      public: { read: ["by", "course", "stars", "words", "publishedAt"] },
      timelineLinks: ["holder"],
      indexes: [["course"], ["holder"]],
    },
    progress: {
      label: "Progress",
      plural: "Progress",
      icon: "list-checks",
      titleField: "lessonKey",
      description:
        "One student's progress on one lesson: started or done, and where a video was left.",
      navigation: "settings",
      place: { key: "courses" },
      fields: {
        holder: { type: "relation", label: "Student", to: "person", required: true },
        course: { type: "relation", label: "Course", to: "courses.course", required: true },
        lessonKey: { type: "text", label: "Lesson", required: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "started", label: "Started" },
            { value: "done", label: "Done" },
          ],
        },
        startedAt: { type: "datetime", label: "Started" },
        doneAt: { type: "datetime", label: "Done" },
        position: {
          type: "number",
          label: "Position (seconds)",
          min: 0,
          max: 86_400,
          description: "Where the video was left, so the player resumes there.",
        },
        source: {
          type: "select",
          label: "Where it came from",
          default: "self",
          options: [
            { value: "self", label: "The student" },
            { value: "import", label: "Imported" },
          ],
        },
      },
      customer: {
        field: "holder",
        read: ["course", "lessonKey", "state", "startedAt", "doneAt", "position", "source"],
        write: ["course", "lessonKey", "state", "startedAt", "doneAt", "position"],
        // Written only while the student holds access to the course (ADR 0478).
        requireAccess: ["course"],
      },
      // One row per student per lesson, however many of their calls write at once (the player's
      // position and its "done" together): the host refuses a second, and `progress` then
      // changes the first.
      unique: [{ fields: ["holder", "course", "lessonKey"] }],
      indexes: [
        ["holder", "course"],
        ["course", "lessonKey"],
      ],
    },
  },
  views: {
    published: {
      label: "Published courses",
      object: "courses.course",
      filter: { field: "publishState", op: "eq", value: "published" },
      sort: { field: "title", direction: "asc" },
      columns: ["title", "theme", "level", "price", "publishedAt"],
    },
    drafts: {
      label: "Drafts",
      object: "courses.course",
      filter: { field: "publishState", op: "eq", value: "draft" },
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "theme", "level", "updatedAt"],
    },
    enrolmentsThisMonth: {
      label: "Enrolments this month",
      object: "courses.enrolment",
      filter: { field: "createdAt", op: "gte", value: { $relative: "startOfMonth" } },
      sort: { field: "createdAt", direction: "desc" },
      columns: ["holder", "course", "bundle", "source", "status", "createdAt"],
    },
    importedEnrolments: {
      label: "Imported enrolments",
      object: "courses.enrolment",
      filter: { field: "source", op: "eq", value: "import" },
      sort: { field: "createdAt", direction: "desc" },
      columns: ["holder", "course", "bundle", "completed", "until", "createdAt"],
    },
  },
  dashboards: coursesDashboards,
  recordTabs: {
    personCourses: {
      label: "Courses",
      on: "person",
      tab: "training",
      view: {
        type: "table",
        object: "courses.enrolment",
        relation: "holder",
        columns: ["course", "bundle", "source", "status", "until", "createdAt"],
        sort: { field: "createdAt", direction: "desc" },
      },
      order: 35,
    },
    personProgress: {
      label: "Lessons",
      on: "person",
      tab: "training",
      view: {
        type: "table",
        object: "courses.progress",
        relation: "holder",
        columns: ["course", "lessonKey", "state", "doneAt", "position"],
        sort: { field: "updatedAt", direction: "desc" },
      },
      order: 36,
    },
  },
  grantable: ["courses:enrol"],
  grantableLabels: {
    "courses:enrol": "Courses: give someone a course without paying, and end it.",
  },
  tools: {
    catalogue,
    course,
    lesson,
    progress,
    myCourses,
    plans,
    buy,
    enrol,
    endEnrolment,
    stats,
    draft,
    reviews,
    reviewWrite,
  },
  parts: {
    // A lesson that is a training session (stage 78 step 6): the lesson's kind in the outline, the
    // student's own session for it, and the assignment made on their first open. On whenever
    // Programs is, so a business without Programs has Courses and none of this.
    sessionLesson: {
      label: "Training sessions as lessons",
      description:
        "A lesson can be a session of a Programs program, assigned to the student when they " +
        "first open the course.",
      needs: ["programs"],
      permissions: {
        // A session lesson's program, its assignment and dated sessions, made by
        // x.programs.assign for the student.
        read: ["programs.program", "programs.assignment", "programs.session"],
        write: ["programs.assignment", "programs.session"],
        operations: ["x.programs.assign"],
      },
      tools: { startSession },
      automations: coursesAutomations,
      documentVariants: { "course.outline": { "sections.lessons": { session: SESSION_LESSON } } },
    },
  },
  // A staff screen in the product's admin (stage 47, ADR 0660): the course builder, a tab on the
  // course (it builds one course). It saves the course through the host's record writes, so it is
  // gated by writing a course: any member, never a viewer or a pack role.
  screens: {
    builder: {
      label: "Builder",
      block: "courses-builder",
      export: "CourseBuilder",
      width: "wide",
      skeleton: "record",
      writes: ["courses.course"],
      record: { object: "courses.course", as: "courseId", tab: "content" },
    },
  },
  // Its section of My account (stage 48, ADR 0710): the courses a student holds, shown once they
  // hold one. A child's courses stay the child's.
  portal: {
    courses: {
      label: "My courses",
      // What they hold, then their course subscription (stage 48 step 7).
      web: { block: "courses-my-courses", export: "MyCoursesSection" },
      native: { block: "courses-native-my-courses", export: "MyCoursesSectionScreen" },
      order: 30,
      has: ["courses.enrolment"],
    },
  },
});
