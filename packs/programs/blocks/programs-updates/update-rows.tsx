// The rows of a coach's weekly updates (stage 176), the same on their page and on Today.
import { ChevronRightIcon } from "lucide-react";
import { Button } from "../ui-button/button.tsx";
import {
  Item,
  ItemActions,
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "../ui-item/item.tsx";

/** A row that opens something; with `action`, a row that is not pressed and has a button. */
export interface UpdateRow {
  id: string;
  title: string;
  line: string;
  onPress?: () => void;
  action?: { label: string; name: string; busy: boolean; onPress: () => void };
}

const RowWords = ({ row }: { row: UpdateRow }) => (
  <ItemContent className="min-w-0">
    <ItemTitle className="break-words">{row.title}</ItemTitle>
    <ItemDescription>{row.line}</ItemDescription>
  </ItemContent>
);

export function UpdateRows({ rows }: { rows: UpdateRow[] }) {
  return (
    <div className="grid w-full gap-2">
      {rows.map((row) =>
        row.onPress ? (
          <ItemButton key={row.id} onClick={row.onPress}>
            <RowWords row={row} />
            <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </ItemButton>
        ) : (
          <Item key={row.id} variant="outline">
            <RowWords row={row} />
            {row.action ? (
              <ItemActions>
                <Button
                  variant="outline"
                  size="touch"
                  aria-label={row.action.name}
                  disabled={row.action.busy}
                  onClick={row.action.onPress}
                >
                  {row.action.label}
                </Button>
              </ItemActions>
            ) : null}
          </Item>
        ),
      )}
    </div>
  );
}
