"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";

export function Providers({ dir, children }: { dir: "rtl" | "ltr"; children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      // The theme script only has to run from the server HTML. Rendered again on the client (e.g. on a
      // language switch) React warns about it, so there it's inert.
      scriptProps={{ type: typeof window === "undefined" ? "text/javascript" : "text/plain" }}
    >
      <DirectionProvider direction={dir}>
        <MotionConfig reducedMotion="user">
          {children}
        </MotionConfig>
      </DirectionProvider>
    </ThemeProvider>
  );
}
