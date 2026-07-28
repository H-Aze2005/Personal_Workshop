"use client";

import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

// Theme lives in a cookie, read server-side in app/layout.tsx to put `dark` on
// <html> during SSR. Same approach as currency-toggle.tsx, and the reason there's
// no flash of the wrong theme: the correct class is in the very first HTML byte,
// which a localStorage-based toggle can't manage.
export function ThemeToggle({ value }: { value: "light" | "dark" }) {
  const router = useRouter();
  const next = value === "dark" ? "light" : "dark";

  function toggle() {
    document.cookie = `theme=${next};path=/;max-age=31536000;samesite=lax`;
    // Apply immediately so the switch feels instant, then re-render server-side
    // so the cookie and the DOM can't drift apart.
    document.documentElement.classList.toggle("dark", next === "dark");
    router.refresh();
  }

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {value === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
