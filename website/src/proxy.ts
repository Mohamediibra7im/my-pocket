import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // OG/Twitter images are served as linked (/en/opengraph-image): crawlers don't follow redirects.
  matcher: "/((?!api|_next|_vercel|.*opengraph-image|.*twitter-image|.*\\..*).*)",
};
