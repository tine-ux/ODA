// Ukens middager: liten tjener på Cloudflare Workers.
// Viser appen, tar seg av innloggingen hos Oda og leser bilder med Cloudflares AI-modeller.
import { DurableObject } from "cloudflare:workers";
import page from "./index.html";

const ODA = {
  mcp: "https://oda.com/mcp",
  authorize: "https://oda.com/o/authorize/",
  token: "https://oda.com/o/token/",
  register: "https://oda.com/o/register/",
  revoke: "https://oda.com/o/revoke_token/",
};
const TOOLS = ["product_search", "get_cart", "manipulate_cart"]; // appen får ikke gjøre noe annet
// Prøves i rekkefølge, i tilfelle Cloudflare fjerner en modell
const MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/mistralai/mistral-small-3.1-24b-instruct", "@cf/qwen/qwen3.8-27b"];
const DAYS = 60; // så lenge varer en ubrukt innlogging

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const sha = s => crypto.subtle.digest("SHA-256", enc.encode(s));
const json = (d, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });
const fail = (code, status, message = "") => json({ error: { code, message } }, status);
const cookie = (req, name) => (req.headers.get("cookie") || "").split(/;\s*/).find(c => c.startsWith(name + "="))?.slice(name.length + 1);
const setCookie = (name, value, age) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
class Fault extends Error { constructor(code, message) { super(message || code); this.code = code; } }

/* ---------- Hvelvet: tar vare på innloggingen, kryptert ---------- */
// Nøkkelen finnes bare i informasjonskapselen i nettleseren. Selve tilgangen ligger bare her.
export class Vault extends DurableObject {
  #busy = null;
  async #key(sid) { return crypto.subtle.importKey("raw", await sha("nokkel:" + sid), "AES-GCM", false, ["encrypt", "decrypt"]); }
  async save(sid, tokens) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.#key(sid), enc.encode(JSON.stringify(tokens)));
    await this.ctx.storage.put("t", { iv: b64(iv), data: b64(data) });
    await this.ctx.storage.setAlarm(Date.now() + DAYS * 864e5);
  }
  async #load(sid) {
    const v = await this.ctx.storage.get("t"); if (!v) return null;
    try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(v.iv) }, await this.#key(sid), unb64(v.data)))); } catch { return null; }
  }
  async exists(sid) { return !!(await this.#load(sid)); }
  // Gir gyldig tilgang, og fornyer den ved behov. Bare én fornying om gangen.
  async access(sid, rejected) {
    if (this.#busy) await this.#busy.catch(() => {});
    const t = await this.#load(sid); if (!t) return null;
    if (t.access !== rejected && t.expires > Date.now() + 60e3) return t.access;
    if (!t.refresh) { await this.clear(); return null; }
    this.#busy = (async () => {
      const r = await fetch(ODA.token, { method: "POST", headers: { accept: "application/json" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh, client_id: t.client, resource: ODA.mcp }) });
      if (r.status === 400 || r.status === 401) { await this.clear(); return null; }
      if (!r.ok) throw new Error("oda_utilgjengelig");
      const n = pack(await r.json(), t.client, t.refresh); await this.save(sid, n); return n.access;
    })();
    try { return await this.#busy; } finally { this.#busy = null; }
  }
  async close(sid) {
    const t = await this.#load(sid); await this.clear();
    if (t) await fetch(ODA.revoke, { method: "POST", body: new URLSearchParams({ token: t.refresh || t.access, client_id: t.client }) }).catch(() => {});
  }
  async clear() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async alarm() { await this.ctx.storage.deleteAll(); }
  // Appen registrerer seg hos Oda én gang per adresse
  async client(redirect, renew) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const old = !renew && await this.ctx.storage.get("c:" + redirect); if (old) return old;
      const r = await fetch(ODA.register, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ client_name: "Ukens middager", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "mcp" }) }).catch(() => null);
      const id = r?.ok ? (await r.json().catch(() => null))?.client_id : null;
      if (id) await this.ctx.storage.put("c:" + redirect, id); else console.log("Registrering hos Oda feilet", r?.status);
      return id || null;
    });
  }
}
const pack = (t, client, oldRefresh) => ({ access: t.access_token, refresh: t.refresh_token || oldRefresh || null, expires: Date.now() + (Number(t.expires_in) || 3600) * 1000, client });
const vault = async (env, sid) => env.VAULT.get(env.VAULT.idFromName(b64(await sha("id:" + sid))));

