import { notFound } from "next/navigation";

// Always a 404, so there's no instant navigation to check.
export const instant = false;

// Any unknown path under a locale renders that locale's not-found page.
export default function CatchAll() {
  notFound();
}
