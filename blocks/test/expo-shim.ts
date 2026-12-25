// The phone's files and calendar, for tests of the template's src/calendar.ts: a file is a value in
// `files`, and the "new event" page is what `phone` says it answers.
export const files = new Map<string, string>();
export const Paths = { cache: "cache" };

export class File {
  private readonly path: string;
  constructor(...parts: string[]) {
    this.path = parts.join("/");
  }
  get exists() {
    return files.has(this.path);
  }
  async text() {
    return files.get(this.path) ?? "";
  }
  write(value: string) {
    files.set(this.path, value);
  }
  delete() {
    files.delete(this.path);
  }
}

export const phone = {
  action: "saved" as "saved" | "canceled" | "done",
  granted: true,
  asked: 0,
  events: [] as Record<string, unknown>[],
};

export async function requestCalendarPermissionsAsync() {
  phone.asked += 1;
  return { granted: phone.granted };
}

export async function createEventInCalendarAsync(event: Record<string, unknown>) {
  phone.events.push(event);
  return { action: phone.action, id: null };
}
