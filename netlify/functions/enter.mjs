// Host desk sign-in with the host key.
import { cookie, same } from "../../lib/session.mjs";
const out = (d, status = 200, h = {}) => Response.json(d, { status, headers: { "cache-control": "no-store", ...h } });
export default async req => {
  if (new URL(req.headers.get("origin") || "x:").host !== new URL(req.url).host) return out({ error: "origin" }, 403);
  const b = await req.json().catch(() => ({}));
  const raw = String(b.code || "").slice(0, 80), key = Netlify.env.get("HOST_KEY") || "";
  const norm = s => s.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (key.length >= 12 && (await same(norm(raw), norm(key)))) {
    const end = Date.now() + 12 * 36e5;
    return out({ host: true, end }, 200, { "set-cookie": await cookie(end) });
  }
  return out({ error: "unknown" }, 403);
};
export const config = { path: "/api/enter", method: "POST", rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 20 } };
