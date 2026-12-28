// A JSON file as a module that keeps it compressed in the Worker bundle
// (cloudflare/next-webpack.ts).
const { gzipSync } = require("node:zlib");

module.exports = function gzipJson(source) {
  const data = gzipSync(source, { level: 9 }).toString("base64");
  return `import { gunzipSync } from "node:zlib";\nexport default JSON.parse(gunzipSync(Buffer.from("${data}", "base64")).toString("utf8"));\n`;
};
