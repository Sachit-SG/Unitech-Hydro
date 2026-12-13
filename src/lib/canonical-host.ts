/** Primary public hostname — used for SEO, sitemap, and redirects. */
export const CANONICAL_HOST = "unitechhydropower.com.np";

/** Hostnames that should 308-redirect to the canonical site. */
const ALTERNATE_HOSTS = new Set([
  "www.unitechhydropower.com.np",
  "unitechhydropower.com",
  "www.unitechhydropower.com",
]);

export function getRequestHost(request: Request): string | null {
  const raw = request.headers.get("host");
  if (!raw) return null;
  return raw.split(":")[0]?.toLowerCase() ?? null;
}

export function isAlternateHost(host: string | null): boolean {
  return host != null && ALTERNATE_HOSTS.has(host);
}

/**
 * workers.dev addresses (the Worker's default and per-version preview URLs) sit
 * outside anything configured for the custom domain, such as Cloudflare Access.
 * The admin area must never be reachable through them.
 */
export function isWorkersDevHost(host: string | null): boolean {
  return host != null && (host === "workers.dev" || host.endsWith(".workers.dev"));
}
