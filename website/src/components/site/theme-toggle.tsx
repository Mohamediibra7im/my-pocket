"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRef } from "react";
import { flushSync } from "react-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
  { value: "system", Icon: Monitor },
] as const;

/** Light, dark or the device's choice. The new theme grows out of the button as a circle. */
export function ThemeToggle() {
  const t = useTranslations("nav");
  const { theme, setTheme } = useTheme();
  const trigger = useRef<HTMLButtonElement>(null);

  function choose(next: string) {
    const root = document.documentElement;
    const resolved = next === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : next;
    const changes = root.classList.contains("dark") !== (resolved === "dark");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!changes || reduce || !document.startViewTransition) return setTheme(next);

    const box = trigger.current?.getBoundingClientRect();
    const x = box ? box.left + box.width / 2 : innerWidth / 2;
    const y = box ? box.top + box.height / 2 : 0;
    root.style.setProperty("--vt-x", `${x}px`);
    root.style.setProperty("--vt-y", `${y}px`);
    root.style.setProperty("--vt-r", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    root.classList.add("theme-vt");
    const vt = document.startViewTransition(() => {
      root.classList.toggle("dark", resolved === "dark");
      root.style.colorScheme = resolved;
      flushSync(() => setTheme(next));
    });
    vt.finished.finally(() => root.classList.remove("theme-vt"));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        aria-label={t("theme")}
        className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "relative text-foreground")}
      >
        <Sun className="size-[18px] transition-transform duration-500 dark:scale-0 dark:-rotate-90" />
        <Moon className="absolute size-[18px] scale-0 rotate-90 transition-transform duration-500 dark:scale-100 dark:rotate-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44 p-1.5">
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => choose(String(v))}>
          {options.map(({ value, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick className="gap-2.5 py-2 pe-8 whitespace-nowrap">
              <Icon className="size-4 text-muted-foreground" />
              {t(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
