// The photos taken on a job's visits, newest first (stage 104 step 18): each with who took it and
// when, opening at its full size. One taken off the visit by its taker is not listed.
import { FILE_UPLOAD_PATH } from "@composable-os/client";
import { type JobsHooks, jobPhotoOf } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { Photo } from "../ui-photo/photo.tsx";

/** The photos section of a job's page. */
export function JobPhotos({
  jobs,
  jobId,
  fileHref = (id) => `${FILE_UPLOAD_PATH}/${encodeURIComponent(id)}`,
}: {
  jobs: Pick<JobsHooks, "useJobPhotos">;
  jobId: string;
  /** Where a file is read from: the host the page is on, unless told. */
  fileHref?: (id: string) => string;
}) {
  const held = jobs.useJobPhotos(jobId);
  if (held.error) return <FieldError>We could not load the photos.</FieldError>;
  if (!held.data) return <p aria-busy="true">Loading…</p>;
  const photos = held.data.items.map(jobPhotoOf).filter((p) => p.picture);
  if (!photos.length) return <p className="text-sm text-muted-foreground">No photos yet</p>;
  return (
    <div className="grid gap-3">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.id}>
            <a
              href={fileHref(photo.picture ?? "")}
              target="_blank"
              rel="noreferrer"
              className="block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Photo size="md" picture={fileHref(photo.picture ?? "")} caption={photo.words} />
            </a>
          </li>
        ))}
      </ul>
      {held.data.nextCursor && (
        <p className="text-sm text-muted-foreground">
          These are the newest {photos.length} photos.
        </p>
      )}
    </div>
  );
}
