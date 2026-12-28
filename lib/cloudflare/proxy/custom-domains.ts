// Custom domains are not served by the Workers build. proxy.ts asks only for
// host names that are not the instance's own; none of them reaches the app.
import type { HostState } from "../../custom-domain-routing";

export async function hostState(): Promise<HostState> {
  return { status: "pending" };
}
