import { cn } from "@composable-os/ui/lib/utils";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps, toast } from "sonner";

// The app passes `theme` (light | dark | system) from its own theme provider.
// A toast's action ("Undo") is 44 high where it is pressed by a finger (the library's ToastAction
// size=touch): on a phone, and with a coarse pointer. Its close button keeps its size, and a press
// lands 13 px past it.
const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        ...toastOptions,
        classNames: {
          ...toastOptions?.classNames,
          actionButton: cn(
            "max-sm:h-11! pointer-coarse:h-11!",
            toastOptions?.classNames?.actionButton,
          ),
          closeButton: cn(
            "max-sm:after:absolute max-sm:after:-inset-3.25 max-sm:after:-right-4.5 pointer-coarse:after:absolute pointer-coarse:after:-inset-3.25 pointer-coarse:after:-right-4.5",
            toastOptions?.classNames?.closeButton,
          ),
        },
      }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          // Sonner sets a system font of its own: a toast is in the app's font, as all else is.
          fontFamily: "inherit",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster, toast };
