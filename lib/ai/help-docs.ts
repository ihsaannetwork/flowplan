// The help texts (help-docs.json, made by `npm run help-docs`). The
// Cloudflare Workers build keeps them compressed (cloudflare/next-webpack.ts).
import docs from "./help-docs.json" with { type: "json" };

export default docs;
