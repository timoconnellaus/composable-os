// The parts checks' drawing of SelectScrollUpButton: a list longer than its room, scrolled down a little, so it can go up (stage 95).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { useEffect } from "react";

const COACHES = Array.from({ length: 20 }, (_, i) => `Coach ${i + 1}`);

export default function SelectScrollUpButtonPreview(_: { values: Record<string, string>; texts: Record<string, string> }) {
  // The list opens at its top; it is scrolled once it is on the page, so the button comes.
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      const viewport = document.querySelector("[data-radix-select-viewport]");
      if (viewport) viewport.scrollTop = 64;
      if (viewport || ++tries > 20) clearInterval(timer);
    }, 10);
    return () => clearInterval(timer);
  }, []);
  return (
    <Select open>
      {/* 128 inside the list's padding and border, as the library draws the button alone. */}
      <SelectTrigger className="w-[138px]">
        <SelectValue placeholder="Coach" />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-40">
        {COACHES.map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
