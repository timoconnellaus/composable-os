import type { Principal } from "@composable-os/auth";
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Link } from "@tanstack/react-router";
import {
  Bell,
  Bookmark,
  LogOut,
  MailCheck,
  Mic,
  Plug,
  PlugZap,
  Repeat,
  SunMoon,
} from "lucide-react";
import { useState } from "react";
import { useAiOn } from "../lib/ai.ts";
import { authClient } from "../lib/auth-client.ts";
import { initials } from "../lib/format.ts";
import { ConfirmEmailDialog, useEmailStatus } from "./confirm-email.tsx";
import { type Theme, useTheme } from "./theme.tsx";

/**
 * A person's own preferences (stage 79 step 11, U15): in the account menu, not in Settings. Each
 * keeps its page and URL. `ai` ones are the assistant's: left out while AI is off (ADR 1800).
 */
export const PREFERENCES = [
  { to: "/settings/notifications", label: "Notifications", Icon: Bell, ai: false },
  { to: "/settings/voice", label: "Voice", Icon: Mic, ai: true },
  {
    to: "/settings/assistant-memory",
    label: "What your assistant remembers",
    Icon: Bookmark,
    ai: true,
  },
  { to: "/settings/assistant-routines", label: "My routines", Icon: Repeat, ai: true },
  { to: "/settings/integrations", label: "Your mailbox and calendar", Icon: PlugZap, ai: false },
  { to: "/settings/connected-apps", label: "Your connected apps", Icon: Plug, ai: false },
] as const;

export function UserMenu({
  principal,
  signOutUrl,
  confirmEmail = true,
  preferences = true,
  named = true,
}: {
  principal: Principal;
  /** Set when sign-out is a plain URL; otherwise Better Auth's API is used. */
  signOutUrl: string | null;
  /**
   * Offers confirming the account's email (`user.emailStatus`). False in a fixed-role account's
   * shell (stage 47), which makes no call its role is refused.
   */
  confirmEmail?: boolean;
  /** Links to the person's own preferences; false in a fixed-role account's small shell. */
  preferences?: boolean;
  /** The name beside the picture where there is room; false draws the picture alone. */
  named?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const aiOn = useAiOn();
  const emailStatus = useEmailStatus(confirmEmail);
  const [confirming, setConfirming] = useState(false);

  async function signOut() {
    // What this tab kept for a refresh (a program's unsaved change) is this person's alone.
    window.sessionStorage.clear();
    if (signOutUrl) {
      window.location.assign(signOutUrl);
      return;
    }
    await authClient.signOut();
    window.location.assign("/sign-in");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={named ? "gap-2 px-2" : "px-1 phone:h-11 phone:px-2"}
          data-testid="user-menu"
        >
          <Avatar className="size-7" aria-hidden={named ? undefined : true}>
            <AvatarFallback>{initials(principal.name)}</AvatarFallback>
          </Avatar>
          <span className={named ? "hidden text-sm @lg:inline" : "sr-only"}>{principal.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="grid">
          <span>{principal.name}</span>
          <span className="text-xs font-normal text-muted-foreground">{principal.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <SunMoon />
            Theme
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
              <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {preferences && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Your preferences
            </DropdownMenuLabel>
            {PREFERENCES.filter((p) => aiOn || !p.ai).map(({ to, label, Icon }) => (
              <DropdownMenuItem key={to} asChild>
                <Link to={to}>
                  <Icon />
                  {label}
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        )}
        <DropdownMenuSeparator />
        {emailStatus && !emailStatus.verified && (
          <DropdownMenuItem onSelect={() => setConfirming(true)}>
            <MailCheck />
            Confirm your email
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={signOut}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
      {confirmEmail ? (
        <ConfirmEmailDialog open={confirming} onClose={() => setConfirming(false)} />
      ) : null}
    </DropdownMenu>
  );
}
