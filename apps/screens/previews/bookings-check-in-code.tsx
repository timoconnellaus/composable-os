import { WebsiteMyCodeView } from "../../../packs/bookings/blocks/bookings-check-in-code/my-code-view.tsx";

// The member's code on the gym's website, drawn by its view: the screen counts seconds down from
// the host's `refreshAt`, which a picture cannot hold still.

export const width = 720;

/** A stand-in for the site's QR drawing: a fixed pattern, so the picture is the same every time. */
function SampleCode({ size }: { size: number }) {
  const cells = 21;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "grid",
        gridTemplateColumns: `repeat(${cells}, 1fr)`,
      }}
    >
      {Array.from({ length: cells * cells }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed grid, never reordered
          key={i}
          style={{ background: ((i * 2654435761) >>> 0) % 7 < 3 ? "#111111" : "#ffffff" }}
        />
      ))}
    </div>
  );
}

export default function Preview() {
  return (
    <WebsiteMyCodeView
      summary="Member · Unlimited"
      qr={<SampleCode size={168} />}
      code="4829 1573"
      seconds={18}
    />
  );
}
