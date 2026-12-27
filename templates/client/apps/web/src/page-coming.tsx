// What a page shows until its data comes: grey lines where it will be, never waiting words. A
// screen reader is told what is coming. For the shapes the blocks use, copy ui-page-skeleton
// (cos add ui-page-skeleton).
export function PageComing({ label }: { label: string }) {
  return (
    <main>
      <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className="grid gap-4">
        <div className="h-8 w-48 max-w-full rounded-md bg-muted" />
        {[0, 1, 2, 3].map((line) => (
          <div key={line} className="h-14 w-full rounded-md bg-muted" />
        ))}
      </div>
    </main>
  );
}
