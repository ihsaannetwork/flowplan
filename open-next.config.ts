// Cloudflare Workers build (docs/cloudflare-workers.md). No incremental
// cache: every answer of Flowplan depends on who asks.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default {
  ...defineCloudflareConfig(),
  buildCommand: "FLOWPLAN_CLOUDFLARE=1 FLOWPLAN_BUILD_CACHE=off next build --webpack",
};