/* ---------- Innlogging ---------- */
async function login(req, env, url) {
  const redirect = url.origin + "/tilbake";
  const client = await env.VAULT.get(env.VAULT.idFromName("klient")).client(redirect, url.searchParams.has("ny"));
  if (!client) return Response.redirect(url.origin + "/#feil-innlogging", 302);
  const state = random(24), verifier = random(48), step = /^[0-3]$/.test(url.searchParams.get("til")) ? url.searchParams.get("til") : "0";
  const to = new URL(ODA.authorize);
  to.search = new URLSearchParams({ response_type: "code", client_id: client, redirect_uri: redirect, scope: "mcp", state, code_challenge: b64(await sha(verifier)), code_challenge_method: "S256", resource: ODA.mcp });
  return new Response(null, { status: 302, headers: { location: to.href, "cache-control": "no-store", "set-cookie": setCookie("__Host-inn", [state, verifier, client, step].map(encodeURIComponent).join("|"), 900) } });
}
async function callback(req, env, url) {
  const [state, verifier, client, step] = (cookie(req, "__Host-inn") || "").split("|").map(decodeURIComponent);
  const back = (hash, extra) => { const h = new Headers({ location: "/#" + hash, "cache-control": "no-store" }); h.append("set-cookie", setCookie("__Host-inn", "", 0)); if (extra) h.append("set-cookie", extra); return new Response(null, { status: 302, headers: h }); };
  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) return back(url.searchParams.get("error") === "access_denied" ? "avbrutt" : "feil-innlogging");
  const r = await fetch(ODA.token, { method: "POST", headers: { accept: "application/json" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: url.origin + "/tilbake", client_id: client, code_verifier: verifier, resource: ODA.mcp }) }).catch(() => null);
  const t = r?.ok ? await r.json().catch(() => null) : null;
  if (!t?.access_token) { console.log("Innlogging hos Oda feilet", r?.status); return back("feil-innlogging"); }
  const sid = random(32);
  await (await vault(env, sid)).save(sid, pack(t, client));
  return back("steg-" + step, setCookie("__Host-okt", sid, DAYS * 86400));
}

