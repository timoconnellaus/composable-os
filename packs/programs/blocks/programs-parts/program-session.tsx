import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramSessionProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title?: ReactNode;
  warmUp?: ReactNode;
  blocks?: ReactNode;
  addBlock?: boolean;
  insertPointPress?: Partial<ComponentProps<typeof InsertPoint>>;
  className?: string;
}

export function ProgramSession({
  title,
  warmUp,
  blocks,
  addBlock = true,
  insertPointPress,
  className,
  ...props
}: ProgramSessionProps) {
  return (
    <div className={cn("flex flex-col gap-2 items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-2 items-start self-stretch overflow-hidden">{title}</div>
      <div className="flex flex-col gap-2 items-start self-stretch overflow-hidden">{warmUp}</div>
      <div className="flex flex-col gap-2 items-start self-stretch overflow-hidden">{blocks}</div>
      {addBlock && (
        <InsertPoint className="max-w-190" label={t("gym.programs.block")} {...insertPointPress} />
      )}
    </div>
  );
}
