import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are built ahead of time and the site does not use ISR, so no cache bucket is needed.
export default defineCloudflareConfig({});
