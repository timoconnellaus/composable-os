// @vitest-environment happy-dom
// Members' photos on the phone (stage 150), pressed as a person presses them: adding one, a lost
// signal and trying again, a refusal, leaving halfway, and the full-screen photo with next, back
// and "take it down". The host, the camera and the phone's files are fakes.
import {
  NetworkError,
  type PhotoSource,
  type SentPhoto,
  type ShownPhoto,
} from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddPhoto, type PickedFile } from "../native-photos/add-photo.tsx";
import { MemberPhoto } from "../native-photos/member-photo.tsx";
import { PhotoViewer } from "../native-photos/photo-viewer.tsx";
import { ProfilePhoto } from "../native-photos/profile-photo.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});
const draw = (node: ReactNode) => act(() => root.render(node));
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(500)));
/** The press whose words or label are these. */
const press = async (words: string) => {
  const found = [...host.querySelectorAll("rn-pressable")].find(
    (one) => one.textContent === words || (one as HTMLElement).dataset.label === words,
  );
  if (!found) throw new Error(`nothing to press says ${words}: ${host.textContent}`);
  act(() => (found as HTMLElement).click());
  await settle();
};

const file: PickedFile = { uri: "file:///cache/p.jpg", name: "p.jpg", type: "image/jpeg" };
const sent: SentPhoto = { id: "mfl_1", use: "shared", type: "image/jpeg", width: 4, height: 3 };

describe("AddPhoto", () => {
  it("asks where from, sends it with its progress, and gives its id", async () => {
    let finish = (_photo: SentPhoto) => {};
    let progress = (_part: number) => {};
    const added = vi.fn();
    const forget = vi.fn();
    const choose = vi.fn(async () => file);
    draw(
      <AddPhoto
        use="shared"
        device={{ take: async () => null, choose, forget }}
        upload={(_file, options) => {
          progress = options.onProgress ?? progress;
          return new Promise((resolve) => {
            finish = resolve;
          });
        }}
        onAdded={added}
      />,
    );
    await press("Add a photo");
    expect(host.textContent).toContain("Take a photo");
    await press("Choose from your photos");
    expect(choose).toHaveBeenCalledWith({ square: false });
    act(() => progress(0.42));
    expect(host.querySelector("[data-role=progressbar]")).not.toBeNull();
    expect(host.textContent).toContain("Adding your photo, 42%");
    await act(async () => finish(sent));
    expect(added).toHaveBeenCalledWith(sent);
    expect(host.querySelector("[data-role=progressbar]")).toBeNull();
    // Drawn from the phone's copy until it is taken off, which deletes that copy.
    expect(forget).not.toHaveBeenCalled();
    await press("Remove this photo");
    expect(forget).toHaveBeenCalledWith(file);
    expect(host.textContent).toContain("Add a photo");
  });

  it("keeps the photo when there is no signal, and sends the same one again", async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new NetworkError("lost", null))
      .mockResolvedValueOnce(sent);
    const added = vi.fn();
    draw(
      <AddPhoto
        use="private"
        device={{ take: async () => file }}
        upload={upload}
        onAdded={added}
      />,
    );
    await press("Take a photo of it");
    expect(host.textContent).toContain("Check your signal and try again.");
    await press("Try again");
    expect(upload.mock.calls.map(([one]) => one)).toEqual([file, file]);
    expect(added).toHaveBeenCalledTimes(1);
  });

  it("says why the camera did not open", async () => {
    const take = async () => {
      throw new Error("not allowed");
    };
    draw(<AddPhoto use="private" device={{ take }} upload={vi.fn()} onAdded={() => {}} />);
    await press("Take a photo of it");
    expect(host.textContent).toContain("We couldn't open the camera.");
  });

  it("stops one on its way when the person leaves, and deletes the phone's copy", async () => {
    let signal: { aborted: boolean } | undefined;
    const added = vi.fn();
    const forget = vi.fn();
    draw(
      <AddPhoto
        use="private"
        device={{ take: async () => file, forget }}
        upload={(_file, options) => {
          signal = options.signal;
          return new Promise(() => {});
        }}
        onAdded={added}
      />,
    );
    await press("Take a photo of it");
    draw(null);
    expect(signal?.aborted).toBe(true);
    expect(forget).toHaveBeenCalledWith(file);
    expect(added).not.toHaveBeenCalled();
  });
});

const source = (uri: string): PhotoSource => ({ uri, headers: { authorization: "Bearer x" } });
const shown = (id: string): ShownPhoto => ({
  id,
  type: "image/jpeg",
  width: 4,
  height: 3,
  large: source(`https://host.example.com/${id}/large`),
  small: source(`https://host.example.com/${id}/small`),
});

