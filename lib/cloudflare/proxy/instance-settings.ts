// What the proxy's policy reads of the instance settings in the Workers
// build. The mail client does not run there.
import { singleQuery } from "../context";

export async function instanceSettings() {
  const [row] = await singleQuery<{ value: string }>("SELECT value FROM instance_settings WHERE key='googleEmbeds'");
  return { googleEmbeds: row ? JSON.parse(row.value) !== false : true, mailClient: false };
}
