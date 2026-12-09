// A site's header on a phone as the design draws it: the name, the menu and the action.
import { Button } from "@composable-os/ui/components/button";
import { SiteHeaderPhone } from "@composable-os/ui/components/site-header";

export default function SiteHeaderPhonePreview() {
  return (
    <SiteHeaderPhone
      name="Ghetto Movement"
      menu={<span className="font-semibold text-sm text-topbar-foreground">Menu</span>}
      action={<Button className="h-11 w-29.75">My bookings</Button>}
    />
  );
}
