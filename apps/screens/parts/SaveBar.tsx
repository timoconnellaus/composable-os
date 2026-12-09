// The bar under an edited form as the design draws it.
import { Button } from "@composable-os/ui/components/button";
import { SaveBar } from "@composable-os/ui/components/page-layout";

export default function SaveBarPreview() {
  return (
    <SaveBar
      message="You have unsaved changes"
      actions={
        <>
          <Button variant="ghost">Cancel</Button>
          <Button>Save</Button>
        </>
      }
    />
  );
}
