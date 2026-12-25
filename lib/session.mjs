// Signed session cookies for the host desk. Visitors need no session.
import { getStore } from "@netlify/blobs";
const enc = new TextEncoder();
const env = k => globalThis.Netlify?.env.get(k) || "";
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
async function sign(body) {
  const secret = env("SESSION_SECRET");
  if (secret.length < 24) throw Error("SESSION_SECRET is missing");
  // Host sessions are tied to HOST_KEY, so changing the key signs every host out.
  const key = await crypto.subtle.importKey("raw", enc.encode(secret + "|" + env("HOST_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
}
export async function same(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i];
  return d === 0;
}
export const db = () => getStore({ name: "stage", consistency: "strong" });
export async function cookie(end) {
  const body = `h.host.${end}`;
  const age = Math.max(0, Math.floor((end - Date.now()) / 1000));
  return `kps=${body}.${await sign(body)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
}
export const noCookie = "kps=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
// True when the request carries a valid host session.
export async function isHost(req) {
  const v = /(?:^|;\s*)kps=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1];
  if (!v) return false;
  const [t, id, end, mac] = v.split(".");
  if (!mac || t !== "h" || !(+end > Date.now())) return false;
  return same(mac, await sign(`${t}.${id}.${end}`));
}
