import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";
import { BlockGutter } from "./block-gutter.tsx";

export interface BlockProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "sets" | "rounds";
  letter: string;
  name: string;
  nameEdit?: ReactNode;
  note: string;
  noteEdit?: ReactNode;
  gymProgramsBlockMorePress?: Partial<ComponentProps<typeof Button>>;
  rows?: ReactNode;
  marker?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function Block({
  kind = "sets",
  letter,
  name,
  nameEdit,
  note,
  noteEdit,
  gymProgramsBlockMorePress,
  rows,
  marker,
  breakpoint,
  className,
  ...props
}: BlockProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex pt-5 items-start min-h-26", className)}
      {...props}
    >
      <div
        className={cn(
          "flex flex-col pb-1.5 items-center desk:w-14 shrink-0 self-stretch phone:w-8",
          kind === "rounds" && "gap-2",
        )}
      >
        {kind === "sets" ? (
          <BlockGutter className="self-stretch" kind="sets" letter={letter} />
        ) : (
          <BlockGutter className="self-stretch" kind="rounds" letter={letter} />
        )}
        {kind === "rounds" && <div className="flex flex-col items-center">{marker}</div>}
        <div className="flex flex-col items-start min-h-0 flex-1 w-px bg-border" />
      </div>
      <div className="flex flex-col items-start min-w-0 flex-1">
        <div className="flex gap-2.5 pb-1 items-center self-stretch border-b border-border">
          <span className="shrink-0 text-sm font-medium text-foreground">{nameEdit ?? name}</span>
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{noteEdit ?? note}</span>
          <>
            <Button
              className="w-8 shrink-0 h-8 phone:hidden"
              aria-label={t("gym.programs.blockMore")}
              variant="ghost"
              size="icon-sm"
              {...gymProgramsBlockMorePress}
            >
              <EllipsisIcon />
            </Button>
            <Button
              className="w-11 shrink-0 h-11 desk:hidden"
              aria-label={t("gym.programs.blockMore")}
              variant="ghost"
              size="icon-touch"
              {...gymProgramsBlockMorePress}
            >
              <EllipsisIcon />
            </Button>
          </>
        </div>
        <div className="flex flex-col items-start self-stretch">{rows}</div>
      </div>
    </div>
  );
}
