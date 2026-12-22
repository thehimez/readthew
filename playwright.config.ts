import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  use: { baseURL: "http://127.0.0.1:3168", channel: "chrome" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3168",
    url: "http://127.0.0.1:3168",
    env: {
      NEXT_PUBLIC_SITE_URL: "http://localhost:3168",
      NEXT_PUBLIC_SUPABASE_URL: "",
      W_LOCAL_LOGIN: "0",
      W_TEST_FIXTURES: "1",
    },
  },
});