describe("PhotoViewer", () => {
  const photos = [
    { id: "a", by: "Priya Nair", words: "First pull-up!" },
    { id: "b", by: "Tom Hale" },
  ];
  const hooks = (hidden: boolean) => ({
    usePhotos: (ids: readonly string[]) => ({
      data: new Map(ids.map((id) => [id, { ...shown(id), url: "", smallUrl: null, until: "" }])),
      isPending: false,
      error: null,
    }),
    useTakePhotoDown: (() => ({
      isPending: false,
      mutateAsync: async ({ id }: { id: string }) => ({ id, hidden }),
    })) as never,
  });

  it("goes to the next and the one before, and stops at each end", async () => {
    const open = vi.fn();
    draw(
      <PhotoViewer photos={photos} open="a" onOpen={open} onClose={() => {}} hooks={hooks(true)} />,
    );
    expect(host.querySelector("rn-image")?.getAttribute("data-uri")).toContain("a/large");
    expect(host.textContent).toContain("First pull-up!");
    expect(host.querySelector('[data-label="Previous photo"]')).toBeNull();
    await press("Next photo");
    expect(open).toHaveBeenCalledWith("b");
    draw(
      <PhotoViewer photos={photos} open="b" onOpen={open} onClose={() => {}} hooks={hooks(true)} />,
    );
    expect(host.querySelector('[data-label="Next photo"]')).toBeNull();
    await press("Previous photo");
    expect(open).toHaveBeenLastCalledWith("a");
  });

  it("asks before a photo is taken down, then closes and tells the list", async () => {
    const down = vi.fn();
    const close = vi.fn();
    draw(
      <PhotoViewer
        photos={photos}
        open="a"
        onOpen={() => {}}
        onClose={close}
        onTakenDown={down}
        hooks={hooks(true)}
      />,
    );
    await press("I'm in this photo, take it down");
    expect(down).not.toHaveBeenCalled();
    await press("Take it down");
    expect(down).toHaveBeenCalledWith("a");
    expect(close).toHaveBeenCalled();
  });

  it("says a photo staff put back stays up until they look again", async () => {
    draw(
      <PhotoViewer
        photos={photos}
        open="a"
        onOpen={() => {}}
        onClose={() => {}}
        hooks={hooks(false)}
      />,
    );
    await press("I'm in this photo, take it down");
    await press("Take it down");
    expect(host.textContent).toContain("it stays up until they look again");
  });

  it("says when it was saved, and what to do when the phone does not allow it", async () => {
    const save = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    draw(
      <PhotoViewer
        photos={photos}
        open="a"
        onOpen={() => {}}
        onClose={() => {}}
        hooks={hooks(true)}
        onSave={save}
      />,
    );
    await press("Download");
    expect(host.textContent).toContain("Photo saved");
    await press("Download");
    expect(host.textContent).toContain("Allow access to your photos");
  });
});

describe("MemberPhoto", () => {
  it("draws the small size in a list, and nothing to press when it cannot be seen", () => {
    draw(<MemberPhoto photo={shown("a")} label="Photo by Priya Nair" onPress={() => {}} />);
    expect(host.querySelector("rn-image")?.getAttribute("data-uri")).toContain("a/small");
    draw(<MemberPhoto photo={undefined} label="Photo by Priya Nair" onPress={() => {}} />);
    expect(host.querySelector("rn-image")).toBeNull();
    expect(host.querySelector("rn-pressable")).toBeNull();
  });
});

describe("ProfilePhoto", () => {
  it("asks before a face is deleted, and deletes the child's when it is the child's", async () => {
    const remove = vi.fn(async () => ({ person: "per_leo" }));
    const face = { ...shown("a"), person: "per_leo", url: "", smallUrl: null, until: "" };
    const refetch = vi.fn();
    const asked: unknown[] = [];
    draw(
      <ProfilePhoto
        person={{ id: "per_leo", name: "Leo" }}
        hooks={{
          useProfilePhotos: (people) => {
            asked.push(people);
            return { data: new Map([["per_leo", face]]), isPending: false, error: null, refetch };
          },
          useRemoveProfilePhoto: (() => ({ isPending: false, mutateAsync: remove })) as never,
        }}
        device={{}}
        upload={vi.fn()}
      />,
    );
    expect(asked[0]).toEqual(["per_leo"]);
    expect(host.textContent).toContain("Only you, Leo and staff can see it.");
    expect(host.textContent).toContain("Change photo");
    await press("Remove");
    expect(remove).not.toHaveBeenCalled();
    await press("Remove photo");
    expect(remove).toHaveBeenCalledWith({ person: "per_leo" });
    expect(refetch).toHaveBeenCalled();
  });
});
