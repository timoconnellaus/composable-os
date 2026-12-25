// Members' photos (stage 150): sending one with its progress, what may be tried again and in which
// words, and the sources a picture is drawn from. Fixture values only.
import { describe, expect, it } from "vitest";
import {
  ApiError,
  createPhotosHooks,
  createPhotoUpload,
  NetworkError,
  type PhotosOperations,
  photoErrorWords,
  photoMayRetry,
  type SendBody,
} from "../src/index.ts";

const host = {
  baseUrl: "https://host.example.com/",
  headers: async () => ({ authorization: "Bearer fixture" }),
};
const answered = (status: number, body: unknown) => ({
  status,
  headers: { get: () => null },
  text: async () => JSON.stringify(body),
});
/** A generated client that keeps what it is asked and answers from `answers`. */
function client(answers: Record<string, unknown>) {
  const asked: { name: string; input: unknown }[] = [];
  const operations = Object.fromEntries(
    ["photo.checkUpload", "photo.open", "photo.delete", "photo.takeDown"].map((name) => [
      name,
      { kind: "query" },
    ]),
  ) as unknown as PhotosOperations;
  return {
    asked,
    operations,
    query: (name: string, input: unknown) => ({
      queryKey: [name, input],
      queryFn: async () => {
        asked.push({ name, input });
        const answer = answers[name];
        if (answer instanceof Error) throw answer;
        return answer as never;
      },
    }),
    mutation: (name: string) => ({ mutationKey: [name], mutationFn: async () => ({}) as never }),
  };
}
const refusal = (reason: string, status = 400) =>
  new ApiError("invalid_input", `Said: ${reason}`, status, { reason });

describe("createPhotoUpload", () => {
  it("asks whether it may be sent, then sends the file with the session and says how far", async () => {
    const api = client({ "photo.checkUpload": { ok: true } });
    const sent: { url: string; headers: Record<string, string>; body: unknown }[] = [];
    const send: SendBody = async (url, init) => {
      sent.push({ url, headers: init.headers, body: init.body });
      init.onProgress?.(0.5);
      init.onProgress?.(1);
      return answered(200, { data: { id: "mfl_1", use: "shared", type: "image/jpeg" } });
    };
    const parts: number[] = [];
    const photo = await createPhotoUpload(
      api,
      host,
      send,
    )(
      { uri: "file:///p.heic", name: "p.heic", type: "image/heic", bytes: 900 },
      { use: "shared", person: "per 1", onProgress: (part) => parts.push(part) },
    );
    expect(photo.id).toBe("mfl_1");
    expect(parts).toEqual([0.5, 1]);
    expect(api.asked).toEqual([
      { name: "photo.checkUpload", input: { use: "shared", person: "per 1", bytes: 900 } },
    ]);
    expect(sent).toEqual([
      {
        url: "https://host.example.com/api/v1/photos?use=shared&person=per%201",
        headers: { "content-type": "image/heic", authorization: "Bearer fixture" },
        body: { uri: "file:///p.heic", name: "p.heic", type: "image/heic" },
      },
    ]);
  });

  it("sends nothing when the host would refuse it", async () => {
    const api = client({ "photo.checkUpload": refusal("too_large") });
    const send: SendBody = async () => {
      throw new Error("sent");
    };
    await expect(
      createPhotoUpload(api, host, send)({ uri: "file:///p.jpg" }, { use: "shared" }),
    ).rejects.toMatchObject({ message: "Said: too_large" });
  });

  it("is a lost signal when the file does not get through", async () => {
    const api = client({ "photo.checkUpload": { ok: true } });
    const send: SendBody = async () => {
      throw new Error("offline");
    };
    const error = await createPhotoUpload(
      api,
      host,
      send,
    )({ body: "x" }, { use: "shared" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(photoMayRetry(error)).toBe(true);
    expect(photoErrorWords(error)).toBe(
      "Your photo hasn't been sent. Check your signal and try again.",
    );
  });
});

describe("what a refusal says", () => {
  it("gives the host's words for one the person can act on, and offers no second try", () => {
    expect(photoErrorWords(refusal("too_large"))).toBe("Said: too_large");
    expect(photoMayRetry(refusal("too_large"))).toBe(false);
    expect(photoMayRetry(refusal("day_full"))).toBe(false);
  });
  it("offers a second try when the host was busy or the file was cut off", () => {
    expect(photoMayRetry(refusal("busy", 503))).toBe(true);
    expect(photoMayRetry(refusal("cut_off"))).toBe(true);
  });
  it("never shows a message that was not written for them", () => {
    expect(photoErrorWords(refusal("something_else"))).toBe(
      "Your photo wasn't added. Try again in a moment.",
    );
    expect(photoErrorWords(new Error("stack"))).toBe(
      "Your photo wasn't added. Try again in a moment.",
    );
  });
});

describe("createPhotosHooks", () => {
  it("gives each photo's source with the session's headers, and no hook the client cannot back", async () => {
    const api = client({
      "photo.open": {
        items: [
          { id: "mfl_1", type: "image/jpeg", width: 4, height: 3, url: "/a", smallUrl: "/b" },
          {
            id: "mfl_2",
            type: "application/pdf",
            width: null,
            height: null,
            url: "/c",
            smallUrl: null,
          },
        ],
      },
    });
    let ran: Promise<unknown> | undefined;
    const hooks = createPhotosHooks(
      {
        useQuery: (options) => {
          ran = options.queryFn();
          return { data: undefined, isPending: true, error: null };
        },
        useMutation: (() => ({})) as never,
      },
      api,
      host,
    );
    hooks.usePhotos(["mfl_1", "mfl_2"]);
    const photos = (await ran) as Map<string, { large: unknown; small: unknown }>;
    const headers = { authorization: "Bearer fixture" };
    expect(photos.get("mfl_1")).toMatchObject({
      large: { uri: "https://host.example.com/a", headers },
      small: { uri: "https://host.example.com/b", headers },
    });
    expect(photos.get("mfl_2")?.small).toEqual({ uri: "https://host.example.com/c", headers });
    expect(hooks).not.toHaveProperty("useProfilePhotos");
  });
});
