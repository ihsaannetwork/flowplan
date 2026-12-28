// What proxy.ts loads for features the Workers build does not have: CalDAV,
// CardDAV, sign-in through a reverse proxy, the mail client, the marketplace,
// the office server and booking pages.
const refused = async () => new Response("Not available on this instance.", { status: 501, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
export const handleCalDav = refused;
export const handleCardDav = refused;
export const proxySignInStep = async () => null;
export const proxyStepCookies = () => null;
export const mailClientConnectOrigins = (): string[] => [];
export const mailClientForcedOff = () => true;
export const marketplaceConfig = async () => null;
export const officeFrameOrigins = async (): Promise<string[]> => [];
export const websitesOf = async (): Promise<string[]> => [];
