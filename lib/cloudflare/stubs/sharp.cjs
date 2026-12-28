// The native sharp package in the Cloudflare Workers build.
module.exports = function sharp() {
  throw new Error("Image processing is not available on Cloudflare Workers.");
};
