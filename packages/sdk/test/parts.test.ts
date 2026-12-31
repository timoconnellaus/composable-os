// Declared parts (stage 78 step 5, ADR 1130): the manifest's `parts` in the schema and the contract
// check, what a part adds once merged, which parts are on, and the testing harness with parts.
import { describe, expect, it } from "vitest";
import {
  defineAutomation,
  defineExtension,
  defineTool,
  type ExtensionManifest,
  mergeParts,
  partIsOn,
  partsOn,
  partsSummary,
  resolveParts,
  toManifest,
  validateManifest,
  waitingPacks,
  withAllParts,
  z,
} from "../src/index.ts";
import { createTestHost } from "../src/testing.ts";

const base = {
  id: "acme",
  version: "1.0.0",
  contractVersion: 1,
  permissions: { read: [], write: [], operations: [], modules: ["ops"] },
  objects: {
    course: {
      label: "Course",
      plural: "Courses",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
  roles: {
    teacher: {
      label: "Teacher",
      description: "Teaches the courses.",
      permissions: ["acme:teach"],
      read: ["acme.course"],
    },
  },
  tools: {
    teach: {
      description: "Marks a course as taught today.",
      risk: "write",
      permission: "acme:teach",
      inputSchema: { type: "object" },
      outputSchema: { type: "object" },
    },
  },
};

const tool = {
  description: "Says hello to the course's students.",
  risk: "read",
  inputSchema: { type: "object" },
  outputSchema: { type: "object" },
};

/** The issues of `parts` on the base manifest, as `path: message`. */
function issues(
  parts: Record<string, unknown>,
  options: Parameters<typeof validateManifest>[1] = {},
  extra: Record<string, unknown> = {},
): string[] {
  return validateManifest({ ...base, ...extra, parts }, options).issues.map(
    (i) => `${i.path}: ${i.message}`,
  );
}

describe("the parts' shape", () => {
  it("accepts a part that needs another pack and one the product switches", () => {
    expect(
      issues({
        lessons: {
          label: "Training sessions as lessons",
          description: "A lesson that is a training session.",
          needs: ["programs"],
        },
        waitlist: { label: "Waiting lists", description: "Waiting lists.", switchable: true },
      }),
    ).toEqual([]);
  });

  it("refuses a bad name, its own pack, a pack it requires, one twice, and neither needs nor switchable", () => {
    expect(
      issues(
        {
          Bad: { label: "Bad", description: "Bad.", switchable: true },
          own: { label: "Own", description: "Own.", needs: ["acme", "programs", "programs"] },
          required: { label: "Req", description: "Req.", needs: ["content"] },
          nothing: { label: "Nothing", description: "Nothing." },
        },
        {},
        { requires: ["content"] },
      ),
    ).toEqual([
      'parts.Bad: Part name "Bad" must be camelCase letters and digits, starting lowercase',
      "parts.own.needs.0: A part of a pack is always with it: name other packs",
      'parts.own.needs.2: "programs" is listed twice',
      "parts.required.needs.0: The pack requires content, so it is always installed: put this in the pack itself",
      "parts.nothing: A part is on beside the packs it `needs`, or when the product switches it on (`switchable: true`): give it one of them",
    ]);
  });

  it("holds no whole objects", () => {
    expect(
      issues({
        stock: {
          label: "Stock",
          description: "Stock.",
          switchable: true,
          objects: { place: {} },
        },
      }),
    ).toEqual([
      "parts.stock.objects: A part holds no whole objects: an object a business may not want is a reason for a separate pack (ADR 1130)",
    ]);
  });

  it("declares a name once in the pack", () => {
    expect(
      issues(
        {
          a: {
            label: "A",
            description: "A.",
            switchable: true,
            tools: { hello: tool },
            fields: { course: { name: { type: "text", label: "Name" } } },
            roles: { teacher: { permissions: ["acme:teach"] } },
            permissions: { read: ["person"] },
          },
          b: { label: "B", description: "B.", switchable: true, tools: { hello: tool } },
        },
        {},
        { permissions: { ...base.permissions, read: ["person"] } },
      ),
    ).toEqual([
      'parts.a.fields.course.name: The pack already declares the field "acme.course.name": a name is declared once in a pack',
      'parts.a.roles.teacher.permissions.0: The role already holds "acme:teach": remove it here',
      `parts.a.permissions.read.0: The pack's permissions already list "person": remove it here`,
      'parts.b.tools.hello: Part "a" already declares the tool "hello": a name is declared once in a pack',
    ]);
  });
});

describe("a part's contents, checked merged in", () => {
  const lessons = {
    label: "Training sessions as lessons",
    description: "A lesson that is a training session.",
    needs: ["programs"],
    fields: { course: { program: { type: "relation", label: "Program", to: "programs.program" } } },
    permissions: { read: ["programs.program"], operations: ["x.programs.assign"] },
    views: { sessions: { label: "Sessions", object: "programs.program" } },
  };

  it("names objects of the packs it needs; checked once they are here", () => {
    // Programs is not here: the part's shape only.
    expect(issues({ lessons })).toEqual([]);
    // Programs is here: the contents in full.
    expect(issues({ lessons }, { knownObjects: ["programs.program"] })).toEqual([]);
    expect(
      issues(
        {
          lessons: {
            ...lessons,
            views: { sessions: { label: "Sessions", object: "programs.progam" } },
          },
        },
        { knownObjects: ["programs.program"] },
      ),
    ).toEqual(['parts.lessons.views.sessions.object: Unknown object "programs.progam"']);
  });

  it("outside a part, an object of a pack not required is refused as before", () => {
    expect(
      validateManifest({
        ...base,
        permissions: { ...base.permissions, read: ["programs.program"] },
      }).issues.map((i) => `${i.path}: ${i.message}`),
    ).toEqual(['permissions.read.0: Unknown object "programs.program"']);
  });

  it("reports what a part adds at the part, and the pack's own use of it at the pack", () => {
    const found = issues(
      {
        extra: {
          label: "Extra",
          description: "Extra fields.",
          switchable: true,
          fields: { course: { level: { type: "select", label: "Level" } } },
        },
      },
      {},
      {
        views: {
          byLevel: { label: "By level", object: "acme.course", type: "board", groupBy: "level" },
        },
      },
    );
    // The part's select has no options; the pack's own view leans on the part's field.
    expect(found).toContain("parts.extra.fields.course.level.options: select fields need options");
    expect(found.some((f) => f.startsWith("views.byLevel"))).toBe(true);
  });

  it("adds a variant to a document's union, and refuses a path that is not one", () => {
    const outline = {
      type: "document",
      label: "Outline",
      schema: {
        root: {
          type: "object",
          fields: {
            lessons: {
              type: "array",
              max: 50,
              of: {
                type: "union",
                tag: "kind",
                variants: { video: { type: "object", fields: { url: { type: "text" } } } },
              },
            },
          },
        },
      },
    };
    const manifest = {
      ...base,
      objects: {
        course: {
          ...base.objects.course,
          fields: { name: base.objects.course.fields.name, outline },
        },
      },
      parts: {
        sessions: {
          label: "Sessions",
          description: "Session lessons.",
          switchable: true,
          documentVariants: {
            "course.outline": {
              lessons: { session: { type: "object", fields: { week: { type: "number" } } } },
            },
          },
        },
        wrong: {
          label: "Wrong",
          description: "Wrong.",
          switchable: true,
          documentVariants: {
            "course.outline": { sections: { x: { type: "object", fields: {} } } },
          },
        },
      },
    };
    const { manifest: parsed, issues: found } = validateManifest(manifest);
    expect(found.map((i) => `${i.path}: ${i.message}`)).toEqual([
      'parts.wrong.documentVariants.course.outline.sections: "sections" is not a union of course.outline\'s schema: name its fields from the root, through arrays',
    ]);
    const merged = mergeParts(parsed as ExtensionManifest, ["sessions"]).manifest;
    const schema = merged.objects.course?.fields.outline?.schema as {
      root: { fields: { lessons: { of: { variants: Record<string, unknown> } } } };
    };
    expect(Object.keys(schema.root.fields.lessons.of.variants)).toEqual(["video", "session"]);
    // The declaration is not changed.
    const declared = (parsed as ExtensionManifest).objects.course?.fields.outline
      ?.schema as typeof schema;
    expect(Object.keys(declared.root.fields.lessons.of.variants)).toEqual(["video"]);
  });
});

describe("which parts are on, and what they add", () => {
  const manifest = validateManifest(
    {
      ...base,
      parts: {
        lessons: {
          label: "Lessons",
          description: "Session lessons.",
          needs: ["programs"],
          fields: { "programs.program": { courses: { type: "number", label: "Courses" } } },
          permissions: { read: ["programs.program"] },
          tools: { hello: tool },
          roles: { teacher: { permissions: ["acme:hello"], read: ["programs.program"] } },
        },
        waitlist: {
          label: "Waiting lists",
          description: "Waiting lists.",
          switchable: true,
          needs: ["bookings"],
          fields: { course: { waitlist: { type: "boolean", label: "Waiting list" } } },
          roles: {
            porter: { label: "Porter", description: "Lets people in.", permissions: [], read: [] },
          },
        },
      },
    },
    { knownObjects: ["programs.program", "bookings.class"] },
  ).manifest as ExtensionManifest;

  it("is on when every pack it needs is on, and a switchable one when the product lists it", () => {
    const state = (active: string[], features: string[] = []) => ({
      active: (id: string) => active.includes(id),
      features,
    });
    expect(partsOn(manifest, state([]))).toEqual([]);
    expect(partsOn(manifest, state(["programs"]))).toEqual(["lessons"]);
    expect(partsOn(manifest, state(["programs", "bookings"]))).toEqual(["lessons"]);
    expect(partsOn(manifest, state(["bookings"], ["waitlist"]))).toEqual(["waitlist"]);
    expect(partsOn(manifest, state([], ["waitlist"]))).toEqual([]);
    expect(
      partIsOn("waitlist", manifest.parts?.waitlist as never, state(["bookings"], ["waitlist"])),
    ).toBe(true);
  });

  it("merges its fields, permissions, tools and role parts, and leaves them out when off", () => {
    const off = resolveParts(manifest, { active: () => false, features: [] });
    expect(off.on).toEqual([]);
    expect(Object.keys(off.manifest.tools)).toEqual(["teach"]);
    expect(off.manifest.fields).toEqual({});
    expect(off.manifest.roles.teacher?.permissions).toEqual(["acme:teach"]);
    const on = resolveParts(manifest, { active: () => true, features: ["waitlist"] });
    expect(on.on).toEqual(["lessons", "waitlist"]);
    expect(Object.keys(on.manifest.tools)).toEqual(["teach", "hello"]);
    expect(on.manifest.fields["programs.program"]).toHaveProperty("courses");
    expect(on.manifest.objects.course?.fields).toHaveProperty("waitlist");
    expect(on.manifest.permissions.read).toEqual(["programs.program"]);
    expect(on.manifest.roles.teacher).toMatchObject({
      permissions: ["acme:teach", "acme:hello"],
      read: ["acme.course", "programs.program"],
    });
    expect(on.manifest.roles.porter?.label).toBe("Porter");
    expect(withAllParts(manifest).roles.porter?.label).toBe("Porter");
    // The declaration keeps its parts and is not changed.
    expect(on.manifest.parts).toEqual(manifest.parts);
    expect(Object.keys(manifest.tools)).toEqual(["teach"]);
  });

  it("is summarised for the release, with needs and switchable", () => {
    expect(partsSummary(manifest)).toEqual({
      lessons: { label: "Lessons", needs: ["programs"] },
      waitlist: { label: "Waiting lists", needs: ["bookings"], switchable: true },
    });
  });

  it("waits for the packs its parts need and its automations run only with", () => {
    expect(
      waitingPacks({
        parts: { a: { needs: ["programs"] }, b: { needs: ["bookings", "programs"] } },
        automations: { x: { onlyWith: ["shop"] } },
      }),
    ).toEqual(["bookings", "programs", "shop"]);
  });
});

describe("a live extension's parts", () => {
  const ext = defineExtension({
    id: "acme",
    version: "1.0.0",
    contractVersion: 1,
    permissions: { write: ["task"], operations: [], modules: ["ops"] },
    objects: {
      course: {
        label: "Course",
        plural: "Courses",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" } },
      },
    },
    parts: {
      extras: {
        label: "Extras",
        description: "A greeting and a reminder.",
        switchable: true,
        fields: { course: { motto: { type: "text", label: "Motto" } } },
        tools: {
          greet: defineTool({
            description: "Greets whoever asks, by name.",
            input: z.object({ name: z.string() }),
            output: z.object({ text: z.string() }),
            risk: "read",
            async handler({ name }) {
              return { text: `Hello ${name}` };
            },
          }),
        },
        automations: {
          remind: defineAutomation({
            label: "Remind",
            description: "A task for every course.",
            trigger: { type: "record", object: "acme.course", on: ["created"] },
            steps: [{ name: "task", writes: [{ object: "task" }] }],
            async run() {
              return null;
            },
          }),
        },
      },
    },
  });

  it("becomes manifest JSON as the extension's own contents do", () => {
    const manifest = toManifest(ext);
    const part = manifest.parts?.extras;
    expect(part?.switchable).toBe(true);
    expect(part?.tools?.greet?.inputSchema).toMatchObject({ type: "object" });
    expect(part?.automations?.remind?.trigger).toEqual({
      type: "record",
      object: "acme.course",
      on: ["created"],
    });
    expect(part?.fields?.course?.motto).toEqual({ type: "text", label: "Motto" });
    expect(validateManifest(manifest).issues).toEqual([]);
  });

  it("runs a part's tool in the test host while it is on, and refuses it while off", async () => {
    const on = createTestHost(ext);
    expect(await on.runTool("greet", { name: "Sam" })).toEqual({ text: "Hello Sam" });
    const off = createTestHost(ext, { parts: [] });
    await expect(off.runTool("greet", { name: "Sam" })).rejects.toThrow(
      'greet is in the part "extras", which is off in this test host (options.parts)',
    );
    await expect(off.runAutomation("remind")).rejects.toThrow(/which is off in this test host/);
  });
});

describe("a part's field that customers read", () => {
  const lessons = (readWith: string[]) => ({
    label: "Lessons",
    description: "Lessons needed.",
    switchable: true,
    fields: { course: { lessons: { type: "number", label: "Lessons", readWith } } },
  });
  const open = {
    objects: { course: { ...base.objects.course, signedIn: { read: ["name"] } } },
  };

  it("joins its own object's declaration while the part is on, and only then", () => {
    const { manifest } = validateManifest({
      ...base,
      ...open,
      parts: { lessons: lessons(["signedIn"]) },
    });
    if (!manifest) throw new Error("the manifest is valid");
    const read = (on: boolean) =>
      resolveParts(manifest, { active: () => true, features: on ? ["lessons"] : [] }).manifest
        .objects.course;
    expect(read(true)?.signedIn?.read).toEqual(["name", "lessons"]);
    expect(read(true)?.fields.lessons).not.toHaveProperty("readWith");
    expect(read(false)?.signedIn?.read).toEqual(["name"]);
    expect(read(false)?.fields).not.toHaveProperty("lessons");
  });

  it("is refused when the object declares no such reading", () => {
    expect(issues({ lessons: lessons(["signedIn"]) })).toEqual([
      "parts.lessons.fields.course.lessons.readWith: course declares no signedIn: a field joins only a declaration its object has",
    ]);
    expect(issues({ lessons: lessons(["customerVia"]) }, {}, open)).toEqual([
      "parts.lessons.fields.course.lessons.readWith: course declares no customerVia: a field joins only a declaration its object has",
    ]);
  });
});

describe("a declaration that names another part's field", () => {
  const plans = (label: string) => ({
    label,
    description: `${label}.`,
    switchable: true,
  });
  it("is no mistake while that part is off", () => {
    const course = {
      ...base.objects.course,
      fields: {
        ...base.objects.course.fields,
        price: { type: "currency", label: "Price" },
        memberPrice: { type: "currency", label: "Price for people on a plan" },
      },
      sellable: { price: "price", memberPrice: { price: "memberPrice", plans: "memberPlans" } },
    };
    const words = { to: "acme.course", label: "Which plans", type: "relation", many: true };
    const found = issues(
      {
        other: { ...plans("Other"), fields: { course: { note: { type: "text", label: "Note" } } } },
        some: { ...plans("Some plans"), fields: { course: { memberPlans: words } } },
      },
      {},
      { objects: { course } },
    );
    expect(found.filter((issue) => issue.includes("memberPlans"))).toEqual([]);
  });
});
