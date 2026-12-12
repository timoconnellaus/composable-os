// A site's header as the design draws it: the name, three links and the action.
import { Button } from "@composable-os/ui/components/button";
import { SiteHeader, type SiteHeaderProps } from "@composable-os/ui/components/site-header";

export default function SiteHeaderPreview({ values }: { values: Record<string, string> }) {
  return (
    <SiteHeader
      current={values.current as SiteHeaderProps["current"]}
      name="Ghetto Movement"
      link1="Link"
      link1Href="#"
      link2="Link"
      link2Href="#"
      link3="Contact"
      link3Href="#"
      action={<Button>My bookings</Button>}
    />
  );
}
