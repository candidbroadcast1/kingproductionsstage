// Interest registered by visitors. Open to everyone, so it is rate limited per visitor.
import { db } from "../../lib/session.mjs";
const out = (d, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });
const str = (v, n) => String(v ?? "").trim().slice(0, n);
export default async req => {
  if (new URL(req.headers.get("origin") || "x:").host !== new URL(req.url).host) return out({ error: "origin" }, 403);
  const b = await req.json().catch(() => null) || {};
  const r = { project: str(b.project, 80), way: str(b.way, 20), choice: str(b.choice, 80), contact: str(b.contact, 100), note: str(b.note, 800), name: str(b.name, 60), company: str(b.company, 80), at: Date.now() };
  if (!r.contact || !r.project) return out({ error: "Add your email or phone." }, 400);
  await db().setJSON(`responses/${r.at}-${crypto.randomUUID().slice(0, 8)}`, r);
  return out({});
};
export const config = { path: "/api/respond", method: "POST", rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 5 } };
