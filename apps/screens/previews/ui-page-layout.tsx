import { Button } from "../../../blocks/ui-button/button.tsx";
import { PageBack, PageBackMark, PageLayout } from "../../../blocks/ui-page-layout/page-layout.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="h-64">
      <PageLayout
        title="Timetable"
        width="wide"
        description="This week's classes"
        back={
          <PageBack href="#home">
            <PageBackMark />
            Home
          </PageBack>
        }
        actions={<Button>Add a class</Button>}
      >
        <p className="text-sm">Tue 8 Dec, 6:00 pm · Gymnastics strength · Studio 1</p>
      </PageLayout>
    </div>
  );
}
