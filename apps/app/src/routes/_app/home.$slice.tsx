// A slice's home (stage 86 Part D): `/home/<slice>`, the first entry of the slice's menu and where
// its link across the top goes. The page is the shared slice home (components/slices).
import { createFileRoute } from "@tanstack/react-router";
import { SliceHome } from "#/components/slices/slice-home";

export const Route = createFileRoute("/_app/home/$slice")({ component: SliceHomePage });

function SliceHomePage() {
  const { slice } = Route.useParams();
  // Keyed by slice, so moving between homes starts each afresh.
  return <SliceHome key={slice} sliceKey={slice} />;
}
