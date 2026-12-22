import { base } from "../lib/db";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      disallow: [
        "/studio",
        "/auth/",
        "/account",
        "/tracking",
        "/saved",
        "/unlocked",
        "/event",
        "/api/",
      ],
    },
    sitemap: base + "/sitemap.xml",
  };
}
