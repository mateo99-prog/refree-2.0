/** Only open links that belong to the providers RefFlow explicitly supports. */
export function safeFbclmLink(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return undefined;
    const host = url.hostname.toLowerCase();
    if (host === "fbclm.net" || host === "www.fbclm.net") return url.href;
    // Older designations may contain a Google search link instead of a match ID.
    if ((host === "google.com" || host === "www.google.com") && url.pathname === "/search") return url.href;
  } catch { /* Invalid or relative URL. */ }
  return undefined;
}
