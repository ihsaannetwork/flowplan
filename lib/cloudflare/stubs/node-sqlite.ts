// node:sqlite in the Cloudflare Workers build: there is no SQLite there.
export class DatabaseSync {
  constructor() {
    throw new Error("SQLite is not part of the Cloudflare Workers build; PostgreSQL through Hyperdrive is used.");
  }
}
