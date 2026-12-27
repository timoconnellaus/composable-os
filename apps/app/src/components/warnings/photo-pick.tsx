// A photo of what happened (stage 180): sent as a private file of the person it is about, which
// only staff who can give warnings may open. It belongs to the warning once that is given; one left
// behind is deleted by the host.
import { Button } from "@composable-os/ui/components/button";
import { FieldError } from "@composable-os/ui/components/field";
import { CameraIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

/** Sends it, or says why not. */
export async function sendPrivatePhoto(personId: string, file: Blob): Promise<string> {
  const response = await fetch(
    `/api/v1/photos?use=private&person=${encodeURIComponent(personId)}`,
    {
      method: "POST",
      body: file,
      headers: { "content-type": file.type || "application/octet-stream" },
    },
  );
  const answer = (await response.json().catch(() => null)) as {
    data?: { id?: string };
    error?: { message?: string };
  } | null;
  const id = answer?.data?.id;
  if (!response.ok || !id) {
    throw new Error(answer?.error?.message ?? "The photo wasn't sent. Try again.");
  }
  return id;
}

export function PhotoPick({
  personId,
  photoId,
  onChange,
  onSendingChange,
}: {
  personId: string;
  photoId: string | null;
  onChange: (photoId: string | null) => void;
  /** While one is on its way, so nothing is given without it. */
  onSendingChange: (sending: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setSending(true);
    onSendingChange(true);
    try {
      onChange(await sendPrivatePhoto(personId, file));
      setName(file.name);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The photo wasn't sent. Try again.");
    } finally {
      setSending(false);
      onSendingChange(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="A photo of what happened"
        onChange={(event) => {
          void onPick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {photoId ? (
        <div className="flex max-w-full items-center gap-2 text-sm">
          <CameraIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{name || "Photo added"}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="max-md:size-11"
            aria-label="Remove the photo"
            onClick={() => onChange(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-3 max-md:h-11"
          disabled={sending}
          onClick={() => input.current?.click()}
        >
          <CameraIcon />
          {sending ? "Sending the photo…" : "Add a photo"}
        </Button>
      )}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
