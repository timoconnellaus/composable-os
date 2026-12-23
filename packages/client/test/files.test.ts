// Sending a record file (ADR 0834): the bytes go to the host's file route with the session's
// headers, and the answer is the waiting file's id. Fixture values only.
import { describe, expect, it } from "vitest";
import { ApiError, createFileUpload, NetworkError } from "../src/index.ts";

describe("createFileUpload", () => {
  it("posts the file itself to the file route and answers its id", async () => {
    const seen: { url: string; headers: Record<string, string>; body: unknown }[] = [];
    const upload = createFileUpload({
      baseUrl: "https://host.example.com/",
      headers: async () => ({ authorization: "Bearer fixture" }),
      fetch: async (url, init) => {
        seen.push({ url, headers: init.headers, body: init.body });
        return {
          status: 200,
          headers: { get: () => null },
          text: async () => JSON.stringify({ data: { id: "fil_1", type: "jpeg", bytes: 3 } }),
        };
      },
    });
    const body = new Uint8Array([1, 2, 3]);
    expect(await upload({ name: "switch board.jpg", body, type: "image/jpeg" })).toMatchObject({
      id: "fil_1",
    });
    expect(seen).toEqual([
      {
        url: "https://host.example.com/api/files?name=switch%20board.jpg",
        headers: { "content-type": "image/jpeg", authorization: "Bearer fixture" },
        body,
      },
    ]);
  });

  it("raises the host's refusal as it came", async () => {
    const upload = createFileUpload({
      baseUrl: "https://host.example.com",
      fetch: async () => ({
        status: 413,
        headers: { get: () => null },
        text: async () =>
          JSON.stringify({ error: { code: "invalid_input", message: "Too large" } }),
      }),
    });
    await expect(upload({ name: "a.jpg", body: "x" })).rejects.toBeInstanceOf(ApiError);
  });

  it("says no signal when the host was not reached", async () => {
    const upload = createFileUpload({
      baseUrl: "https://host.example.com",
      fetch: async () => {
        throw new Error("offline");
      },
    });
    await expect(upload({ name: "a.jpg", body: "x" })).rejects.toBeInstanceOf(NetworkError);
  });
});
