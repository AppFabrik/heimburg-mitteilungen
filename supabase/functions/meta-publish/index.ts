import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://appfabrik.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const env = (key: string) => Deno.env.get(key) || "";
const base = env("SUPABASE_URL");
const service = env("SUPABASE_SERVICE_ROLE_KEY");
const enc = new TextEncoder();
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(base + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const raw = await response.text();
  let data: any = null; try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) throw new Error(typeof data === "object" ? data?.message || data?.hint || "Datenbankfehler" : "Datenbankfehler");
  return data;
}
async function authenticatedEditor(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) throw new Error("Anmeldung erforderlich");
  const auth = await fetch(base + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: "Bearer " + jwt } });
  if (!auth.ok) throw new Error("Sitzung ungültig");
  const user = await auth.json();
  const editors = await rest("admin_users?select=user_id&user_id=eq." + encodeURIComponent(user.id) + "&limit=1");
  if (!Array.isArray(editors) || editors.length !== 1) throw new Error("Keine Redaktionsberechtigung");
  return user;
}
function decodeB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function decryptToken(value: string) {
  const [version, ivText, cipherText] = String(value || "").split(".");
  if (version !== "v1" || !ivText || !cipherText) throw new Error("Gespeichertes Meta-Token hat ein unbekanntes Format");
  const raw = env("META_TOKEN_ENCRYPTION_KEY");
  if (!raw) throw new Error("Meta-Verschlüsselungsschlüssel fehlt");
  const keyBytes = decodeB64(raw);
  if (keyBytes.length !== 32) throw new Error("Meta-Verschlüsselungsschlüssel ist ungültig");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decodeB64(ivText) }, key, decodeB64(cipherText));
  return new TextDecoder().decode(clear);
}
async function graphPost(path: string, token: string, params: Record<string, string>) {
  const body = new URLSearchParams({ ...params, access_token: token });
  const response = await fetch("https://graph.facebook.com/v24.0/" + path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(data.error?.message || "Meta-Veröffentlichung fehlgeschlagen");
  return data;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "POST erforderlich" }, 405);
  try {
    await authenticatedEditor(req);
    const input = await req.json();
    const table = input.table === "news_posts" ? "news_posts" : input.table === "important_notices" ? "important_notices" : "";
    const id = String(input.id || "");
    if (!table || !/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Ungültiger Beitrag" }, 400);
    const fields = table === "news_posts" ? "id,title,teaser,body,image_path,status,social_publish,social_facebook_post_id,social_instagram_media_id,social_instagram_container_id,social_publish_state" : "id,title,body,image_path,status,social_publish,social_facebook_post_id,social_instagram_media_id,social_instagram_container_id,social_publish_state";
    const rows = await rest(table + "?select=" + fields + "&id=eq." + encodeURIComponent(id) + "&limit=1");
    if (!Array.isArray(rows) || rows.length !== 1) return reply({ error: "Beitrag nicht gefunden" }, 404);
    const post = rows[0];
    if (post.status !== "published") return reply({ error: "Der Beitrag muss zuerst im Mitteilungsportal veröffentlicht werden." }, 409);
    if (!post.social_publish) return reply({ success: true, skipped: true, message: "Social Media ist für diesen Beitrag nicht aktiviert." });
    if (!post.image_path) {
      await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_publish_state: "failed", social_publish_error: "Für die gemeinsame Veröffentlichung auf Instagram wird ein Bild benötigt." }) });
      return reply({ error: "Für die Veröffentlichung auf Facebook und Instagram wird ein Bild benötigt. Bitte zuerst ein Bild zum Beitrag hinzufügen." }, 422);
    }
    const connections = await rest("meta_connections?select=provider,account_id,account_name,encrypted_access_token&provider=in.(facebook,instagram)");
    const facebook = (connections || []).find((x: any) => x.provider === "facebook");
    const instagram = (connections || []).find((x: any) => x.provider === "instagram");
    if (!facebook || !instagram) return reply({ error: "Die Meta-Verbindung ist nicht vollständig. Bitte die Kontoverbindung durch die Kontoverwaltung prüfen lassen." }, 503);
    if (!String(facebook.account_name || "").toLowerCase().includes("heimburger ortschaftsrat") || !String(instagram.account_name || "").toLowerCase().includes("heimburginformation")) {
      return reply({ error: "Die gespeicherten Meta-Konten stimmen nicht mit den vorgesehenen Heimburg-Konten überein." }, 409);
    }
    const fbToken = await decryptToken(facebook.encrypted_access_token);
    const igToken = await decryptToken(instagram.encrypted_access_token);
    const imageUrl = base + "/storage/v1/object/public/mitteilungen-bilder/" + encodeURIComponent(post.image_path);
    const caption = [post.title, post.teaser, post.body].filter(Boolean).join("\n\n").slice(0, 2200);
    await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_publish_state: "pending", social_publish_error: null }) });

    let facebookId = post.social_facebook_post_id || null;
    let facebookError: string | null = null;
    if (!facebookId) {
      try {
        const fb = await graphPost(facebook.account_id + "/photos", fbToken, { url: imageUrl, caption, published: "true" });
        facebookId = String(fb.post_id || fb.id || "");
        if (!facebookId) throw new Error("Facebook hat keine Beitrags-ID zurückgegeben");
        await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_facebook_post_id: facebookId, social_facebook_published_at: new Date().toISOString() }) });
      } catch (error) { facebookError = error instanceof Error ? error.message : "Facebook-Veröffentlichung fehlgeschlagen"; }
    }

    let instagramId = post.social_instagram_media_id || null;
    let containerId = post.social_instagram_container_id || null;
    let instagramError: string | null = null;
    if (!instagramId) {
      try {
        if (!containerId) {
          const created = await graphPost(instagram.account_id + "/media", igToken, { image_url: imageUrl, caption });
          containerId = String(created.id || "");
          if (!containerId) throw new Error("Instagram hat keinen Mediencontainer zurückgegeben");
          await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_instagram_container_id: containerId }) });
        }
        const published = await graphPost(instagram.account_id + "/media_publish", igToken, { creation_id: containerId });
        instagramId = String(published.id || "");
        if (!instagramId) throw new Error("Instagram hat keine Beitrags-ID zurückgegeben");
        await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_instagram_media_id: instagramId, social_instagram_published_at: new Date().toISOString() }) });
      } catch (error) { instagramError = error instanceof Error ? error.message : "Instagram-Veröffentlichung fehlgeschlagen"; }
    }

    const complete = Boolean(facebookId && instagramId);
    const partial = Boolean(facebookId || instagramId);
    const errors = [facebookError ? "Facebook: " + facebookError : "", instagramError ? "Instagram: " + instagramError : ""].filter(Boolean);
    const state = complete ? "published" : partial ? "partial" : "failed";
    await rest(table + "?id=eq." + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ social_publish_state: state, social_publish_error: errors.join(" | ") || null }) });
    return reply({ success: complete, state, facebook: { published: Boolean(facebookId), error: facebookError }, instagram: { published: Boolean(instagramId), error: instagramError }, message: complete ? "Auf Facebook und Instagram veröffentlicht." : partial ? "Teilweise veröffentlicht. Bereits erfolgreiche Kanäle werden bei einem erneuten Versuch nicht doppelt veröffentlicht." : "Die Veröffentlichung auf Social Media ist fehlgeschlagen." }, complete ? 200 : 502);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Interner Fehler" }, 400);
  }
});