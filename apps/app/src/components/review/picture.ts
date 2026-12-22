// The picture a review comment keeps (stage 105): the window as it is when the comment is pinned,
// without review mode's own parts, with the new pin drawn where the click was. It is uploaded as a
// record file (ADR 0834, POST /api/files) and the comment keeps its id.
import { domToCanvas } from "modern-screenshot";

const UI = "data-review-ui";

/** Draws the window, with a pin at `at`; returns the record file's id, or null when it fails. */
export async function takePicture(at: { x: number; y: number }): Promise<string | null> {
  try {
    const canvas = await domToCanvas(document.body, {
      width: window.innerWidth,
      height: window.innerHeight,
      scale: Math.min(window.devicePixelRatio || 1, 2),
      filter: (node) => !(node instanceof Element && node.hasAttribute(UI)),
    });
    drawPin(canvas, at);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) return null;
    const response = await fetch("/api/files?name=review.jpg", {
      method: "POST",
      body: blob,
      headers: { "content-type": "image/jpeg" },
    });
    if (!response.ok) return null;
    const answer = (await response.json()) as { data?: { id?: string } };
    return answer.data?.id ?? null;
  } catch {
    // A comment without its picture is still worth having.
    return null;
  }
}

function drawPin(canvas: HTMLCanvasElement, at: { x: number; y: number }) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const scale = canvas.width / window.innerWidth;
  context.save();
  context.scale(scale, scale);
  context.beginPath();
  context.arc(at.x, at.y, 9, 0, Math.PI * 2);
  context.fillStyle = "#e11d48";
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = "#ffffff";
  context.stroke();
  context.restore();
}
