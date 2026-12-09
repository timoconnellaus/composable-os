// A site's header as the design draws it: the name, three links and the action.
import { Button } from "@composable-os/ui/components/button";
import { SiteHeader, type SiteHeaderProps } from "@composable-os/ui/components/site-header";

export default function SiteHeaderPreview({ values }: { values: Record<string, string> }) {
  return (
    <SiteHeader
      current={values.current as SiteHeaderProps["current"]}
      name="Ghetto Movement"
      link1="Link"
      link2="Link"
      link3="Contact"
      action={<Button>My bookings</Button>}
    />
  );
}
