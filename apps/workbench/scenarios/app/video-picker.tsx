import { VideoFieldEditor, VideoPicker } from "#/components/fields/video-picker";
import { definePart } from "../../src/define.ts";
import { Act, answerFetch, Toasts } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";

const video = (id: string, name: string, state: string, duration: number | null) => ({
  object: "media",
  id,
  values: { name, state, duration, kind: "video" },
});
const LIBRARY = {
  items: [
    video("vid-intro", "Welcome to the gym.mp4", "ready", 94.2),
    video("vid-squat", "Squat: the three cues.mov", "ready", 312),
    video(
      "vid-handstand",
      "Handstand progressions, part 1 of 6: wrists, wall drills and the chest-to-wall hold.mp4",
      "ready",
      1460,
    ),
    video("vid-new", "Kettlebell swing.mp4", "inprogress", null),
    video("vid-bad", "Phone recording.mov", "error", null),
  ],
  nextCursor: null,
};

const picker = () => (
  <>
    <VideoPicker open onOpenChange={() => {}} onPick={() => {}} />
    <Toasts />
  </>
);

export default definePart({
  name: "VideoPicker / VideoFieldEditor",
  source: "apps/app/src/components/fields/video-picker.tsx",
  category: "Fields and editing",
  scenarios: {
    "Open: an empty library": {
      render: picker,
      answers: { "media.list": { items: [], nextCursor: null } },
      height: 480,
    },
    "Open: ready, preparing and failed videos": {
      render: picker,
      answers: { "media.list": LIBRARY },
      height: 560,
      note: "States show as Stream's words (inprogress, error).",
    },
    "Open: still loading": { render: picker, answers: { "media.list": pending() }, height: 480 },
    "Open: the library failed to load": {
      render: picker,
      answers: { "media.list": new OperationError("internal", "Stream is not connected") },
      height: 480,
    },
    "Open: sending a file": {
      render: () => {
        answerFetch(/upload\.videodelivery/, "never");
        return (
          <Act steps={[{ file: "#video-file", name: "deadlift.mp4", mime: "video/mp4" }]}>
            {picker()}
          </Act>
        );
      },
      answers: {
        "media.list": LIBRARY,
        "media.videoUpload": {
          item: { id: "vid-up" },
          upload: {
            url: "https://upload.videodelivery.example/abc",
            protocol: "post",
            chunkBytes: 0,
          },
        },
      },
      height: 560,
    },
    "Open: an upload refused": {
      render: () => (
        <Act steps={[{ file: "#video-file", name: "deadlift.mp4", mime: "video/mp4" }]}>
          {picker()}
        </Act>
      ),
      answers: {
        "media.list": LIBRARY,
        "media.videoUpload": new OperationError(
          "limit_exceeded",
          "The video library is full: 500 of 500 minutes used.",
        ),
      },
      height: 560,
    },
    "Video field: empty": () => (
      <div className="max-w-md p-4">
        <VideoFieldEditor value={null} onChange={() => {}} />
      </div>
    ),
    "Video field: a video chosen": {
      render: () => (
        <div className="max-w-md p-4">
          <VideoFieldEditor value={{ media: "vid-intro" }} onChange={() => {}} />
        </div>
      ),
      answers: { "media.get": { id: "vid-intro", name: "Welcome to the gym.mp4", state: "ready" } },
    },
    "Video field: its name still loading": {
      render: () => (
        <div className="max-w-md p-4">
          <VideoFieldEditor value={{ media: "vid-intro" }} onChange={() => {}} />
        </div>
      ),
      answers: { "media.get": pending() },
      note: "While it loads the field shows the media id.",
    },
  },
});
