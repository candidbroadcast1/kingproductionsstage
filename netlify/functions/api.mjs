import { db, isHost, noCookie } from "../../lib/session.mjs";
import seed from "../../lib/projects.mjs";
const out = (d, status = 200, h = {}) => Response.json(d, { status, headers: { "cache-control": "no-store", ...h } });
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const CH = 3 * 1048576, MAX = 32 * 1048576;
const all = async prefix => {
  const { blobs } = await db().list({ prefix });
  return (await Promise.all(blobs.map(async b => { const v = await db().get(b.key, { type: "json" }); return v && { ...v, id: b.key.slice(prefix.length) }; }))).filter(Boolean);
};
const projects = async () => { const d = { ...seed }; for (const { id, ...p } of await all("projects/")) d[id] = p; return d; };
const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => A[b & 31]).join("");
const ID = /^[a-z0-9-]{1,60}$/, VID = /^[0-9A-Z]{16}$/;

async function video(req, id) {
  const m = VID.test(id) ? await db().get(`video/${id}/meta`, { type: "json" }) : null;
  if (!m) return out({ error: "Not found" }, 404);
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") || ""), h = { "content-type": m.type, "accept-ranges": "bytes", "cache-control": "private, max-age=600" };
  const part = n => db().get(`video/${id}/${n}`, { type: "arrayBuffer" });
  if (!r) {
    let n = 0; const N = Math.ceil(m.size / CH);
    return new Response(new ReadableStream({ async pull(c) { if (n >= N) return c.close(); c.enqueue(new Uint8Array(await part(n++))); } }), { headers: h });
  }
  const a = +r[1]; if (a >= m.size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${m.size}` } });
  const n = Math.floor(a / CH), e = Math.min(r[2] ? +r[2] : m.size - 1, m.size - 1, (n + 1) * CH - 1);
  const buf = (await part(n)).slice(a - n * CH, e - n * CH + 1);
  return new Response(buf, { status: 206, headers: { ...h, "content-range": `bytes ${a}-${e}/${m.size}`, "content-length": String(buf.byteLength) } });
}

export default async req => {
  const u = new URL(req.url), [, , what, arg, arg2] = u.pathname.split("/");
  if (req.method !== "GET" && new URL(req.headers.get("origin") || "x:").host !== u.host) return out({ error: "origin" }, 403);
  if (what === "leave" && req.method === "POST") return out({}, 200, { "set-cookie": noCookie });
  const host = await isHost(req);

  if (req.method === "GET") {
    if (what === "video") return video(req, arg || "");
    if (what !== "state") return out({ error: "Not found" }, 404);
    const p = await projects();
    if (host) {
      const responses = await all("responses/");
      return out({ host: true, projects: p, responses: responses.sort((a, b) => b.at - a.at) });
    }
    for (const k in p) if (p[k].hidden) p[k] = { hidden: true };
    return out({ host: false, projects: p });
  }
  if (req.method !== "POST") return out({ error: "method" }, 405);

  if (!host) return out({ error: "Sign in to the host desk again." }, 403);
  if (what === "upload") {
    const n = +arg2; if (!VID.test(arg || "") || !(n >= 0 && n < Math.ceil(MAX / CH))) return out({ error: "upload" }, 400);
    const b = await req.arrayBuffer(); if (!b.byteLength || b.byteLength > CH) return out({ error: "size" }, 400);
    await db().set(`video/${arg}/${n}`, b); return out({});
  }
  const b = await req.json().catch(() => ({}));
  if (what === "video-new") return out({ id: newId(16), chunk: CH });
  if (what === "video-done") {
    if (!VID.test(b.id || "") || !["video/mp4", "video/webm"].includes(b.type) || !(b.size > 0 && b.size <= MAX)) return out({ error: "video" }, 400);
    await db().setJSON(`video/${b.id}/meta`, { type: b.type, size: +b.size }); return out({});
  }
  if (what === "project") {
    if (!ID.test(b.id || "")) return out({ error: "id" }, 400);
    const d = b.data || {}, o = {}, T = { title: 60, lead: 120, text: 2000, kind: 12, stage: 12, launch: 600, video: 16 };
    for (const k in T) if (k in d) o[k] = str(d[k], T[k]);
    if ("expect" in d) o.expect = (Array.isArray(d.expect) ? d.expect : []).slice(0, 4).map(x => str(x, 120));
    if ("hidden" in d) o.hidden = !!d.hidden; if ("n" in d) o.n = +d.n || 0; if ("live" in d) o.live = d.live ? +d.live : null;
    if (o.video && !VID.test(o.video)) return out({ error: "video" }, 400);
    await db().setJSON("projects/" + b.id, { ...((await projects())[b.id] || {}), ...o }); return out({});
  }
  return out({ error: "Not found" }, 404);
};
export const config = { path: "/api/*", excludedPath: ["/api/enter", "/api/respond"] };
