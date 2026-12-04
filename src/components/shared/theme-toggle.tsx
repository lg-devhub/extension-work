"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { isDark, isMounted, toggleTheme } = useTheme();

  const label = isMounted
    ? isDark
      ? "Ativar modo claro"
      : "Ativar modo escuro"
    : "Alternar tema";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded border border-border bg-surface text-text-secondary transition-colors hover:bg-surface-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className
      )}
    >
      <Sun
        className={cn(
          "h-4 w-4 transition-all duration-300",
          isMounted && isDark
            ? "rotate-0 scale-100 opacity-100 text-warning"
            : "rotate-90 scale-0 opacity-0 absolute"
        )}
        aria-hidden="true"
      />
      <Moon
        className={cn(
          "h-4 w-4 transition-all duration-300",
          !isMounted || !isDark
            ? "rotate-0 scale-100 opacity-100"
            : "-rotate-90 scale-0 opacity-0 absolute"
        )}
        aria-hidden="true"
      />
    </button>
  );
}
