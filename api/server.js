// Uganda Fiscal Platform — lightweight API service (deploys on Render).
// Serves live lead stats for ProcureGuard and accepts server-side lead posts.
// Reads use the Supabase service-role key (server-side only — never shipped to the browser).
const express = require("express");

const app = express();
app.use(express.json());

const PRODUCT = process.env.PRODUCT_SLUG || "procureguard";
const SUPABASE_URL = process.env.SUPABASE_URL || "https://vyrctsiyaihsysgpozdm.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_gIo704Cn8Kf7IAK3CReEGg_ZD_LJq6k";

// Basic permissive CORS so the Cloudflare Pages front-end can call this API.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (_req, res) =>
  res.json({ service: PRODUCT, ok: true, endpoints: ["/api/health", "/api/stats", "POST /api/leads"] })
);

app.get("/api/health", (_req, res) => res.json({ ok: true, product: PRODUCT, time: new Date().toISOString() }));

// Live count of leads captured for this product. Requires the service-role key.
app.get("/api/stats", async (_req, res) => {
  if (!SERVICE_KEY) return res.json({ product: PRODUCT, leads: null, note: "Set SUPABASE_SERVICE_ROLE_KEY in Render to enable live counts." });
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/fiscal_leads?product=eq.${encodeURIComponent(PRODUCT)}&select=id`, {
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, Prefer: "count=exact" },
    });
    const count = r.headers.get("content-range")?.split("/")?.[1] ?? "0";
    res.json({ product: PRODUCT, leads: Number(count), updated: new Date().toISOString() });
  } catch (e) {
    res.status(502).json({ error: "upstream", detail: String(e) });
  }
});

// Server-side lead insert (alternative to the direct-from-browser path).
app.post("/api/leads", async (req, res) => {
  const key = SERVICE_KEY || PUBLISHABLE_KEY;
  const body = { product: PRODUCT, kind: "lead", ...req.body };
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/fiscal_leads`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(body),
    });
    if (!r.ok) return res.status(r.status).json({ error: await r.text() });
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(502).json({ error: "upstream", detail: String(e) });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`${PRODUCT} API listening on ${PORT}`));
