// The help texts (help-docs.json, made by `npm run help-docs`). The
// Cloudflare Workers build keeps them compressed (cloudflare/next-webpack.ts).
// Shown in the app (the help search and "Ask AI"), so the texts carry the
// name the app shows itself by and the current default colours, as
// translate() does for the interface (lib/i18n.ts brandText): the old
// Flowplan blue and its dark value become IHSAAN Blue and its dark value.
import { brandText } from "../i18n";
import docs from "./help-docs.json" with { type: "json" };

const deep = (value: unknown): unknown =>
  typeof value === "string"
    ? brandText(value).replaceAll("#4146e6", "#0a3463").replaceAll("#8f93ff", "#e1d7eb")
    : Array.isArray(value)
      ? value.map(deep)
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v)]))
        : value;

export default deep(docs) as typeof docs;