/* ---------- Odas MCP-tjeneste ---------- */
async function answer(res, id) { // svaret kommer som JSON eller som hendelser
  if (!(res.headers.get("content-type") || "").includes("event-stream")) return res.json();
  const rd = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
  for (;;) {
    const { value, done } = await rd.read(); buf += (value || "").replace(/\r/g, ""); if (done) buf += "\n\n";
    let i; while ((i = buf.indexOf("\n\n")) >= 0) {
      const data = buf.slice(0, i).split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n"); buf = buf.slice(i + 2);
      if (data) { const m = JSON.parse(data); if (m.id === id) { rd.cancel().catch(() => {}); return m; } }
    }
    if (done) throw new Fault("server_unavailable");
  }
}
async function oda(token, tool, input) {
  const h = { authorization: "Bearer " + token, "content-type": "application/json", accept: "application/json, text/event-stream" };
  const send = async body => {
    let r; try { r = await fetch(ODA.mcp, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", ...body }) }); } catch { throw new Fault("server_unavailable"); }
    if (r.ok) return r;
    console.log("Oda svarte", r.status, body.method);
    throw new Fault(r.status === 401 ? "expired" : r.status === 429 ? "rate_limited" : r.status >= 500 ? "server_unavailable" : "upstream_error");
  };
  const first = await send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ukens-middager", version: "1.0" } } });
  const hello = await answer(first, 1); if (hello.error) throw new Fault("upstream_error", hello.error.message);
  const s = first.headers.get("mcp-session-id"); if (s) h["mcp-session-id"] = s;
  h["mcp-protocol-version"] = hello.result.protocolVersion;
  await (await send({ method: "notifications/initialized" })).body?.cancel();
  const m = await answer(await send({ id: 2, method: "tools/call", params: { name: tool, arguments: input } }), 2);
  const text = m.result?.content?.find(c => c.type === "text")?.text;
  if (m.error || m.result?.isError) throw new Fault("tool_error", m.error?.message || text || "");
  if (m.result.structuredContent) return m.result.structuredContent;
  try { return JSON.parse(text); } catch { return text ?? null; }
}

/* ---------- Bilder og oppskrifter ---------- */
async function think(env, prompt, images) {
  const content = [{ type: "text", text: prompt }, ...images.map(url => ({ type: "image_url", image_url: { url } }))];
  let last;
  for (const model of MODELS) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: "user", content: images.length ? content : prompt }], max_tokens: 12000, temperature: 0.2 });
      const out = r?.choices?.[0]?.message?.content ?? r?.response;
      if (out) return typeof out === "string" ? out : JSON.stringify(out);
      last = "tomt svar";
    } catch (e) {
      last = String(e?.message || e); console.log("Modell feilet", model, last);
      if (/4006|neurons|daily free/i.test(last)) throw new Fault("quota"); // dagskvoten er brukt opp, gjelder alle modellene
    }
  }
  throw new Fault("ai_failed", last);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), sid = cookie(req, "__Host-okt"), P = url.pathname;
    if (req.method === "GET") {
      if (P === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "content-security-policy": "frame-ancestors 'none'" } });
      if (P === "/logg-inn") return login(req, env, url);
      if (P === "/tilbake") return callback(req, env, url);
      if (P === "/api/status") return json({ app: "ukens-middager", oda: sid ? await (await vault(env, sid)).exists(sid) : false });
      return new Response("Fant ikke siden", { status: 404 });
    }
    if (req.method !== "POST" || req.headers.get("origin") !== url.origin) return fail("bad_request", 403);
    if (!sid) return fail("needs_login", 401);
    const v = await vault(env, sid);
    if (P === "/api/logg-ut") { await v.close(sid); return new Response("{}", { headers: { "content-type": "application/json", "set-cookie": setCookie("__Host-okt", "", 0) } }); }
    const body = await req.json().catch(() => null); if (!body) return fail("bad_request", 400);
    try {
      if (P === "/api/oda") {
        if (!TOOLS.includes(body.tool)) return fail("bad_request", 400);
        let t = await v.access(sid); if (!t) return fail("needs_login", 401);
        try { return json({ payload: await oda(t, body.tool, body.input || {}) }); }
        catch (e) { // utløpt tilgang avvises før noe er utført, så det er trygt å prøve én gang til
          if (e.code !== "expired") throw e;
          t = await v.access(sid, t); if (!t) return fail("needs_login", 401);
          return json({ payload: await oda(t, body.tool, body.input || {}) });
        }
      }
      if (P === "/api/les") {
        if (!(await v.exists(sid))) return fail("needs_login", 401); // så ingen andre bruker opp kvoten din
        const imgs = Array.isArray(body.images) ? body.images : [];
        if (typeof body.prompt !== "string" || body.prompt.length > 60000 || imgs.length > 10 || !imgs.every(i => /^data:image\/jpeg;base64,/.test(i) && i.length < 2e6)) return fail("bad_request", 400);
        return json({ text: await think(env, body.prompt, imgs) });
      }
      return fail("bad_request", 404);
    } catch (e) {
      if (e.code === "expired") return fail("needs_login", 401);
      if (!e.code) console.log("Feil", String(e));
      return fail(e.code || "server_unavailable", 502, e.code === "tool_error" ? e.message : "");
    }
  },
};
