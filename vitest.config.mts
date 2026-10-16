import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], env: { ENCRYPTION_KEY: "a".repeat(64), JIRA_CLIENT_ID: "cid", JIRA_CLIENT_SECRET: "sec", NOTION_CLIENT_ID: "nid", NOTION_CLIENT_SECRET: "nsec" } },
});
