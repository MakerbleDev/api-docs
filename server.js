/**
 * server.js — Makerble API Documentation Server
 *
 * Routes:
 *   GET /              → Scalar API docs UI (Makerble-branded, three-column layout)
 *   GET /openapi.yaml  → Raw OpenAPI 3.0 spec (for Scalar, external tools, etc.)
 *   ALL /mock/*        → Prism mock server proxy (safe sandbox for developers)
 *   GET /assets/*      → Brand assets (logo, favicon)
 *   GET /health        → Health check
 *
 * The Prism mock server is spawned as a child process on startup.
 */

import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { readFileSync, existsSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT       = process.env.PORT || 3000;
const PRISM_PORT = process.env.PRISM_PORT || 4010;
const SPEC_PATH  = join(__dirname, "openapi.yaml");
const LOGO_PNG    = readFileSync(join(__dirname, "assets", "makerble-logo.png"));
const FAVICON_PNG = readFileSync(join(__dirname, "assets", "favicon.png"));

// ─── Spawn Prism mock server ──────────────────────────────────────────────────

let prismProcess = null;

function startPrism() {
  const prismBin = join(__dirname, "node_modules", ".bin", "prism");
  if (!existsSync(prismBin)) {
    console.warn("Prism not found — mock server disabled");
    return;
  }

  prismProcess = spawn(prismBin, [
    "mock",
    SPEC_PATH,
    "--port", String(PRISM_PORT),
    "--host", "127.0.0.1",
  ], { stdio: ["ignore", "pipe", "pipe"] });

  prismProcess.stdout.on("data", (d) => {
    const line = d.toString().trim();
    if (line.includes("listening")) console.log(`[Prism] ${line}`);
  });
  prismProcess.stderr.on("data", (d) => {
    const line = d.toString().trim();
    // Only surface actual errors, not verbose per-request logs
    if (line.includes("error") || line.includes("Error")) console.error(`[Prism] ${line}`);
  });
  prismProcess.on("exit", (code) => {
    if (code !== 0 && code !== null) console.error(`[Prism] exited with code ${code}`);
  });

  console.log(`[Prism] Mock server starting on port ${PRISM_PORT}…`);
}

// ─── Express app ─────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", mock: `http://localhost:${PRISM_PORT}` });
});

// Raw spec — served with permissive CORS so Scalar CDN can fetch it
app.get("/openapi.yaml", (_req, res) => {
  res.setHeader("Content-Type", "text/yaml; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.sendFile(SPEC_PATH);
});

// Brand assets
app.get("/assets/makerble-logo.png", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("png").send(LOGO_PNG);
});
app.get(["/favicon.png", "/favicon.ico"], (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("png").send(FAVICON_PNG);
});

// Mock proxy — strip /mock prefix, forward to Prism
app.use("/mock", createProxyMiddleware({
  target: `http://127.0.0.1:${PRISM_PORT}`,
  changeOrigin: true,
  pathRewrite: { "^/mock": "" },
  on: {
    error: (_err, _req, res) => {
      res.status(503).json({
        error: "Mock server unavailable. It may still be starting up — try again in a moment.",
      });
    },
  },
}));

// Docs UI — served from root
app.get("/", (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(buildDocsPage());
});

// ─── Docs page builder ────────────────────────────────────────────────────────

function buildDocsPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Makerble API Reference</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet" />
  <style>
    /* ── Reset ─────────────────────────────────────── */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    /* ── Makerble token system ──────────────────────
       Matches the Makerble app (qa/app.makerble.com):
       Navy           #2d3e58  — headings, header text, code panel base
       Purple         #ac3898  — brand primary: active nav, eyebrows, accents
       Blue           #2f6fb0  — links, GET badges, param names
       Green          #22b573  — POST badges, success
       Red            #ee364a  — DELETE badges, required markers
       Orange         #ff771b  — PATCH/PUT badges
       Surface        #f5f7fa  — page / sidebar background
       Fonts          Quicksand for UI text, JetBrains Mono for code
    ──────────────────────────────────────────────── */

    :root {
      --brand-blue:    #2f6fb0;
      --brand-sky:     #508bbe;
      --brand-navy:    #2d3e58;
      --brand-navy-2:  #1f2d44;
      --brand-green:   #22b573;
      --brand-pink:    #ea409d;
      --brand-red:     #ee364a;
      --brand-orange:  #ff771b;
      --brand-purple:  #ac3898;
      --brand-violet:  #7e6cb0;
      --surface:       #ffffff;
      --surface-2:     #f2f4f7;
      --sidebar-bg:    #f7f8fa;
      --code-bg:       #1f2d44;
      --code-bg-2:     #18233a;
      --text-primary:  #2d3e58;
      --text-secondary: #4a5361;
      --text-muted:    #6b7584;
      --text-light:    #939393;
      --border:        #e3e7ec;
      --border-dark:   #d7dee7;
      --nav-text:      #4a5361;
      --nav-text-active: #ac3898;
      --font-sans: "Quicksand", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --font-mono: "JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, Consolas, monospace;
      --sidebar-w: 260px;
      --content-max: 720px;
      --panel-w: 380px;
      --topbar-h: 64px;
      --radius: 6px;
      --radius-lg: 10px;
    }

    html { scroll-behavior: smooth; }

    body {
      font-family: var(--font-sans);
      background: var(--surface);
      color: var(--text-primary);
      line-height: 1.6;
      font-size: 15px;
      font-weight: 500;
      -webkit-font-smoothing: antialiased;
    }

    code, pre, kbd, samp { font-family: var(--font-mono); font-weight: 400; }

    a { color: var(--brand-blue); }

    /* ── Layout shell ───────────────────────────── */

    .layout {
      display: grid;
      grid-template-columns: var(--sidebar-w) 1fr var(--panel-w);
      grid-template-rows: auto 1fr;
      min-height: 100vh;
    }

    /* ── Top bar (spans all columns) ─────────────── */

    .topbar {
      grid-column: 1 / -1;
      background: #fff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 0 24px;
      height: var(--topbar-h);
      border-bottom: 1px solid var(--border);
      box-shadow: 0 1px 3px rgba(45, 62, 88, 0.06);
      position: sticky;
      top: 0;
      z-index: 100;
    }

    .topbar-brand {
      display: flex;
      align-items: center;
      gap: 14px;
      text-decoration: none;
      flex-shrink: 0;
    }

    .topbar-logo {
      height: 34px;
      width: auto;
      display: block;
    }

    .topbar-name {
      font-size: 15px;
      font-weight: 600;
      color: var(--text-muted);
      padding-left: 14px;
      border-left: 1px solid var(--border-dark);
      line-height: 28px;
      white-space: nowrap;
    }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 18px;
    }

    .topbar-badge {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--brand-purple);
      background: rgba(172, 56, 152, 0.08);
      border: 1px solid rgba(172, 56, 152, 0.25);
      border-radius: 20px;
      padding: 3px 10px;
    }

    .topbar-link {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-primary);
      text-decoration: none;
      transition: color 0.15s;
      white-space: nowrap;
    }
    .topbar-link:hover { color: var(--brand-purple); }

    .mock-btn {
      font-size: 13px;
      font-weight: 700;
      color: #fff;
      background: var(--brand-purple);
      border: 1px solid var(--brand-purple);
      border-radius: 20px;
      padding: 6px 14px;
      text-decoration: none;
      transition: background 0.15s;
      cursor: pointer;
      white-space: nowrap;
    }
    .mock-btn:hover { background: #8f2e7e; border-color: #8f2e7e; }

    /* ── Sidebar ─────────────────────────────────── */

    .sidebar {
      background: var(--sidebar-bg);
      border-right: 1px solid var(--border);
      position: sticky;
      top: var(--topbar-h);
      height: calc(100vh - var(--topbar-h));
      overflow-y: auto;
      padding: 12px 0 40px;
      scrollbar-width: thin;
      scrollbar-color: var(--border-dark) transparent;
    }

    .sidebar::-webkit-scrollbar { width: 4px; }
    .sidebar::-webkit-scrollbar-track { background: transparent; }
    .sidebar::-webkit-scrollbar-thumb { background: var(--border-dark); border-radius: 2px; }

    .nav-section {
      margin-bottom: 2px;
    }

    .nav-section-label {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-primary);
      padding: 16px 20px 6px;
    }

    .nav-link {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 20px 6px 18px;
      font-size: 14px;
      font-weight: 500;
      color: var(--nav-text);
      text-decoration: none;
      transition: background 0.1s, color 0.1s;
      border-left: 3px solid transparent;
    }

    .nav-link:hover {
      background: var(--surface-2);
      color: var(--text-primary);
    }

    .nav-link.active {
      background: rgba(172, 56, 152, 0.07);
      color: var(--nav-text-active);
      font-weight: 700;
      border-left-color: var(--brand-purple);
    }

    .nav-method {
      font-family: var(--font-mono);
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.02em;
      border-radius: 3px;
      padding: 1px 0;
      width: 36px;
      text-align: center;
      flex-shrink: 0;
    }

    /* ── Main content column ─────────────────────── */

    .content {
      padding: 40px 48px 80px;
      min-width: 0;
      max-width: calc(var(--content-max) + 96px);
    }

    /* ── Right panel (code column) ───────────────── */

    .panel {
      background: var(--code-bg);
      position: sticky;
      top: var(--topbar-h);
      height: calc(100vh - var(--topbar-h));
      overflow-y: auto;
      padding: 0;
      border-left: 1px solid rgba(255,255,255,0.05);
      scrollbar-width: thin;
      scrollbar-color: rgba(255,255,255,0.1) transparent;
    }

    .panel::-webkit-scrollbar { width: 4px; }
    .panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); }

    .panel-intro {
      padding: 28px 24px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }

    .panel-intro h3 {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: rgba(255,255,255,0.55);
      margin-bottom: 12px;
    }

    .code-block {
      background: var(--code-bg-2);
      border-radius: var(--radius);
      padding: 14px 16px;
      font-family: var(--font-mono);
      font-size: 12px;
      line-height: 1.7;
      color: #d7e1ec;
      white-space: pre;
      overflow-x: auto;
      margin-bottom: 12px;
      border: 1px solid rgba(255,255,255,0.06);
    }

    .code-block .cm { color: #6a8fa8; }   /* comments */
    .code-block .k  { color: #7fb4e6; }   /* keywords */
    .code-block .s  { color: #8fcf8e; }   /* strings */
    .code-block .n  { color: #f0c97a; }   /* numbers */
    .code-block .kw { color: #f08bc8; }  /* special keywords */

    .panel-mock-note {
      margin: 0 24px 20px;
      padding: 10px 12px;
      background: rgba(34, 181, 115, 0.08);
      border: 1px solid rgba(34, 181, 115, 0.2);
      border-radius: var(--radius);
      font-size: 13px;
      color: rgba(255,255,255,0.75);
      line-height: 1.5;
    }

    .panel-mock-note strong { color: var(--brand-green); }

    /* ── Content typography ──────────────────────── */

    .section {
      margin-bottom: 64px;
      padding-bottom: 64px;
      border-bottom: 1px solid var(--border);
    }

    .section:last-child {
      border-bottom: none;
    }

    .section-eyebrow {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--brand-purple);
      margin-bottom: 8px;
    }

    .section-title {
      font-size: 28px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--text-primary);
      margin-bottom: 16px;
      line-height: 1.25;
    }

    .section-desc {
      font-size: 15px;
      color: var(--text-secondary);
      line-height: 1.7;
      max-width: 600px;
    }

    .section-desc p { margin-bottom: 12px; }
    .section-desc p:last-child { margin-bottom: 0; }

    .section-desc code {
      font-family: var(--font-mono);
      font-size: 13px;
      background: var(--surface-2);
      padding: 1px 6px;
      border-radius: 4px;
      color: var(--brand-blue);
      border: 1px solid var(--border);
    }

    /* ── Endpoint cards ──────────────────────────── */

    .endpoint-list {
      margin-top: 28px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .endpoint-card {
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      overflow: hidden;
      background: #fff;
      transition: box-shadow 0.15s;
    }

    .endpoint-card:hover {
      box-shadow: 0 2px 12px rgba(45,62,88,0.08);
      border-color: var(--border-dark);
    }

    .endpoint-header {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 16px 20px;
      cursor: pointer;
      user-select: none;
    }

    .method-badge {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      border-radius: 5px;
      padding: 3px 8px;
      flex-shrink: 0;
      margin-top: 1px;
      font-family: var(--font-mono);
    }

    .method-GET    { background: rgba(47,111,176,0.1);   color: #2f6fb0; border: 1px solid rgba(47,111,176,0.25); }
    .method-POST   { background: rgba(34,181,115,0.12);  color: #1a9068; border: 1px solid rgba(34,181,115,0.25); }
    .method-DELETE { background: rgba(238,54,74,0.1);    color: #c42236; border: 1px solid rgba(238,54,74,0.2); }
    .method-PATCH  { background: rgba(255,119,27,0.1);   color: #d4610d; border: 1px solid rgba(255,119,27,0.2); }
    .method-PUT    { background: rgba(255,172,36,0.12);  color: #a86b00; border: 1px solid rgba(255,172,36,0.25); }

    .endpoint-path {
      font-family: var(--font-mono);
      font-size: 14px;
      color: var(--text-primary);
      font-weight: 500;
      word-break: break-all;
    }

    .endpoint-summary {
      font-size: 13px;
      color: var(--text-muted);
      margin-top: 2px;
    }

    .endpoint-body {
      display: none;
      padding: 0 20px 20px;
      border-top: 1px solid var(--border);
    }

    .endpoint-body.open { display: block; }

    .endpoint-desc {
      font-size: 14px;
      color: var(--text-secondary);
      line-height: 1.7;
      padding: 14px 0 4px;
    }

    .endpoint-desc code {
      font-family: var(--font-mono);
      font-size: 12px;
      background: var(--surface-2);
      padding: 1px 5px;
      border-radius: 4px;
      color: var(--brand-blue);
    }

    .endpoint-desc table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      font-size: 13px;
    }

    .endpoint-desc th {
      text-align: left;
      font-weight: 600;
      color: var(--text-primary);
      padding: 6px 10px;
      background: var(--surface-2);
      border: 1px solid var(--border);
    }

    .endpoint-desc td {
      padding: 6px 10px;
      border: 1px solid var(--border);
      color: var(--text-secondary);
      vertical-align: top;
    }

    .endpoint-desc td code {
      background: var(--surface-2);
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 11px;
    }

    .endpoint-desc strong { color: var(--text-primary); }

    .endpoint-desc blockquote {
      border-left: 3px solid var(--brand-blue);
      padding: 8px 14px;
      margin: 10px 0;
      background: rgba(74,138,201,0.05);
      border-radius: 0 var(--radius) var(--radius) 0;
      font-size: 13px;
      color: var(--text-secondary);
    }

    .params-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      margin-top: 14px;
    }

    .params-table th {
      text-align: left;
      font-weight: 600;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      padding: 0 10px 6px 0;
      border-bottom: 1px solid var(--border);
    }

    .params-table td {
      padding: 8px 10px 8px 0;
      border-bottom: 1px solid var(--surface-2);
      vertical-align: top;
    }

    .param-name {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--brand-blue);
      font-weight: 500;
    }

    .param-type {
      font-size: 11px;
      color: var(--text-muted);
      font-family: var(--font-mono);
    }

    .param-required {
      font-size: 10px;
      font-weight: 600;
      color: var(--brand-red);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .param-desc { color: var(--text-secondary); }

    .subsection-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin: 18px 0 8px;
    }

    /* ── Info tables ────────────────────────────── */

    .info-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
      margin: 20px 0;
    }

    .info-table th {
      text-align: left;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-muted);
      padding: 8px 12px 8px 0;
      border-bottom: 2px solid var(--border);
    }

    .info-table td {
      padding: 9px 12px 9px 0;
      border-bottom: 1px solid var(--surface-2);
      color: var(--text-secondary);
      vertical-align: top;
    }

    .info-table td:first-child {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--brand-blue);
      white-space: nowrap;
    }

    /* ── Auth pill ──────────────────────────────── */

    .auth-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      background: rgba(171, 56, 151, 0.08);
      border: 1px solid rgba(171, 56, 151, 0.2);
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      color: var(--brand-purple);
      margin-bottom: 20px;
    }

    .auth-pill svg { width: 13px; height: 13px; }

    /* ── Callout boxes ──────────────────────────── */

    .callout {
      padding: 12px 16px;
      border-radius: var(--radius);
      font-size: 14px;
      margin: 16px 0;
      display: flex;
      gap: 10px;
      line-height: 1.55;
    }

    .callout-info    { background: rgba(74,138,201,0.08); border: 1px solid rgba(74,138,201,0.2); color: #1e4a7a; }
    .callout-tip     { background: rgba(34,181,115,0.08); border: 1px solid rgba(34,181,115,0.2); color: #0e5535; }
    .callout-warning { background: rgba(255,172,36,0.08); border: 1px solid rgba(255,172,36,0.25); color: #7a4a00; }

    .callout-icon { flex-shrink: 0; font-size: 16px; }

    /* ── Mock banner ────────────────────────────── */

    .mock-banner {
      background: linear-gradient(135deg, rgba(34,181,115,0.08) 0%, rgba(74,138,201,0.08) 100%);
      border: 1px solid rgba(34,181,115,0.25);
      border-radius: var(--radius-lg);
      padding: 20px 24px;
      margin-bottom: 32px;
      display: flex;
      align-items: flex-start;
      gap: 16px;
    }

    .mock-banner-icon {
      width: 40px;
      height: 40px;
      background: rgba(34,181,115,0.12);
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 20px;
    }

    .mock-banner h3 {
      font-size: 15px;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 4px;
    }

    .mock-banner p {
      font-size: 13px;
      color: var(--text-secondary);
      line-height: 1.5;
      margin-bottom: 8px;
    }

    .mock-url {
      font-family: var(--font-mono);
      font-size: 12px;
      background: rgba(255,255,255,0.7);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 5px 10px;
      color: var(--brand-blue);
      display: inline-block;
    }

    /* ── Responses ──────────────────────────────── */

    .response-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px solid var(--surface-2);
      font-size: 13px;
    }

    .response-code {
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 4px;
      flex-shrink: 0;
    }

    .response-2xx { background: rgba(34,181,115,0.1);  color: #1a9068; }
    .response-4xx { background: rgba(255,63,69,0.1);   color: #c92d33; }
    .response-5xx { background: rgba(255,119,27,0.1);  color: #d4610d; }

    .response-desc { color: var(--text-secondary); }

    /* ── Intro hero ─────────────────────────────── */

    .intro-hero {
      margin-bottom: 40px;
    }

    .version-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--brand-purple);
      border: 1px solid rgba(172,56,152,0.25);
      background: rgba(172,56,152,0.05);
      border-radius: 20px;
      padding: 3px 10px;
      margin-bottom: 16px;
    }

    .intro-hero h1 {
      font-size: 36px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--text-primary);
      line-height: 1.2;
      margin-bottom: 14px;
    }

    .intro-hero h1 span { color: var(--brand-purple); }

    .intro-hero p {
      font-size: 16px;
      color: var(--text-secondary);
      line-height: 1.7;
      max-width: 560px;
    }

    .quick-links {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 20px;
    }

    .quick-link {
      font-size: 13px;
      font-weight: 500;
      font-weight: 600;
      color: var(--brand-purple);
      text-decoration: none;
      padding: 6px 14px;
      border: 1px solid rgba(172,56,152,0.25);
      border-radius: 20px;
      background: rgba(172,56,152,0.04);
      transition: background 0.15s, border-color 0.15s;
    }

    .quick-link:hover {
      background: rgba(172,56,152,0.1);
      border-color: rgba(172,56,152,0.45);
    }

    /* ── Responsive ─────────────────────────────── */

    @media (max-width: 1100px) {
      .layout {
        grid-template-columns: var(--sidebar-w) 1fr;
        grid-template-rows: auto 1fr;
      }
      .panel { display: none; }
    }

    @media (max-width: 960px) {
      .topbar-link, .topbar-badge { display: none; }
    }

    @media (max-width: 760px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { display: none; }
      .content { padding: 24px 16px 60px; }
      .content code { overflow-wrap: anywhere; }
      .info-table td:first-child { white-space: normal; }
      .info-table, .params-table, .endpoint-desc table { display: block; overflow-x: auto; }
      .topbar { padding: 0 16px; }
      .topbar-logo { height: 28px; }
      .topbar-name { display: none; }
    }
  </style>
</head>
<body>
  <div class="layout">

    <!-- Top bar -->
    <header class="topbar">
      <a href="/" class="topbar-brand">
        <img class="topbar-logo" src="/assets/makerble-logo.png" alt="Makerble" width="141" height="34" />
        <span class="topbar-name">API Reference</span>
      </a>
      <div class="topbar-right">
        <span class="topbar-badge">API v2</span>
        <a href="/openapi.yaml" class="topbar-link" target="_blank">OpenAPI spec ↗</a>
        <a href="/mock" class="mock-btn" id="mockBtnTop">Try mock API</a>
        <a href="https://discover.makerble.com" class="topbar-link" target="_blank">Makerble.com ↗</a>
      </div>
    </header>

    <!-- Left sidebar navigation -->
    <nav class="sidebar" id="sidebar">
      <div class="nav-section">
        <div class="nav-section-label">Getting started</div>
        <a href="#introduction"    class="nav-link active">Introduction</a>
        <a href="#authentication"  class="nav-link">Authentication</a>
        <a href="#pagination"      class="nav-link">Pagination</a>
        <a href="#rate-limits"     class="nav-link">Rate limits</a>
        <a href="#terminology"     class="nav-link">Terminology</a>
        <a href="#mock-server"     class="nav-link">Mock server</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Core resources</div>
        <a href="#organisations"   class="nav-link"><span class="nav-method method-GET">GET</span>Organisations</a>
        <a href="#projects"        class="nav-link"><span class="nav-method method-GET">GET</span>Projects</a>
        <a href="#saved-filters"   class="nav-link"><span class="nav-method method-POST">POST</span>Saved Filters</a>
        <a href="#albums"          class="nav-link"><span class="nav-method method-GET">GET</span>Albums (Portfolios)</a>
        <a href="#toolkits"        class="nav-link"><span class="nav-method method-GET">GET</span>Toolkits</a>
        <a href="#progress-boards" class="nav-link"><span class="nav-method method-POST">POST</span>Progress Boards</a>
        <a href="#signup-pages"    class="nav-link"><span class="nav-method method-POST">POST</span>Signup Pages</a>
        <a href="#users"           class="nav-link"><span class="nav-method method-POST">POST</span>Users</a>
        <a href="#teams"           class="nav-link"><span class="nav-method method-PATCH">PATCH</span>Teams</a>
        <a href="#contacts"        class="nav-link"><span class="nav-method method-POST">POST</span>Contacts</a>
        <a href="#contact-forms"   class="nav-link"><span class="nav-method method-GET">GET</span>Contact Bio Forms</a>
        <a href="#custom-tables"   class="nav-link"><span class="nav-method method-POST">POST</span>Custom Tables</a>
        <a href="#cases"           class="nav-link"><span class="nav-method method-POST">POST</span>Cases</a>
        <a href="#audio-notes"     class="nav-link"><span class="nav-method method-POST">POST</span>Audio Notes</a>
        <a href="#tasks"           class="nav-link"><span class="nav-method method-POST">POST</span>Tasks</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Surveys &amp; stories</div>
        <a href="#surveys"         class="nav-link"><span class="nav-method method-GET">GET</span>Surveys</a>
        <a href="#stories"         class="nav-link"><span class="nav-method method-POST">POST</span>Stories</a>
        <a href="#labels"          class="nav-link"><span class="nav-method method-GET">GET</span>Labels</a>
        <a href="#story-metrics"   class="nav-link"><span class="nav-method method-GET">GET</span>Story Metrics</a>
        <a href="#media-gallery"   class="nav-link"><span class="nav-method method-GET">GET</span>Media Gallery</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Impact framework</div>
        <a href="#changes"         class="nav-link"><span class="nav-method method-GET">GET</span>Changes</a>
        <a href="#versions"        class="nav-link"><span class="nav-method method-GET">GET</span>Versions</a>
        <a href="#access-logs"     class="nav-link"><span class="nav-method method-GET">GET</span>Access Logs</a>
        <a href="#audit-trail"     class="nav-link"><span class="nav-method method-GET">GET</span>Audit Trail</a>
        <a href="#indicators"      class="nav-link"><span class="nav-method method-GET">GET</span>Indicators</a>
        <a href="#outcomes"        class="nav-link"><span class="nav-method method-GET">GET</span>Outcomes</a>
        <a href="#library"         class="nav-link"><span class="nav-method method-GET">GET</span>Library</a>
        <a href="#explore-surveys" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Surveys</a>
        <a href="#report-templates" class="nav-link"><span class="nav-method method-GET">GET</span>Report Templates</a>
        <a href="#reporting-cycles" class="nav-link"><span class="nav-method method-GET">GET</span>Reporting Cycles</a>
        <a href="#requirement-sets" class="nav-link"><span class="nav-method method-GET">GET</span>Requirement Sets</a>
        <a href="#reports" class="nav-link"><span class="nav-method method-GET">GET</span>Reports</a>
        <a href="#report-answers" class="nav-link"><span class="nav-method method-GET">GET</span>Report answers</a>
        <a href="#explore-report-templates" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Report Templates</a>
        <a href="#explore-forms" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Forms</a>
        <a href="#explore-dropdowns" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Dropdowns</a>
        <a href="#explore-checklist-templates" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Checklist Templates</a>
        <a href="#explore-impact-frameworks" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Impact Frameworks</a>
        <a href="#explore-ideas" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Ideas</a>
        <a href="#experts" class="nav-link"><span class="nav-method method-GET">GET</span>Makerble Experts</a>
        <a href="#explore-metrics" class="nav-link"><span class="nav-method method-GET">GET</span>Explore Metrics</a>
        <a href="#impact-store"    class="nav-link"><span class="nav-method method-GET">GET</span>ImpactStore</a>
        <a href="#framework-sets"  class="nav-link"><span class="nav-method method-POST">POST</span>Framework Sets</a>
        <a href="#financial-values" class="nav-link"><span class="nav-method method-POST">POST</span>Financial Values</a>
        <a href="#suggested-merges" class="nav-link"><span class="nav-method method-POST">POST</span>Suggested Merges</a>
        <a href="#duplicate-contacts" class="nav-link"><span class="nav-method method-GET">GET</span>Duplicate Contacts</a>
        <a href="#field-visibility" class="nav-link"><span class="nav-method method-GET">GET</span>Field Visibility</a>
        <a href="#checklists"      class="nav-link"><span class="nav-method method-POST">POST</span>Checklists</a>
        <a href="#checklist-templates" class="nav-link"><span class="nav-method method-POST">POST</span>Checklist Templates</a>
        <a href="#add-metric-to"   class="nav-link"><span class="nav-method method-POST">POST</span>Add Metric To</a>
        <a href="#cohort-trackers" class="nav-link"><span class="nav-method method-POST">POST</span>Cohort Trackers</a>
        <a href="#workflow-trackers" class="nav-link"><span class="nav-method method-POST">POST</span>Workflow Trackers</a>
        <a href="#automations" class="nav-link"><span class="nav-method method-POST">POST</span>Automations</a>
        <a href="#formula-trackers" class="nav-link"><span class="nav-method method-POST">POST</span>Formula Trackers</a>
        <a href="#filtered-metrics" class="nav-link"><span class="nav-method method-POST">POST</span>Filtered Metrics</a>
        <a href="#maps" class="nav-link"><span class="nav-method method-PUT">PUT</span>Maps</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Events</div>
        <a href="#events"          class="nav-link"><span class="nav-method method-GET">GET</span>Events</a>
        <a href="#event-formats"   class="nav-link"><span class="nav-method method-GET">GET</span>Event Formats</a>
        <a href="#guest-statuses"  class="nav-link"><span class="nav-method method-GET">GET</span>Guest Statuses</a>
        <a href="#event-roles"     class="nav-link"><span class="nav-method method-GET">GET</span>Event Roles</a>
        <a href="#event-catalogues" class="nav-link"><span class="nav-method method-GET">GET</span>Event Catalogues</a>
        <a href="#contacts-portal" class="nav-link"><span class="nav-method method-POST">POST</span>Contacts' Portal</a>
        <a href="#staff-capacity" class="nav-link"><span class="nav-method method-PATCH">PATCH</span>Staff Capacity</a>
        <a href="#staff-matching" class="nav-link"><span class="nav-method method-GET">GET</span>Staff Matching</a>
        <a href="#staff-unavailability" class="nav-link"><span class="nav-method method-POST">POST</span>Staff Unavailability</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Site content</div>
        <a href="#guidance-panels" class="nav-link"><span class="nav-method method-PATCH">PATCH</span>Guidance Panels</a>
        <a href="#autopilot-next-steps" class="nav-link"><span class="nav-method method-POST">POST</span>Autopilot Next Steps</a>
        <a href="#autopilot-welcome-messages" class="nav-link"><span class="nav-method method-POST">POST</span>Autopilot Welcome Messages</a>
        <a href="#autopilot-example-prompts" class="nav-link"><span class="nav-method method-POST">POST</span>Autopilot Example Prompts</a>
        <a href="#autopilot-maker-cards" class="nav-link"><span class="nav-method method-PATCH">PATCH</span>Autopilot Maker Cards</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Integrations</div>
        <a href="#webhooks"        class="nav-link"><span class="nav-method method-POST">POST</span>Webhooks</a>
        <a href="#eventbrite"      class="nav-link"><span class="nav-method method-GET">GET</span>Eventbrite</a>
        <a href="#api-keys"        class="nav-link"><span class="nav-method method-POST">POST</span>API keys</a>
        <a href="#custom-domains"  class="nav-link"><span class="nav-method method-POST">POST</span>Custom domains</a>
        <a href="#ai-assistant-link" class="nav-link"><span class="nav-method method-POST">POST</span>AI assistant link</a>
        <a href="#seats"           class="nav-link"><span class="nav-method method-GET">GET</span>Seats</a>
        <a href="#usage"           class="nav-link"><span class="nav-method method-GET">GET</span>Usage</a>
        <a href="#onboarding"      class="nav-link"><span class="nav-method method-POST">POST</span>Onboarding</a>
        <a href="#setup-guide"     class="nav-link"><span class="nav-method method-GET">GET</span>Setup guide</a>
        <a href="#task-suggestions" class="nav-link"><span class="nav-method method-GET">GET</span>Task suggestions</a>
        <a href="#autopilot-access" class="nav-link"><span class="nav-method method-GET">GET</span>Autopilot access</a>
        <a href="#announcements"   class="nav-link"><span class="nav-method method-POST">POST</span>Announcements</a>
        <a href="#wishlist"        class="nav-link"><span class="nav-method method-POST">POST</span>Wishlist</a>
        <a href="#helpdesk"        class="nav-link"><span class="nav-method method-POST">POST</span>Helpdesk</a>
        <a href="#welcome-tours"   class="nav-link"><span class="nav-method method-POST">POST</span>Welcome Tours</a>
        <a href="#feature-launches" class="nav-link"><span class="nav-method method-POST">POST</span>Feature Launches</a>
        <a href="#new-organisations" class="nav-link"><span class="nav-method method-GET">GET</span>New organisations</a>
        <a href="#capabilities" class="nav-link"><span class="nav-method method-POST">POST</span>Capabilities</a>
        <a href="#social-posts" class="nav-link"><span class="nav-method method-POST">POST</span>Social Posts</a>
        <a href="#weekly-email" class="nav-link"><span class="nav-method method-POST">POST</span>Weekly Email</a>
        <a href="#feature-tours"   class="nav-link"><span class="nav-method method-POST">POST</span>Feature Tours</a>
        <a href="#training-materials" class="nav-link"><span class="nav-method method-POST">POST</span>Training Materials</a>
        <a href="#training-tours" class="nav-link"><span class="nav-method method-GET">GET</span>Training Tours</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Reference data</div>
        <a href="#age-bands"       class="nav-link"><span class="nav-method method-GET">GET</span>Age Bands</a>
        <a href="#focus"           class="nav-link"><span class="nav-method method-GET">GET</span>Focus</a>
        <a href="#snapshot"        class="nav-link"><span class="nav-method method-GET">GET</span>Snapshot</a>
        <a href="#impact-celebrations" class="nav-link"><span class="nav-method method-GET">GET</span>Impact Celebrations</a>
        <a href="#start-page"      class="nav-link"><span class="nav-method method-GET">GET</span>Start page</a>
        <a href="#my-apps-menu"    class="nav-link"><span class="nav-method method-GET">GET</span>My Apps menu</a>
        <a href="#ratio-sets"      class="nav-link"><span class="nav-method method-GET">GET</span>Ratio Sets</a>
        <a href="#case-forms"      class="nav-link"><span class="nav-method method-GET">GET</span>Case Forms</a>
      </div>
      <div class="nav-section">
        <div class="nav-section-label">Service</div>
        <a href="#health"          class="nav-link"><span class="nav-method method-GET">GET</span>Health</a>
      </div>
    </nav>

    <!-- Main content -->
    <main class="content">

      <!-- Introduction -->
      <section class="section" id="introduction">
        <div class="intro-hero">
          <div class="version-tag">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
            API Reference v2.0.0
          </div>
          <h1>Makerble <span>API</span></h1>
          <p>The Makerble API gives you programmatic access to your CRM and impact measurement data — contacts, projects, surveys, cases, outcomes, and more.</p>
          <div class="quick-links">
            <a href="#authentication" class="quick-link">→ Authentication</a>
            <a href="#mock-server" class="quick-link">→ Try the mock server</a>
            <a href="#contacts" class="quick-link">→ Create a contact</a>
            <a href="#stories" class="quick-link">→ Post a story</a>
            <a href="/openapi.yaml" class="quick-link" target="_blank">↓ Download spec</a>
          </div>
        </div>

        <table class="info-table">
          <thead><tr><th>Property</th><th>Value</th></tr></thead>
          <tbody>
            <tr><td>Base URL</td><td><code style="font-family:var(--font-mono);font-size:13px;background:var(--surface-2);padding:2px 6px;border-radius:4px;color:var(--brand-blue);border:1px solid var(--border)">https://makerble.com/api/v2</code></td></tr>
            <tr><td>Staging URL</td><td><code style="font-family:var(--font-mono);font-size:13px;background:var(--surface-2);padding:2px 6px;border-radius:4px;color:var(--brand-blue);border:1px solid var(--border)">https://staging.makerble.com/api/v2</code></td></tr>
            <tr><td>Mock URL</td><td><code style="font-family:var(--font-mono);font-size:13px;background:var(--surface-2);padding:2px 6px;border-radius:4px;color:#1a9068;border:1px solid var(--border)">${"{{HOST}}"}/mock</code></td></tr>
            <tr><td>Protocol</td><td>HTTPS · JSON · REST</td></tr>
            <tr><td>Auth</td><td>Token-based headers — <code style="font-family:var(--font-mono);font-size:12px;background:var(--surface-2);padding:1px 5px;border-radius:3px;color:var(--brand-blue)">X-User-Email</code> + <code style="font-family:var(--font-mono);font-size:12px;background:var(--surface-2);padding:1px 5px;border-radius:3px;color:var(--brand-blue)">X-User-Token</code></td></tr>
            <tr><td>Spec</td><td><a href="/openapi.yaml" style="color:var(--brand-blue)">openapi.yaml</a> · OpenAPI 3.0.3</td></tr>
          </tbody>
        </table>
      </section>

      <!-- Authentication -->
      <section class="section" id="authentication">
        <div class="section-eyebrow">Security</div>
        <h2 class="section-title">Authentication</h2>
        <div class="section-desc">
          <p>Obtain a token by calling <code>POST /users/sign_in</code>. Tokens are long-lived and do not expire — each user has one fixed token.</p>
          <p>Pass both headers on every authenticated request:</p>
        </div>

        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Header</th><th>Value</th></tr></thead>
          <tbody>
            <tr><td>X-User-Email</td><td>Your Makerble account email address</td></tr>
            <tr><td>X-User-Token</td><td>Your authentication token from <code>POST /users/sign_in</code></td></tr>
          </tbody>
        </table>

        <div class="callout callout-info" style="margin-top:20px">
          <span class="callout-icon">ℹ</span>
          <span><strong>Multi-user integrations:</strong> If you need activity attributed to specific users, authenticate separately per user. A single Organisation Admin token is fine when attribution to a single admin is acceptable.</span>
        </div>

        <div class="callout callout-tip" style="margin-top:20px">
          <span class="callout-icon">✓</span>
          <span><strong>Organisation API keys:</strong> a custom integration that works for one Organisation should use an <a href="#api-keys">API key</a> instead of a person's token. Send it as <code>Authorization: Bearer mk_live_…</code> on every request, with no <code>X-User-Email</code> or <code>X-User-Token</code>.</span>
        </div>

        <div class="endpoint-list">
          <div class="endpoint-card">
            <div class="endpoint-header" onclick="toggle(this)">
              <span class="method-badge method-POST">POST</span>
              <div>
                <div class="endpoint-path">/users/sign_in</div>
                <div class="endpoint-summary">Authenticate — obtain a token</div>
              </div>
            </div>
            <div class="endpoint-body">
              <div class="endpoint-desc">
                <p>Submit your email and password to receive your authentication token. Use this token in the <code>X-User-Token</code> header on all subsequent requests.</p>
              </div>
              <div class="subsection-label">Request body (form-urlencoded)</div>
              <table class="params-table">
                <thead><tr><th>Field</th><th>Type</th><th></th><th>Description</th></tr></thead>
                <tbody>
                  <tr>
                    <td><span class="param-name">user[email]</span></td>
                    <td><span class="param-type">string</span></td>
                    <td><span class="param-required">required</span></td>
                    <td class="param-desc">Your Makerble email address</td>
                  </tr>
                  <tr>
                    <td><span class="param-name">user[password]</span></td>
                    <td><span class="param-type">string</span></td>
                    <td><span class="param-required">required</span></td>
                    <td class="param-desc">Your Makerble password</td>
                  </tr>
                </tbody>
              </table>
              <div class="subsection-label">Responses</div>
              <div class="response-row"><span class="response-code response-2xx">200</span><span class="response-desc">Returns <code>user_id</code>, <code>email</code>, and <code>authentication_token</code></span></div>
              <div class="response-row"><span class="response-code response-4xx">401</span><span class="response-desc">Invalid credentials (<code>invalid-credentials</code>), or <code>invitation-pending</code> with a <code>message</code> when the person hasn't accepted their invitation yet and so has no password of their own</span></div>
            </div>
          </div>
        </div>

        <h3 id="oauth" style="margin-top:36px">Connecting an app with OAuth 2.0</h3>
        <div class="section-desc">
          <p>Apps published for other people to use, such as marketplace connectors, connect with OAuth 2.0 instead of asking for a password. The user signs in to Makerble, chooses which of their organisations the app may use, and selects <strong>Allow</strong>. The app then calls the API as that user, limited to that organisation.</p>
          <ol>
            <li><strong>Get a client ID and secret.</strong> Makerble registers client applications: email <a href="mailto:api-key-request@makerble.com">api-key-request@makerble.com</a> with your app's name and its exact redirect URI (https only).</li>
            <li><strong>Send the user to</strong> <code>https://makerble.com/oauth/authorize?response_type=code&amp;client_id=…&amp;redirect_uri=…&amp;scope=api&amp;state=…</code>. After the consent screen, Makerble redirects to your redirect URI with <code>?code=…&amp;state=…</code>, or <code>?error=access_denied</code> if the user cancels.</li>
            <li><strong>Exchange the code</strong> at <code>POST https://makerble.com/oauth/token</code>. It works once and expires after 10 minutes.</li>
            <li><strong>Call the API</strong> with <code>Authorization: Bearer &lt;access_token&gt;</code> instead of the <code>X-User-*</code> headers.</li>
            <li><strong>Refresh</strong> when the access token expires (after 1 hour). Refresh tokens don't expire, but each refresh returns a new one: always store the latest.</li>
          </ol>
        </div>

        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Situation</th><th>Response</th></tr></thead>
          <tbody>
            <tr><td>Token expired or revoked, or the user is no longer in the connected organisation</td><td><code>401 {"error":"invalid_token"}</code></td></tr>
            <tr><td>Endpoint not yet available to connected apps</td><td><code>403 {"error":"not_available_to_connected_apps"}</code></td></tr>
          </tbody>
        </table>

        <div class="callout callout-info" style="margin-top:20px">
          <span class="callout-icon">ℹ</span>
          <span>A connected app sees only the organisation the user chose, with that user's permissions there. It can call the same endpoints as an Organisation API key, and gets <code>403</code> with <code>not_available_to_connected_apps</code> from any other. Users and Organisation Admins can disconnect an app at any time from <strong>Settings → Connected Apps</strong>, and it stops working straight away.</span>
        </div>

        <div class="endpoint-list">
          ${endpointCard("POST", "/oauth/token", "Exchange a code, or refresh a token (OAuth 2.0)", false, [
            { name: "grant_type", in: "body", required: true, desc: "<code>authorization_code</code> or <code>refresh_token</code>" },
            { name: "code", in: "body", desc: "For <code>authorization_code</code>: the code from the redirect" },
            { name: "redirect_uri", in: "body", desc: "For <code>authorization_code</code>: the same redirect URI used on <code>/oauth/authorize</code>" },
            { name: "refresh_token", in: "body", desc: "For <code>refresh_token</code>: the latest refresh token" },
            { name: "client_id", in: "body", required: true, desc: "Your app's client ID" },
            { name: "client_secret", in: "body", required: true, desc: "Your app's client secret (or send both with HTTP Basic auth)" },
          ], [
            { code: 200, cls: "response-2xx", desc: "<code>access_token</code>, <code>token_type: Bearer</code>, <code>expires_in: 3600</code>, <code>refresh_token</code>, <code>scope: api</code>" },
            { code: 400, cls: "response-4xx", desc: "<code>invalid_grant</code>: the code or refresh token is invalid, expired or already used" },
            { code: 401, cls: "response-4xx", desc: "<code>invalid_client</code>: unknown client or wrong secret" },
          ], "<p>Sent to <code>https://makerble.com/oauth/token</code>, not under <code>/api/v2</code>. Body is form-urlencoded.</p>")}
          ${endpointCard("POST", "/oauth/revoke", "Revoke a token (OAuth 2.0)", false, [
            { name: "token", in: "body", required: true, desc: "An access or refresh token. Revoking either stops both working" },
            { name: "client_id", in: "body", required: true, desc: "Your app's client ID" },
            { name: "client_secret", in: "body", required: true, desc: "Your app's client secret" },
          ], [
            { code: 200, cls: "response-2xx", desc: "Revoked, or already invalid" },
          ], "<p>Sent to <code>https://makerble.com/oauth/revoke</code>, not under <code>/api/v2</code>. Use it when the user disconnects from inside your app.</p>")}
        </div>
      </section>

      <!-- Pagination -->
      <section class="section" id="pagination">
        <div class="section-eyebrow">Reference</div>
        <h2 class="section-title">Pagination</h2>
        <div class="section-desc">
          <p>All list endpoints support cursor-free offset pagination. <code>per_page</code> is a whole number from 1 to 200; any other value returns <code>422</code> with an <code>error</code> message.</p>
        </div>
        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Parameter</th><th>Type</th><th>Default</th><th>Max</th><th>Description</th></tr></thead>
          <tbody>
            <tr><td>page</td><td>integer</td><td>1</td><td>—</td><td>Page number</td></tr>
            <tr><td>per_page</td><td>integer</td><td>10</td><td>200</td><td>Records per page (minimum 1)</td></tr>
            <tr><td>last_sync_datetime</td><td>string</td><td>—</td><td>—</td><td>ISO 8601 datetime — return only records updated after this value. Useful for incremental sync.</td></tr>
          </tbody>
        </table>
        <div class="callout callout-tip" style="margin-top:20px">
          <span class="callout-icon">✓</span>
          <span>All paginated responses wrap results in: <code>{ page, page_size, page_count, total_count, data: [] }</code></span>
        </div>
      </section>

      <!-- Rate limits -->
      <section class="section" id="rate-limits">
        <div class="section-eyebrow">Reference</div>
        <h2 class="section-title">Rate limits</h2>
        <div class="section-desc">
          <p>To keep the API fast for every organisation, calls are limited per clock minute. A call over a limit gets <code>429 Too Many Requests</code> with a <code>Retry-After</code> header in seconds, and a message saying when the limit resets.</p>
        </div>
        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Who</th><th>Limit</th><th><code>scope</code> in a 429</th></tr></thead>
          <tbody>
            <tr><td>Each API key, connected app token, or person's email and token</td><td>120 requests a minute</td><td>api_key</td></tr>
            <tr><td>All of one Organisation's API keys and connected apps together</td><td>300 requests a minute</td><td>organisation</td></tr>
          </tbody>
        </table>
        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Response header</th><th>Meaning</th></tr></thead>
          <tbody>
            <tr><td>X-RateLimit-Limit</td><td>Requests allowed per minute for this key or token</td></tr>
            <tr><td>X-RateLimit-Remaining</td><td>Requests left this minute</td></tr>
            <tr><td>X-RateLimit-Reset</td><td>When the minute resets, as a Unix timestamp</td></tr>
            <tr><td>Retry-After</td><td>On a 429 only: seconds to wait before trying again</td></tr>
          </tbody>
        </table>
        <div class="callout callout-tip" style="margin-top:20px">
          <span class="callout-icon">✓</span>
          <span>To stay within the limits, space requests out (one every half second keeps a key under its limit), wait <code>Retry-After</code> seconds after a 429, and fetch lists a page at a time with <code>per_page</code> up to 200 and <code>last_synced_datetime</code> rather than one record at a time: 5,000 Survey Responses take 25 calls to <code>GET /stories?per_page=200</code>, but 5,000 calls to <code>GET /stories/{id}</code>.</span>
        </div>
      </section>

      <!-- Terminology -->
      <section class="section" id="terminology">
        <div class="section-eyebrow">Reference</div>
        <h2 class="section-title">Terminology</h2>
        <div class="section-desc">
          <p>Makerble uses different terms in the front-end UI and the API. The API uses the back-end terms listed below.</p>
        </div>
        <table class="info-table" style="margin-top:20px">
          <thead><tr><th>Front-end (UI)</th><th>API (back-end)</th></tr></thead>
          <tbody>
            <tr><td>Organisation</td><td>Charity</td></tr>
            <tr><td>Contact</td><td>Beneficiary</td></tr>
            <tr><td>Contact Bio Form</td><td>Beneficiary Category</td></tr>
            <tr><td>Survey</td><td>Story Category</td></tr>
            <tr><td>Survey Campaign</td><td>Project Story Category</td></tr>
            <tr><td>Survey Response / Timeline Update</td><td>Story</td></tr>
            <tr><td>Activity / Engagement tracker</td><td>Change (stage: activity / participation)</td></tr>
            <tr><td>Achievement / Choice / Numerical tracker</td><td>Indicator (type: binary / scale / value)</td></tr>
            <tr><td>Dropdown / List field</td><td>Ratio Set</td></tr>
            <tr><td>Answer Choice</td><td>Sub Ratio</td></tr>
            <tr><td>Case Form</td><td>Custom Field Category</td></tr>
          </tbody>
        </table>
      </section>

      <!-- Mock server -->
      <section class="section" id="mock-server">
        <div class="section-eyebrow">Developer tools</div>
        <h2 class="section-title">Mock server</h2>
        <div class="section-desc">
          <p>A Prism-powered mock server is running alongside these docs. It reads the OpenAPI spec and returns realistic example responses — safe to call without touching any real Makerble data.</p>
        </div>

        <div class="mock-banner">
          <div class="mock-banner-icon">⬡</div>
          <div>
            <h3>Mock server is live</h3>
            <p>Use this base URL in place of <code>https://makerble.com/api/v2</code> for safe testing:</p>
            <code class="mock-url" id="mockUrl">/mock</code>
          </div>
        </div>

        <div class="callout callout-info">
          <span class="callout-icon">ℹ</span>
          <span>The mock server enforces authentication headers. Pass any non-empty values for <code>X-User-Email</code> and <code>X-User-Token</code> to receive 200 responses rather than 401s.</span>
        </div>

        <div class="subsection-label">Example curl request to the mock</div>
        <pre class="code-block"><span class="k">curl</span> <span class="s">${"{{HOST}}"}/mock/beneficiary_types</span> \
  <span class="cm">-H</span> <span class="s">"X-User-Email: test@example.com"</span> \
  <span class="cm">-H</span> <span class="s">"X-User-Token: mock-token"</span></pre>
      </section>

      <!-- Organisations -->
      <section class="section" id="organisations">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Organisations</h2>
        <div class="section-desc">
          <p>Organisations (called Charities in the API) are the top-level entity. Each Organisation owns one or more Projects, and all data ultimately belongs to an Organisation.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/charities/{id}", "Get a single Organisation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Charity record with id, name, timestamps, <code>default_project_story_privacy</code>: the Story Privacy Level each new project in the Organisation starts with, <code>participant_pass_sign_in_enabled</code>, and <code>region</code> and <code>industry</code> (<code>{id, name}</code> or null): the Region and Industry its localised Financial Values use" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("PATCH", "/charities/{id}", "Change an Organisation's settings", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "default_project_story_privacy", in: "body", type: "string", required: false, desc: "<strong>Default story level privacy setting on each project</strong>: the Story Privacy Level each new project starts with. One of <code>only_project_colleagues</code> (Project colleagues only), <code>only_charity_colleagues</code> (Organisation colleagues only), <code>charity_plus_network</code> (Network &amp; organisation colleagues only) or <code>everyone</code>. Existing projects keep their own level." },
            { name: "participant_pass_sign_in_enabled", in: "body", type: "boolean", required: false, desc: "<strong>Enable contacts to sign in using a participant pass</strong>. When false, a Contact's profile hides the Participating As tab unless the Contact is already linked to a user." },
            { name: "region_factor_option_id", in: "body", type: "integer|null", required: false, desc: "The Organisation's <strong>Region</strong>, an id from <code>GET /factor_options?dimension=region</code>. Localised Financial Values use it for every project that doesn't set its own. <code>null</code> clears it." },
            { name: "industry_factor_option_id", in: "body", type: "integer|null", required: false, desc: "The Organisation's <strong>Industry</strong>, an id from <code>GET /factor_options?dimension=industry</code>. <code>null</code> clears it." }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Organisation, with the setting changed" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one of your Organisations" },
            { code: "422", cls: "response-4xx", desc: "<code>default_project_story_privacy</code> isn't one of the four levels, <code>participant_pass_sign_in_enabled</code> isn't true or false, or a Region or Industry id isn't one of that table's" }
          ], "Only an Organisation Admin can change these settings, the same people who can use Charity Preferences. Only the settings sent are changed.")}
          ${endpointCard("GET", "/organisations/{organisation_id}/supplementary_details", "Get an Organisation's Supplementary Details", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Every field, plus <code>verification_status</code>, <code>editable</code>, <code>missing_fields</code>, what the Organisation's country needs beyond these (<code>country_requirements</code>), the answers and documents given for it (<code>regulatory_answers</code>, <code>regulatory_documents</code>) and the Organisation's SMS number once it has an SMS account (<code>sms_number</code>, with <code>rejection_reason</code> when the details were refused for the number)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "The details Twilio needs before the Organisation can send SMS messages, as on its Supplementary details page. Some countries need more: South Africa, for example, asks for the representative's nationality, ID number and photo ID, a company registration document and a proof of address. Makerble deletes its copy of the documents once Twilio approves them.")}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/supplementary_details", "Update an Organisation's Supplementary Details", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "country_id", in: "body", type: "integer", required: false, desc: "Sets the Organisation's country when it has none" },
            { name: "website_url, business_type, …", in: "body", type: "string", required: false, desc: "Any of the fields GET returns; send only those to change" },
            { name: "regulatory_answers", in: "body", type: "object", required: false, desc: "The country's extra answers, by the keys in <code>country_requirements.answers</code>, e.g. <code>{\"nationality\": \"South African\"}</code>" },
            { name: "regulatory_documents", in: "body", type: "object", required: false, desc: "The country's documents, by the keys in <code>country_requirements.documents</code>, each <code>{document_type, file}</code>. <code>file</code> is a multipart upload or <code>{filename, data}</code> with the contents in base64: JPEG, PNG or PDF up to 5 MB" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The details after the change" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Invalid answers, a document file that can't be read or a type the document doesn't accept, or Twilio is checking or has approved the details" }
          ], "Once nothing is missing, saving sends the details to Twilio to check. If Twilio approves them but they are then refused for the SMS number, by Twilio or because the country's extra details are missing (<code>sms_number.regulatory_bundle_status</code> is <code>twilio_rejected</code>), <code>editable</code> is true again: correct or complete them and save to send them again.")}
        </div>
      </section>

      <!-- Projects -->
      <section class="section" id="projects">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Projects</h2>
        <div class="section-desc">
          <p>Every Story and Case on Makerble belongs to a Project. A Project belongs to a single Organisation. Users hold one of three roles per Project: <strong>Editor</strong> (Manager), <strong>Reporter</strong> (Changemaker), or <strong>Observer</strong> (Analyst).</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/projects", "List all Projects", true, [
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 — return only records updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Projects" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ])}
          ${endpointCard("GET", "/projects/{id}", "Get a single Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Project record, including <code>default_results_template_id</code>: the Impact Framework its Results Canvas shows by default (<code>null</code> for All metrics), and <code>beneficiary_states</code>: the Contact statuses (e.g. Enrolled, Waiting List) switched on for the Project, as <code>{id, name}</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("GET", "/projects/form", "Get the Create Project form", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation the Project is for" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>project_types</code> (each with its <code>solutions</code>) and the Organisation's <code>project_categories</code>, each with its form <code>fields</code>: <code>standard</code> fields with the <code>parameter</code> that sets them, <code>custom_field</code> questions answered under <code>custom_fields</code> by <code>field_id</code>, and <code>dropdown</code> fields whose choices go under <code>sub_ratios</code> by <code>field_id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not an Organisation you work in" }
          ], "What the <b>Create Project</b> form offers in an Organisation. Use it before <code>POST /projects</code> to choose a Project Type and Project Category and see which fields the category asks for.")}
          ${endpointCard("GET", "/project_categories", "List an organisation's Project Templates", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The organisation" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "How many per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601: only those updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each Project Template's <code>id</code>, <code>name</code>, <code>charity_id</code>, <code>projects_count</code> (the Projects you can see), <code>created_at</code> and <code>updated_at</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "Not an organisation you work in" },
            { code: "422", cls: "response-4xx", desc: "No <code>charity_id</code>" }
          ], "Project Templates (Project Categories) decide which fields the Create Project form asks for, and apply settings and Surveys to every Project made from them.")}
          ${endpointCard("GET", "/project_categories/{id}", "Get a Project Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project Template (Project Category) id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project Template as above, in <code>data</code>, with <code>album</code> (the one its Projects join, or <code>null</code>) and <code>project_type</code> (Universal unless another was chosen), each <code>{id, name}</code>, <code>settings</code> (only those that are on: <code>key</code>, <code>label</code>, <code>ticked</code>, <code>values</code>, <code>links</code>) and <code>fields</code> (the form in order: <code>label</code>, <code>kind</code>, <code>field_id</code>, <code>data_type</code>, <code>required</code>, <code>description</code>)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ], "Only the organisation's Organisation Admins and Project Creators can use it.")}
          ${endpointCard("PATCH", "/project_categories/{id}", "Update a Project Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project Template (Project Category) id" },
            { name: "album_id", in: "body", type: "integer", required: false, desc: "The Album its Projects join, one of the organisation's. <code>null</code> stops adding Projects to an Album" },
            { name: "new_album_name", in: "body", type: "string", required: false, desc: "Makes an Album with this name, which you manage, and uses it instead of <code>album_id</code>" },
            { name: "project_type_id", in: "body", type: "integer", required: false, desc: "The Project Type its Projects start with. <code>null</code> for the default, Universal" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project Template, as Get a Project Template returns it" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of its organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" },
            { code: "422", cls: "response-4xx", desc: "The Album isn't the organisation's, the new Album's name is blank or can't be used, or the Project Type doesn't exist" }
          ], "Choosing an Album adds the template's existing Projects to it, and later ones as they are made. Projects are never removed from an Album they are already in.")}
          ${endpointCard("POST", "/partnerships", "Set up a partnership", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation setting up its partners" },
            { name: "name", in: "body", type: "string", required: true, desc: "What the partnership is called. Its Project Template and Album get this name" },
            { name: "responses", in: "body", type: "array", required: true, desc: "<code>anonymous</code> (one link anyone can answer from), <code>survey_requests</code> (each person is sent their own link) or both" },
            { name: "story_category_id", in: "body", type: "integer", required: false, desc: "The Survey (Story Category) partners collect responses to" },
            { name: "partner_names", in: "body", type: "array", required: false, desc: "Up to three partners. Each gets a new Project with this name" },
            { name: "self_signup", in: "body", type: "boolean", required: false, desc: "Lets partners sign up themselves through a public link, instead of naming them" },
            { name: "welcome_message", in: "body", type: "string", required: false, desc: "What partners read once they have signed up, and in their email" },
            { name: "tabs", in: "body", type: "array", required: false, desc: "What is in their Microsite's menu besides Home: <code>results</code> (the default), <code>progress_board</code>, <code>demographics</code>, <code>events</code>" },
            { name: "home_page", in: "body", type: "string", required: false, desc: "The page partners start on, which has to be in the menu: <code>Survey Results</code> (the default), <code>Progress Board</code>, <code>Demographic Comparison</code>, <code>Events</code> or <code>Send Survey Invitations</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>data</code> with <code>project_template</code>, as Get a Project Template returns it, and <code>projects</code>, each <code>{id, name}</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "Not an organisation you work in" },
            { code: "422", cls: "response-4xx", desc: "A name is missing or already used, or a choice isn't one of those listed. Nothing is made" }
          ], "Makes a Project Template and an Album for your partners, and a Project for each one you name, so you see everyone's results together.")}
          ${endpointCard("POST", "/demo_logins", "Make a demo login for a partner", true, [
            { name: "project_id", in: "body", type: "integer", required: true, desc: "The partner's Project. Its Project Template must have a Microsite" }
          ], [
            { code: "200", cls: "response-2xx", desc: "You already had one. The same <code>data</code> as 201" },
            { code: "201", cls: "response-2xx", desc: "It was made. <code>data</code> with <code>id</code>, <code>user</code> (<code>id</code>, <code>name</code>, <code>email</code>), <code>project</code> (<code>id</code>, <code>name</code>) and <code>created_at</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of its organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an organisation you don't work in" },
            { code: "422", cls: "response-4xx", desc: "The Project Template has no Microsite, or the demo login's email address already has an account" }
          ], "Makes your own demo login, or returns the one you have, so you can see what a partner sees. It takes no seat. You sign in to it with Try for yourself on the Project Template's profile page; nobody else can use it.")}
          ${endpointCard("GET", "/project_categories/{id}/projects", "List the Projects made using a Project Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project Template (Project Category) id" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "How many per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601: only those updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each Project's <code>id</code>, <code>name</code>, <code>is_closed</code>, <code>managers</code>, <code>contacts_count</code>, <code>surveys_count</code>, <code>event_formats_count</code>, <code>last_story_update</code>, <code>created_at</code> and <code>updated_at</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ], "Open and closed Projects, in name order. Only the organisation's Organisation Admins and Project Creators can use it.")}
          ${endpointCard("POST", "/projects", "Create a Project", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation to create the Project in" },
            { name: "project[name]", type: "string", required: true, desc: "The Project's name" },
            { name: "project[project_type_id]", type: "integer", required: true, desc: "A Project Type from <code>GET /projects/form</code>" },
            { name: "project[project_category_id]", type: "integer", required: false, desc: "One of the Organisation's Project Categories (default: its default category)" },
            { name: "project[solution_group_id]", type: "integer", required: false, desc: "One of the Project Type's solutions" },
            { name: "project[help_statement]", type: "string", required: false, desc: "Short Description" },
            { name: "project[help_description]", type: "string", required: false, desc: "Long Description" },
            { name: "project[location]", type: "string", required: false, desc: "Location" },
            { name: "project[editor_ids]", type: "integer[]", required: false, desc: "Managers (default: you)" },
            { name: "project[reporter_ids]", type: "integer[]", required: false, desc: "Changemakers" },
            { name: "project[observer_ids]", type: "integer[]", required: false, desc: "Analysts" },
            { name: "story_category_ids", type: "integer[]", required: false, desc: "Surveys to add, on top of the Project Category's own" },
            { name: "privacy", type: "string", required: false, desc: "<code>only_charity_colleagues</code>, <code>only_project_colleagues</code>, <code>only_certain_individual</code> (with <code>individual_list</code>), <code>charity_plus_network</code> or <code>everyone</code>" },
            { name: "custom_fields", type: "object", required: false, desc: "Answers to the category's custom questions, keyed by <code>field_id</code>" },
            { name: "sub_ratios", type: "object", required: false, desc: "Choices in the category's dropdowns, keyed by <code>field_id</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Project" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You may not create projects in this Organisation (e.g. a Project Reporter)" },
            { code: "404", cls: "response-4xx", desc: "Not an Organisation you work in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. no Project Type, or another Organisation's Project Category" }
          ], "Creates a Project as the <b>Create Project</b> page does, with the same permissions. Any Project Automation the new Project matches is applied. Check with <code>GET /projects</code> that the Organisation doesn't already have the Project before creating it.")}
          ${endpointCard("PATCH", "/projects/{id}", "Edit a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "project[...]", type: "object", required: false, desc: "Any of the fields <code>POST /projects</code> takes" },
            { name: "story_category_ids", type: "integer[]", required: false, desc: "Surveys to add. Never removes or stops a Survey" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not a Manager of the Project or an Organisation Admin (e.g. a Changemaker)" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an Organisation you don't work in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>" }
          ], "Edits a Project's details as the <b>Edit Project</b> page does, with the same permissions. Only what you send changes: a colleague list you send replaces that role's colleagues, and one you leave out is kept.")}
          ${endpointCard("GET", "/projects/{id}/preferences", "Get a Project's Project Preferences", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project Preferences: Contact Forms and statuses (Waiting List, Enrolled, Alumni, Declined) with their forms and baseline Surveys, editorial control, Events, Cases, Timesheets, default Story privacy, the Mailchimp list, and the Region and Industry for localised Financial Values: the project's own <code>region_factor_option_id</code> and <code>industry_factor_option_id</code> (null to use the organisation's), and <code>region</code> and <code>industry</code> in effect, <code>{id, name, source}</code> with source <code>project</code> or <code>organisation</code>, and <code>state_permissions</code>: who can give Contacts each status, <code>[{beneficiary_state_id, name, restricted, team_ids, project_ids}]</code>, where <code>restricted: false</code> means Any colleague" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not a Manager of the Project or an Organisation Admin (e.g. a Changemaker)" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an Organisation you don't work in" }
          ], "What the Project's <b>Project Preferences</b> page shows.")}
          ${endpointCard("PATCH", "/projects/{id}/preferences", "Change a Project's Project Preferences", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "...", type: "object", required: false, desc: "Any of the settings <code>GET /projects/{id}/preferences</code> returns. A list you send replaces that list; <code>[]</code> empties it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project Preferences" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not a Manager of the Project or an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an Organisation you don't work in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>" }
          ], "Saves what the <b>Project Preferences</b> page saves, with the same permissions. Only the settings you send change. Forms, Case Forms, Event Formats and Surveys must be the Project's Organisation's. To choose who can give Contacts a status (\"Who can give contacts the Enrolled status in this workspace?\"), send <code>state_permissions: [{beneficiary_state_id, restricted: true, team_ids, project_ids}]</code> for each status to change: then only Organisation Admins, the leaders and members of those Teams, and the Managers and Reporters of those workspaces can give it. A restricted status needs at least one Team or workspace (422 otherwise); <code>restricted: false</code> returns it to Any colleague.")}
          ${endpointCard("GET", "/projects/{id}/targets", "Get a Project's targets", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>year_start_date</code>, the one-off targets on its <code>metrics</code> (Changes and Indicators) and <code>trackers</code>, and its <code>deadlines</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Project's targets" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an Organisation you don't work in" }
          ], "What the Project's <b>Set Targets</b> page shows.")}
          ${endpointCard("PATCH", "/projects/{id}/targets", "Set a Project's targets", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "year_start_date", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "metrics", type: "object[]", required: false, desc: "<code>[{metric_type: Change|Indicator, metric_id, target}]</code>" },
            { name: "trackers", type: "object[]", required: false, desc: "<code>[{tracker_type: CohortTracker|WorkflowTracker|FormulaTracker|FilteredMetric, tracker_id, target}]</code>" },
            { name: "deadlines", type: "object[]", required: false, desc: "<code>[{metric_type, metric_id, date, number}]</code>. Replaces all the Project's deadline targets; <code>[]</code> clears them" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The targets" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Project's targets" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an Organisation you don't work in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. a metric or tracker that isn't on the Project; nothing is saved" }
          ], "Saves what the <b>Set Targets</b> page saves. Only metrics and trackers already on the Project can be given a target. The same request as <code>PATCH /albums/{id}/targets</code>, without <code>target_type</code>.")}
          ${endpointCard("POST", "/projects/add_colleague.json", "Add users to a Project", true, [], [
            { code: "200", cls: "response-2xx", desc: "Users added successfully" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Manager of one of the Projects or an Organisation Admin of its Organisation (e.g. a Changemaker)" },
            { code: "404", cls: "response-4xx", desc: "A Project wasn't found" },
            { code: "422", cls: "response-4xx", desc: "A user can't be added: not a colleague in the Project's Organisation" }
          ], "Adds users to Projects' teams, as the Project's <b>Add Users</b> page does: as Project Managers (<code>role_data[].editor_ids</code>), Changemakers (<code>reporter_ids</code>) or Analysts (<code>observer_ids</code>). A user can hold more than one role. You must be a Project Manager of every listed Project or an Organisation Admin of its Organisation, and the users must already be colleagues in that Organisation unless its preference lets Project Managers add users from outside it. It's all or nothing: on any error nobody is added.")}
          ${endpointCard("POST", "/projects/bulk_status_change", "Close or reopen many Projects at once", true, [
            { name: "status_action", type: "string", required: true, desc: "<code>close</code> or <code>reopen</code>" },
            { name: "project_ids", type: "integer[]", required: true, desc: "The Projects to change, at most 200" },
            { name: "signup_pages", type: "string", required: false, desc: "Required with <code>close</code>. <code>deactivate</code>: deactivate the active Signup Pages that use a Project, then close it. <code>skip</code>: leave those Projects open and close the rest" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Queued: <code>status_action</code>, <code>project_ids</code> and <code>message</code>. The user is emailed when it has finished" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You may not close or reopen one of the listed Projects; nothing changes" },
            { code: "404", cls: "response-4xx", desc: "One of the listed Projects doesn't exist" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>status_action</code>, missing <code>signup_pages</code> for <code>close</code>, or no Projects (or more than 200)" }
          ], "What <b>Close projects</b> and <b>Reopen projects</b> do for the projects ticked in the Rows view of My Projects. Organisation Admins and Project Managers (Project Editors) can use it. <code>close</code> changes only the open Projects listed and <code>reopen</code> only the closed ones; each is closed or reopened as from its own settings menu, so its team is told. Closing also archives the Progress Boards generated for the Project, and reopening reopens them (a board archived by hand stays archived). Check the result with <code>GET /projects/{id}</code> (<code>is_closed</code>).")}
          ${endpointCard("POST", "/projects/bulk_deletion", "Delete many closed Projects at once", true, [
            { name: "project_ids", type: "integer[]", required: true, desc: "The Projects to delete, at most 200. Only the closed ones are deleted" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Queued: <code>project_ids</code> (closed, to be deleted), <code>kept_project_ids</code> (open, kept) and <code>message</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You may not delete one of the listed Projects; nothing is deleted" },
            { code: "404", cls: "response-4xx", desc: "One of the listed Projects doesn't exist" },
            { code: "422", cls: "response-4xx", desc: "None of the Projects is closed, or no Projects (or more than 200)" }
          ], "What <b>Delete projects</b> does for the projects ticked in the Rows view of My Projects. <b>Deletion is permanent.</b> Only closed Projects are deleted; close others first with <code>POST /projects/bulk_status_change</code>. Organisation Admins and Project Managers (Project Editors) can use it. Each Project is deleted as with the Delete project button on the Closed Projects page, so its team is emailed and it is listed under Deleted Projects. Runs in the background; <code>GET /projects/{id}</code> returns 404 once a Project has gone.")}
          ${endpointCard("GET", "/project_results", "Get Results Canvas figures for Projects", true, [
            { name: "project_ids", type: "integer[]", required: false, desc: "Projects to include, as <code>project_ids[]=619</code> or a JSON array string. Defaults to every Project you can view" },
            { name: "start_date", type: "string", required: false, desc: "First Story date to include, YYYY-MM-DD. Omit both dates for all time" },
            { name: "end_date", type: "string", required: false, desc: "Last Story date to include, YYYY-MM-DD" },
            { name: "tracker_types", type: "string[]", required: false, desc: "Any of <code>activity</code>, <code>engagement</code>, <code>achievement</code>, <code>choice</code>, <code>numerical</code>, as an array or comma-separated list. Defaults to all" },
            { name: "group_by", type: "string", required: false, desc: "<code>project</code> or <code>month</code>: adds a <code>groups</code> array to each tracker (empty months included)" },
            { name: "template_id", type: "integer", required: false, desc: "Only the trackers in this Impact Framework (Template), as <b>Metrics included</b> shows on the Results Canvas. It must be your own or belong to every requested Project's Organisation. A Project's default is <code>default_results_template_id</code> on <code>GET /projects/{id}</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Trackers per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated trackers, plus start_date, end_date, project_ids and <code>label_results</code>: each Label that evidences the Projects' Outcomes, with its <code>story_count</code> in the timeframe and <code>target</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "Invalid project_ids, date, tracker_types, group_by, per_page or template_id" }
          ], "Returns the figures on each Project's Results Canvas (the Results panel on a Project page), one entry per tracker, for the Projects you can view. Activity and Engagement trackers (Changes) give <code>times_recorded</code> and <code>contacts</code>; Achievement trackers (Binary Indicators) give <code>times_recorded</code> and <code>contacts_achieved</code>; Choice trackers (Scale Indicators) give <code>answers</code> with a count and contacts per Sub Ratio; Numerical trackers (Value Indicators) give <code>total</code> and <code>average_per_contact</code>. <code>times_recorded</code> counts records, not people; <code>contacts</code> counts distinct Contacts tagged. <code>anonymous_count</code> is what was recorded with no Contact tagged. <code>target</code>, <code>target_deadline</code> and <code>percent_of_target</code> appear when the Project has a target.")}
          ${endpointCard("GET", "/distance_travelled", "Get distance travelled on Choice trackers", true, [
            { name: "project_ids", type: "integer[]", required: false, desc: "Projects to include, as <code>project_ids[]=619</code> or a JSON array string. Defaults to every Project you can view" },
            { name: "tracker_ids", type: "integer[]", required: false, desc: "Choice trackers (Indicator IDs) to include, as an array or comma-separated list. Defaults to every Choice tracker with a success direction on the Projects" },
            { name: "start_date", type: "string", required: false, desc: "First Story date to include, YYYY-MM-DD. Omit both dates for all time" },
            { name: "end_date", type: "string", required: false, desc: "Last Story date to include, YYYY-MM-DD" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Trackers per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Choice trackers, plus start_date, end_date and project_ids (and skipped_trackers when you chose trackers with no success direction)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "Invalid project_ids, tracker_ids, date or per_page" }
          ], "For each Choice tracker (Scale Indicator) with a success direction, how many Contacts <code>improved</code>, stayed the same (<code>no_change</code>) or <code>worsened</code> between their first and latest answer: the figures in a Progress Board's Success Direction Summary. Contacts with only one answer in the period aren't judged; they are counted in <code>not_judged</code>, and each <code>percent</code> is of <code>judged_contacts</code> only. <code>answers</code> is a before/after table of first and latest answers. Answers with no Contact tagged are left out.")}
        </div>
      </section>

      <!-- Saved Filters -->
      <section class="section" id="saved-filters">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Saved Filters</h2>
        <div class="section-desc">
          <p>A <strong>Saved Filter</strong> is a filter on Contacts, Events or Cases that someone saved, either for themselves or shared with colleagues. Any of them can be added to a Project's toolbar (its Workflow) as a <strong>shortcut</strong>: clicking it opens the chosen view, such as Contacts &rsaquo; Overview, Events &rsaquo; Calendar or one of your Custom tables, with the filter applied.</p>
          <p>A Saved Filter can be added only to a Project named in its criteria (<code>project_ids</code>), by an Organisation Admin or an Editor of that Project. Colleagues who can't see the Saved Filter don't see its shortcut. To add one: list the filters, get one for its <code>shortcut_views</code> and <code>shortcut_projects</code>, then post a shortcut with one of each.</p>
          <p>A Saved Filter can be shared with colleagues or with <strong>specific teams</strong>. A Saved Filter for Contacts can also be a <strong>preset view</strong> on one or more Custom Tables (<code>custom_list_view_ids</code>): it is listed under each of them in the Table menu on Manage Contacts, and opens there with its filters applied and that table's columns. Colleagues who can't see a table get the default columns. Saving never removes a table you can't see. <code>custom_list_view_id</code> is the older single-table form.</p>
          <p>You can also save, change and delete Saved Filters, as the Save the filter button and the edit popup on those pages do. A filter's <code>criteria</code> are the page's filter settings, in the shape its filters send them; read an existing filter's <code>criteria</code> to see the shape. Items it names that are later deleted are ignored when the filter is applied. <code>can_edit</code> tells you whether you can change or delete it: its owner always can, and so can the people in <code>editor_ids</code>, or, when <code>who_can_edit</code> is <code>organisation_admins</code>, the Organisation Admins of its Organisation.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/saved_filters", "List Saved Filters", true, [
            { name: "type", type: "string", required: false, desc: "Only <code>contacts</code>, <code>events</code>, <code>cases</code> or <code>projects</code> filters. Without it, Contacts, Events and Cases filters are listed; saved Project Filters only with <code>projects</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Saved Filters you can see, your own, colleagues' shared ones, the ones shared with your teams and the ones you can edit, by name, each with <code>type</code>, <code>visibility</code>, <code>team_ids</code>, <code>custom_list_view_ids</code>, <code>custom_list_view_id</code> and <code>custom_list_view_name</code> (its first table; the name is null when you can't see it), <code>project_ids</code>, <code>can_add_shortcut</code>, <code>can_edit</code>, <code>who_can_edit</code> and <code>editor_ids</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>type</code>" }
          ])}
          ${endpointCard("GET", "/saved_filters/{id}", "Get a Saved Filter", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Saved Filter ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Saved Filter, with its <code>criteria</code>, <code>skipped_conditions</code> (the names of conditions on contact fields you don't have permission to see, which aren't applied for you), <code>shortcut_views</code> (each <code>key</code>, <code>label</code>, <code>group</code>) and <code>shortcut_projects</code> (each <code>id</code>, <code>name</code>; empty when <code>can_add_shortcut</code> is false)" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you can see" }
          ])}
          ${endpointCard("POST", "/saved_filters", "Create a Saved Filter", true, [
            { name: "name", in: "body", type: "string", required: true, desc: "What people see in the Saved Filters list" },
            { name: "type", in: "body", type: "string", required: true, desc: "<code>contacts</code>, <code>events</code>, <code>cases</code> or <code>projects</code> (a saved Project Filter, which a Workspace assembler uses to pick Projects). Can't be changed later." },
            { name: "organisation_id", in: "body", type: "integer", required: false, desc: "Required only if you belong to more than one Organisation. Can't be changed later." },
            { name: "criteria", in: "body", type: "object", required: false, desc: "The filter settings, e.g. for Cases <code>{ \"project_ids\": [\"42\"], \"close_cases\": false }</code>" },
            { name: "visibility", in: "body", type: "string", required: false, desc: "Who else can see it: <code>only_me</code> (default), <code>colleagues</code> or <code>specific_teams</code>" },
            { name: "team_ids", in: "body", type: "array", required: false, desc: "With <code>specific_teams</code>, at least one team. Organisation Admins may choose any of the Organisation's teams, everyone else only teams they belong to." },
            { name: "custom_list_view_ids", in: "body", type: "array", required: false, desc: "Contacts only: the Custom Tables, each one you can see, it is a preset view on. It is listed under each in the Table menu on Manage Contacts. Replaces the tables you can see; tables a colleague linked that you can't see are kept." },
            { name: "custom_list_view_id", in: "body", type: "integer", required: false, desc: "Older form of <code>custom_list_view_ids</code>: a single Custom Table, or <code>null</code> for none. <code>custom_list_view_ids</code> wins when both are sent." },
            { name: "shared", in: "body", type: "boolean", required: false, desc: "Older form of <code>visibility</code>: <code>true</code> is colleagues, <code>false</code> only you. <code>visibility</code> wins when both are sent." },
            { name: "who_can_edit", in: "body", type: "string", required: false, desc: "<code>individuals</code> (default) or <code>organisation_admins</code>" },
            { name: "editor_ids", in: "body", type: "array", required: false, desc: "Users in the filter's Organisation who can edit it, when <code>who_can_edit</code> is <code>individuals</code>. Defaults to you." }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Saved Filter, as Get a Saved Filter returns it" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code> lists every problem: no name, an unknown <code>type</code>, an Organisation you aren't in, no editors, editors from outside the Organisation, no teams for <code>specific_teams</code>, a team you can't choose or from another Organisation, a Custom Table you can't see, or, for a Project Filter, a Project Category, answer or Custom Field from another Organisation" }
          ], "Saves the criteria as a Saved Filter, as the Save the filter button on the Contacts, Events and Manage Cases pages does.")}
          ${endpointCard("PATCH", "/saved_filters/{id}", "Update a Saved Filter", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Saved Filter ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Saved Filter, as Get a Saved Filter returns it" },
            { code: "403", cls: "response-4xx", desc: "You can see the filter but not edit it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you can see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code> lists every problem, including a change of <code>type</code> or <code>organisation_id</code>, or of the <code>criteria</code> of a filter with conditions on contact fields you don't have permission to see" }
          ], "Body: any of the Create fields. Only the fields you send change; sending <code>criteria</code> replaces them all. A filter with conditions on contact fields you can't see keeps its criteria, since replacing them would delete those conditions.")}
          ${endpointCard("DELETE", "/saved_filters/{id}", "Delete a Saved Filter", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Saved Filter ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted, with any shortcuts to it on Project toolbars" },
            { code: "403", cls: "response-4xx", desc: "You can see the filter but not edit it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you can see" }
          ])}
          ${endpointCard("GET", "/project_filter_fields", "List what a saved Project Filter can name", true, [
            { name: "organisation_id", type: "integer", required: false, desc: "Required only if you belong to more than one Organisation" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>organisation_id</code>, <code>project_categories</code> (each <code>id</code>, <code>name</code>), <code>ratio_sets</code> (Dropdown questions on them, each <code>id</code>, <code>name</code> and <code>answers</code>) and <code>custom_fields</code> (each <code>id</code>, <code>name</code>, <code>data_type</code>)" },
            { code: "404", cls: "response-4xx", desc: "An Organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No <code>organisation_id</code> when you belong to several" }
          ], "What the Filter Projects panel on the Projects page offers. A saved Project Filter's <code>criteria</code> name them as <code>project_category_ids</code>, <code>sub_ratio_ids</code> (answers; a Project must have each) and <code>custom_field_value_hash</code> (by Custom Field id: text to find, <code>\"true\"</code> or <code>\"false\"</code> for whether a file field has an attachment, <code>{min, max}</code> for a number, <code>{from, to}</code> for a date or time; either bound may be left out). One organisation's choices, not paged.")}
          ${endpointCard("POST", "/saved_filters/{id}/shortcuts", "Add a Saved Filter to a Project's toolbar", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Saved Filter ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The shortcut, first on the Project's toolbar" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin or a Project Editor in the filter's Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you can see" },
            { code: "422", cls: "response-4xx", desc: "A Project outside the filter's criteria, an unknown view, a name already used on that toolbar, or a filter whose criteria name no Project" }
          ], "Body: <code>project_id</code> (one of the filter's <code>shortcut_projects</code>), <code>view_key</code> (one of its <code>shortcut_views</code>), and optionally <code>name</code>, the shortcut's label, which defaults to the filter's name. Move the shortcut afterwards with Adjust toolbar.")}
        </div>
      </section>

      <!-- Progress Boards -->
      <section class="section" id="progress-boards">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Progress Boards</h2>
        <div class="section-desc">
          <p>A Progress Board is a page of charts and cards showing results. Projects can create one automatically for each Survey added to them ("&lt;Survey&gt; on &lt;Project&gt;", <code>automated_by: Project</code>); deactivating that Survey Campaign archives it. Archiving hides a board from its members until it is reopened.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/progress_boards", "List Progress Boards", true, [
            { name: "status", type: "string", required: false, desc: "<code>open</code>, <code>archived</code> or <code>all</code> (default)" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "Only boards changed since this time" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated boards, each with <code>archived</code>, <code>automated_by</code>, <code>can_archive</code> and <code>can_delete</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>status</code>" }
          ], "The boards the Manage Progress Boards page lists for the user: ones they made, are a Board Admin or Colleague of, or were granted.")}
          ${endpointCard("POST", "/progress_boards/bulk_action", "Archive, reopen or delete several Progress Boards", true, [
            { name: "bulk_action", in: "body", type: "string", required: true, desc: "<code>archive</code>, <code>reopen</code> or <code>delete</code>" },
            { name: "progress_board_ids", in: "body", type: "array", required: true, desc: "Up to 100 board IDs" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>action</code>, <code>updated_ids</code>, <code>skipped</code> (<code>{id, name, reason}</code>) and <code>message</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown action, no boards, or more than 100" }
          ], "As the Archive, Reopen and Delete buttons for the boards ticked in the Rows view of Manage Progress Boards. Archive and reopen need a Board Admin or the board's creator; delete needs a Board Admin who is an Organisation Editor, and is permanent. Boards the user may not change are skipped, not refused.")}
        </div>
      </section>

      <!-- Toolkits -->
      <section class="section" id="toolkits">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Toolkits</h2>
        <div class="section-desc">
          <p>A Toolkit is a ready-made set of Surveys, Contact Forms, Impact Frameworks, metrics and tips on <strong>Explore Toolkits</strong> that an Organisation can add to its Projects in one go. The database calls them Collections; the API uses <code>toolkits</code>. Each has a <strong>Toolkit number</strong> (e.g. <code>T14</code>), a thumbnail for its Explore Toolkits card, a cover image for its page, and a setting for each image that lays a dark translucent layer over it.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/toolkits", "List Toolkits", true, [
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only Toolkits updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Toolkits" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "The Toolkits on Explore Toolkits. With Marketing or Admin system access you also see listed Toolkits awaiting approval, as Site Overview › Manage Toolkits shows them.")}
          ${endpointCard("POST", "/toolkits", "Create a Toolkit with its contents", true, [
            { name: "organisation_id", type: "integer", required: true, desc: "The Organisation that will own it; you must be one of its editors" },
            { name: "name", type: "string", required: true, desc: "Not already used by another Toolkit of your organisation" },
            { name: "description", type: "string", required: false, desc: "Also <code>strapline</code>, <code>headline</code>, <code>seo_title</code> and <code>seo_description</code>" },
            { name: "activity", type: "object", required: false, desc: "A logic model summary, <code>{title, benefit, example}</code>. Also <code>engagement</code>, <code>ability</code>, <code>behaviour</code> and <code>growth</code>" },
            { name: "items", type: "array", required: false, desc: "What it contains, in order: <code>{item_type, item_id, description}</code>. <code>item_type</code> is <code>impact_framework</code>, <code>survey</code>, <code>contact_form</code>, <code>metric</code>, <code>activity_tracker</code>, <code>outcome</code> or <code>idea</code>" },
            { name: "new_ideas", type: "array", required: false, desc: "Ideas to make with it: <code>{title, description, metric_ids, outcome_ids, activity_tracker_ids}</code>" },
            { name: "faqs", type: "array", required: false, desc: "<code>{question, answer}</code>" },
            { name: "causes", type: "array", required: false, desc: "Names. Also <code>sub_causes</code>, <code>organisation_types</code> and <code>solution</code> (one name)" },
            { name: "project_type_id", type: "integer", required: false, desc: "The Project Type its projects use. Makerble staff can make one with <code>new_project_type</code>" },
            { name: "approved", type: "boolean", required: false, desc: "Makerble staff only: list it on Explore Toolkits" },
            { name: "force", type: "boolean", required: false, desc: "Make new Ideas although near-identical ones exist" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Toolkit: <code>id</code>, <code>type</code>, <code>name</code>, <code>owner</code>, <code>description</code>, <code>contents</code> and <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "<code>new_project_type</code> from a user who isn't Makerble staff" },
            { code: "404", cls: "response-4xx", desc: "The Organisation or an item isn't one you can use; the error names it" },
            { code: "409", cls: "response-4xx", desc: "The name is in use, or a new Idea is a near-duplicate" },
            { code: "422", cls: "response-4xx", desc: "Something in it isn't valid; the error names it" }
          ], "Make the Surveys, Contact Forms and Impact Frameworks first with their own endpoints, or reuse existing ones. It needs at least one item or new Idea, and nothing is created unless everything is. The Toolkit stays private to your Organisation unless you are Makerble staff and send <code>approved</code>.")}
          ${endpointCard("GET", "/toolkits/{id}", "Get a Toolkit", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Toolkit ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Toolkit: <code>toolkit_number</code>, <code>thumbnail_image_url</code>, <code>cover_image_url</code>, <code>cover_image_alt</code>, <code>darken_thumbnail_image</code>, <code>darken_cover_image</code>, its page <code>url</code>, and its <code>checklist_templates</code> and <code>story_labels</code> (each <code>{id, name}</code>)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Toolkit you can't see" }
          ])}
          ${endpointCard("PATCH", "/toolkits/{id}", "Change a Toolkit's number, cover image alt text and image darkening", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Toolkit ID" },
            { name: "toolkit_number", type: "string", required: false, desc: "The Toolkit's number, e.g. <code>T14</code>; <code>null</code> clears it" },
            { name: "darken_thumbnail_image", type: "boolean", required: false, desc: "Darken the thumbnail on Explore Toolkits" },
            { name: "darken_cover_image", type: "boolean", required: false, desc: "Darken the cover image on the Toolkit's page" },
            { name: "cover_image_alt", type: "string", required: false, desc: "The cover image's alt text for screen readers, up to 255 characters; <code>null</code> or empty marks the image as decoration" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Toolkit" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the Toolkit but not edit it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Toolkit you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>" }
          ], "As the <b>Create/Edit Collection</b> page does. Only the fields sent change. You must be able to edit the Toolkit: its owner, an editor of its Organisation, or a user with Marketing or Admin system access.")}
          ${endpointCard("PATCH", "/toolkits/{id}/image", "Replace a Toolkit's thumbnail or cover image", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Toolkit ID" },
            { name: "kind", type: "string", required: true, desc: "<code>thumbnail</code> (Explore Toolkits card) or <code>cover</code> (top of the Toolkit's page)" },
            { name: "image", type: "file", required: true, desc: "A JPEG or PNG, sent as <code>multipart/form-data</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Toolkit, with its new image URL" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Needs Marketing or Admin system access" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Toolkit you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. an unknown <code>kind</code> or a file that isn't an image" }
          ], "As <b>Replace</b> does on Site Overview › Manage Toolkits.")}
          ${endpointCard("POST", "/toolkits/{id}/items", "Add a Checklist Template or story Label to a Toolkit", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Toolkit ID" },
            { name: "item_type", type: "string", required: true, desc: "<code>checklist_template</code> or <code>story_label</code>" },
            { name: "item_id", type: "integer", required: true, desc: "The Checklist Template's or story Label's ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{item_type, item_id, name}</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the Toolkit but not edit it" },
            { code: "404", cls: "response-4xx", desc: "Not found: the Toolkit, or an item that isn't one of your organisations'" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. an unknown <code>item_type</code>" }
          ], "As <b>Available Fields</b> does on the Create/Edit Collection page. A Checklist Template's steps can then count the Toolkit's own Surveys, Contact Forms and story Labels as done, so they arrive already set up when the Toolkit is installed. Adding an item the Toolkit already has changes nothing.")}
          ${endpointCard("DELETE", "/toolkits/{id}/items", "Take a Checklist Template or story Label out of a Toolkit", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Toolkit ID" },
            { name: "item_type", type: "string", required: true, desc: "<code>checklist_template</code> or <code>story_label</code>" },
            { name: "item_id", type: "integer", required: true, desc: "The Checklist Template's or story Label's ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Taken out; the item itself stays" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the Toolkit but not edit it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or the Toolkit doesn't have that item" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. an unknown <code>item_type</code>" }
          ])}
        </div>
      </section>

      <!-- Albums -->
      <section class="section" id="albums">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Albums (Portfolios)</h2>
        <div class="section-desc">
          <p>An Album groups Projects so their results can be seen together. Albums are being renamed <strong>Portfolios</strong> on screen; the API keeps the name <code>albums</code>. An Album belongs to an Organisation (<code>owner_type: Charity</code>) or to one user (<code>owner_type: User</code>). Its <strong>managers</strong> can change it; its <strong>Album Analysts</strong> can see its results. Another Organisation's Project can't be added directly: it is invited, and shows in <code>pending_project_ids</code> until its managers accept.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/albums", "List Albums", true, [
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only Albums updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Albums" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "The Albums you made, manage or are an Album Analyst of, and the Albums of the Organisations you are an editor of.")}
          ${endpointCard("GET", "/albums/{id}", "Get an Album", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Album: its settings, <code>manager_ids</code>, <code>analyst_ids</code>, <code>project_ids</code>, <code>pending_project_ids</code> and <code>microsite</code>, the Project Template every Project in it was made with (or null)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" }
          ])}
          ${endpointCard("POST", "/albums", "Make an Album", true, [
            { name: "name", type: "string", required: true, desc: "The Album's name" },
            { name: "owner_type", type: "string", required: true, desc: "<code>Charity</code> for an Organisation's Album, <code>User</code> for a personal one" },
            { name: "owner_id", type: "integer", required: false, desc: "The Organisation's ID, when <code>owner_type</code> is <code>Charity</code>. You must be an editor of it" },
            { name: "project_ids", type: "integer[]", required: false, desc: "Projects to put in the Album" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Album, with you as its manager" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. no name, or an Organisation you aren't an editor of" }
          ], "Makes an Album as the <b>Make an Album</b> form does. Check with <code>GET /albums</code> that the Organisation doesn't already have it first.")}
          ${endpointCard("PATCH", "/albums/{id}", "Change an Album's settings", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "name", type: "string", required: false, desc: "The Album's name" },
            { name: "description", type: "string", required: false, desc: "The Album's description" },
            { name: "owner_type / owner_id", type: "string / integer", required: false, desc: "Move the Album to another of your Organisations, or make it personal" },
            { name: "manager_ids", type: "integer[]", required: false, desc: "Replaces the managers (the Album's maker always stays one)" },
            { name: "analyst_ids", type: "integer[]", required: false, desc: "Replaces the Album Analysts" },
            { name: "automatically_create_survey_progress_board", type: "boolean", required: false, desc: "Give each Survey on the Album's Projects a progress board" },
            { name: "default_results_template_id", type: "integer", required: false, desc: "The Impact Framework the Progress Panel opens on; <code>null</code> for All metrics" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Album" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not one of the Album's managers" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>" }
          ], "Changes what the <b>Edit Album</b> and Album <b>Edit</b> pages change. Only what you send changes. Projects are added and removed with <code>/albums/{id}/projects</code>.")}
          ${endpointCard("POST", "/albums/{id}/projects", "Add Projects to an Album", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "project_ids", type: "integer[]", required: true, desc: "Projects to add" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Album" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not one of the Album's managers" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" }
          ], "Keeps the Projects already in the Album. Another Organisation's Project is invited instead and shows in <code>pending_project_ids</code>.")}
          ${endpointCard("DELETE", "/albums/{id}/projects", "Remove Projects from an Album", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "project_ids", type: "integer[]", required: true, desc: "Projects to take out, in the JSON body" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Album" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not one of the Album's managers" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" }
          ], "The Projects themselves don't change.")}
          ${endpointCard("GET", "/albums/{id}/targets", "Get an Album's targets", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>target_type</code>, <code>year_start_date</code>, and the one-off targets on its <code>metrics</code> (Changes and Indicators) and <code>trackers</code>, and its <code>deadlines</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Album's targets" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" }
          ], "What the Album's <b>Set Targets</b> page shows. With <code>automatic_target</code> the Album adds up its Projects' targets from <code>year_start_date</code>; with <code>manual_target</code> it has its own.")}
          ${endpointCard("PATCH", "/albums/{id}/targets", "Set an Album's targets", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "target_type", type: "string", required: false, desc: "<code>manual_target</code> or <code>automatic_target</code>" },
            { name: "year_start_date", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "metrics", type: "object[]", required: false, desc: "<code>[{metric_type: Change|Indicator, metric_id, target}]</code>" },
            { name: "trackers", type: "object[]", required: false, desc: "<code>[{tracker_type: CohortTracker|WorkflowTracker|FormulaTracker|FilteredMetric, tracker_id, target}]</code>" },
            { name: "deadlines", type: "object[]", required: false, desc: "<code>[{metric_type, metric_id, date, number}]</code>. Replaces all the Album's deadline targets; <code>[]</code> clears them" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The targets" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Album's targets" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>, e.g. a metric or tracker that isn't on the Album; nothing is saved" }
          ], "Saves what the Album's <b>Set Targets</b> page saves. Only metrics and trackers already on the Album can be given a target. Metric, tracker and deadline targets are only saved while the Album uses manual targets.")}
          ${endpointCard("GET", "/albums/{id}/project_contributions", "See each Project's contribution to an Album", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>all_time</code> (default), <code>period</code> (between two of the Album's Target Deadlines) or <code>year_to_date</code> (one year from its Year Start)" },
            { name: "end_date", type: "string", required: false, desc: "YYYY-MM-DD: the last day of a period or year listed in <code>timeframes</code>. Without it, the current one" },
            { name: "page", type: "integer", required: false, desc: "Page of metrics" },
            { name: "per_page", type: "integer", required: false, desc: "Metrics per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>timeframes</code> to choose from, the <code>selected_timeframe</code>, the Album's <code>projects</code> with their colours, and in <code>data</code> each metric's <code>total</code>, <code>target</code> and <code>percentage</code> with each Project's <code>subtotal</code> and <code>contribution_percentage</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Album you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: an unknown <code>timeframe</code>, an <code>end_date</code> that isn't a date, or <code>per_page</code> over 200" }
          ], "What the Album page's <b>Project Contributions</b> views show: how much of the progress towards each Activity and Outcome metric came from each of the Album's open Projects. Over all time, each Project's own target is given too, or <code>target_unavailable</code> when the Project sets that metric's targets by deadline.")}
        </div>
      </section>

      <!-- Signup Pages -->
      <section class="section" id="signup-pages">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Signup Pages</h2>
        <div class="section-desc">
          <p>A Signup Page (<code>referral_link_details</code> in the API) is a public form people fill in to sign themselves, and often their family, up. Each person becomes a Contact in a Project. A <strong>fixed</strong> Signup Page collects individuals A, B, C in a fixed order; a <strong>flexible</strong> one collects people per audience (a Beneficiary Role), in any number and order. Organisation Editors see all their Organisation's Signup Pages; Project Editors, Reporters and Observers see those that collect into their Projects.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/referral_link_details", "List Signup Pages", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's Signup Pages" },
            { name: "search", type: "string", required: false, desc: "Only Signup Pages whose name contains this text, in any case, as the search box on Manage Signup Pages finds them" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only Signup Pages updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Signup Pages, ordered by name" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "What the <b>Manage Sign-up Pages</b> table shows for each Signup Page: <code>type</code> (<code>fixed</code> or <code>flexible</code>), <code>status</code> and <code>active</code>, <code>public_link</code> (the customised link when there is one), <code>emails_enabled</code>, <code>allow_finish_later</code> (whether people can save it part-way through and finish it later), who created and last updated it and when, and <code>individuals</code>: each individual or audience with its Contact Form, Project, project status, Surveys and any Wave, and <code>send_emails</code>. Deactivated Signup Pages are included.")}
          ${endpointCard("POST", "/referral_link_details", "Make a Signup Page", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation. You must be an Organisation Editor of it" },
            { name: "name", in: "body", type: "string", required: true, desc: "The Signup Page's name" },
            { name: "type", in: "body", type: "string", required: true, desc: "<code>fixed</code> or <code>flexible</code>" },
            { name: "active", in: "body", type: "boolean", required: false, desc: "Default <code>true</code>" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "Individual A's Project (fixed). For flexible, defaults to the first audience's" },
            { name: "beneficiary_state_id", in: "body", type: "integer", required: false, desc: "The project status people are added with" },
            { name: "contact_form_id", in: "body", type: "integer", required: false, desc: "Individual A's Contact Form" },
            { name: "surveys", in: "body", type: "object[]", required: false, desc: "<code>{id, wave_id}</code>: Surveys the Project collects, each with an optional Wave" },
            { name: "allow_finish_later", in: "body", type: "boolean", required: false, desc: "Default <code>false</code>. Let people save the Signup Page part-way through and finish it later from a resume link (<b>Allow people to save this form and finish it later</b>). Unfinished forms are deleted 30 days after they were last saved" },
            { name: "individuals", in: "body", type: "object[]", required: false, desc: "Fixed: Individual B, C, ... each with <code>relationship_category_id</code>, <code>relationship</code> (its parent or child title, e.g. <code>Child</code>), <code>project_id</code>, <code>beneficiary_state_id</code>, <code>contact_form_id</code> and <code>surveys</code>" },
            { name: "audiences", in: "body", type: "object[]", required: false, desc: "Flexible: one per audience with <code>beneficiary_role_id</code>, <code>project_id</code>, <code>beneficiary_state_id</code>, <code>contact_form_id</code> and <code>surveys</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Signup Page, as the list shows it, with its <code>public_link</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "An Organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code> naming each problem, e.g. no Relationship Category for a fixed Signup Page, an audience without a permitted relationship, or another Organisation's Project or Contact Form" }
          ], "Makes a Signup Page as the <b>New Signup Page</b> screen does. A <b>fixed</b> Signup Page needs the Organisation to have a Relationship Category; each audience on a <b>flexible</b> one needs a permitted relationship.")}
          ${endpointCard("GET", "/referral_link_details/{id}", "Get a Signup Page", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Signup Page ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Signup Page as the list shows it, with the settings the <b>Edit Signup Page</b> screen can change" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Signup Page you can't see" }
          ], "One Signup Page, with its introduction (<code>description</code>), <code>thank_you_message</code>, <code>referrer</code>, <code>event_guests</code>, <code>after_signup_url</code>, <code>deactivated_url</code> and on/off settings.")}
          ${endpointCard("PATCH", "/referral_link_details/{id}", "Change a Signup Page", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Signup Page ID" },
            { name: "name", in: "body", type: "string", required: false, desc: "The Signup Page's name" },
            { name: "active", in: "body", type: "boolean", required: false, desc: "Switch the Signup Page on or off" },
            { name: "description", in: "body", type: "string", required: false, desc: "The introduction at the top of the page" },
            { name: "thank_you_message", in: "body", type: "string", required: false, desc: "Shown after signing up" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "Fixed only. Individual A's Project" },
            { name: "beneficiary_state_id", in: "body", type: "integer", required: false, desc: "Fixed only. The project status Individual A is added with" },
            { name: "contact_form_id", in: "body", type: "integer", required: false, desc: "Fixed only. Individual A's Contact Form" },
            { name: "surveys", in: "body", type: "object[]", required: false, desc: "Fixed only. Individual A's surveys, <code>{id, wave_id}</code>. Replaces the current ones" },
            { name: "individuals", in: "body", type: "object[]", required: false, desc: "Fixed: people to change (<code>label</code>, e.g. <code>Individual B</code>), add (no <code>label</code>) or take off (<code>remove: true</code>), with the fields used to make a Signup Page" },
            { name: "audiences", in: "body", type: "object[]", required: false, desc: "Flexible: audiences to change, add or take off in the same way" },
            { name: "allow_finish_later", in: "body", type: "boolean", required: false, desc: "Let people save it and finish it later" },
            { name: "allow_referrer", in: "body", type: "boolean", required: false, desc: "Allow the referrer to be stored" },
            { name: "referrer", in: "body", type: "string", required: false, desc: "Fixed only. The label of the person who is the referrer, or <code>null</code>" },
            { name: "see_summary", in: "body", type: "boolean", required: false, desc: "Show people a summary of their answers at the end" },
            { name: "display_project_image", in: "body", type: "boolean", required: false, desc: "Fixed only. Show the Project's image at the top" },
            { name: "hide_add_another", in: "body", type: "boolean", required: false, desc: "Fixed only. Hide the <b>Add another</b> button on the thank-you page" },
            { name: "delete_abandoned_contacts", in: "body", type: "boolean", required: false, desc: "Delete the Contacts when someone doesn't finish the Signup Page's surveys" },
            { name: "after_signup_url", in: "body", type: "string", required: false, desc: "Web page people go to after signing up, or <code>null</code> for the standard thank-you page" },
            { name: "deactivated_url", in: "body", type: "string", required: false, desc: "Web page people go to when the Signup Page is deactivated, or <code>null</code> for the standard page" },
            { name: "event_guests", in: "body", type: "string[]", required: false, desc: "The labels of the people added as guests when the Signup Page is used for an event" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Signup Page as saved" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Signup Page in an Organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code> naming each problem, e.g. another Organisation's Project or Contact Form, or a person who isn't on the Signup Page" }
          ], "Saves what the <b>Edit Signup Page</b> screen saves. Send only what you want to change: settings and people you leave out stay as they are. A Signup Page's type can't be changed. Everything is saved or nothing is.")}
          ${endpointCard("GET", "/referral_link_details/{id}/definition", "Get a Signup Page's Form Definition", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Signup Page ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Form Definition: the Signup Page's Contact Form and Survey fields, skip logic, branding and settings, and <code>send_emails</code> when an email is on" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Signup Page you can't see" }
          ], "The same document the Offline Collector uses. When any <b>Send Emails</b> email is switched on, <code>send_emails</code> gives, for each individual and for Additional Recipients, whether the email is on and, if so, its <code>subject_line</code>, <code>message_body</code>, <code>merge_tags</code> (each <code>{{Field name}}</code> tag with the matching Contact Form field's <code>id</code> and <code>field_type</code>, or <code>null</code>), the email fields or addresses it goes to, and <code>included_individuals</code> (whose submitted details are added). Without <code>send_emails</code>, no email is on.")}
          ${endpointCard("PUT", "/referral_link_details/{id}/email_settings", "Set a Signup Page's Send Emails settings", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Signup Page ID" },
            { name: "individuals", in: "body", type: "object[]", required: false, desc: "One per individual: <code>label</code> (as the definition gives it, e.g. <code>Individual A</code>), <code>enabled</code>, <code>subject_line</code>, <code>message_body</code> (HTML), <code>recipient_field_ids</code> (email fields on the individual's Contact Form), <code>include_submission_details</code> and <code>included_individuals</code> (labels)" },
            { name: "additional_recipients", in: "body", type: "object", required: false, desc: "<code>enabled</code>, <code>recipients</code> (email addresses), <code>subject_line</code>, <code>message_body</code>, <code>include_submission_details</code> and <code>included_individuals</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>send_emails</code> as saved, in the definition's shape" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the Signup Page but aren't an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Signup Page you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: [...]}</code>: email messaging is switched off for the Organisation, an individual isn't on the Signup Page, a field isn't an email field, or an enabled email has no subject line, body or recipient" }
          ], "Saves what the <b>Send Emails</b> screen saves. Personalise an individual's email with <code>{{Field name}}</code> merge tags; Additional Recipients' emails aren't personalised. Individuals left out keep their settings. Everything is saved or nothing is.")}
        </div>
      </section>

      <!-- Users -->
      <section class="section" id="users">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Users</h2>
        <div class="section-desc">
          <p>Platform users with login credentials. Creating users requires a separate API Key — request one at <a href="mailto:api-key-request@makerble.com" style="color:var(--brand-blue)">api-key-request@makerble.com</a>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/users", "List all Users", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Users" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ])}
          ${endpointCard("GET", "/users/notification_settings", "Get your notification settings", true, [], [
            { code: "200", cls: "response-2xx", desc: "data: each setting's key, its label on the Notifications tab of User Settings, and enabled" }
          ])}
          ${endpointCard("PATCH", "/users/notification_settings", "Change your notification settings", true, [
            { name: "settings", in: "body", type: "object", required: true, desc: "Setting keys and true or false, e.g. <code>{\"event_guest_cancelled\": false}</code>. Only those sent change" }
          ], [
            { code: "200", cls: "response-2xx", desc: "All your notification settings, after the change" },
            { code: "422", cls: "response-4xx", desc: "An unknown setting, or a value that isn't true or false. Nothing changes" }
          ])}
          ${endpointCard("GET", "/users/{id}", "Get a single User", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "User ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "User record" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/users/{id}/resend_invitation", "Resend a colleague's invitation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "User ID of someone invited but not yet accepted" },
            { name: "organisation_id", in: "body", type: "integer", required: false, desc: "The Organisation to invite them into. Without it, the first Organisation they're a colleague in that you're an Organisation Admin of" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{id, email, organisation_id, invitation_status: \"sent\", message}</code>. Never the link or its token" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of that Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or someone outside your Organisations" },
            { code: "422", cls: "response-4xx", desc: "They have already set their password" },
            { code: "429", cls: "response-4xx", desc: "They have been sent 3 new links in the last hour" }
          ], "Sends a new invitation to someone shown as <b>Invited, not yet accepted</b> on Manage Colleagues, as its <b>Resend invitation</b> button does. Makerble never emails a password: the invitation has a link where they set their own. The new link stops the earlier one working.")}
          ${endpointCard("GET", "/users/{id}/specialisms", "List a colleague's Specialisms in an organisation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The colleague's User ID" },
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{user_id, charity_id, can_change, data: [{id, name}]}</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in, a colleague who isn't in it, or Specialisms turned off" }
          ], "As the <b>Specialisms</b> box on a colleague's profile. A colleague in several organisations has separate Specialisms in each. Any member of the organisation can list them; <code>can_change</code> says whether you may change them.")}
          ${endpointCard("POST", "/users/{id}/specialisms", "Add Specialisms to a colleague", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The colleague's User ID" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "skill_ids", in: "body", type: "integer[]", required: true, desc: "Specialisms of that organisation, from <code>GET /skills</code>. Others are ignored" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The colleague's Specialisms in the organisation, after the change" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't the colleague, a Team Leader of one of their Teams there, or an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in, or a colleague who isn't in it" }
          ], "The colleague, a Team Leader of one of their Teams in the organisation, or an Organisation Editor can add them.")}
          ${endpointCard("DELETE", "/users/{id}/specialisms", "Remove Specialisms from a colleague", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The colleague's User ID" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "skill_ids", in: "body", type: "integer[]", required: true, desc: "Specialisms of that organisation to remove" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The colleague's Specialisms in the organisation, after the change" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't the colleague, a Team Leader of one of their Teams there, or an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in, or a colleague who isn't in it" }
          ], "The colleague, a Team Leader of one of their Teams in the organisation, or an Organisation Editor can remove them.")}
          ${endpointCard("POST", "/users", "Create a new User", false, [], [
            { code: "200", cls: "response-2xx", desc: "User created — returns id and email" },
            { code: "422", cls: "response-4xx", desc: "Validation failed (check password requirements)" }
          ], "Requires an <code>auth_code</code> API Key. Password must be 8+ chars with at least one number, special character, and capital letter.")}
        </div>
      </section>

      <!-- Teams -->
      <section class="section" id="teams">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Teams</h2>
        <div class="section-desc">
          <p>A Team groups colleagues across an Organisation's Projects. Its people are <strong>Managers</strong> (<code>manager_ids</code>; leaders in older screens) and <strong>Members</strong> (<code>member_ids</code>). A Team can add the people who join it to Projects automatically: when <code>auto_add_to_projects</code> is true, someone joining is added, at that moment, to the Projects in <code>auto_add_project_ids</code> and to every open Project that one of the saved Projects page filters in <code>auto_add_filter_ids</code> matches. A new Manager gets <code>auto_add_manager_role</code> and a new Member <code>auto_add_member_role</code>: <code>editor</code> (Project Manager), <code>reporter</code> (Changemaker) or <code>observer</code> (Analyst). People who already have a role on a Project keep it, and someone removed from one of those Projects later isn't added back.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/teams", "List an Organisation's Teams", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation. One you aren't in reads as not found" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only Teams updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Teams" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An Organisation you aren't in" }
          ], "The Teams the Organisation's Teams page shows. Anyone in the Organisation can list them.")}
          ${endpointCard("GET", "/teams/{id}", "Get a Team", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Team ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Team, with <code>manager_ids</code>, <code>member_ids</code> and its project auto-add settings" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Team of an Organisation you aren't in" }
          ])}
          ${endpointCard("PATCH", "/teams/{id}", "Set which Projects a Team adds people to", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Team ID" },
            { name: "auto_add_to_projects", type: "boolean", required: false, desc: "Turn adding people to Projects on or off" },
            { name: "auto_add_project_ids", type: "integer[]", required: false, desc: "Open Projects of the Team's Organisation (replaces the list)" },
            { name: "auto_add_filter_ids", type: "integer[]", required: false, desc: "Saved Projects page filters you can use: <code>saved_filters</code> from <code>GET /project_automations/options</code> (replaces the list)" },
            { name: "auto_add_manager_role", type: "string", required: false, desc: "<code>editor</code>, <code>reporter</code> or <code>observer</code> for a new Manager (default <code>editor</code>)" },
            { name: "auto_add_member_role", type: "string", required: false, desc: "<code>editor</code>, <code>reporter</code> or <code>observer</code> for a new Member (default <code>reporter</code>)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated Team" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of the Team's Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Team of an Organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: {field: [...]}}</code>, e.g. another Organisation's Project or an unknown role" }
          ], "Changes the <b>Automatically add managers and members to projects</b> settings, as the Create/Edit Team popup does. Send only the fields to change. It doesn't add the Team's current people to anything; people are added only as they join.")}
          ${endpointCard("POST", "/teams/{id}/members", "Add colleagues to a Team", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Team ID" },
            { name: "user_ids", type: "integer[]", required: true, desc: "Colleagues (users) already in the Team's Organisation" },
            { name: "role", type: "string", required: true, desc: "<code>member</code> or <code>manager</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Team, with the people added" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of the Team's Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Team of an Organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors: {field: [...]}}</code>, e.g. someone who isn't a colleague, or an unknown role" }
          ], "Adds people as the Create/Edit Team popup and the Teams tab of <b>Invite a colleague</b> do, leaving the Team's other people as they are. When the Team adds people to Projects, the ones who join are added to them too.")}
        </div>
      </section>

      <!-- Contacts (Beneficiaries) -->
      <section class="section" id="contacts">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Contacts</h2>
        <div class="section-desc">
          <p>Contacts (Beneficiaries in the API) are the people your organisation works with. Each Contact belongs to an Organisation and can be enrolled in multiple Projects. Custom fields are defined per Contact Bio Form.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Call <code>GET /beneficiary_types</code> to get the <code>beneficiary_type_id</code> (1=Person, 2=Object, 3=Organisation, 4=Animal) and <code>GET /custom_fields</code> to discover custom field IDs before creating a Contact.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/beneficiaries", "List all Contacts", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "charity_id", type: "integer", required: false, desc: "Filter to Contacts in this Organisation" },
            { name: "project_id", type: "integer", required: false, desc: "Filter to Contacts enrolled in this Project" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Contacts including custom fields" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "Fields hidden from you by <strong>Field Visibility</strong> come back with <code>restricted: true</code> and a null value (custom fields), or null and named in <code>restricted_fields</code> (<code>dob</code>, <code>mobile</code>, <code>email</code>, <code>address</code>).")}
          ${endpointCard("GET", "/beneficiaries/{id}", "Get a single Contact", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Full Contact profile with all custom fields, and <code>weekly_availability</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "Opening a Contact this way is recorded in its <strong>Access Log</strong>, the audit trail of who has viewed it, under your name and marked as via the API (or via MCP when the Makerble MCP server sends <code>X-Makerble-Client: makerble-mcp</code>). Views less than 30 minutes apart are counted together. Use <code>GET /beneficiaries</code> when you only need to find or scan Contacts. Fields hidden from you by <strong>Field Visibility</strong> come back with <code>restricted: true</code> and a null value (custom fields), or null and named in <code>restricted_fields</code> (<code>dob</code>, <code>mobile</code>, <code>email</code>, <code>address</code>). <code>weekly_availability</code> is the Contact's <strong>Weekly availability</strong>: the most recently saved answer to a Weekly availability field on their Contact Forms, as <code>times</code> (<code>[{day, from, to}]</code>, in the organisation's timezone) with <code>source_form_id</code>, <code>source_field_id</code> and <code>answered_at</code>, or null. When Field Visibility hides that field from you, <code>times</code> is null and <code>restricted</code> is true. Each custom field also has <code>field_class</code> and <code>field_id</code>, which name the field itself: send them to <code>PATCH /beneficiaries/{beneficiary_id}/bio_fields</code> to change its answer (<code>id</code> is the field's place on a form).")}
          ${endpointCard("POST", "/beneficiaries", "Create a Contact", true, [], [
            { code: "200", cls: "response-2xx", desc: "Contact created" },
            { code: "422", cls: "response-4xx", desc: "Validation failed (name and owner_id are required), a field hidden from you by Field Visibility was sent, or a Weekly availability answer can't be read" }
          ], "Required fields: <code>beneficiary.name</code>, <code>beneficiary.owner_id</code> (User ID of the record owner). Submit custom field values as <code>custom_fields: {\"field_id\": \"value\"}</code>. A Weekly availability field takes a list of days and times: <code>[{\"day\": \"monday\", \"from\": \"15:30\", \"to\": \"18:00\"}]</code>, times HH:MM in 15-minute steps with <code>to</code> after <code>from</code>; overlapping times on a day are joined. Setting a field hidden from you by Field Visibility is refused with 422 and an <code>errors</code> list naming it.")}
          ${endpointCard("PATCH", "/beneficiaries/{beneficiary_id}/bio_fields", "Change a Contact's Bio answers", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "fields", in: "body", type: "array", required: true, desc: "1 to 50 of <code>{field_class, field_id, value}</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Saved. <code>data</code> lists each field with what it now shows" },
            { code: "403", cls: "response-4xx", desc: "You can't edit the Contact, or Field Visibility hides a field from you" },
            { code: "404", cls: "response-4xx", desc: "The Contact or a field wasn't found" },
            { code: "422", cls: "response-4xx", desc: "A field isn't on the Contact's forms or can't be changed here, a mandatory field was left empty, or a Dropdown answer isn't one of its choices" }
          ], "Changes a Contact's answers to Bio fields, as a cell of <strong>Bio per Contact</strong> or a <strong>Custom Table</strong> does in Edit mode. <code>field_class</code> is <code>CustomField</code> (a text, number, date, time or telephone field, by id, with a string value), <code>RatioSet</code> (a Dropdown, by id, with an array of answer ids; <code>[]</code> clears it) or <code>BeneficiaryColumn</code> (<code>date_of_birth</code> or <code>address</code>). Dates may be <code>YYYY-MM-DD</code> and times <code>HH:MM</code>. A blank string clears an answer. Take <code>field_class</code> and <code>field_id</code> from the Contact's <code>custom_fields</code> in <code>GET /beneficiaries/{id}</code>. Every field is checked before anything is saved, so one refused field leaves the Contact unchanged. File, signature, weekly availability and extended table fields are changed on the Contact's Edit Bio page.")}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/summary", "Get the AI summary of a Contact (SummaryMaker)", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>status</code> (ready, stale, pending, failed or empty), <code>new_story_count</code> and the <code>summary</code>: sections Who, Progress and Watch for, each sentence with its sources (<code>bio</code>, <code>story_ids</code>)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "SummaryMaker is not turned on in this organisation's preferences" },
            { code: "404", cls: "response-4xx", desc: "Contact not found, or you can't view it" }
          ], "The summary shown in the Summary tile on the Contact profile, written by SummaryMaker from the Contact's bio and the Stories you are allowed to see. It never uses a Story you can't see. The organisation must turn on SummaryMaker in its preferences (it is off by default). If <code>status</code> is <code>pending</code>, SummaryMaker is still writing it: call again in a few seconds.")}
          ${endpointCard("POST", "/beneficiaries/{beneficiary_id}/summary", "Update the AI summary of a Contact (SummaryMaker)", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Update started; <code>status</code> is <code>pending</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "SummaryMaker is not turned on in this organisation's preferences" },
            { code: "404", cls: "response-4xx", desc: "Contact not found, or you can't view it" }
          ], "Makes a fresh summary from the latest bio and Stories, like the <b>Update summary</b> button. Poll the GET endpoint until <code>status</code> is <code>ready</code>.")}
          ${endpointCard("GET", "/beneficiaries/impact_box_data", "Get Impact Box data (Progress Trackers per Contact)", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Aggregated metric progress per Contact" }
          ], "Returns the data shown in the Progress Trackers box on a Contact Profile — total impact progress attributed to each Contact across all Changes and Indicators.")}
          ${endpointCard("GET", "/beneficiary_types", "List Contact Types", true, [], [
            { code: "200", cls: "response-2xx", desc: "Person (1), Object (2), Organisation (3), Animal (4)" }
          ])}
          ${endpointCard("GET", "/project_beneficiaries", "List Project–Contact associations", true, [
            { name: "project_ids", type: "integer[]", required: false, desc: "Only include these projects (project_ids[]=12&project_ids[]=34, or a JSON array string). Never widens access beyond the projects you can see." },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Join table records: project_id and beneficiary_id (the Contact) for each link" },
            { code: "422", cls: "response-4xx", desc: "project_ids is not an array of integers" }
          ])}
          ${endpointCard("POST", "/project_beneficiaries", "Add existing Contacts to a Project", true, [
            { name: "project_id", in: "body", type: "integer", required: true, desc: "The Project to add the Contacts to" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: true, desc: "Contacts of the Project's organisation, at most 200" },
            { name: "beneficiary_state_id", in: "body", type: "integer", required: false, desc: "The Contacts' status in the Project, from <code>beneficiary_states</code> in <code>GET /projects/{id}</code>. Default: Enrolled, or the Project's first status if Enrolled is switched off" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>data</code>: one entry per Contact with <code>id</code>, <code>project_id</code>, <code>beneficiary_id</code>, <code>beneficiary_state_id</code> and <code>already_in_project</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You may not move these Contacts between Projects, or may not give the status: a Project's preferences can restrict a status to chosen Teams and workspaces (<code>state_permissions</code>)" },
            { code: "404", cls: "response-4xx", desc: "Project not found, or in an organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Contacts not found in the Project's organisation (<code>beneficiary_ids_not_found</code>), a status not switched on for the Project, a closed Project, no ids, or more than 200" }
          ], "The same as <strong>Assign Contacts to projects</strong> on the Contacts page: each Contact added gets an activity timeline entry and the Project's team is notified. Contacts already in the Project are left as they are (<code>already_in_project: true</code>). Nothing is added if any Contact is refused. Use it before generating survey links with <code>beneficiary_ids</code> for Contacts who aren't in the Survey Campaign's Project yet. Requires an Organisation Editor, Reporter or Observer, or a user who may edit the Contact.")}
          ${endpointCard("POST", "/beneficiaries/bulk_project_moves", "Move many Contacts through Projects at once", true, [
            { name: "changes", in: "body", type: "object[]", required: true, desc: "One entry per Project: <code>project_id</code> and <code>state</code>, a status id switched on for the Project (<code>beneficiary_states</code> in <code>GET /projects/{id}</code>) or <code>remove</code>. Optional: <code>effective_date</code> (YYYY-MM-DD, today or earlier), the day the status took effect; and <code>must_be_in_project</code>, <code>true</code> to skip Contacts who aren't in this Project, making none of the changes to them" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to move, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts, e.g. <code>{\"project_ids\": [\"572\"]}</code>" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "Shortcut for <code>filter_data</code>: the Contacts in this Project" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" },
            { name: "include_results", in: "body", type: "boolean", required: false, desc: "Adds <code>results</code>, what happened to each Contact. Needs <code>beneficiary_ids</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, moved straight away: <code>id</code>, <code>status</code>, <code>total_count</code>, <code>processed_count</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>. With <code>include_results</code>, also <code>results</code>: <code>beneficiary_id</code>, <code>outcome</code> (changed, unchanged, skipped, pending or not_found) and <code>reason</code> for each Contact" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the move runs in the background. Poll <code>GET /beneficiaries/bulk_project_moves/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You may not give one of the chosen statuses, or may give no status in a Project you would remove Contacts from (<code>state_permissions</code> in the Project's preferences). Nobody is moved" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No changes, a closed Project, a status not switched on for the Project, more than 500 <code>beneficiary_ids</code>, an <code>effective_date</code> in the future or on a removal, <code>include_results</code> without <code>beneficiary_ids</code>, or no <code>charity_id</code> when you belong to several organisations" }
          ], "<strong>Move through projects</strong> for the Contacts selected on the Manage Contacts page: add them to Projects, change their status (Enrolled, Waiting List, Alumni, Declined) or remove them. Each change appears in the Contact's History, as when one Contact is moved. Contacts you only have Headline Only Access to (<code>skip_counts.headline_only</code>), or may not move between Projects (<code>skip_counts.not_allowed</code>), are skipped. To <em>add</em> Contacts to another Project, send one change. To <em>move</em> them out of one Project into another, send two: the old Project with <code>state: remove</code> and <code>must_be_in_project: true</code>, and the new Project with its status. Both happen for a Contact, or neither does, and Contacts who weren't in the old Project are skipped (<code>skip_counts.not_in_project</code>). To <em>change status</em> only for Contacts already in the Project, send one change with <code>must_be_in_project: true</code>. A Contact already in the chosen status is left as they are. Not available to connected apps (OAuth tokens) yet.")}
          ${endpointCard("GET", "/beneficiaries/bulk_project_moves/{id}", "Get the progress of a bulk project move", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The <code>id</code> returned by <code>POST /beneficiaries/bulk_project_moves</code>" },
            { name: "include_results", in: "query", type: "boolean", required: false, desc: "Adds <code>results</code>, what has happened to each Contact so far. Only for a move started with <code>beneficiary_ids</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>status</code> (pending, running, completed or failed), <code>processed_count</code> of <code>total_count</code>, <code>changed_count</code>, <code>skip_counts</code>, and <code>summary</code> once finished" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or started by someone else" },
            { code: "422", cls: "response-4xx", desc: "<code>include_results</code> for a move that chose its Contacts by filter" }
          ], "Only the user who started the move can see it.")}
          ${endpointCard("POST", "/beneficiaries/bulk_checklists", "Start a Checklist for many Contacts at once", true, [
            { name: "checklist_id", in: "body", type: "integer", required: true, desc: "The Checklist to start" },
            { name: "project_id", in: "body", type: "integer", required: true, desc: "The Project it is started through: one that lets colleagues add it by hand" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, started straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: started in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "A Checklist or Project you can't start it through, more than 500 <code>beneficiary_ids</code>, or no <code>charity_id</code> when you belong to several organisations" }
          ], "<strong>Add to › A Checklist</strong> for the Contacts selected on the Manage Contacts page. Each Contact is started as Add a Checklist on their profile does, and steps their records already prove done are ticked off. Contacts outside the Project are skipped (<code>skip_counts.not_in_project</code>), as are those you only have Headline Only Access to (<code>skip_counts.headline_only</code>). Contacts who already have the Checklist keep their progress. Organisation Editors and Reporters may use any open Project; others only Projects they are an Editor or Reporter of.")}
          ${endpointCard("POST", "/beneficiaries/bulk_relationships", "Link many Contacts to one Contact with the same relationship", true, [
            { name: "relationship_category_id", in: "body", type: "integer", required: true, desc: "One of the organisation's Relationship Categories (<code>GET /relationship_categories</code>)" },
            { name: "related_contact_id", in: "body", type: "integer", required: true, desc: "The Contact everyone is linked to" },
            { name: "related_contact_is", in: "body", type: "string", required: true, desc: "<code>parent</code> or <code>child</code>: which side of the category the related Contact takes. The selected Contacts take the other" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, linked straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: linked in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Another organisation's category or Contact, an unknown side, more than 500 <code>beneficiary_ids</code>, or no <code>charity_id</code> when you belong to several organisations" }
          ], "<strong>Add to › A relationship</strong> for the Contacts selected on the Manage Contacts page, e.g. making Oakfield School the School of every selected pupil. Each relationship is added as Add a Relationship on a Contact's profile does and appears on both Contacts' History. Skipped Contacts are counted in <code>skip_counts</code>: <code>already_linked</code> (they already have that relationship with that Contact), <code>same_contact</code>, <code>headline_only</code> and <code>not_allowed</code>.")}
          ${endpointCard("GET", "/beneficiaries/bulk_actions/{id}", "Get the progress of a bulk action on Contacts", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The <code>id</code> returned by a bulk change, e.g. <code>POST /events/{id}/guests</code> with <code>filter_data</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>action_name</code> (e.g. add_to_event, move_through_projects), <code>status</code> (pending, running, completed, failed or undone), <code>processed_count</code> of <code>total_count</code>, <code>changed_count</code>, <code>skip_counts</code>, and <code>summary</code> once finished" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or started by someone else" }
          ], "Works for any change to many Contacts at once. Only the user who started it can see it.")}
          ${endpointCard("POST", "/beneficiaries/bulk_groups", "Add many Contacts to Groups, or take them out of Groups", true, [
            { name: "add_ids", in: "body", type: "integer[]", required: false, desc: "Groups to add every Contact to, from <code>GET /groups</code>" },
            { name: "remove_ids", in: "body", type: "integer[]", required: false, desc: "Groups to take every Contact out of. Give at least one of <code>add_ids</code> and <code>remove_ids</code>, and never the same Group in both" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to change, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts, e.g. <code>{\"project_ids\": [\"572\"]}</code>" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "Shortcut for <code>filter_data</code>: the Contacts in this Project" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, changed straight away: <code>id</code>, <code>status</code>, <code>total_count</code>, <code>processed_count</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the change runs in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Nothing to add or remove, a Group that isn't the organisation's, a Group in both lists, more than 500 <code>beneficiary_ids</code>, or no <code>charity_id</code> when you belong to several organisations" }
          ], "<strong>Add or remove › Groups</strong> for the Contacts selected on the Manage Contacts page. Each change is made as ticking or unticking a Group on the Edit Contact page is, so it appears on the Contact's History. Contacts you only have Headline Only Access to (<code>skip_counts.headline_only</code>), or may not edit (<code>skip_counts.not_allowed</code>), are skipped. A Contact already in a Group being added, or not in one being removed, is left as they are.")}
          ${endpointCard("POST", "/beneficiaries/bulk_flags", "Raise Flags on many Contacts, or remove them", true, [
            { name: "add_ids", in: "body", type: "integer[]", required: false, desc: "Flags to raise on every Contact, from <code>GET /flags</code>" },
            { name: "remove_ids", in: "body", type: "integer[]", required: false, desc: "Flags to remove from every Contact. Give at least one of <code>add_ids</code> and <code>remove_ids</code>, and never the same Flag in both" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to change, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, changed straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the change runs in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Nothing to add or remove, a Flag you can't see, a Flag in both lists, or you can't raise Flags in this organisation" }
          ], "<strong>Add or remove › Flags</strong> for the Contacts selected on the Manage Contacts page. Each Flag is raised by you, as on a Contact's profile. Only the person who raised a Flag may remove it: a Contact with one raised by someone else is skipped (<code>skip_counts.raised_by_someone_else</code>), as are Contacts you only have Headline Only Access to.")}
          ${endpointCard("GET", "/flags", "List the Flags you may raise", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only Flags changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Flag's <code>id</code>, <code>name</code> and <code>color</code>, by name, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "Flags (Contact Flags), e.g. Safeguarding concern. A Flag restricted to Teams is listed only if you are in one of them. Use an <code>id</code> with <code>POST /beneficiaries/bulk_flags</code>.")}
          ${endpointCard("POST", "/flags", "Create a Flag", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "name", in: "body", type: "string", required: true, desc: "Name, e.g. Safeguarding concern" },
            { name: "color", in: "body", type: "string", required: true, desc: "A hex colour, e.g. #C2185B" },
            { name: "restricted_team_ids", in: "body", type: "integer[]", required: false, desc: "The organisation's Teams that may use the Flag. Leave out for everyone" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Flag, with its <code>restricted_team_ids</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, or Contact Flags are turned off for the organisation" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No name or colour, a colour that isn't a hex colour, or a Team of another organisation" }
          ], "Creates a Flag as the <strong>Create a flag</strong> page does.")}
          ${endpointCard("GET", "/groups", "List the organisation's Groups", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only Groups changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Group's <code>id</code> and <code>title</code>, by title, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "Groups (Contact Groups), e.g. Girls' football: the Groups the Edit Contact page offers. Use an <code>id</code> with <code>POST /beneficiaries/bulk_groups</code>. Any member of the organisation can list them.")}
          ${endpointCard("POST", "/beneficiaries/bulk_audiences", "Give many Contacts Audiences, or end them", true, [
            { name: "add_ids", in: "body", type: "integer[]", required: false, desc: "Audiences to give every Contact, from <code>GET /audiences</code>" },
            { name: "remove_ids", in: "body", type: "integer[]", required: false, desc: "Audiences to end for every Contact, today" },
            { name: "start_date", in: "body", type: "date", required: false, desc: "When the Audiences being added start. Default today" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to change, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, changed straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the change runs in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Nothing to add or remove, an Audience of another organisation, a bad <code>start_date</code>, or you aren't a colleague in the organisation" }
          ], "<strong>Add or remove › Audiences</strong> for the Contacts selected on the Manage Contacts page. Ending an Audience sets its end date to today rather than deleting it, so it stays in the Contact's history. Contacts whose Audience you may not end are skipped (<code>skip_counts.not_allowed_to_end</code>).")}
          ${endpointCard("POST", "/beneficiaries/bulk_required_skills", "Add Specialisms to many Contacts' specialist needs, or remove them", true, [
            { name: "add_ids", in: "body", type: "integer[]", required: false, desc: "Specialisms (Skills) to add, from <code>GET /skills</code>" },
            { name: "remove_ids", in: "body", type: "integer[]", required: false, desc: "Specialisms to remove. Only Organisation Editors may remove one" },
            { name: "importance", in: "body", type: "string", required: false, desc: "<code>essential</code> (default) or <code>desirable</code>, for the Specialisms being added" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to change, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, changed straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the change runs in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "Nothing to add or remove, a Specialism of another organisation, or an unknown <code>importance</code>" }
          ], "<strong>Add or remove › Specialist needs</strong> for the Contacts selected on the Manage Contacts page, as the <b>Needs a specialist in</b> box on a Contact's profile does. Anyone who can see a Contact may add a Specialism; for anyone but an Organisation Editor, a removal skips the Contact (<code>skip_counts.not_allowed_to_remove</code>). Only needs added by hand are changed: a need from a Contact form answer stays until the answer changes.")}
          ${endpointCard("GET", "/skills", "List the organisation's Specialisms (Skills)", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only Specialisms changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Specialism's <code>id</code>, <code>name</code> and <code>linked_answers</code> (<code>[{ratio_set_id, sub_ratio_ids, importance}]</code>), by name, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "Specialisms, e.g. Eating disorders. Use an <code>id</code> with <code>POST /beneficiaries/bulk_required_skills</code> or <code>POST /users/{id}/specialisms</code>. <code>linked_answers</code> are the Contact form answers that make a Contact need it.")}
          ${endpointCard("POST", "/skills", "Create a Specialism (Skill)", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "name", in: "body", type: "string", required: true, desc: "Name, e.g. Eating disorders" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Specialism" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No name" }
          ], "Creates a Specialism as the <strong>Create a specialism</strong> page does. Give it to colleagues with <code>POST /users/{id}/specialisms</code>.")}
          ${endpointCard("POST", "/skills/{id}/linked_answers", "Link a Specialism to answers in the Contact forms", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Specialism (Skill)" },
            { name: "ratio_set_id", in: "body", type: "integer", required: true, desc: "A dropdown question on one of the organisation's Contact forms, e.g. Presenting issue" },
            { name: "sub_ratio_ids", in: "body", type: "integer[]", required: true, desc: "Its answers to link, e.g. Anorexia, from <code>GET /sub_ratios</code>" },
            { name: "importance", in: "body", type: "string", required: false, desc: "<code>essential</code> (default) or <code>desirable</code>, for Contacts matched this way" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{id, name, linked_answers}</code>. Contacts are updated in the background" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "A Specialism of an organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "A question that isn't on the organisation's Contact forms, no answers, or an unknown <code>importance</code>" }
          ], "As <b>Contacts who need this specialism</b> on the Specialism's edit page. Every Contact whose form records one of the answers then needs a specialist in it, and stops needing it when the answer changes. Contacts are updated in the background; the user gets a notification when it's done. Linking an answer that's already linked changes its importance.")}
          ${endpointCard("DELETE", "/skills/{id}/linked_answers", "Unlink answers from a Specialism", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Specialism (Skill)" },
            { name: "sub_ratio_ids", in: "body", type: "integer[]", required: true, desc: "The answers to unlink" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{id, name, linked_answers}</code>. Contacts are updated in the background" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "A Specialism of an organisation you aren't in" }
          ], "Contacts who needed the Specialism only because of those answers stop needing it. Needs added by hand stay.")}
          ${endpointCard("POST", "/beneficiaries/bulk_type", "Change the Type of many Contacts", true, [
            { name: "beneficiary_type_id", in: "body", type: "integer", required: true, desc: "The Contact Type to change every Contact to, from <code>GET /beneficiary_types</code>" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "The Contacts to change, at most 500. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", in: "body", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts" },
            { name: "excluded_ids", in: "body", type: "integer[]", required: false, desc: "Contacts matching the filters to leave out" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Up to 50 Contacts, changed straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code> and <code>summary</code>" },
            { code: "202", cls: "response-2xx", desc: "More than 50 Contacts: the change runs in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No Type given" }
          ], "<strong>Add or remove › Type</strong> for the Contacts selected on the Manage Contacts page. Bio fields that only show for one Type stay saved, but are hidden while a Contact has a Type without them. Contacts you may not edit are skipped (<code>skip_counts.not_allowed</code>).")}
          ${endpointCard("GET", "/relationship_categories", "List the organisation's Relationship Categories", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only categories changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each category's <code>id</code>, <code>parent_title</code> and <code>child_title</code> (e.g. School and Pupil), and <code>counts_as_household</code>, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "The kinds of relationship Contacts can have with each other in the organisation. Any member of the organisation can list them.")}
          ${endpointCard("POST", "/relationship_categories", "Create a Relationship Category", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "parent_title", in: "body", type: "string", required: true, desc: "The first side, e.g. Parent" },
            { name: "child_title", in: "body", type: "string", required: true, desc: "The second side, e.g. Child" },
            { name: "counts_as_household", in: "body", type: "boolean", required: false, desc: "Whether Contacts linked by it count as one household. Default false" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The category made: <code>id</code>, <code>parent_title</code>, <code>child_title</code>, <code>counts_as_household</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an organisation editor (Organisation Admin)" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "A title is missing, or the pair already exists in any case: <code>existing_id</code> is the one already there, to reuse" }
          ], "<strong>New Relationship Type</strong> on the organisation's Relationship Types page, e.g. Parent &amp; Child or Client &amp; Emergency Contact. A fixed Signup Page needs one to connect the people it signs up. List them first and reuse one that fits.")}
          ${endpointCard("PATCH", "/relationship_categories/{id}", "Update a Relationship Category", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Relationship Category" },
            { name: "parent_title", in: "body", type: "string", required: false, desc: "The new first side" },
            { name: "child_title", in: "body", type: "string", required: false, desc: "The new second side" },
            { name: "counts_as_household", in: "body", type: "boolean", required: false, desc: "Whether Contacts linked by it count as one household" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The category as changed: <code>id</code>, <code>parent_title</code>, <code>child_title</code>, <code>counts_as_household</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an organisation editor (Organisation Admin)" },
            { code: "404", cls: "response-4xx", desc: "A category in an organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "A title is blank, or the new pair already exists" }
          ], "<strong>Edit</strong> on the organisation's Relationship Types page. Tick <strong>Counts as a household</strong> for family relationships such as Parent &amp; Child: Contacts linked by them, directly or through other Contacts, are then counted as one household. Households are recalculated in the background within a few minutes.")}
          ${endpointCard("GET", "/audiences", "List the organisation's audiences", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only audiences changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each audience's <code>id</code>, <code>name</code>, <code>color</code> and <code>contact_types</code>, by name, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "Audiences (Contact Roles), e.g. Participant or Parent, as on the organisation's Audiences page. A flexible Signup Page signs people up as audiences. Any member of the organisation can list them.")}
          ${endpointCard("POST", "/audiences", "Create an audience", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. Participant" },
            { name: "color", in: "body", type: "string", required: false, desc: "One of the approved colours; <code>#f96d67</code> if left out" },
            { name: "contact_type_id", in: "body", type: "integer", required: false, desc: "The Contact Type (<code>GET /beneficiary_types</code>); Person if left out" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The audience made" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an organisation editor (Organisation Admin)" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No name, a colour that isn't approved, or an unknown Contact Type" }
          ], "<strong>New Audience</strong> on the Audiences page. Names aren't unique: list them first and reuse one that fits.")}
          ${endpointCard("GET", "/permitted_relationships", "List the organisation's permitted relationships", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "relationship_category_id", in: "query", type: "integer", required: false, desc: "Only those for this Relationship Category" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only those changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each one's <code>relationship_category</code>, <code>parent_audience</code>, <code>child_audience</code> and the titles each may hold, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an organisation editor (Organisation Admin)" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in, or another organisation's category" }
          ], "Role-holder Relationships: which audience may be on each side of a Relationship Category. A flexible Signup Page can only sign people up as audiences that have one.")}
          ${endpointCard("POST", "/permitted_relationships", "Create a permitted relationship", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "relationship_category_id", in: "body", type: "integer", required: true, desc: "One of the organisation's Relationship Categories" },
            { name: "parent_audience_id", in: "body", type: "integer", required: true, desc: "The audience on the parent side (Audience A)" },
            { name: "child_audience_id", in: "body", type: "integer", required: true, desc: "The audience on the child side (Audience B)" },
            { name: "parent_audience_titles", in: "body", type: "array", required: false, desc: "Which of the category's titles the parent audience may hold; its <code>parent_title</code> if left out" },
            { name: "child_audience_titles", in: "body", type: "array", required: false, desc: "Which of the category's titles the child audience may hold; its <code>child_title</code> if left out" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The permitted relationship made" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You aren't an organisation editor (Organisation Admin)" },
            { code: "404", cls: "response-4xx", desc: "Another organisation's category or audience, or an organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "A title that isn't the category's, or a side with no title" }
          ], "<strong>New Role-holder Relationship</strong>, e.g. Parent on the parent side of Parent &amp; Child and Participant on the child side.")}
        </div>
      </section>

      <!-- Contact Bio Forms -->
      <section class="section" id="contact-forms">
        <div class="section-eyebrow">Schema</div>
        <h2 class="section-title">Contact Bio Forms</h2>
        <div class="section-desc">
          <p>Contact Bio Forms (Beneficiary Categories in the API) define the custom fields available when creating or editing a Contact. Use these endpoints to discover field IDs before calling <code>POST /beneficiaries</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/beneficiary_categories", "List all Contact Bio Forms", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list of forms" }])}
          ${endpointCard("GET", "/beneficiary_categories/{id}", "Get a single Contact Bio Form", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Form ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Form schema" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("GET", "/custom_fields", "List custom field definitions", true, [
            { name: "beneficiary_category_ids[]", type: "integer", required: false, desc: "Filter by Contact Bio Form ID (repeat for multiple)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Field definitions with IDs, names, and types" }])}
        </div>
      </section>

      <!-- Custom Tables -->
      <section class="section" id="custom-tables">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Custom Tables</h2>
        <div class="section-desc">
          <p>A Custom Table is a saved column layout for the Contacts list on <strong>Manage Contacts</strong>: one row per Contact, with the columns an Organisation chooses (basic Contact fields, Bio Form questions, survey answers, progress trackers and relationships). A table belongs to its creator (<code>owner: User</code>, only they see it) or is shared with colleagues (<code>owner: Charity</code>): with everyone (<code>visibility: charity_colleagues</code>, Organisation editors only), with chosen colleagues (<code>individual_list</code>) or with chosen Teams (<code>specific_teams</code> and <code>team_ids</code>). A Team table is seen by the Teams' members and leaders, its creator and Organisation editors. Organisation editors may share with any of the Organisation's Teams; anyone else only with Teams they lead or belong to. Its creator, or an Organisation editor for a shared table, can change it. A table you can't see returns 404; one you can see but not change returns 403.</p>
          <p>Makerble generates a table for each Contact Form and Signup Page and keeps it in step (<code>synced: true</code>, with <code>origin</code> naming the form or page). Every colleague can see it. Organisation editors can change it, but its name and columns are overwritten the next time the form, the page or a linked Survey changes.</p>
          <p><strong>Workflow:</strong> call <code>GET /custom_tables/available_columns</code> for the Organisation, pick columns from it, send them unchanged (in order) in <code>columns</code> on <code>POST /custom_tables</code>, then read values with <code>GET /custom_tables/{id}/rows</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/custom_tables", "List Custom Tables", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's tables" },
            { name: "starred", type: "boolean", required: false, desc: "<code>true</code> for only the tables you have starred" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only tables updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Custom Tables, each with its <code>columns</code>, <code>can_edit</code>, <code>starred</code>, <code>synced</code>, <code>origin</code> and <code>saved_filter_ids</code> (the saved Contacts filters it offers as preset views, among those you can see)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "Your own tables and the Organisation tables shared with you, in your Organisations.")}
          ${endpointCard("GET", "/custom_tables/available_columns", "List the columns a Custom Table can have", true, [
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: groups, each with a <code>group</code> name and its <code>columns</code> (<code>class_name</code>, <code>field_name</code>, <code>field_id</code>, <code>display_name</code>)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not one of your Organisations" }
          ], "The columns the <b>Create a table</b> form offers, grouped the same way. Fields hidden from you by Field Visibility are left out.")}
          ${endpointCard("GET", "/custom_tables/{id}", "Get a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The table: <code>name</code>, <code>owner</code>, <code>visibility</code>, <code>individual_list</code>, <code>team_ids</code>, <code>teams</code>, <code>can_edit</code>, <code>starred</code>, <code>columns</code> and <code>saved_filter_ids</code> (the saved Contacts filters it offers as preset views in its Table menu, among those you can see)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ])}
          ${endpointCard("GET", "/custom_tables/{id}/rows", "Read a page of a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" },
            { name: "project_ids", type: "string", required: false, desc: "Comma-separated Project IDs: only Contacts in any of them" },
            { name: "album_ids", type: "string", required: false, desc: "Comma-separated Album IDs you can see: only Contacts in their Projects" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Contacts per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>headers</code> (one per column) and <code>data</code>: a row per Contact with <code>contact_id</code>, <code>contact_name</code> and <code>values</code> in heading order, in the usual pagination envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Table or Album not found, or not visible to you" }
          ], "The values Manage Contacts shows for the table, for the Contacts you can see, ordered by Contact ID. Bio Form extended table fields aren't included.")}
          ${endpointCard("POST", "/custom_tables", "Create a Custom Table", true, [
            { name: "custom_table[charity_id]", in: "body", type: "integer", required: true, desc: "Organisation ID" },
            { name: "custom_table[name]", in: "body", type: "string", required: true, desc: "The table's title" },
            { name: "custom_table[columns]", in: "body", type: "array", required: false, desc: "Columns from <code>available_columns</code>, in order; <code>display_name</code> is the heading" },
            { name: "custom_table[owner]", in: "body", type: "string", required: false, desc: "<code>User</code> (default, only you) or <code>Charity</code> (shared with colleagues)" },
            { name: "custom_table[visibility]", in: "body", type: "string", required: false, desc: "For a shared table: <code>charity_colleagues</code> (everyone; editors only), <code>individual_list</code> or <code>specific_teams</code>" },
            { name: "custom_table[individual_list]", in: "body", type: "array", required: false, desc: "User IDs of the colleagues who see it, for <code>individual_list</code>" },
            { name: "custom_table[team_ids]", in: "body", type: "array", required: false, desc: "Team IDs who see it, for <code>specific_teams</code> (at least one; Teams you belong to unless you are an Organisation editor)" },
            { name: "custom_table[saved_filter_ids]", in: "body", type: "array", required: false, desc: "Saved Contacts filters you can edit, to offer as preset views in the table's Table menu" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Custom Table" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not one of your Organisations" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>: e.g. a column the Organisation doesn't offer, one hidden from you, sharing with everyone when you aren't an Organisation editor, or a Team you may not choose" }
          ], "Creates the table as <b>Manage Contacts › Custom tables › Create a table</b> does. It shows on Manage Contacts straight away.")}
          ${endpointCard("PATCH", "/custom_tables/{id}", "Change a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" },
            { name: "custom_table", in: "body", type: "object", required: true, desc: "Any of <code>name</code>, <code>columns</code>, <code>owner</code>, <code>visibility</code>, <code>individual_list</code>, <code>team_ids</code>, <code>saved_filter_ids</code> (saved Contacts filters you can edit, to offer as preset views; filters you can't edit keep their link, and <code>[]</code> removes every one you can edit)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Custom Table" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the table but may not change it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>" }
          ], "Only what you send changes. <code>columns</code> replaces all the columns; a column the table already has is kept even if it could no longer be added.")}
          ${endpointCard("DELETE", "/custom_tables/{id}", "Delete a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "You can see the table but may not delete it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ], "Deletes the table only; Contacts and their data are untouched.")}
          ${endpointCard("PUT", "/custom_tables/{id}/star", "Star a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Custom Table, with <code>starred: true</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ], "Lists the table under <b>Starred tables</b> in your own Table menu on Manage Contacts. Anyone who can see a table can star it, and nobody else's stars change. A star doesn't change the table's <code>updated_at</code>.")}
          ${endpointCard("DELETE", "/custom_tables/{id}/star", "Unstar a Custom Table", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom Table ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Custom Table, with <code>starred: false</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ], "Takes your star off. The table and everyone else's stars are untouched.")}
        </div>
      </section>

      <!-- Cases -->
      <section class="section" id="cases">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Cases</h2>
        <div class="section-desc">
          <p>Cases are structured records for a specific Contact within a Project. Each Case has a Case Owner (creator) and optional Case Workers. Case fields are defined by a Case Form (Custom Field Category).</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Call <code>GET /custom_field_categories</code> to discover field definition IDs before creating a Case.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/cases", "List all Cases", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" },
            { name: "custom_field_definition_hash", type: "object", required: false, desc: "Filter by answers to Case Form questions, keyed by question ID, e.g. <code>custom_field_definition_hash[71]=theft</code>. Each question's <code>filter_format</code> from <code>GET /cases/filter_fields</code> gives the value's shape." }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list of Cases" }],
          "Filter formats: <code>text</code> (contains), <code>number_range</code> (<code>[min]</code>/<code>[max]</code>), <code>date_range</code>, <code>time_range</code> and <code>datetime_range</code> (<code>[from]</code>/<code>[to]</code>, both included), <code>choice_ids</code> (<code>[]=</code> choice IDs), <code>yes_no</code> (<code>[]=yes</code> or <code>[]=no</code>), <code>has_files_no_files</code> (<code>[]=has_files</code> or <code>[]=no_files</code>) and <code>album_ids</code>. A Case must match every question given.")}
          ${endpointCard("GET", "/cases/filter_fields", "List the Case Form questions Cases can be filtered by", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated questions with <code>id</code>, <code>name</code>, <code>field_type</code>, <code>filter_format</code> and, for select questions, <code>choices</code>" }],
          "The questions on the Case Forms of the organisations whose Cases you can see, each once, alphabetically. These are the custom filters on the Manage Cases page.")}
          ${endpointCard("POST", "/cases", "Create a Case", true, [], [
            { code: "200", cls: "response-2xx", desc: "Case created" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Required: <code>project_id</code>, <code>beneficiary_id</code>. Submit case form values in <code>custom_field_categories_definition: {field_definition_id: value}</code>.")}
          ${endpointCard("PATCH", "/cases/{id}", "Edit, reassign, close or reopen a Case", true, [
            { name: "case", type: "object", required: false, desc: "<code>title</code> and <code>description</code>" },
            { name: "case_owner_id", type: "integer", required: false, desc: "User ID of the new Case Owner: a colleague in the Case's project or an editor in its Organisation" },
            { name: "case_worker_ids", type: "array", required: false, desc: "User IDs of all the Case Workers. Replaces the current ones" },
            { name: "custom_field_categories_definition", type: "object", required: false, desc: "Answers to change, by question ID. Answers you leave out stay as they are; null removes one" },
            { name: "status", type: "string", required: false, desc: "<code>open</code> or <code>closed</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Case" },
            { code: "403", cls: "response-4xx", desc: "You can see the Case but not manage it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "Nothing was changed. <code>errors</code> lists why" }
          ],
          "Changes only the fields you send. Send <code>case_owner_id</code> alone to reassign a Case. Newly assigned colleagues are emailed and notified.")}
          ${endpointCard("POST", "/cases/{id}/close", "Close a Case", true, [], [
            { code: "200", cls: "response-2xx", desc: "The Case" },
            { code: "403", cls: "response-4xx", desc: "You can see the Case but not manage it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "Already closed, or a required survey hasn't been completed. <code>errors</code> says which" }
          ],
          "The change is recorded in the Case's history, which Workflow Trackers count.")}
          ${endpointCard("POST", "/cases/{id}/reopen", "Reopen a closed Case", true, [], [
            { code: "200", cls: "response-2xx", desc: "The Case" },
            { code: "403", cls: "response-4xx", desc: "You can see the Case but not manage it" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "Already open" }
          ])}
          ${endpointCard("GET", "/custom_field_categories", "List Case Forms (field schemas)", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Case Form schemas with field definition IDs" }])}
          ${endpointCard("POST", "/case_forms", "Create a Case Form with its questions", true, [
            { name: "organisation_id", type: "integer", required: true, desc: "The Organisation that will own it. You must be one of its admins" },
            { name: "name", type: "string", required: true, desc: "The form's name" },
            { name: "project_ids", type: "array", required: false, desc: "The projects whose Cases use it. Every project the Organisation has now, if left out" },
            { name: "questions", type: "array", required: true, desc: "Up to 50, in order. Each is a <code>custom_field_definition_id</code> to reuse a question (the <code>id</code> from <code>GET /cases/filter_fields</code>) or a <code>new_question</code> with <code>name</code>, <code>field_type</code> and, for a <code>ratio_set</code>, <code>choices</code> or a <code>list_id</code> to copy them from" },
            { name: "force", type: "boolean", required: false, desc: "Create new questions even though near-identical ones exist" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Case Form with its questions" },
            { code: "404", cls: "response-4xx", desc: "The Organisation, a project, a question or a List wasn't found, or you aren't an admin" },
            { code: "409", cls: "response-4xx", desc: "<code>duplicates</code> lists the questions to reuse, or the form with the same name" },
            { code: "422", cls: "response-4xx", desc: "Nothing was created. <code>error</code> says why" }
          ],
          "Nothing is created unless everything is.")}
          ${endpointCard("GET", "/projects_beneficiaries_cases", "List Project–Contact–Case associations", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Join table records" }])}
        </div>
      </section>

      <!-- Audio Notes -->
      <section class="section" id="audio-notes">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Audio Notes</h2>
        <div class="section-desc">
          <p>AI AudioNotes (CaseNotes in the API) are audio recordings of a conversation with one Contact (<code>note_type: case_note</code>) or of an Event session (<code>note_type: session_note</code>). Makerble transcribes and summarises each one, then writes a draft survey response from the summary for a colleague to check and save. These endpoints return the same Audio Notes the user sees on the <strong>Audio Notes</strong> page: every one in the Organisations they are an admin of and the Projects they are a Project Editor of, plus the ones they recorded themselves.</p>
          <p><code>source</code> is <code>product</code> for a recording made in Makerble and <code>manual</code> for an attached audio file. <code>platform</code> is <code>desktop_web</code>, <code>mobile_web</code> or <code>api</code>, and null for notes made before it was recorded.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/case_notes", "List Audio Notes", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only Audio Notes in this Organisation" },
            { name: "project_id", type: "integer", required: false, desc: "Only Audio Notes in this Project" },
            { name: "beneficiary_id", type: "integer", required: false, desc: "Only CaseNotes about this Contact" },
            { name: "event_id", type: "integer", required: false, desc: "Only SessionNotes about this Event" },
            { name: "note_type", type: "string", required: false, desc: "<code>case_note</code> or <code>session_note</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list of Audio Notes, newest first" }])}
          ${endpointCard("GET", "/case_notes/{id}", "Get an Audio Note", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "Audio Note (CaseNote) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Audio Note with its <code>transcript</code> and <code>summary</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one the user may see" }
          ])}
          ${endpointCard("POST", "/case_notes", "Attach an audio file as a new Audio Note", true, [
            { name: "charity_id", type: "integer", required: true, in: "form", desc: "An Organisation with AI AudioNotes turned on" },
            { name: "project_id", type: "integer", required: true, in: "form", desc: "One of its running Projects the user is a member of" },
            { name: "note_type", type: "string", required: true, in: "form", desc: "<code>case_note</code> or <code>session_note</code>" },
            { name: "beneficiary_id", type: "integer", required: false, in: "form", desc: "Required for a <code>case_note</code>: a Contact in the Project the user may see" },
            { name: "event_id", type: "integer", required: false, in: "form", desc: "Optional for a <code>session_note</code>: an Event in the Project the user manages or works on" },
            { name: "audio_file", type: "file", required: true, in: "form", desc: "MP3, M4A, MP4, WAV, WEBM, OGG, OGA, AAC or FLAC, up to 200 MB" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created and queued for transcription" },
            { code: "422", cls: "response-4xx", desc: "A choice is missing or not allowed, or the file is not supported audio" },
            { code: "503", cls: "response-5xx", desc: "The file could not be stored; nothing was created" }
          ], "Send as <code>multipart/form-data</code>, then poll <code>GET /case_notes/{id}</code> until <code>status</code> is <code>completed</code>.")}
          ${endpointCard("DELETE", "/case_notes/{id}/recording", "Delete an Audio Note's recording", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "Audio Note (CaseNote) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Audio Note, with <code>has_recording: false</code>" },
            { code: "403", cls: "response-4xx", desc: "Only the Organisation's admins may delete a recording" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one the user may see" },
            { code: "422", cls: "response-4xx", desc: "Still being transcribed" },
            { code: "503", cls: "response-5xx", desc: "Could not be removed from storage; nothing changed" }
          ], "Keeps the note, its transcript, summary and survey response. Cannot be undone.")}
        </div>
      </section>

      <section class="section" id="tasks">
        <div class="section-eyebrow">Core resource</div>
        <h2 class="section-title">Tasks</h2>
        <div class="section-desc">
          <p>Tasks are to-dos and reminders, for one person, named colleagues or a group. The API shows the same tasks as your Tasks page: those you created, were assigned or share as part of a group. Anyone who can see a task can change it.</p>
          <p>Put the fields inside <code>task</code> when you create or change one, and send <code>Accept: application/json</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/tasks", "List tasks", true, [
            { name: "assignee_id", in: "query", type: "integer", required: false, desc: "Tasks assigned to this person by name. A task assigned to a group names nobody" },
            { name: "assignee_setting", in: "query", type: "string", required: false, desc: "Who the task is for: <code>only_me</code>, <code>individual_list</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code> or <code>charity_plus_network</code>" },
            { name: "share_setting", in: "query", type: "string", required: false, desc: "Who else its details are shared with: <code>everyone</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code>, <code>only_me</code> or <code>charity_plus_network</code>" },
            { name: "created_by", in: "query", type: "integer", required: false, desc: "Tasks this person created" },
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "Only this organisation's tasks" },
            { name: "beneficiary_id", in: "query", type: "integer", required: false, desc: "Tasks about this Contact (Beneficiary)" },
            { name: "project_id", in: "query", type: "integer", required: false, desc: "Tasks in this Project" },
            { name: "case_id", in: "query", type: "integer", required: false, desc: "Tasks on this Case" },
            { name: "survey_id", in: "query", type: "integer", required: false, desc: "Tasks about this Survey (Story Category)" },
            { name: "indicator_id", in: "query", type: "integer", required: false, desc: "Tasks about this Metric (Indicator)" },
            { name: "change_id", in: "query", type: "integer", required: false, desc: "Tasks about this Activity Tracker (Change)" },
            { name: "outcome_id", in: "query", type: "integer", required: false, desc: "Tasks about this Outcome" },
            { name: "done", in: "query", type: "boolean", required: false, desc: "<code>true</code> for done tasks, <code>false</code> for those still to do" },
            { name: "deadline_from", in: "query", type: "string", required: false, desc: "Due on or after this date or time" },
            { name: "deadline_to", in: "query", type: "string", required: false, desc: "Due on or before this. A date alone includes the whole day" },
            { name: "search", in: "query", type: "string", required: false, desc: "Words in the name or description, case-insensitive" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only tasks changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: the tasks, newest first, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "<code>error</code>: a date, id or setting that isn't one" }
          ], "Filters only narrow the list, so every filter you send must match.")}
          ${endpointCard("GET", "/tasks/{id}", "Get a task", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Task ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The task, with its <code>deadline</code>, a <code>url</code> that opens it on the Tasks page, its <code>source_story_id</code> (null when there is none or you can't see that story), <code>assignees</code>, <code>projects</code>, <code>cases</code>, <code>surveys</code>, <code>indicators</code>, <code>changes</code> and <code>outcomes</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "A task you can't see" }
          ], "")}
          ${endpointCard("POST", "/tasks", "Create a task", true, [
            { name: "name", in: "body", type: "string", required: true, desc: "What to do" },
            { name: "description", in: "body", type: "string", required: false, desc: "More detail. Scripts are removed" },
            { name: "deadline", in: "body", type: "string", required: false, desc: "A date or a date and time. <code>null</code> removes it" },
            { name: "done", in: "body", type: "boolean", required: false, desc: "<code>true</code> marks it done, <code>false</code> undoes that" },
            { name: "beneficiary_id", in: "body", type: "integer", required: false, desc: "The Contact it is about" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Defaults to the Contact's" },
            { name: "source_story_id", in: "body", type: "integer", required: false, desc: "The story it was made from, which you must be able to see. <code>null</code> removes it" },
            { name: "assignee_ids", in: "body", type: "integer[]", required: false, desc: "The people to do it" },
            { name: "assignee_setting", in: "body", type: "string", required: false, desc: "Who it is for: <code>only_me</code>, <code>individual_list</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code> or <code>charity_plus_network</code>" },
            { name: "share_setting", in: "body", type: "string", required: false, desc: "Who else its details are shared with: <code>everyone</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code>, <code>only_me</code> or <code>charity_plus_network</code>" },
            { name: "project_ids", in: "body", type: "integer[]", required: false, desc: "Projects (workspaces) it belongs to" },
            { name: "case_ids", in: "body", type: "integer[]", required: false, desc: "Cases it belongs to" },
            { name: "survey_ids", in: "body", type: "integer[]", required: false, desc: "Surveys (Story Categories) it relates to" },
            { name: "indicator_ids", in: "body", type: "integer[]", required: false, desc: "Metrics (Indicators) it relates to" },
            { name: "change_ids", in: "body", type: "integer[]", required: false, desc: "Activity Trackers (Changes) it relates to" },
            { name: "outcome_ids", in: "body", type: "integer[]", required: false, desc: "Outcomes it relates to" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The task" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>: no name, a date that isn't one, or a Contact, colleague or other id you can't choose" }
          ], "Without assignees it is yours alone. Colleagues you assign are notified, if they have that notification on.")}
          ${endpointCard("PATCH", "/tasks/{id}", "Change a task, or mark it done", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Task ID" },
            { name: "name", in: "body", type: "string", required: false, desc: "What to do" },
            { name: "description", in: "body", type: "string", required: false, desc: "More detail. Scripts are removed" },
            { name: "deadline", in: "body", type: "string", required: false, desc: "A date or a date and time. <code>null</code> removes it" },
            { name: "done", in: "body", type: "boolean", required: false, desc: "<code>true</code> marks it done, <code>false</code> undoes that" },
            { name: "beneficiary_id", in: "body", type: "integer", required: false, desc: "The Contact it is about" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Defaults to the Contact's" },
            { name: "source_story_id", in: "body", type: "integer", required: false, desc: "The story it was made from, which you must be able to see. <code>null</code> removes it" },
            { name: "assignee_ids", in: "body", type: "integer[]", required: false, desc: "The people to do it" },
            { name: "assignee_setting", in: "body", type: "string", required: false, desc: "Who it is for: <code>only_me</code>, <code>individual_list</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code> or <code>charity_plus_network</code>" },
            { name: "share_setting", in: "body", type: "string", required: false, desc: "Who else its details are shared with: <code>everyone</code>, <code>only_charity_colleagues</code>, <code>only_project_colleagues</code>, <code>only_me</code> or <code>charity_plus_network</code>" },
            { name: "project_ids", in: "body", type: "integer[]", required: false, desc: "Projects (workspaces) it belongs to" },
            { name: "case_ids", in: "body", type: "integer[]", required: false, desc: "Cases it belongs to" },
            { name: "survey_ids", in: "body", type: "integer[]", required: false, desc: "Surveys (Story Categories) it relates to" },
            { name: "indicator_ids", in: "body", type: "integer[]", required: false, desc: "Metrics (Indicators) it relates to" },
            { name: "change_ids", in: "body", type: "integer[]", required: false, desc: "Activity Trackers (Changes) it relates to" },
            { name: "outcome_ids", in: "body", type: "integer[]", required: false, desc: "Outcomes it relates to" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The task" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "A task you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>: no name, a date that isn't one, or a Contact, colleague or other id you can't choose" }
          ], "Only the fields you send change. A list replaces the one the task has, and <code>[]</code> empties it.")}
        </div>
      </section>

      <!-- Surveys -->
      <section class="section" id="surveys">
        <div class="section-eyebrow">Surveys &amp; Stories</div>
        <h2 class="section-title">Surveys</h2>
        <div class="section-desc">
          <p>Surveys (Story Categories in the API) are the form templates used to create Stories. A Survey must be deployed as a Survey Campaign (Project Story Category) before Stories can be created with it in a Project.</p>
        </div>
        <div class="callout callout-warning">
          <span class="callout-icon">⚠</span>
          <span><strong>Always call <code>GET /story_categories/:id</code> before posting a Story.</strong> It returns the survey's fields, Indicator IDs, Outcome IDs, and valid Sub Ratio IDs — all of which are required in the Story payload.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/story_categories", "List all Surveys", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list of Surveys" }])}
          ${endpointCard("GET", "/story_categories/{id}", "Get a Survey with full field detail", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Survey with contact_mode, current_fields, scale_indicator_choices, and verdict_data" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "Returns all questions in order (<code>current_fields</code>), the choice type (single/multiple) for each Scale Indicator (<code>scale_indicator_choices</code>), and scoring bands (<code>verdict_data</code>). <code>contact_mode</code> says how the survey is shown when someone tries it on a toolkit page: <code>one_contact</code> (About one contact) or <code>several_contacts</code> (Several or no contacts).")}
          ${endpointCard("GET", "/story_categories/{id}/verdicts", "Get verdict scores for a Survey Campaign", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey ID" },
            { name: "project_id", type: "integer", required: true, desc: "Project the Survey Campaign belongs to" },
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Total points per Contact per submission, grouped by beneficiary" }])}
          ${endpointCard("GET", "/story_categories/{id}/itemised_totals", "Get a Survey's itemised totals", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey ID" },
            { name: "project_ids", type: "integer[]", required: false, desc: "Projects to show, a row each. Leave out for every Project you may view that uses the Survey" },
            { name: "album_ids", type: "integer[]", required: false, desc: "Albums to show, a row each adding up its Projects. Overrides <code>project_ids</code>" },
            { name: "date_happened_from", type: "date", required: false, desc: "YYYY-MM-DD. Also <code>date_happened_to</code>, <code>date_posted_from</code> and <code>date_posted_to</code>" },
            { name: "label_ids", type: "integer[]", required: false, desc: "Only Stories with one of these Labels" },
            { name: "group_ids", type: "integer[]", required: false, desc: "Only answers from Contacts in one of these Contact Groups" },
            { name: "scope", type: "string", required: false, desc: "<code>all</code> (default), <code>earliest</code> or <code>latest</code>: which responses from each Contact count" },
            { name: "page", type: "integer", required: false, desc: "Page number (pages run over tables)" },
            { name: "per_page", type: "integer", required: false, desc: "Tables per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>row_type</code> (<code>project</code> or <code>album</code>), <code>rows</code>, and one table per <code>data</code> entry: <code>kind</code>, <code>title</code>, <code>columns</code>, optional <code>column_groups</code> and <code>unit</code>, and <code>rows</code> of <code>{id, name, values, percentages}</code>" },
            { code: "404", cls: "response-4xx", desc: "Survey not found, or not used on any Project you can view" },
            { code: "422", cls: "response-4xx", desc: "Bad ids, date, <code>scope</code> or <code>per_page</code>" }
          ], "The Survey's Itemised totals page as data: its results side by side, with a table per tracker (Activity change, Participation change, Achievement, Choice, Numerical) and, when Verdicts are on, Verdicts, Verdicts across intervals and Change in verdicts across intervals. An answer is one Contact's response in one Story.")}
          ${endpointCard("GET", "/project_story_categories", "List Survey Campaigns", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Surveys deployed to specific Projects, with their display settings (including hide_unanswered_questions and allow_respondent_finish_later)" }])}
          ${endpointCard("PATCH", "/project_story_categories/{id}", "Change a Survey Campaign's settings", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" },
            { name: "force_interval", in: "body", type: "boolean", required: false, desc: "\"Force colleagues to select an interval\": when true and the campaign has Waves, every story, survey invitation, shared link and automation for it must name an interval" },
            { name: "allow_sign_out_story", in: "body", type: "boolean", required: false, desc: "<code>true</code> lets anyone with the public link answer without signing in; <code>false</code> turns the link off" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated Survey Campaign, with <code>force_interval</code>, <code>allow_sign_out_story</code> and <code>public_link</code> (<code>null</code> while the link is off)" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found, or another organisation's" },
            { code: "422", cls: "response-4xx", desc: "No setting sent, or one is not true/false" }
          ], "New Survey Campaigns have <code>force_interval: true</code>; existing ones were left at <code>false</code>. Send at least one setting. If the campaign requires an interval, add <code>send_survey_wave_id</code> to the query of <code>public_link</code>.")}
          ${endpointCard("POST", "/project_story_categories/{id}/sample_responses", "Add sample responses to a Survey Campaign", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{project_story_category_id, sample_responses: 6}</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found, or another organisation's" },
            { code: "422", cls: "response-4xx", desc: "It already has real responses, or the Survey has no questions sample responses can answer" }
          ], "Six made-up responses that show what the results will look like. They are labelled as samples, notify nobody and count in totals until they are removed. The first real response removes them.")}
          ${endpointCard("DELETE", "/project_story_categories/{id}/sample_responses", "Remove a Survey Campaign's sample responses", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{project_story_category_id, sample_responses: 0}</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found, or another organisation's" }
          ], "Real responses are never touched.")}
          ${endpointCard("DELETE", "/project_story_categories/{id}", "Remove a Survey from a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{id, project_id, story_category_id, removed: true}</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found, or another organisation's" },
            { code: "422", cls: "response-4xx", desc: "Something in the Project still depends on it; <code>error</code> says what" }
          ], "As Remove from project on a Survey Campaign page. The Survey stays in the library and its automatically created Progress Board for that Project is deleted. Refused while the Project has survey responses, draft responses, Events or Survey Invitations for it, or it is the Project's default survey: deactivate it instead.")}
          ${endpointCard("GET", "/project_story_categories/{id}/survey_waves", "List the Waves of a Survey Campaign", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Waves (id, name, priority) in priority order; empty if the Survey Campaign doesn't use Waves" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found" }
          ], "Use a Wave's <code>id</code> as <code>send_survey_wave_id</code> when generating survey links.")}
          ${endpointCard("POST", "/project_story_categories/{id}/survey_links", "Generate personal survey links (without sending)", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" },
            { name: "beneficiary_ids", in: "body", type: "integer[]", required: false, desc: "Contacts in the Survey Campaign's Project" },
            { name: "emails", in: "body", type: "string[]", required: false, desc: "Email addresses, matched to an existing Contact of the organisation or creating one. No email is sent." },
            { name: "send_survey_wave_id", in: "body", type: "integer", required: false, desc: "Wave, from the Waves endpoint. Required when the Survey Campaign's <code>force_interval</code> is true and it has Waves" },
            { name: "link_expiry", in: "body", type: "string", required: false, desc: "<code>use_once</code> (default) or <code>evergreen</code>" },
            { name: "is_anonymised", in: "body", type: "boolean", required: false, desc: "Default false" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>send_survey_id</code> and <code>data</code>: one link per Contact with <code>survey_url</code>, <code>survey_token</code>, <code>link_expiry</code>, <code>expired</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found" },
            { code: "422", cls: "response-4xx", desc: "Contacts outside the Project (<code>invalid_beneficiary_ids</code>, split into <code>beneficiary_ids_not_in_project</code>: in the organisation but not the Project, add them with <code>POST /project_beneficiaries</code> first; and <code>beneficiary_ids_not_found</code>: not Contacts of the organisation), over 200 recipients, no recipients, an unavailable Wave, or no Wave when the Survey Campaign forces one (<code>errors: [\"Select an interval for this survey.\"]</code>)" }
          ], "Generates the same personal links as the Send Survey page, but <strong>sends nothing</strong>: share the returned <code>survey_url</code> yourself. At most 200 contacts and email addresses per request. A <code>use_once</code> link stops working after one response; an <code>evergreen</code> link stays active.")}
          ${endpointCard("GET", "/project_story_categories/{id}/survey_links", "List personal survey links", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Survey Campaign (Project Story Category) ID" },
            { name: "beneficiary_id", type: "integer", required: false, desc: "Only this Contact's links" },
            { name: "send_survey_wave_id", type: "integer", required: false, desc: "Only links for this Wave" },
            { name: "in_progress", type: "boolean", required: false, desc: "<code>true</code>: only links where the Contact has started a response but not finished it" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (max 200)" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of links, each with <code>responses_in_progress</code>: <code>[{send_survey_wave_id, last_updated_at}]</code>, newest first" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Editor or Organisation Editor" },
            { code: "404", cls: "response-4xx", desc: "Survey Campaign not found" }
          ], "Use it to reuse a Contact's existing link. A <code>use_once</code> link that has been answered has <code>expired: true</code>. <code>responses_in_progress</code> lists the responses the Contact started on the link but hasn't finished (the <strong>Surveys in progress</strong> column on the Response Rates tab); they're kept for 30 days after they were last updated.")}
        </div>
      </section>

      <!-- Stories -->
      <section class="section" id="stories">
        <div class="section-eyebrow">Surveys &amp; Stories</div>
        <h2 class="section-title">Stories</h2>
        <div class="section-desc">
          <p>Stories are the primary content format on Makerble — they capture text, media, and progress towards Changes and Indicators, and can be tagged to Contacts. Every Story belongs to a Project and is created using a Survey.</p>
          <p><strong>Story timestamps:</strong> <code>actual_created_at</code> = Date Posted (database time) · <code>created_at</code> = Date Happened (user-selected, can be backdated) · <code>updated_at</code> = Date Edited.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/stories", "List all Stories", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Stories with custom fields and beneficiary IDs" },
            { code: "422", cls: "response-4xx", desc: "per_page is above 200" }
          ])}
          ${endpointCard("GET", "/stories/{id}", "Get a single Story", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Story ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Full Story with custom_fields, case_ids, story_indicator_beneficiaries, story_changes, verdict_scores" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "Opening a Story this way is recorded in its <strong>Access Log</strong>, the audit trail of who has viewed it, under your name and marked as via the API (or via MCP when the Makerble MCP server sends <code>X-Makerble-Client: makerble-mcp</code>). Views less than 30 minutes apart are counted together. Use <code>GET /stories</code> when you only need to find or scan Stories.")}
          ${endpointCard("POST", "/stories", "Create a Story", true, [], [
            { code: "201", cls: "response-2xx", desc: "Story created" },
            { code: "403", cls: "response-4xx", desc: "You can't add stories to this Project, or a Contact, Survey, activity or Metric isn't from it" },
            { code: "422", cls: "response-4xx", desc: "story.project_id or story.story_category_id is missing" }
          ], `Creates a Story tagged to zero, one, or multiple Contacts. Required: <code>story.project_id</code>, <code>story.story_category_id</code>, <code>story.story_group: "change_created"</code>, <code>story.story_format: "old"</code>.
          <br/><br/><code>beneficiary_ids</code> lists the Contacts the Story is about: several, one, or <code>[]</code> for a Story about no Contact (a project-level update). <code>story.created_at</code> is the Date Happened, <code>YYYY-MM-DD</code>.
          <br/><br/>Use <code>story_indicator_beneficiaries</code> for indicator responses, and <code>custom_fields</code> for survey text, date, time and number fields.
          <br/><br/><strong>Manual Headcount</strong> (numbers without naming Contacts): <code>story_changes</code> records how many people took part in an activity, e.g. <code>[{change_id, number: 12}]</code>; <code>story_indicator_anonymous</code> records how many people gave each Metric answer, <code>[{indicator_id, indicator_type, number, sub_ratio_id or value}]</code>.
          <br/><br/><strong>Files:</strong> send a <code>multipart/form-data</code> request to fill an Attachment field (<code>custom_fields[&lt;id&gt;]</code> = the file) or attach photos to the Story (<code>story[medias_attributes][0][file]</code>).
          <br/><br/>For binary indicators: include <code>binray_indicator_value: "on"</code> if ticked — omit the record entirely if not ticked. Activity Changes cannot be tagged to individual Contacts.`)}
          ${endpointCard("POST", "/draft_stories", "Save an Answer In Progress (draft Story)", true, [], [
            { code: "201", cls: "response-2xx", desc: "Saved. Returns <code>draft_story_id</code>" },
            { code: "403", cls: "response-4xx", desc: "No permission for this Project or organisation" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], `Saves a partly completed survey response as an <strong>Answer In Progress</strong> (draft Story) for a colleague to review, finish and publish in Makerble. Use it instead of <code>POST /stories</code> when a person should check the response first.
          <br/><br/>Send <code>story.project_id</code>, <code>story.story_category_id</code> and <code>story.text</code>, plus optional <code>story.event_id</code>, <code>beneficiaries</code> (Contact IDs), <code>story_privacy</code> and <code>custom_fields</code>.
          <br/><br/>Allowed for the Project's editors, reporters and observers, the organisation's editors and reporters, and the workers and managers of <code>story.event_id</code> when that Event belongs to the Project. Anyone else gets <code>403</code>, as does a <code>story.charity_id</code> that isn't the Project's organisation.`)}
          ${endpointCard("GET", "/stories/story_category_response", "Get Stories with full survey response detail", true, [
            { name: "story_category_ids", type: "string", required: false, desc: "Filter by one or more Surveys. Accepts a JSON array, repeated story_category_ids[] params, a comma-separated list or a single ID. Only Surveys you can access are returned. story_category_id is accepted as an alias" },
            { name: "project_ids", type: "string", required: false, desc: "Filter by one or more Project IDs. Same formats as story_category_ids" },
            { name: "start_date", type: "string", required: false, desc: "YYYY-MM-DD — stories on or after this date" },
            { name: "end_date", type: "string", required: false, desc: "YYYY-MM-DD — stories on or before this date" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Stories enriched with named Indicators, Changes, and Custom Field values — ideal for reporting" },
            { code: "403", cls: "response-4xx", desc: "<code>not_available_to_connected_apps</code>: called with an Organisation API key or a connected app" }
          ], `Not yet available with an Organisation <a href="#api-keys">API key</a> or a connected app: they get <code>403</code> with <code>not_available_to_connected_apps</code>. Call it with a person's <code>X-User-Email</code> and <code>X-User-Token</code>, or, with an API key, read the same answers from <code>GET /stories</code> (each Story's <code>story_indicator_beneficiaries</code>, <code>story_change_beneficiaries</code> and <code>custom_fields</code>, filtered on <code>story_category_id</code> and <code>project_id</code>) and look up question names with <code>GET /indicators</code> and <code>GET /scale_indicator_choices</code>.`)}
          ${endpointCard("GET", "/stories/search", "Search Stories by keyword, Label or Outcome", true, [
            { name: "query", in: "query", type: "string", required: false, desc: "Keywords or a phrase; word forms match" },
            { name: "label_ids[]", in: "query", type: "integer[]", required: false, desc: "Only Stories carrying any of these Labels" },
            { name: "outcome_id", in: "query", type: "integer", required: false, desc: "Only Stories carrying a Label linked to this Outcome" },
            { name: "project_ids[]", in: "query", type: "integer[]", required: false, desc: "Only these projects; by default every project you can see" },
            { name: "story_category_id", in: "query", type: "integer", required: false, desc: "Only Stories of this Survey" },
            { name: "start_date", in: "query", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "end_date", in: "query", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 25" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each match's <code>story_id</code>, <code>story_category</code>, <code>project</code>, <code>created_at</code>, <code>labels</code> and <code>snippet</code>, in the paginated envelope, plus <code>total_count_capped</code> and <code>ignored_label_ids</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "None of query, label_ids or outcome_id, a date not in YYYY-MM-DD, or per_page over 25" }
          ], "Give at least one of <code>query</code>, <code>label_ids</code> or <code>outcome_id</code>. Searches Story text and written Survey answers; snippets are up to 300 characters with Contacts' names replaced by <code>[name]</code>. With a query, results are ordered by relevance; without one, newest first. <code>total_count</code> stops at 1000.")}
          ${endpointCard("GET", "/stories/search_labels", "List the Labels used on Stories, with counts", true, [
            { name: "project_ids[]", in: "query", type: "integer[]", required: false, desc: "Only these projects; by default every project you can see" },
            { name: "start_date", in: "query", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "end_date", in: "query", type: "string", required: false, desc: "YYYY-MM-DD" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Label's <code>id</code>, <code>name</code>, <code>stories_in_scope</code> and linked <code>outcomes</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" }
          ], "Only Labels that Stories in those projects and dates carry. Use the ids with <code>GET /stories/search</code>.")}
          ${endpointCard("GET", "/stories/{id}/attachments", "Get attachments for a Story", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Story ID" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated media attachments" }])}
        </div>
      </section>

      <section class="section" id="labels">
        <div class="section-eyebrow">Surveys &amp; Stories</div>
        <h2 class="section-title">Labels</h2>
        <div class="section-desc">
          <p>Labels (Story Labels) let an organisation code Stories and survey responses by theme, e.g. Housing or Improved confidence. You can list, create and edit the Labels of the organisations you belong to, and add them only to Stories you can see. Another organisation's Label, or a Story you can't see, returns 404.</p>
          <p><code>privacy</code> is who may open the Label's page: <code>only_charity_colleagues</code> (default) or <code>everyone</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/labels", "List your organisations' Labels", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "Only this organisation's Labels" },
            { name: "search", in: "query", type: "string", required: false, desc: "Part of the name, case-insensitive" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only Labels changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Label's <code>id</code>, <code>name</code>, <code>color</code>, <code>charity_id</code>, <code>user_id</code> and <code>privacy</code>, by name, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "<code>per_page</code> over 200" }
          ], "The Labels the Label popup on a Story offers.")}
          ${endpointCard("POST", "/labels", "Create a Label", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation that owns the Label" },
            { name: "name", in: "body", type: "string", required: true, desc: "The theme, at most 255 characters" },
            { name: "color", in: "body", type: "string", required: false, desc: "Hex colour such as <code>#36ac9a</code>. Default <code>#3595d5</code>" },
            { name: "privacy", in: "body", type: "string", required: false, desc: "<code>only_charity_colleagues</code> or <code>everyone</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Label" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>: a blank or long name, a bad colour or privacy" }
          ])}
          ${endpointCard("PATCH", "/labels/{id}", "Change a Label", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Label" },
            { name: "name", in: "body", type: "string", required: false, desc: "New name" },
            { name: "color", in: "body", type: "string", required: false, desc: "New hex colour" },
            { name: "privacy", in: "body", type: "string", required: false, desc: "<code>only_charity_colleagues</code> or <code>everyone</code>" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "Move it to another of your organisations" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Label" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Moving it to an organisation you aren't in" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' Labels" },
            { code: "422", cls: "response-4xx", desc: "Invalid values" }
          ], "Only the fields you send change.")}
          ${endpointCard("GET", "/labels/{id}/stories", "List a Label's Stories", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Label" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Story's <code>id</code>, <code>actual_created_at</code>, <code>created_at</code> and <code>labelled_at</code>, newest first, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' Labels" }
          ], "The Stories and survey responses with this Label that you can see: ids and dates only. Fetch one with <code>GET /stories/{id}</code>.")}
          ${endpointCard("GET", "/labels/{label_id}/outcomes", "List the Outcomes a Label evidences", true, [
            { name: "label_id", in: "path", type: "integer", required: true, desc: "The Label" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Outcome's <code>id</code>, <code>title</code>, <code>project_count</code> and <code>editable</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' Labels" }
          ], "Stories with the Label show under these Outcomes on the Results Canvas. <code>editable</code> is false for an Outcome you can't edit.")}
          ${endpointCard("PUT", "/labels/{label_id}/outcomes", "Set the Outcomes a Label evidences", true, [
            { name: "label_id", in: "path", type: "integer", required: true, desc: "The Label" },
            { name: "outcome_ids", in: "body", type: "integer[]", required: true, desc: "Every Outcome the Label should evidence" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The linked Outcomes" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' Labels" },
            { code: "422", cls: "response-4xx", desc: "An Outcome you can't edit" }
          ], "Replaces the links you may change; links to Outcomes you can't edit are kept.")}
          ${endpointCard("GET", "/outcomes/{outcome_id}/labels", "List the Labels that evidence an Outcome", true, [
            { name: "outcome_id", in: "path", type: "integer", required: true, desc: "The Outcome" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: your organisations' Labels, plus <code>editable</code> and <code>other_label_count</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An Outcome you can't see" }
          ])}
          ${endpointCard("PUT", "/outcomes/{outcome_id}/labels", "Set the Labels that evidence an Outcome", true, [
            { name: "outcome_id", in: "path", type: "integer", required: true, desc: "The Outcome" },
            { name: "label_ids", in: "body", type: "integer[]", required: true, desc: "Every one of your Labels that should evidence it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The linked Labels" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "An Outcome you can't edit" },
            { code: "404", cls: "response-4xx", desc: "An Outcome you can't see" },
            { code: "422", cls: "response-4xx", desc: "A Label that isn't your organisations'" }
          ], "Other organisations' Labels on the Outcome are kept.")}
          ${endpointCard("POST", "/stories/{story_id}/labels", "Add a Label to a Story", true, [
            { name: "story_id", in: "path", type: "integer", required: true, desc: "The Story or survey response" },
            { name: "label_id", in: "body", type: "integer", required: true, desc: "The Label" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>story_id</code>, <code>label</code> and <code>label_ids</code> (your organisations' Labels now on the Story)" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "A Story you can't see, or a Label that isn't your organisations'" },
            { code: "422", cls: "response-4xx", desc: "No <code>label_id</code>" }
          ], "Adding a Label the Story already has changes nothing.")}
          ${endpointCard("DELETE", "/stories/{story_id}/labels", "Take a Label off a Story", true, [
            { name: "story_id", in: "path", type: "integer", required: true, desc: "The Story or survey response" },
            { name: "label_id", in: "body", type: "integer", required: true, desc: "The Label" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>story_id</code>, <code>label</code> and <code>label_ids</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "A Story you can't see, or a Label that isn't your organisations'" },
            { code: "422", cls: "response-4xx", desc: "No <code>label_id</code>" }
          ])}
        </div>
      </section>

      <!-- Media Gallery -->
      <section class="section" id="media-gallery">
        <div class="section-eyebrow">Surveys &amp; Stories</div>
        <h2 class="section-title">Media Gallery</h2>
        <div class="section-desc">
          <p>Every photo, video, audio file and document attached to Stories and to Contacts' bios in one organisation, in one list. Only files from Stories and Contacts the user is already allowed to view are returned, so two users can see different results for the same organisation.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/media_items", "List Media Gallery files", true, [
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" },
            { name: "kind", type: "string", required: false, desc: "<code>photo</code>, <code>video</code>, <code>audio</code> or <code>document</code>" },
            { name: "search", type: "string", required: false, desc: "Matches the start of words in the file name, Story title, Contact name and caption" },
            { name: "source[]", type: "string", required: false, desc: "<code>stories</code> and/or <code>contacts</code> (Contact bios). Default both" },
            { name: "sort", type: "string", required: false, desc: "<code>newest</code> (default) or <code>oldest</code>, by upload date" },
            { name: "story_filters[...]", type: "object", required: false, desc: "Timeline (Story) Filters, e.g. <code>story_filters[project_ids][]</code>, <code>story_filters[story_category_ids][]</code> (Surveys), <code>story_filters[user_ids][]</code> (Authors), <code>story_filters[created_at_from]</code> (<code>YYYY/MM/DD - YYYY/MM/DD</code>)" },
            { name: "contact_filters[...]", type: "object", required: false, desc: "Contact Filters, e.g. <code>contact_filters[group_ids][]</code>, <code>contact_filters[beneficiary_types][]</code> (Contact types), <code>contact_filters[project_ids][]</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — return only files indexed or changed after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of files, plus <code>kind_counts</code> per File type" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not a member of that organisation" },
            { code: "404", cls: "response-4xx", desc: "Organisation not found" },
            { code: "422", cls: "response-4xx", desc: "Missing <code>charity_id</code> or unreadable <code>last_synced_datetime</code>" }
          ], `Each item gives <code>kind</code>, <code>file_name</code>, <code>content_type</code>, <code>file_size</code>, <code>caption</code>, <code>source_type</code> (<code>story</code> or <code>contact</code>), <code>source_id</code>, <code>source_title</code> (Story title or Contact name), <code>project_id</code>, <code>project_name</code>, <code>uploaded_at</code> and <code>thumbnail_url</code> (photos only).
          <br/><br/><code>kind_counts</code> gives the number of files of each kind for the same filters, ignoring <code>kind</code>. Filters combine with AND.
          <br/><br/>Story and Contact filters combine as on a Progress Board: Story files must match the Story filters and, if any Contact filter is set, involve a matching Contact. Contact bio files must match the Contact filters; the Story filters' Projects apply through Project membership, and any other Story filter means the Contact must appear in a matching Story.`)}
          ${endpointCard("GET", "/media_items/:id", "Get one Media Gallery file, with a download link", true, [
            { name: "id", type: "integer", required: true, desc: "Media item ID, from the list above" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The file, its <code>field_name</code> and a short-lived <code>download_url</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "The user can't view the file's Story or Contact" },
            { code: "404", cls: "response-4xx", desc: "File not found" }
          ], `Returns the same fields as the list, plus <code>field_name</code> (<code>Profile picture</code>, <code>&lt;field&gt; (file field)</code>, <code>Story attachment</code> or <code>Contact attachment</code>), <code>download_url</code> and <code>download_url_expires_in</code> (seconds).
          <br/><br/>Permissions are checked again on every request. <code>download_url</code> is a signed link that expires quickly, so request the file again for a fresh one rather than storing it.`)}
        </div>
      </section>

      <!-- Story Metrics -->
      <section class="section" id="story-metrics">
        <div class="section-eyebrow">Surveys &amp; Stories</div>
        <h2 class="section-title">Story Metrics</h2>
        <div class="section-desc">
          <p>Sub-resources that record per-story metric progress. Filter by <code>story_id</code> on any of these endpoints to get all metric data for a specific Story.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/story_changes", "List Story Changes", true, [
            { name: "story_id", type: "integer", required: false, desc: "Filter to a specific Story" },
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Per-story metric totals for Activity and Participation Changes" }])}
          ${endpointCard("GET", "/story_change_beneficiaries", "List Story Change Beneficiaries", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Per-Contact Participation Change records" }], "Only applies to Participation type Changes (not Activity).")}
          ${endpointCard("GET", "/story_indicators", "List Story Indicators", true, [
            { name: "story_id", type: "integer", required: false, desc: "Filter to a specific Story" },
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Total indicator progress logged per Story" }])}
          ${endpointCard("GET", "/story_indicator_beneficiaries", "List Story Indicator Beneficiaries", true, [
            { name: "story_id", type: "integer", required: false, desc: "Filter to a specific Story" },
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Per-Contact indicator responses — one record per Contact per Indicator per Story" }])}
          ${endpointCard("GET", "/story_beneficiaries", "List Story Beneficiaries", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Direct Contact-to-Story tagging records" }])}
        </div>
      </section>

      <!-- Versions -->
      <section class="section" id="versions">
        <div class="section-eyebrow">Audit &amp; compliance</div>
        <h2 class="section-title">Versions</h2>
        <div class="section-desc">
          <p>Versions are the audit trail behind the <strong>Manage Versions</strong> page: every time a Contact or a Story (Survey Response) is created, edited or deleted, a Version records who did it, when, and a full snapshot of the record at that moment. A Story is named <code>[story ID] &lt;survey&gt; in &lt;project&gt; by &lt;user&gt; on &lt;date happened&gt;</code>.</p>
          <p>Visible to Charity Editors (any Contact or Story in their Organisation) and Project Editors (Contacts in at least one of their Projects, and Stories in their Projects that they may read: a Story shared only with specific individuals is hidden unless they are one of them). Anything else returns <code>404</code>. <code>user_name</code> is <code>System</code> when no signed-in user made the change, e.g. a CSV import.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/versions", "List a Contact's or Story's Versions (audit trail)", true, [
            { name: "record_type", type: "string", required: true, desc: "<code>Contact</code> or <code>Story</code> (a Story or Survey Response)" },
            { name: "record_id", type: "integer", required: true, desc: "Contact (Beneficiary) ID or Story ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 — only Versions created after this" },
            { name: "include_fields", type: "boolean", required: false, desc: "<code>true</code> adds each Version's <code>fields</code>, compared with the Version before it, as on the Version History page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Versions, newest first, plus the record's name and whether it has been deleted" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ])}
          ${endpointCard("GET", "/versions/{id}", "Get a single Version with the full record snapshot", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Version ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Version, including full_object — every field as saved at that moment" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ], "For a Contact, fields hidden from you by <strong>Field Visibility</strong> are null in <code>full_object</code> and named in <code>restricted_fields</code>. <code>fields</code> lists each field as the <strong>Version History</strong> page shows it: <code>{key, label, value, state, changed}</code>, where <code>state</code> is <code>value</code>, <code>blank</code>, <code>absent</code> (not a field of the record then, e.g. a survey question since removed) or <code>restricted</code>, and <code>changed</code> is true when the value differs from the Version before.")}
        </div>
      </section>

      <!-- Access Logs -->
      <section class="section" id="access-logs">
        <div class="section-eyebrow">Audit &amp; compliance</div>
        <h2 class="section-title">Access Logs</h2>
        <div class="section-desc">
          <p>Access Logs are the audit trail of <em>views</em>, on the <strong>Access Logs</strong> tab beside Versions on the Manage Versions page: who opened a Contact or Story in Makerble or fetched it through the API, when, and how many times. Views by the same colleague less than 30 minutes apart are one entry with a <code>view_count</code>. Entries older than the Organisation's retention period (3 to 12 months, set on Organisation Preferences) are rolled up into one entry per colleague per month, with <code>monthly_summary: true</code>. <code>source</code> is <code>web</code>, <code>api</code> or <code>mcp</code>.</p>
          <p>Same permissions as Versions. Anything else returns <code>404</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/access_logs", "List who viewed a Contact or Story (Access Logs)", true, [
            { name: "record_type", type: "string", required: true, desc: "<code>Contact</code> or <code>Story</code> (a Story or Survey Response)" },
            { name: "record_id", type: "integer", required: true, desc: "Contact (Beneficiary) ID or Story ID" },
            { name: "from", type: "string", required: false, desc: "YYYY-MM-DD — only entries on or after this date" },
            { name: "to", type: "string", required: false, desc: "YYYY-MM-DD — only entries on or before this date" },
            { name: "user_id", type: "integer", required: false, desc: "Only this colleague's views" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 — only entries last viewed after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Access Log entries, newest first, plus the record's name and whether it has been deleted" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" }
          ])}
        </div>
      </section>

      <!-- Audit Trail -->
      <section class="section" id="audit-trail">
        <div class="section-eyebrow">Audit &amp; compliance</div>
        <h2 class="section-title">Audit Trail</h2>
        <div class="section-desc">
          <p>The Audit Trail is an Organisation's feed of changes (Versions: Created, Edited, Destroyed) and views (Access Logs: Viewed) across all its Contacts and Stories, newest first, as on the <strong>Audit Trail</strong> page (Contacts → Customise → Audit trail). Each entry has an <code>entry_type</code> of <code>version</code> or <code>access_log</code>. Only views within the Organisation's retention period are listed; older views are monthly summaries on <code>GET /access_logs</code>.</p>
          <p>Visible to Charity Editors (everything in their Organisation) and Project Editors (Contacts and Stories in their Projects). Anything else returns <code>404</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/audit_trail", "List an Organisation's latest changes and views", true, [
            { name: "charity_id", type: "integer", required: true, desc: "Organisation (Charity) ID" },
            { name: "actions", type: "string", required: false, desc: "Comma-separated, from <code>created</code>, <code>edited</code>, <code>destroyed</code>, <code>viewed</code> (default all)" },
            { name: "user_id", type: "integer", required: false, desc: "Only this colleague's actions" },
            { name: "record_type", type: "string", required: false, desc: "<code>Contact</code> or <code>Story</code>" },
            { name: "record_id", type: "integer", required: false, desc: "Only this record (needs <code>record_type</code>)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only entries after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Audit Trail entries, newest first" },
            { code: "404", cls: "response-4xx", desc: "Organisation not found, or you can't audit it" }
          ])}
        </div>
      </section>

      <!-- Changes -->
      <section class="section" id="changes">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Changes</h2>
        <div class="section-desc">
          <p>Changes are custom KPIs (Activity and Participation trackers). They appear in Progress Panel columns 1 and 2. Activity Changes are numerical metrics; Participation Changes track attendance and can tag individual Contacts.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/changes", "List all Changes", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list of Changes with stage (activity/participation)" }])}
          ${endpointCard("POST", "/engagement_trackers", "Create an Engagement Tracker", true, [
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>Attended the weekly session</code>" },
            { name: "owner_id", in: "body", type: "integer", required: false, desc: "The organisation (Charity) that will own it; one you belong to. Leave out to own it yourself" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: the new tracker (<code>id</code>, <code>name</code>, <code>icon</code>, <code>stage_id</code>, <code>participation: true</code>, <code>owner_type</code>, <code>owner_id</code>)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "<code>owner_id</code> is not one of your organisations" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists trackers you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a missing name; nothing is created" }
          ], "Hidden from other organisations and editable only by the owning organisation's Organisation Editors. Use its <code>id</code> as a Survey question's <code>activity_tracker_id</code>.")}
        </div>
      </section>

      <!-- Indicators -->
      <section class="section" id="indicators">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Indicators</h2>
        <div class="section-desc">
          <p>Indicators are linked to Outcomes and appear in Progress Panel columns 3–5. Three types: <strong>Scale</strong> (multiple-choice using a Ratio Set), <strong>Binary</strong> (tickbox), <strong>Value</strong> (numerical).</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/indicators", "List all Indicators", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "include_public_library", type: "boolean", required: false, desc: "Also include Indicators from the public library shared by all organisations (default false)" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list with indicator_type (scale/binary/value). Only Indicators the user can see: their own and their organisations'" }])}
          ${endpointCard("GET", "/indicators/{id}", "Get a single Indicator", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Indicator ID" },
            { name: "include_public_library", type: "boolean", required: false, desc: "Allow a public-library Indicator from another organisation to be returned (default false)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Full Indicator detail including ratio_set_id, default_question" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to the user" }
          ])}
          ${endpointCard("POST", "/indicators/create_v2", "Create a Metric", true, [
            { name: "indicator[name]", in: "body", type: "string", required: true, desc: "The Metric's name" },
            { name: "indicator[indicator_type_id]", in: "body", type: "integer", required: true, desc: "The ID of the type: scale, binary or value (IDs differ between environments)" },
            { name: "indicator[owner_type]", in: "body", type: "string", required: false, desc: "<code>Charity</code> (with <code>indicator[owner_id]</code>, one of your organisations) or <code>User</code> (you)" },
            { name: "indicator[unit_id]", in: "body", type: "integer", required: false, desc: "Unit for a value Metric, e.g. hours" },
            { name: "outcome_ids", in: "body", type: "array", required: false, desc: "Outcomes it measures, owned by your organisations or by you" },
            { name: "selected_ratio_set_id", in: "body", type: "integer", required: false, desc: "For a scale Metric, the List of answer choices" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Created: <code>{message: \"success\", indicator}</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "An owner, Outcome, List or Survey question you may not use; <code>errors</code> says which" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists Metrics you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "500", cls: "response-5xx", desc: "Invalid Metric, e.g. a missing name; nothing is created" }
          ], "The request the Metric form in the app sends. To create Metrics by type name inside a Survey or an Impact Framework, use Create a Survey or Create an Impact Framework instead.")}
          ${endpointCard("GET", "/scale_indicator_choices", "Get Scale Indicator choices", true, [
            { name: "story_category_id", type: "integer", required: false, desc: "Filter by Survey" },
            { name: "indicator_id", type: "integer", required: false, desc: "Filter by Indicator" }
          ], [{ code: "200", cls: "response-2xx", desc: "Choice type (single_choice/multiple_choice) per Scale Indicator" }])}
          ${endpointCard("GET", "/outcome_indicators", "List Outcome–Indicator pairings", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Join table — use to find outcome_id for story indicator responses" }])}
        </div>
      </section>

      <!-- Outcomes -->
      <section class="section" id="outcomes">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Outcomes</h2>
        <div class="section-desc">
          <p>Outcomes are the top-level impact categories. Progress is tracked via Indicators, not Outcomes directly. Each Outcome has a stage (short/medium/long-term) that determines which Progress Panel column its Indicators appear in.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/outcomes", "List all Outcomes", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "include_public_library", type: "boolean", required: false, desc: "Also include Outcomes from the public library shared by all organisations (default false)" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list with title, icon, stage (short_term/medium_term/long_term). Only Outcomes the user can see: their own, their organisations' and those used by their Projects" }])}
          ${endpointCard("GET", "/outcomes/{id}", "Get a single Outcome", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Outcome ID" },
            { name: "include_public_library", type: "boolean", required: false, desc: "Allow a public-library Outcome from another organisation to be returned (default false)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Outcome record" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to the user" }
          ])}
          ${endpointCard("POST", "/metrics/{id}/copy", "Copy a metric (an Output, Outcome or Indicator)", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "ID of the metric to copy" },
            { name: "metric_class", in: "body", type: "string", required: true, desc: "Change (an Output), Indicator or Outcome" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The copy: id, metric_class, name (\"Copy of …\"), owner_type, owner_id, copied_from_id" },
            { code: "403", cls: "response-4xx", desc: "You can't edit the original, so you can't copy it" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "metric_class isn't Change, Indicator or Outcome, or the copy is invalid" }
          ], "The copy keeps the original's owner, settings and survey wording and isn't added to any Project, Survey or Impact Framework. A copied Indicator keeps its Outcomes; a copied Outcome keeps its Indicators.")}
        </div>
      </section>

      <!-- Library -->
      <section class="section" id="library">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Library</h2>
        <div class="section-desc">
          <p>The Library holds the reusable building blocks your organisation can see: Surveys, Metrics, Activity and Attendance trackers, Outcomes, Lists of answer choices, Units, Fields, Contact Forms, Case Forms, Impact Frameworks, Toolkits, Project Types and Ideas. Search it before making something new, so results keep adding up with those recorded against the original.</p>
          <p>You can also create Lists, Units, Fields and Outcomes, a whole Survey or Contact Form with its questions, and an Impact Framework with its entries. Search first and reuse what fits: a create call whose name is the same as, or near-identical to, an item you can already reuse (ignoring case, spacing and punctuation) creates nothing and returns <code>409</code> with the matches; send <code>force: true</code> to create it anyway.</p>
          <p>Each item has a <code>type</code>: <code>survey</code>, <code>metric</code>, <code>activity_tracker</code>, <code>outcome</code>, <code>list</code>, <code>unit</code>, <code>field</code>, <code>contact_form</code>, <code>case_form</code>, <code>impact_framework</code>, <code>toolkit</code>, <code>project_type</code>, <code>idea</code>. <code>source</code> chooses your organisation's own library (default), the public library shared by every organisation, or both. Items you may not see are never returned; asking for one by id returns <code>404</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/library/search", "Search the library", true, [
            { name: "query", type: "string", required: false, desc: "Words to look for. Every word must match the name or description; Surveys also match on their questions, Lists on their choices and Metrics on their default question" },
            { name: "item_types", type: "string", required: false, desc: "Comma-separated types to search (default every type)" },
            { name: "source", type: "string", required: false, desc: "<code>organisation</code> (default), <code>public</code> or <code>both</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number, applied to each type" },
            { name: "per_page", type: "integer", required: false, desc: "Results per type (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only items updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Matching items with <code>id</code>, <code>type</code>, <code>name</code>, <code>description</code> and <code>owner</code> (<code>your organisation</code>, <code>public library</code> or <code>Makerble</code>); Metrics add <code>metric_type</code> and <code>choices</code>, Lists add <code>choices</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>item_types</code> value or <code>source</code>" }
          ])}
          ${endpointCard("GET", "/library/{item_type}/{id}", "Get a library item in full", true, [
            { name: "item_type", in: "path", type: "string", required: true, desc: "The item's type, as returned by Search the library" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The item's id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The item: a Survey's questions in order with the Metric, List or Field behind each, its <code>intervals</code>, any <code>by_interval</code> wording and its <code>outcomes</code> with how many other Metrics each adds to Projects using it (<code>other_metric_count</code>, <code>warning</code>); a Metric's type, default question, Unit, List and Outcomes; a List's choices; a form's fields; a framework's stages; a toolkit's contents" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>item_type</code>" }
          ])}
          ${endpointCard("GET", "/library/{item_type}/{id}/usage", "See where a library item is used", true, [
            { name: "item_type", in: "path", type: "string", required: true, desc: "The item's type, as returned by Search the library" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The item's id" },
            { name: "project_id", in: "query", type: "integer", required: false, desc: "Also count the records in this one Project, e.g. the results a Metric has there before you take it off" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>projects</code> you can see and <code>other_projects_count</code>, <code>records_count</code> and <code>last_used_at</code>, <code>contained_in</code> (the Surveys, Forms, Outcomes, Frameworks, Metrics or Toolkits including it), <code>contained_in_count</code> and <code>in_use</code>. With <code>project_id</code>, also <code>in_project</code>: <code>id</code>, <code>name</code>, <code>records_count</code> and <code>last_used_at</code> in that Project. Counts only" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not visible to you" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>item_type</code>" }
          ])}
          ${endpointCard("POST", "/projects/{id}/remove_indicators", "Take Metrics off a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project id" },
            { name: "indicator_ids", in: "body", type: "array", required: true, desc: "The Metrics (Indicators) to take off the Project" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>removed</code>: the Metrics' names; <code>outcomes_removed</code>: the Outcomes taken off because they add no Metric now" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Project's metrics, e.g. as a Project Reporter" },
            { code: "404", cls: "response-4xx", desc: "The Project isn't in your organisations, or a Metric isn't on it" },
            { code: "422", cls: "response-4xx", desc: "No <code>indicator_ids</code>" }
          ], "The same as Remove Metric on the Project's Set Targets page, for tidying its Impact Framework. Each Outcome on the Project that adds a removed Metric is narrowed to the Metrics it still adds, and one left with none is taken off. Recorded results are kept: putting a Metric back shows them again. Check a Metric's results there first with See where a library item is used and <code>project_id</code>.")}
          ${endpointCard("POST", "/projects/{id}/split_outcome", "Split an Outcome on a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project id" },
            { name: "outcome_id", in: "body", type: "integer", required: true, desc: "The Outcome to split, on the Project" },
            { name: "parts", in: "body", type: "array", required: true, desc: "2 to 10 new Outcomes, each <code>{title, description, stage, indicator_ids}</code>. Every Metric the Outcome adds on the Project goes in exactly one part; <code>stage</code> is an outcome stage and defaults to the Outcome's" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>data</code>: the new Outcomes' <code>id</code> and <code>title</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Project's metrics" },
            { code: "404", cls: "response-4xx", desc: "The Project isn't in your organisations, or the Outcome isn't on it" },
            { code: "422", cls: "response-4xx", desc: "The parts can't be made, e.g. a Metric in no part or a title the organisation already has; nothing changes" }
          ], "Swaps an oversized or catch-all Outcome for smaller new Outcomes linked to the same Metrics (not copies), on this Project only, so its past results and targets keep counting. The new Outcomes are made in your organisation's library; the big Outcome itself is left as it is.")}
          ${endpointCard("POST", "/projects/{id}/move_entry", "Move an entry to another stage of a Project's Impact Framework", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Project id" },
            { name: "outcome_id", in: "body", type: "integer", required: false, desc: "The Outcome to move" },
            { name: "activity_tracker_id", in: "body", type: "integer", required: false, desc: "Or the Activity tracker (Change) to move" },
            { name: "stage", in: "body", type: "string", required: true, desc: "An outcome stage for an Outcome (<code>Short-term outcomes</code>, <code>Medium-term outcomes</code>, <code>Long-term outcomes</code>), an output stage for an Activity tracker (<code>Activity outputs</code>, <code>Participation outputs</code>)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>moved</code>, and <code>before</code> and <code>after</code>: the old and new stage names" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Project's Impact Framework" },
            { code: "404", cls: "response-4xx", desc: "The Project isn't in your organisations, or the entry isn't in its framework" },
            { code: "422", cls: "response-4xx", desc: "The wrong kind of stage, or it is already there" }
          ], "As moving it on Edit Theory of Change. Results don't change.")}
          ${endpointCard("POST", "/impact_frameworks/{id}/move_entry", "Move an entry to another stage of an Impact Framework", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template) id" },
            { name: "outcome_id", in: "body", type: "integer", required: false, desc: "The Outcome to move" },
            { name: "activity_tracker_id", in: "body", type: "integer", required: false, desc: "Or the Activity tracker (Change) to move" },
            { name: "stage", in: "body", type: "string", required: true, desc: "As for a Project's Impact Framework" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>moved</code>, <code>before</code> and <code>after</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can't edit this Impact Framework" },
            { code: "404", cls: "response-4xx", desc: "Not found, not visible to you, or the entry isn't in it" },
            { code: "422", cls: "response-4xx", desc: "The wrong kind of stage, or it is already there" }
          ], "An Impact Framework used by Projects is shared: check See where a library item is used first.")}
          ${endpointCard("POST", "/lists", "Create a List", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>Agree - Disagree</code>" },
            { name: "choices", in: "body", type: "array", required: true, desc: "The answer choices in order, each different, at most 50" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the new item as Get a library item shows it, plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You may not create this kind of item, as in the Makerble app" },
            { code: "404", cls: "response-4xx", desc: "<code>organisation_id</code> is not one of your organisations" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a missing name; nothing is created" }
          ], "A List (Ratio Set) of answer choices, private to your organisation. Nothing is created unless the List and all its choices are.")}
          ${endpointCard("PATCH", "/lists/{id}", "Change a List", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The List (Ratio Set) id" },
            { name: "name", in: "body", type: "string", required: false, desc: "A new name" },
            { name: "choices", in: "body", type: "array", required: false, desc: "Every choice, in order. The first renames the first choice, and so on; extras are added and saved choices past the last are removed" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Changed: <code>data</code> is the List as Get a library item shows it, with its choices" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can see it but may not change it, e.g. another organisation's public item" },
            { code: "404", cls: "response-4xx", desc: "Not one you can see" },
            { code: "422", cls: "response-4xx", desc: "No choices, or nothing to change" }
          ], "Every Metric and Survey using the List sees the change: check where it is used first, and create a new List when other Surveys use it.")}
          ${endpointCard("PATCH", "/indicators/{id}", "Change a Metric's name or question", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Metric (Indicator) id" },
            { name: "name", in: "body", type: "string", required: false, desc: "A new name" },
            { name: "default_question", in: "body", type: "string", required: false, desc: "New wording for the question people see in a Survey" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Changed: <code>data</code> is the Metric as Get a library item shows it" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can see it but may not change it, e.g. another organisation's public item" },
            { code: "404", cls: "response-4xx", desc: "Not one you can see" },
            { code: "422", cls: "response-4xx", desc: "Neither <code>name</code> nor <code>default_question</code> given" }
          ], "Nothing else about the Metric changes, and results already recorded stay against it, so only reword it when its meaning stays the same.")}
          ${endpointCard("POST", "/units", "Create a Unit", true, [
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>hours</code>" },
            { name: "alignment", in: "body", type: "string", required: true, desc: "<code>left</code> (£10) or <code>right</code> (10 hours)" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the new item as Get a library item shows it, plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "Only Makerble staff create Units; reuse an existing one" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a missing name; nothing is created" }
          ], "Units are shared by every organisation. One that already exists is never changed.")}
          ${endpointCard("POST", "/fields", "Create a Field", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "field_name", in: "body", type: "string", required: true, desc: "The question, e.g. <code>Date of birth</code>" },
            { name: "field_data_type", in: "body", type: "string", required: true, desc: "<code>text</code>, <code>number</code>, <code>date</code>, <code>time</code>, <code>file</code>, <code>video</code>, <code>audio</code>, <code>picture</code>, <code>section_title</code>, <code>email_address</code>, <code>telephone</code> or <code>signature</code>. <code>video</code>, <code>audio</code> and <code>picture</code> make a Video, Audio or Picture question: an Attachment that asks for that kind of media, which people can record or take in the survey. It is returned with <code>field_type: file</code> and <code>capture_type</code>. A Weekly availability field can only be made as part of a Contact Form" },
            { name: "section_text", in: "body", type: "string", required: false, desc: "For a <code>section_title</code> Field only" },
            { name: "private", in: "body", type: "boolean", required: false, desc: "Only the organisation's staff may see the answers" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the new item as Get a library item shows it, plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You may not create this kind of item, as in the Makerble app" },
            { code: "404", cls: "response-4xx", desc: "<code>organisation_id</code> is not one of your organisations" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a missing name; nothing is created" }
          ], "A Field (Custom Field): a question with a free answer, for a Survey or Contact Form.")}
          ${endpointCard("POST", "/outcomes", "Create an Outcome", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "title", in: "body", type: "string", required: true, desc: "e.g. <code>Improved confidence</code>" },
            { name: "stage", in: "body", type: "string", required: true, desc: "<code>Short-term outcomes</code>, <code>Medium-term outcomes</code> or <code>Long-term outcomes</code>" },
            { name: "description", in: "body", type: "string", required: false, desc: "What the Outcome means" },
            { name: "instruction", in: "body", type: "string", required: false, desc: "Guidance for staff recording it" },
            { name: "department", in: "body", type: "string", required: false, desc: "A cause area (Department) name" },
            { name: "approved / private / is_default", in: "body", type: "boolean", required: false, desc: "Makerble staff only; ignored for everyone else" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create it even though a near-identical one exists (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the new item as Get a library item shows it, plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You may not create this kind of item, as in the Makerble app" },
            { code: "404", cls: "response-4xx", desc: "<code>organisation_id</code> is not one of your organisations" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse with the same or a near-identical name. Resend with <code>force: true</code> to create anyway" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a missing name; nothing is created" }
          ], "Stays unapproved and private to your organisation unless you are Makerble staff.")}
          ${endpointCard("POST", "/surveys", "Create a Survey with its questions", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "name", in: "body", type: "string", required: true, desc: "The Survey's name" },
            { name: "questions", in: "body", type: "array", required: true, desc: "In order, at most 50. Each has exactly one of <code>metric_id</code>, <code>field_id</code>, <code>activity_tracker_id</code> (reuse), <code>new_metric</code> {name, metric_type, default_question, outcome_id, list_id or list {name, choices}, unit_id} or <code>new_field</code> {field_name, field_data_type}; plus optional <code>is_mandatory</code>, <code>choice</code>, <code>external_description</code>, <code>once_per_contact</code> (Fields only: ask it separately for each Contact a response covers), and, with <code>intervals</code>, <code>by_interval</code> and <code>only_in_intervals</code>" },
            { name: "intervals", in: "body", type: "array", required: false, desc: "The Survey's Shared Intervals in order, at most 10, e.g. <code>[\"Baseline\", \"Endpoint\"]</code>, for a Survey answered more than once. Projects it is added to later use them" },
            { name: "questions[].by_interval", in: "body", type: "array", required: false, desc: "Adjust When: entries <code>{interval, respondent, question}</code> reword the question, <code>{interval, respondent, hide: true}</code> hide it. Leave out <code>interval</code> for every Interval and <code>respondent</code> (<code>participant</code>, <code>colleague</code>, <code>observer</code>, <code>public</code>) for everyone; where two cover the same place, the one naming more wins" },
            { name: "questions[].only_in_intervals", in: "body", type: "array", required: false, desc: "Show the question only in these Intervals, e.g. <code>[\"Endpoint\"]</code>" },
            { name: "questions[].display_if", in: "body", type: "object", required: false, desc: "Display If: <code>{question, answers}</code> shows the question only when that earlier question (by number, counting section headings) is answered with one of <code>answers</code>. The earlier question must be a scale Metric: for yes/no, one on a Yes - No List" },
            { name: "questions[].skip_to", in: "body", type: "array", required: false, desc: "Skip To, on a scale question: <code>[{answers, question}]</code> jumps forward to a later question that isn't mandatory. Each answer in one entry only; a Survey can't skip to its end" },
            { name: "scoring", in: "body", type: "object", required: false, desc: "Scoring and Verdicts: <code>{questions, verdicts: [{name, from, to, description}]}</code> adds up those questions' points into bands. Give new scale Metrics <code>points</code> per answer (<code>new_metric.points</code>); a reused Metric can be scored only if it already has points. Bands must cover every possible total with no gaps. <code>exclude_incomplete_responses: true</code> scores only responses that answer every scored question" },
            { name: "question_grids", in: "body", type: "array", required: false, desc: "Question Grids: <code>[{outcome_id, questions}]</code> shows scale questions that measure the Outcome first and share one List as one table, headed by the Outcome's title. List every scale question of that Outcome; grid questions can't have <code>display_if</code> or <code>skip_to</code>" },
            { name: "description / intro_message", in: "body", type: "string", required: false, desc: "Shown with the Survey" },
            { name: "departments / causes / sub_causes", in: "body", type: "array", required: false, desc: "Names, for the Explore filters" },
            { name: "approved", in: "body", type: "boolean", required: false, desc: "Makerble staff only: show it to every organisation and approve its new Metrics and Lists" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create new items even though near-identical ones exist (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the Survey as Get a library item shows it, with its <code>intervals</code>, questions in order (each with any <code>by_interval</code> wording) and <code>outcomes</code> (each Outcome's <code>other_metric_count</code> and <code>warning</code>), plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You may not create Surveys, as in the Makerble app" },
            { code: "404", cls: "response-4xx", desc: "The organisation, or an id in a question, isn't one you can use; the error names the question" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse instead of the new ones, each with its <code>question</code>" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, including an Interval the Survey doesn't have; nothing is created and the error names the question" }
          ], "Reuse what your library already has by id, and define only what's missing. Nothing is created unless everything is. For a Survey answered at the start and end of a programme, keep one Survey with the same Metrics and give it <code>intervals</code>, rewording questions with <code>by_interval</code>.")}
          ${endpointCard("POST", "/surveys/{id}/projects", "Add a Survey to Projects", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Survey's (Story Category's) id: one you can see in your library" },
            { name: "project_ids", in: "body", type: "array", required: true, desc: "The Projects to add it to. You must manage each one, or be an Admin of its organisation" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code> has <code>survey_id</code>, <code>added_project_ids</code> and <code>existing_project_ids</code> (Projects that already used it)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "The Survey, or a Project, isn't one you can use; the error names it. Nothing is added" },
            { code: "422", cls: "response-4xx", desc: "No <code>project_ids</code>, or a Project is closed or its Project Category doesn't allow other Surveys. Nothing is added" }
          ], "The same as Add survey to project(s) on a Survey's page. When the Survey has Shared Intervals in a Project's organisation, shared waves are turned on automatically for that Project's survey campaign.")}
          ${endpointCard("POST", "/surveys/{id}/project_categories", "Add a Survey to Project Templates", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Survey's (Story Category's) id: one you can see in your library" },
            { name: "project_category_ids", in: "body", type: "array", required: true, desc: "The Project Templates (Project Categories) to add it to, from <code>project_categories</code> in Get the Create Project form. You must be an Admin of each one's organisation" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code> has <code>survey_id</code>, <code>added_project_category_ids</code> and <code>existing_project_category_ids</code> (Project Templates that already had it)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "The Survey, or a Project Template, isn't one you can use; the error names it. Nothing is changed" },
            { code: "422", cls: "response-4xx", desc: "No <code>project_category_ids</code>" }
          ], "The same as adding a Survey on a Project Template's settings page: every Project made from it gets the Survey, now and in future. More than 50 Projects get it within a few minutes.")}
          ${endpointCard("PATCH", "/surveys/{id}", "Change a Survey", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Survey (Story Category) id" },
            { name: "name", in: "body", type: "string", required: false, desc: "A new name; one your organisation already uses for another Survey is 422" },
            { name: "description / intro_message", in: "body", type: "string", required: false, desc: "Shown with the Survey, and to people before they start" },
            { name: "intervals", in: "body", type: "array", required: false, desc: "Every interval in order, e.g. <code>[\"Baseline\", {\"name\": \"Endline\", \"previous_name\": \"After\"}]</code>. One left out is deleted unless it has responses; <code>previous_name</code> renames one and keeps its responses; an empty list makes it a one-off Survey" },
            { name: "scoring", in: "body", type: "object", required: false, desc: "<code>{questions, verdicts: [{name, from, to, description}], exclude_incomplete_responses}</code> replaces the Survey's scoring and verdicts. <code>{enabled: false}</code> stops scoring and keeps it for another time" },
            { name: "look", in: "body", type: "object", required: false, desc: "How it looks to people answering: <code>question_choice_type</code> (<code>scrolling</code> or <code>immersive</code>), <code>design_choice_type</code> (<code>classic</code> or <code>custom</code>), <code>display_project_name</code>, and colours, a button font and text sizes for a custom design. An empty string clears one" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Changed: <code>data</code> is the Survey as Get a library item shows it" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can see it but may not change it, e.g. another organisation's public item" },
            { code: "404", cls: "response-4xx", desc: "Not one you can see" },
            { code: "422", cls: "response-4xx", desc: "The name is blank or already used, or the intervals, scoring or look can't be used; nothing is changed" }
          ], "As the Survey's design page does. Send only what changes; you must be an editor of the organisation that owns it.")}
          ${endpointCard("PATCH", "/surveys/{id}/questions", "Change a Survey's questions", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Survey (Story Category) id" },
            { name: "changes", in: "body", type: "array", required: true, desc: "In order, each applied to the questions as the changes before it left them. Each has an <code>action</code>: <code>add</code> (<code>question</code>, optional <code>number</code>), <code>remove</code> (<code>number</code>), <code>replace</code> (<code>number</code>, <code>question</code>) <code>move</code> (<code>number</code>, <code>to</code>) or <code>set_rules</code> (<code>number</code>, <code>question</code> with any of <code>display_if</code>, <code>skip_to</code>, <code>once_per_contact</code>, <code>by_interval</code> and <code>only_in_intervals</code>), which keeps the question and its answers. An empty list removes the rules of that kind. Otherwise a <code>question</code> is as in Create a Survey with its questions" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create new items even though near-identical ones exist" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Changed: <code>data</code> is the Survey as Get a library item shows it, with its questions in their new order and <code>outcomes</code> saying how many other Metrics each Outcome adds to Projects using it" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can see it but may not change it, e.g. another organisation's public item" },
            { code: "404", cls: "response-4xx", desc: "Not one you can see" },
            { code: "422", cls: "response-4xx", desc: "A change can't be made, e.g. <code>Change 2: there is no question 5</code>; nothing is changed" }
          ], "Question numbers start at 1, as Get a library item lists them. Removing a question keeps the Metric or Field behind it. Nothing is changed unless every change can be made.")}
          ${endpointCard("POST", "/contact_forms", "Create a Contact Form with its fields", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>Young person registration</code>" },
            { name: "department", in: "body", type: "string", required: true, desc: "<code>Personal</code>, <code>Professional</code> or <code>Public Impact</code>" },
            { name: "contact_role", in: "body", type: "string", required: true, desc: "What the Contacts are to the organisation, e.g. <code>Participant</code>" },
            { name: "contact_type", in: "body", type: "string", required: false, desc: "<code>Person</code> (default), <code>Organisation</code>, <code>Animal</code> or <code>Object</code>" },
            { name: "questions", in: "body", type: "array", required: true, desc: "In order, at most 50. Each has exactly one of <code>built_in</code> (<code>name</code>, <code>date_of_birth</code>, <code>address</code> or <code>photo</code>: a detail Makerble keeps on every Contact, asked once), <code>field_id</code>, <code>list_id</code> (reuse), <code>new_field</code> {field_name, field_data_type} or <code>new_list</code> {name, choices}; plus optional <code>is_mandatory</code>, <code>choice</code>, <code>layout</code>, <code>external_description</code>. Include <code>built_in: name</code> in any form people fill in about themselves. A <code>new_field</code> may be a <code>weekly_availability</code> field, which asks for the days and times a Contact can usually attend: only Contact Forms can have one" },
            { name: "approved", in: "body", type: "boolean", required: false, desc: "Makerble staff only: let every organisation use the form" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create new items even though near-identical ones exist (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the form as Get a library item shows it, with its <code>built_in_questions</code> and its fields in order, plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "The organisation doesn't use Contact Forms, or you may not create them" },
            { code: "404", cls: "response-4xx", desc: "The organisation, or an id in a field, isn't one you can use; the error names the field" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse instead of the new ones, each with its <code>question</code>" },
            { code: "422", cls: "response-4xx", desc: "Invalid input; nothing is created and the error names the field" }
          ], "A Contact Form (Beneficiary Category). Reuse Fields and Lists by id, and define only what's missing.")}
          ${endpointCard("POST", "/contact_forms/{id}/projects", "Add a Contact Form to projects", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Contact Form's (Beneficiary Category's) id" },
            { name: "project_ids", in: "body", type: "array", required: true, desc: "The projects to add it to: in the form's organisation, and ones whose Project Preferences you can change" },
            { name: "use", in: "body", type: "string", required: false, desc: "<code>full</code> (default) to create and edit Contacts, <code>create</code> to create them only, or <code>edit</code> to edit them only" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code> has <code>contact_form_id</code>, <code>use</code>, <code>added_project_ids</code> and <code>existing_project_ids</code> (projects that already used it that way)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "The form, or a project, isn't one you can use; the error names it. Nothing is changed" },
            { code: "422", cls: "response-4xx", desc: "No <code>project_ids</code>, an unknown <code>use</code>, or an organisation that doesn't use Contact Forms. Nothing is changed" }
          ], "The same as Add form to project on a Contact Form's page. Only the project's Contact Form settings change.")}
          ${endpointCard("POST", "/impact_frameworks", "Create an Impact Framework with its entries", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The organisation (Charity) that will own it; you must be one of its editors" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>Youth employment</code>" },
            { name: "entries", in: "body", type: "array", required: true, desc: "In order. Each has a <code>stage</code> and exactly one of <code>activity_tracker_id</code> or <code>new_activity_tracker</code> {name, category} (Activity or Participation outputs), or <code>outcome_id</code> or <code>new_outcome</code> {title} (Short-, Medium- or Long-term outcomes). An Outcome entry can add <code>new_metrics</code>, and <code>indicator_ids</code> of existing Metrics: only those of a reused Outcome's Metrics are taken, or they are linked to a new Outcome without being copied. Any stage can also take <code>cohort_tracker_id</code>, <code>workflow_tracker_id</code> or <code>formula_tracker_id</code> (your organisation's own), or <code>new_cohort_tracker</code>, <code>new_workflow_tracker</code> or <code>new_formula_tracker</code> with the fields of its create endpoint. A new formula can use another entry by number, <code>{kind: \"tracker\", entry: 2}</code>; a formula that uses itself is refused. At most 50 entries, new Metrics and filtered versions together" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "With <code>filtered_versions</code>: one of the organisation's projects whose metrics you can edit. The framework is added to it" },
            { name: "filtered_versions", in: "body", type: "array", required: false, desc: "Filtered versions made on that project, each with <code>display_name</code>, <code>response_criteria</code> and <code>contact_criteria</code>, and the metric it filters: <code>entry</code> (an Activity tracker entry, or with <code>new_metric</code> the nth new Metric of an Outcome entry), or <code>parent_type</code> and <code>parent_id</code>" },
            { name: "description / color / causes / department", in: "body", type: "string", required: false, desc: "Shown with the framework and used by the Explore filters" },
            { name: "approved", in: "body", type: "boolean", required: false, desc: "Makerble staff only: share it in the public library and approve its new items" },
            { name: "force", in: "body", type: "boolean", required: false, desc: "<code>true</code> to create new items even though near-identical ones exist (see 409)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the framework as Get a library item shows it, by stage (each with its <code>outcomes</code>, <code>activity_trackers</code>, <code>metrics</code>, <code>cohort_trackers</code>, <code>workflow_trackers</code> and <code>formula_trackers</code>), plus <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You may not create Impact Frameworks, trackers, Outcomes or Metrics, as in the Makerble app" },
            { code: "404", cls: "response-4xx", desc: "The organisation, or an id in an entry, isn't one you can use; the error names the entry" },
            { code: "409", cls: "response-4xx", desc: "Nothing created: <code>duplicates</code> lists items you can reuse instead of the new ones, each with its <code>entry</code>" },
            { code: "422", cls: "response-4xx", desc: "Invalid input (e.g. an Outcome in an Activity stage, a formula that uses itself, or a criteria key no Contact filter reads); nothing is created and the error names the entry or filtered version" }
          ], "An Impact Framework (Template). Reuse trackers and Outcomes by id, and define only what's missing. Criteria use the Contacts page's Filters keys: <code>{\"attendance_rate\": {\"change_id\": \"412\", \"from\": \"80\", \"to\": \"100\"}}</code> for attending 80% of sessions or more, <code>{\"changes_hash\": {\"412\": {\"min\": \"10\"}}}</code> for at least 10.")}
          ${endpointCard("POST", "/impact_frameworks/{id}/copy", "Copy an Impact Framework", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template) to copy: your own, one of an organisation you belong to, the Theory of Change of a project you edit, or an approved ImpactStore framework" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created: <code>data</code> is the copy, named <code>Copy of &lt;name&gt;</code>, as Get a library item shows it, plus <code>approved</code> (always <code>false</code>)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "No Impact Framework with that id that you may copy" },
            { code: "422", cls: "response-4xx", desc: "The copy could not be saved; the error says why. Nothing is created" }
          ], "The same as Copy on the Manage Impact Frameworks page: the stages and metrics are copied, the projects are not.")}
          ${endpointCard("POST", "/impact_frameworks/{id}/additions", "Add an Impact Framework to projects or frameworks", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template) whose metrics to add" },
            { name: "project_ids", in: "body", type: "array", required: false, desc: "Projects to add the metrics to, in each Project's own Theory of Change" },
            { name: "framework_ids", in: "body", type: "array", required: false, desc: "Other Impact Frameworks (Templates) to add the metrics to. Give <code>project_ids</code>, <code>framework_ids</code> or both" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>data</code>: <code>impact_framework_id</code>, <code>added</code> (each with <code>receiving_framework_id</code> and <code>project_id</code>) and <code>refused</code> (each with <code>project_id</code> or <code>framework_id</code> and <code>error</code>: <code>forbidden</code>, <code>not-found</code> or <code>same_framework</code>)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "No Impact Framework with that id" },
            { code: "422", cls: "response-4xx", desc: "Neither <code>project_ids</code> nor <code>framework_ids</code> given" }
          ], "The same as Add to projects and Add metrics from another project or framework on Edit metrics: the metrics are added stage by stage, ones already there are skipped, and the addition is recorded. Projects and frameworks you can't edit are refused, the rest are added.")}
          ${endpointCard("GET", "/impact_frameworks/{id}/additions", "List where an Impact Framework has been added", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Results per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only additions changed after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each with <code>id</code>, <code>impact_framework_id</code>, <code>receiving_framework</code> {id, name}, <code>project</code> {id, name} (null for a framework that isn't a Project's), <code>added_by</code> {id, name} (null before Makerble recorded it), <code>added_at</code> and <code>updated_at</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "No Impact Framework with that id" }
          ], "Only Projects and frameworks of your organisations, and frameworks you made, are listed.")}
          ${endpointCard("GET", "/impact_frameworks/{id}/missing_metrics", "List an Impact Framework's metrics a Results Canvas can't show", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template): one the Results Canvas's Metrics dropdown offers you" },
            { name: "project_id", in: "query", type: "integer", required: false, desc: "The project whose Results Canvas to check (give this or album_id)" },
            { name: "album_id", in: "query", type: "integer", required: false, desc: "The album whose Results Canvas to check, instead of a project" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Metrics per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code> lists the framework's Activity and Attendance trackers (<code>Change</code>) and Outcomes not used on the project, or on some of the album's open projects, each with its <code>stage</code> and the <code>projects</code> without it (<code>can_add</code> says whether you may add it there)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "A project or album you can't see, or an Impact Framework its canvas doesn't offer you" },
            { code: "422", cls: "response-4xx", desc: "Neither project_id nor album_id was given" }
          ], "The list behind the Results Canvas's \"metrics aren't shown\" popup. Add a metric with Add a metric to a destination (destination <code>projects</code>).")}
          ${endpointCard("GET", "/impact_frameworks/{id}/measurement_plan", "Get an Impact Framework's Measurement Plan", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template): one you can view" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Rows per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>impact_framework</code> {id, name, project_id (null for a framework), can_edit} and the paged rows in <code>data</code>, in the framework's order. Each row has <code>metric</code> {type, id, name}, <code>stage</code> {id, name}, <code>outcome</code> {id, title} (null except for an Indicator), <code>kind</code> (<code>count</code>, <code>achievement</code>, <code>scale</code>, <code>quantity</code>, <code>indicator</code> or <code>tracker</code>), <code>description</code> (why it is measured), <code>frequency</code>, <code>custom_frequency</code>, <code>methods</code> (each with <code>type</code> <code>survey</code>, <code>timeline</code>, <code>event_register</code>, <code>spreadsheet</code> or <code>integration</code>, and <code>survey</code> {id, name} for a Survey) <code>assignees</code> (always empty on a framework) and <code>requirements</code>, the funder Requirements the metric answers, each with <code>id</code>, <code>reference</code>, <code>wording</code>, <code>label</code> (e.g. \"Comic Relief KPI 3\") and <code>requirement_set</code> {id, name, recipient}; empty when there are none, and read-only here (change them with the Requirement Sets endpoints)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "No Impact Framework with that id that you can view" }
          ], "What the framework page's Measurement plan view shows: for each metric, why it is measured, how it is collected and how often. A metric can sit on many frameworks, so the plan belongs to the framework, not the metric. For a project's Theory of Change, use Get a project's Measurement Plan.")}
          ${endpointCard("PATCH", "/impact_frameworks/{id}/measurement_plan", "Change a metric on an Impact Framework's Measurement Plan", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework (Template)" },
            { name: "metric_type", in: "body", type: "string", required: true, desc: "<code>Change</code>, <code>Indicator</code>, <code>CohortTracker</code>, <code>WorkflowTracker</code> or <code>FormulaTracker</code>" },
            { name: "metric_id", in: "body", type: "integer", required: true, desc: "The metric's id, as in the plan's <code>metric.id</code>" },
            { name: "description", in: "body", type: "string", required: false, desc: "Why the framework measures the metric (at most 2,000 characters). Empty clears it" },
            { name: "frequency", in: "body", type: "string", required: false, desc: "<code>every_occasion</code>, <code>start_and_end</code>, <code>start</code>, <code>end</code>, <code>weekly</code>, <code>monthly</code>, <code>quarterly</code>, <code>yearly</code> or <code>custom</code>. Empty clears it" },
            { name: "custom_frequency", in: "body", type: "string", required: false, desc: "The frequency in your own words; required when <code>frequency</code> is <code>custom</code>" },
            { name: "methods", in: "body", type: "object", required: false, desc: "Replaces how the metric is collected: <code>survey_ids</code> (Surveys that already ask about the metric and are yours, your organisation's or already chosen) and <code>types</code> (<code>timeline</code>, <code>event_register</code>, <code>spreadsheet</code>, <code>integration</code>)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>impact_framework</code> and <code>data</code>: the metric's row as it now stands" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can read the plan but not edit it" },
            { code: "404", cls: "response-4xx", desc: "No Impact Framework with that id that you can view, or no metric with that <code>metric_type</code> and <code>metric_id</code>" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a Survey that doesn't ask about the metric, a tracker with a Survey, or <code>assignee_user_ids</code> (colleagues are assigned on each project's plan). Nothing is saved" }
          ], "Give only the parts to change; the others stay as they are. All of them are saved, or none. To add the metric to a Survey first, use <a href=\"#add-metric-to\">Add metric to</a>. You need to be the framework's creator or an Organisation Editor of its organisation.")}
          ${endpointCard("GET", "/projects/{project_id}/measurement_plan", "Get a project's Measurement Plan", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The project: one you are on, or in the organisation of" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Rows per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The same as Get an Impact Framework's Measurement Plan, with <code>impact_framework.project_id</code> set and each row's <code>assignees</code> {id, name}: who measures the metric" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "404", cls: "response-4xx", desc: "A project you aren't on and whose organisation you aren't in" }
          ], "The Measurement Plan of the project's Theory of Change, the Impact Framework that holds the project's own metrics. It is what the project's Results Canvas shows in its Measurement plan view.")}
          ${endpointCard("PATCH", "/projects/{project_id}/measurement_plan", "Change a metric on a project's Measurement Plan", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The project" },
            { name: "metric_type", in: "body", type: "string", required: true, desc: "<code>Change</code>, <code>Indicator</code>, <code>CohortTracker</code>, <code>WorkflowTracker</code> or <code>FormulaTracker</code>" },
            { name: "metric_id", in: "body", type: "integer", required: true, desc: "The metric's id, as in the plan's <code>metric.id</code>" },
            { name: "description", in: "body", type: "string", required: false, desc: "Why the project measures the metric (at most 2,000 characters). Empty clears it" },
            { name: "frequency", in: "body", type: "string", required: false, desc: "<code>every_occasion</code>, <code>start_and_end</code>, <code>start</code>, <code>end</code>, <code>weekly</code>, <code>monthly</code>, <code>quarterly</code>, <code>yearly</code> or <code>custom</code>. Empty clears it" },
            { name: "custom_frequency", in: "body", type: "string", required: false, desc: "The frequency in your own words; required when <code>frequency</code> is <code>custom</code>" },
            { name: "methods", in: "body", type: "object", required: false, desc: "Replaces how the metric is collected: <code>survey_ids</code> (Surveys that already ask about the metric and are yours, your organisation's, the project's or already chosen) and <code>types</code> (<code>timeline</code>, <code>event_register</code>, <code>spreadsheet</code>, <code>integration</code>)" },
            { name: "assignee_user_ids", in: "body", type: "array", required: false, desc: "Replaces who measures the metric, from the project's editors and reporters" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>impact_framework</code> and <code>data</code>: the metric's row as it now stands" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "You can read the plan but not edit it" },
            { code: "404", cls: "response-4xx", desc: "A project you can't see, or no metric with that <code>metric_type</code> and <code>metric_id</code>" },
            { code: "422", cls: "response-4xx", desc: "Invalid input, e.g. a Survey that doesn't ask about the metric, a tracker with a Survey, or someone who isn't one of the project's editors or reporters. Nothing is saved" }
          ], "Give only the parts to change; the others stay as they are. All of them are saved, or none. A reporter assigned or unassigned here is assigned or unassigned on the project's Assign Metrics page too, so an unassigned reporter can no longer record that metric. You need to be a Project Editor of the project or an Organisation Editor of its organisation.")}
        </div>
      </section>

      <!-- ImpactStore -->
      <section class="section" id="impact-store">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">ImpactStore</h2>
        <div class="section-desc">
          <p>The Makerble ImpactStore is what the Explore pages show: ready-made, well-tested Surveys, Contact Forms, Case Forms, Impact Frameworks, Report Templates, Toolkits and Project Types published for any organisation to reuse. Search it before making one of these from scratch. Only published items are searched, and withdrawn ones never appear, so every user gets the same results.</p>
          <p>Each item has a <code>type</code>: <code>survey</code>, <code>contact_form</code>, <code>case_form</code>, <code>impact_framework</code>, <code>report_template</code>, <code>toolkit</code> or <code>project_type</code>. Project Types are made only by Makerble, so every one is listed; they have no Explore page. Items matching more of the words in <code>query</code> come first, and <code>matched_words</code> says how many each matched. Read any item but a Report Template in full with <a href="#library">Get a library item</a>, using the same <code>type</code> and <code>id</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/impact_store/search", "Search the ImpactStore", true, [
            { name: "query", type: "string", required: false, desc: "Words to look for in the name and description. Common words such as \"a\" and \"for\" are ignored; an item matching none of the words is left out" },
            { name: "item_type", type: "string", required: false, desc: "<code>survey</code>, <code>contact_form</code>, <code>case_form</code>, <code>impact_framework</code>, <code>report_template</code>, <code>toolkit</code> or <code>project_type</code> (default every kind)" },
            { name: "cause", type: "string", required: false, desc: "A cause or subcause name from the Explore page, in any case. A cause takes in its subcauses; Contact Forms, Case Forms, Report Templates and Project Types have no causes, so a cause leaves them out" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Results per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only items updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Matching published items, best match first, with <code>id</code>, <code>type</code>, <code>type_label</code>, <code>name</code>, <code>description</code>, <code>causes</code>, <code>used_by_count</code> (how many organisations use it), <code>explore_url</code> (null for a Project Type) and <code>matched_words</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>item_type</code> or <code>cause</code>" }
          ])}
        </div>
      </section>

      <!-- Explore Surveys -->
      <section class="section" id="explore-surveys">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Explore Surveys</h2>
        <div class="section-desc">
          <p>Explore Surveys lists the Surveys published to the Makerble&reg; ImpactStore&trade; and approved: validated scales and tried-and-tested questionnaires shared by Makerble and other organisations. The API gives the same search, filters, counts and sort as the Explore Surveys page. Every caller sees the same Surveys; only <code>yours</code> and <code>added_to_a_project</code> depend on your organisations. To search your own organisation's Surveys, use <a href="#library">Library</a> instead.</p>
          <p>Filters take option keys, as arrays (<code>theme[]=health</code>) or comma-separated (<code>theme=health,organisational</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/surveys", "Explore Surveys", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Survey's name or description" },
            { name: "theme", type: "string", required: false, desc: "<code>mental_health_and_wellbeing</code>, <code>children_and_young_people</code>, <code>employment_and_skills</code>, <code>community_and_culture</code>, <code>health</code>, <code>organisational</code>" },
            { name: "audience", type: "string", required: false, desc: "Who answers it: <code>children_under_16</code>, <code>young_people_16_to_25</code>, <code>adults</code>, <code>staff_and_volunteers</code>" },
            { name: "time", type: "string", required: false, desc: "Time to complete: <code>under_5</code>, <code>5_to_15</code>, <code>over_15</code> minutes" },
            { name: "feature", type: "string", required: false, desc: "<code>validated</code> (Validated scale), <code>verdicts</code> (Verdicts set up), <code>repeats</code> (Repeat at intervals)" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Wellbeing</code>, <code>Young people</code>, <code>Employment</code>, <code>Feedback</code>, <code>Staff and volunteers</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (most organisations using it first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Surveys per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Surveys updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Surveys with <code>id</code>, <code>name</code>, <code>description</code>, <code>shared_by</code>, <code>tag</code>, <code>question_count</code>, <code>estimated_minutes</code>, <code>themes</code>, <code>audiences</code>, <code>repeats_at_intervals</code>, <code>contact_mode</code> (<code>one_contact</code> or <code>several_contacts</code>, how its Try this survey popup on a toolkit page shows it), <code>validated</code>, <code>verdicts</code>, <code>libraries_count</code> (organisations using it), <code>yours</code> and <code>added_to_a_project</code>, plus <code>facets</code>: each filter's options with how many Surveys each would return given the other filters" }
          ])}
          ${endpointCard("GET", "/explore/surveys/{id}", "Preview an Explore Survey", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Survey's id from Explore Surveys" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Survey's fields as above plus <code>sections</code>, each with its <code>title</code> (null before the first section header) and its <code>questions</code> in order" },
            { code: "404", cls: "response-4xx", desc: "Not listed on Explore Surveys (unpublished, unapproved or without a description)" }
          ], "To use a Survey, add it to a project in Makerble with Add to a project on Explore Surveys.")}
        </div>
      </section>

      <!-- Explore Report Templates -->
      <section class="section" id="explore-report-templates">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Explore Report Templates</h2>
        <div class="section-desc">
          <p>Explore Report Templates lists the Report Templates in the Makerble&reg; ImpactStore&trade;: funder reports, trustee updates, contract monitoring returns and other reports, each set out as the questions to answer. The API gives the same search, filters, counts and sort as the Explore Report Templates page. Every caller sees the same Report Templates; only <code>yours</code> and <code>in_your_library</code> depend on your organisations.</p>
          <p>Filters take option keys, as arrays (<code>theme[]=community</code>) or comma-separated (<code>theme=community,governance</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/report_templates", "Explore Report Templates", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Report Template's name or description, or who it's for or its theme" },
            { name: "recipient", type: "string", required: false, desc: "Who it's for: <code>funder</code>, <code>trustees</code>, <code>local_authority</code> (Commissioner or contract), <code>corporate_partner</code>, <code>internal</code>" },
            { name: "theme", type: "string", required: false, desc: "<code>children_and_young_people</code>, <code>community</code>, <code>employment</code>, <code>governance</code>, <code>health_and_wellbeing</code>, <code>volunteering</code>" },
            { name: "output", type: "string", required: false, desc: "Answer formats any of its questions ask for: <code>narrative</code>, <code>number</code>, <code>chart</code>, <code>table</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (in the most organisations' libraries first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Report Templates per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Report Templates updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Report Templates with <code>id</code>, <code>slug</code>, <code>name</code>, <code>description</code>, <code>recipient</code>, <code>theme</code>, <code>question_count</code>, <code>answer_formats</code>, <code>shared_by</code>, <code>libraries_count</code> (organisations with it in their library), <code>yours</code> and <code>in_your_library</code>, plus <code>facets</code>: each filter's options with how many Report Templates each would return given the other filters" }
          ])}
          ${endpointCard("GET", "/explore/report_templates/{id}", "Preview an Explore Report Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Report Template's id from Explore Report Templates" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Report Template's fields as above plus <code>questions</code>, each with its <code>title</code> and the <code>answer_formats</code> it asks for, in order" },
            { code: "404", cls: "response-4xx", desc: "Not in the ImpactStore" }
          ], "To use a Report Template, add it to your organisation's library in Makerble with Add to your library on Explore Report Templates.")}
        </div>
      </section>

      <!-- Report Templates (CP-9390) -->
      <section class="section" id="report-templates">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Report Templates</h2>
        <div class="section-desc">
          <p>A Report Template is the list of questions a report has to answer, for Makerble&reg; ReportMaker&trade;. Each question says what kind of answer it needs in <code>expected_output_types</code>: any of <code>narrative</code>, <code>number</code>, <code>chart</code>, <code>table</code> and <code>makerble_data</code>.</p>
          <p><code>output_settings</code> holds each output's settings: <code>word_limit</code> for a Narrative the recipient limits (e.g. "max 250 words"), <code>writing_style</code> for how a Narrative should be written (up to 2,000 characters), <code>example_answer</code> for a past answer whose style ReportMaker copies, not its facts (up to 10,000 characters; never returned to another organisation), and for a Table, <code>table</code> with <code>columns</code> (each a <code>heading</code> and a <code>type</code> of <code>text</code> or <code>number</code>), <code>row_mode</code> (<code>reporter_adds</code> or <code>fixed</code>) and, for fixed rows, <code>fixed_row_labels</code>. With fixed rows the first column holds the labels.</p>
          <p>Decide each question in the order the form asks:</p>
          <ol>
            <li><strong>Where should the answer come from?</strong> To let ReportMaker, or whoever writes the answer, choose, leave <code>makerble_data</code> out and list any of the other types. To choose the source, include <code>makerble_data</code>: figures each Report fills from its own data (its timeframe, projects and albums, and Exclusive Focus) instead of someone typing them in.</li>
            <li><strong>What to show</strong> is the <code>preset</code>. Metrics: <code>key_figures</code> (Totals), <code>target_vs_actual</code> (Against target) or <code>distance_travelled</code> (Change over time). Contacts: <code>contact_breakdown</code> (Breakdown by a field). Events: <code>sessions_and_attendance</code> (Sessions, hours and attendance). Surveys: <code>survey_answers</code> (Answer totals: how many people gave each answer). A Custom Table: <code>custom_table</code>, a row for each Contact the Report covers.</li>
            <li><strong>How should it be displayed?</strong> is the <code>display</code>, one of those the preset allows. Add <code>narrative</code> for commentary on the figures.</li>
          </ol>
          <p>The source isn't stored or returned: it follows from the preset. The settings for <code>makerble_data</code> are <code>output_settings.makerble_data</code>: a <code>preset</code> (<code>target_vs_actual</code>, <code>key_figures</code>, <code>contact_breakdown</code>, <code>distance_travelled</code>, <code>sessions_and_attendance</code>, <code>survey_answers</code> or <code>custom_table</code>), a <code>display</code>, and the preset's own settings, e.g. <code>{"preset": "target_vs_actual", "display": "table", "metrics": ["Change:12", "CohortTracker:4"]}</code>. List the presets, their settings and their answer shapes with <code>GET /report_data_presets</code>. For a group of people, such as young women in work, choose a filtered version or a Cohort Tracker with that filter: a Report's Exclusive Focus can't give Cohort, Workflow or Formula Tracker figures.</p>
          <p>For <code>custom_table</code>, send <code>custom_table</code> (the ID of a Custom Table you can see, from <code>GET /custom_tables</code>) and, if Reports shouldn't show the Contacts' names, <code>"show_contact_names": false</code>.</p>
          <p>For <code>survey_answers</code>, send <code>survey</code> (the ID of a Survey) and, to narrow it, <code>questions</code> (e.g. <code>["Indicator:34"]</code>; leave out for every question), <code>responses_counted</code> (<code>all</code>, or each Contact's <code>earliest</code> or <code>latest</code>), <code>label_ids</code> and <code>group_ids</code>. A bar chart needs exactly one question. Written answers can't be counted. A figure about fewer than 5 Contacts is shown as <code>&lt;5</code>.</p>
          <p>For <code>sessions_and_attendance</code>, <code>group_by</code> is <code>total</code>, <code>month</code>, <code>project</code> or <code>event_format</code>, and <code>event_format_ids</code> counts only events of those Event Formats.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/report_templates", "List an organisation's Report Templates", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The organisation" },
            { name: "made_for_single_report", type: "boolean", required: false, desc: "true for only the templates ReportMaker made for a single report, false to leave them out (as Manage Report Templates does by default)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Report Templates per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Report Templates updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The organisation's own and library Report Templates, each with <code>id</code>, <code>charity_id</code>, <code>name</code>, <code>description</code>, <code>recipient_type</code>, <code>theme</code>, <code>created_for_report_id</code> (the Report it was made for, when made for a single report), <code>updated_at</code> and <code>questions</code> (<code>id</code>, <code>question_title</code>, <code>guidance_notes</code>, <code>nuance</code>, <code>position</code>, <code>expected_output_types</code>, <code>output_settings</code>)" },
            { code: "404", cls: "response-4xx", desc: "An organisation you can't see Report Templates in" },
            { code: "422", cls: "response-4xx", desc: "No <code>charity_id</code>" }
          ])}
          ${endpointCard("GET", "/report_templates/{id}", "Get a Report Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Report Template" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Report Template as above, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ])}
          ${endpointCard("POST", "/report_templates", "Create a Report Template", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. the funder and the report name" },
            { name: "description", in: "body", type: "string", required: false, desc: "Who the report is for and when it's used" },
            { name: "recipient_type", in: "body", type: "string", required: false, desc: "<code>funder</code>, <code>trustees</code>, <code>local_authority</code>, <code>corporate_partner</code> or <code>internal</code>" },
            { name: "theme", in: "body", type: "string", required: false, desc: "<code>children_and_young_people</code>, <code>community</code>, <code>employment</code>, <code>governance</code>, <code>health_and_wellbeing</code> or <code>volunteering</code>" },
            { name: "questions", in: "body", type: "array", required: false, desc: "In order, each with <code>question_title</code>, <code>guidance_notes</code>, <code>nuance</code>, <code>expected_output_types</code> and <code>output_settings</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Report Template, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "An organisation you can't create Report Templates in" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code> naming the question, e.g. <code>Question 1: Table needs at least one column</code>" }
          ])}
          ${endpointCard("PATCH", "/report_templates/{id}", "Change a Report Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Report Template" },
            { name: "questions", in: "body", type: "array", required: false, desc: "Give an existing question's <code>id</code> to change it; questions without one are added; <code>{id, _destroy: true}</code> removes one" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed Report Template, in <code>data</code>" },
            { code: "403", cls: "response-4xx", desc: "Not its creator or an Organisation Admin, or it is approved for the ImpactStore" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>" }
          ], "Fields left out stay as they are.")}
          ${endpointCard("POST", "/report_templates/{report_template_id}/questions", "Add figures from your data to a Report Template", true, [
            { name: "report_template_id", in: "path", type: "integer", required: true, desc: "The Report Template" },
            { name: "title", in: "body", type: "string", required: true, desc: "The title of the new question" },
            { name: "preset", in: "body", type: "string", required: true, desc: "What to show, from <code>GET /report_data_presets</code>" },
            { name: "settings", in: "body", type: "object", required: false, desc: "The preset's settings, e.g. <code>{\"metrics\": [\"Change:12\"], \"display\": \"bar_chart\"}</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The question added, in <code>data</code>, with <code>report_template_id</code>" },
            { code: "403", cls: "response-4xx", desc: "Not its creator or an Organisation Admin, or it is approved for the ImpactStore" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>, e.g. a source that isn't your organisation's" }
          ], "Adds one question to the end, as <strong>Add to report</strong> does. Every Report made from the template then shows the figures for its own timeframe and projects.")}
          ${endpointCard("GET", "/report_sources", "Search for what an answer can be written from", true, [
            { name: "charity_id", type: "integer", required: false, desc: "The organisation. Required unless <code>report_id</code> is given" },
            { name: "report_id", type: "integer", required: false, desc: "A Report you can edit, to search its organisation" },
            { name: "query", type: "string", required: false, desc: "Part of the source's name" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Default 10, max 200" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Metrics, Survey questions and Bio form fields, each with <code>type</code>, <code>id</code>, <code>name</code> and <code>detail</code>. Fields hidden from you are left out" },
            { code: "404", cls: "response-4xx", desc: "An organisation or Report you can't use" },
            { code: "422", cls: "response-4xx", desc: "Neither <code>charity_id</code> nor <code>report_id</code> was given" }
          ], "Send the ones you choose as a question's <code>output_settings.sources</code>, e.g. <code>[\"SurveyQuestion:31\"]</code>. ReportMaker then takes its figures only from them.")}
          ${endpointCard("GET", "/report_data_presets", "List what a question can show from your data", true, [], [
            { code: "200", cls: "response-2xx", desc: "Each preset's <code>key</code>, <code>name</code>, <code>answers_questions_like</code>, <code>answer_shapes</code>, <code>displays</code> and <code>settings</code>, and <code>answer_shapes</code>: every shape (<code>count</code>, <code>sum</code>, <code>average</code>, <code>ratio</code>, <code>share_meeting_threshold</code>, <code>change_over_time</code>, <code>breakdown</code>, <code>quote</code>, <code>row_per_contact</code>). Match a requirement's shape to a preset, then use the description to choose between presets that match" }
          ])}
        </div>
      </section>

      <!-- Reporting Cycles (CP-8227) -->
      <section class="section" id="reporting-cycles">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Reporting Cycles</h2>
        <div class="section-desc">
          <p>A Reporting Cycle is a series of reports owed to one recipient, e.g. quarterly to Comic Relief. Each <strong>Deadline</strong> is one report owed: which Report Template it answers, which projects and albums it covers (its Work to include), which timeframe, and when it is due.</p>
          <p>Every id must belong to the organisation: <code>editor_ids</code> and <code>reporter_ids</code> are its users, <code>project_ids</code> its projects you can view, <code>album_ids</code> its albums, and <code>report_template_id</code> a Report Template it can use. Dates are <code>YYYY-MM-DD</code>, and a Deadline's <code>timeframe_from</code> must be on or before its <code>timeframe_to</code>. Deleting a cycle is only on its page.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/reporting_cycles", "List Reporting Cycles", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this organisation's cycles; leave out for every organisation you belong to" },
            { name: "q", type: "string", required: false, desc: "Words in the name or the recipient" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Cycles per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only cycles updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The cycles you can see (all of an organisation for an Organisation Admin, otherwise those you are an Editor or Reporter of), each with <code>id</code>, <code>charity_id</code>, <code>name</code>, <code>recipient</code>, <code>editor_ids</code>, <code>reporter_ids</code>, <code>deadline_count</code>, <code>next_deadline</code> and <code>updated_at</code>" },
            { code: "404", cls: "response-4xx", desc: "No such organisation" }
          ])}
          ${endpointCard("GET", "/reporting_cycles/{id}", "Get a Reporting Cycle", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Reporting Cycle" }
          ], [
            { code: "200", cls: "response-2xx", desc: "In <code>data</code>: <code>name</code>, <code>recipient</code>, <code>reporting_guidance</code>, <code>nuance</code>, <code>editors</code>, <code>reporters</code> and <code>deadlines</code> in due order, each with <code>report_template</code>, <code>timeframe_from</code>, <code>timeframe_to</code>, <code>submission_deadline</code>, <code>projects</code>, <code>albums</code>, <code>exclusive_focus_filter_data</code>, <code>reporting_guidance</code>, <code>nuance</code>, <code>editors</code> and <code>reporters</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ])}
          ${endpointCard("POST", "/reporting_cycles", "Create a Reporting Cycle", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. <code>Comic Relief 2027</code>" },
            { name: "recipient", in: "body", type: "string", required: false, desc: "Who the reports go to" },
            { name: "reporting_guidance", in: "body", type: "string", required: false, desc: "What every report should cover" },
            { name: "nuance", in: "body", type: "string", required: false, desc: "What the people writing the reports should bear in mind" },
            { name: "editor_ids", in: "body", type: "array", required: false, desc: "Colleagues who may change the cycle" },
            { name: "reporter_ids", in: "body", type: "array", required: false, desc: "Colleagues who contribute to its reports" },
            { name: "deadlines", in: "body", type: "array", required: false, desc: "Each with <code>name</code>, <code>report_template_id</code>, <code>timeframe_from</code>, <code>timeframe_to</code>, <code>submission_deadline</code>, <code>project_ids</code>, <code>album_ids</code>, <code>exclusive_focus_filter_data</code>, <code>reporting_guidance</code>, <code>nuance</code>, <code>editor_ids</code> and <code>reporter_ids</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Reporting Cycle, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't an Organisation Admin of" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code> naming the Deadline, e.g. <code>Deadline \"Q1\": Timeframe from must be on or before timeframe to</code>" }
          ])}
          ${endpointCard("PATCH", "/reporting_cycles/{id}", "Change a Reporting Cycle", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Reporting Cycle" },
            { name: "deadlines", in: "body", type: "array", required: false, desc: "Give an existing Deadline's <code>id</code> to change it; Deadlines without one are added; <code>{id, _destroy: true}</code> removes one; Deadlines not listed are kept" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed Reporting Cycle, in <code>data</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin or an Editor of the cycle" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>" }
          ], "Fields left out stay as they are. <code>editor_ids</code> and <code>reporter_ids</code>, when given, replace the list.")}
        </div>
      </section>

      <!-- Requirement Sets (CP-9404) -->
      <section class="section" id="requirement-sets">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Requirement Sets</h2>
        <div class="section-desc">
          <p>A Requirement Set holds a funder's reporting requirements for a programme: one recipient (e.g. Comic Relief) and one or more albums and/or projects. Each Requirement is one thing the funder asks for, e.g. "KPI 3: number of young people completing the programme", linked to the metrics (trackers) that answer it. A Requirement with no metrics is <strong>Not covered</strong>.</p>
          <p>A metric is <code>{type, id}</code> with type <code>Change</code>, <code>Indicator</code>, <code>CohortTracker</code>, <code>WorkflowTracker</code>, <code>FormulaTracker</code> or <code>FilteredMetric</code>. <code>answer_shape</code> is one of <code>count</code>, <code>sum</code>, <code>average</code>, <code>ratio</code>, <code>share_meeting_threshold</code>, <code>change_over_time</code>, <code>breakdown</code>, <code>quote</code> or <code>row_per_contact</code> (a list with a row for each Contact, which a Custom Table answers).</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/requirement_sets", "List an organisation's Requirement Sets", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The organisation" },
            { name: "recipient", type: "string", required: false, desc: "Only sets for this recipient, whatever its case and spacing" },
            { name: "project_id", type: "integer", required: false, desc: "Only sets covering this project, directly or through an album" },
            { name: "album_id", type: "integer", required: false, desc: "Only sets covering this album" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Sets per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only sets updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each set's <code>id</code>, <code>name</code>, <code>recipient</code>, <code>source_name</code>, <code>source_url</code>, <code>reporting_cycle_id</code>, <code>project_ids</code>, <code>album_ids</code>, <code>requirements_count</code>, <code>covered_count</code> and <code>requirements</code> (<code>id</code>, <code>reference</code>, <code>wording</code>, <code>answer_shape</code>, <code>answer_format</code>, <code>answer_preset</code>, <code>recommended_source</code>, <code>word_limit</code>, <code>covered</code>, <code>metrics</code>)" },
            { code: "404", cls: "response-4xx", desc: "An organisation you can't see Report Templates in" },
            { code: "422", cls: "response-4xx", desc: "No <code>charity_id</code>" }
          ])}
          ${endpointCard("GET", "/requirement_sets/{id}", "Get a Requirement Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Requirement Set" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The set as above, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ])}
          ${endpointCard("POST", "/requirement_sets", "Create a Requirement Set", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation" },
            { name: "name", in: "body", type: "string", required: true, desc: "e.g. Comic Relief 2027 grant" },
            { name: "recipient", in: "body", type: "string", required: true, desc: "Who the requirements are for" },
            { name: "source_name", in: "body", type: "string", required: false, desc: "The document they came from" },
            { name: "source_url", in: "body", type: "string", required: false, desc: "Link to the original (http or https)" },
            { name: "project_ids", in: "body", type: "array", required: false, desc: "Projects covered; with <code>album_ids</code>, at least one" },
            { name: "album_ids", in: "body", type: "array", required: false, desc: "Albums covered" },
            { name: "requirements", in: "body", type: "array", required: false, desc: "In order, each with <code>reference</code>, <code>wording</code>, <code>answer_shape</code>, <code>answer_format</code>, <code>answer_preset</code>, <code>recommended_source</code>, <code>word_limit</code> and <code>metrics</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new set, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "An organisation you can't create sets in" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code> naming the requirement, e.g. <code>KPI 2: Answer shape is not included in the list</code>" }
          ])}
          ${endpointCard("PATCH", "/requirement_sets/{id}", "Change a Requirement Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Requirement Set" },
            { name: "requirements", in: "body", type: "array", required: false, desc: "The full list in order: give an existing requirement's <code>id</code> to keep it; any left out are removed" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed set, in <code>data</code>" },
            { code: "403", cls: "response-4xx", desc: "Not its creator or an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>" }
          ], "Fields left out stay as they are. Giving <code>project_ids</code> or <code>album_ids</code> replaces the whole scope.")}
          ${endpointCard("DELETE", "/requirement_sets/{id}", "Delete a Requirement Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Requirement Set" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted, with its requirements and links" },
            { code: "403", cls: "response-4xx", desc: "Not its creator or an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "Not found, or one you can't see" }
          ])}
          ${endpointCard("GET", "/reports/{report_id}/requirements", "Get the reporting requirements for a Report", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>recipient</code>, <code>match</code> (<code>exact</code>, <code>narrowest</code>, <code>candidates</code> or <code>none</code>), <code>conflicting</code> (two or more sets qualify equally; none is picked) and <code>requirement_sets</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Report you can't see" }
          ])}
        </div>
      </section>

      <!-- Reports (CP-8558) -->
      <section class="section" id="reports">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Reports</h2>
        <div class="section-desc">
          <p>A Report is what an organisation writes for a funder, trustees or a commissioner. It is made from a Report Template and may belong to a Reporting Cycle and one of its Deadlines. People write its answers, or Makerble&reg; ReportMaker&trade; writes the first draft from your data.</p>
          <p>To have ReportMaker write a Report: create it with <code>writer</code> <code>report_maker</code>, or start ReportMaker on one that exists, then read it about once a minute until <code>report_maker.writing</code> is false. Each answer's <code>ai_status</code> is then <code>written</code> or <code>failed</code>. A question that only shows figures from your data has nothing to write and stays <code>not_requested</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/reports", "List Reports", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this organisation's Reports; leave out for every organisation you belong to" },
            { name: "reporting_cycle_id", type: "integer", required: false, desc: "Only the Reports of this Reporting Cycle" },
            { name: "q", type: "string", required: false, desc: "Words in the name or the recipient" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Reports per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Reports that changed after this, or whose answers did" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Reports you can see, each with <code>id</code>, <code>charity_id</code>, <code>name</code>, <code>recipient</code>, <code>writer</code>, <code>state</code>, <code>report_template</code>, <code>reporting_cycle</code>, <code>deadline</code>, <code>timeframe_from</code>, <code>timeframe_to</code>, <code>submission_deadline</code>, <code>editor_ids</code>, <code>reporter_ids</code>, <code>created_at</code> and <code>updated_at</code>" },
            { code: "422", cls: "response-4xx", desc: "A <code>last_synced_datetime</code> that isn't a date" }
          ], "An Organisation Admin sees every Report of the organisation; anyone else sees only the Reports they are an Editor or Reporter of.")}
          ${endpointCard("GET", "/reports/{id}", "Get a Report", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Report" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Report's fields as above plus <code>reporting_guidance</code>, <code>nuance</code>, <code>projects</code>, <code>albums</code>, <code>exclusive_focus_filter_data</code>, <code>editors</code>, <code>reporters</code>, <code>report_maker</code> (<code>writing</code>, <code>stalled</code>, <code>in_progress</code>, <code>written</code> and <code>failed</code>) and <code>answers</code>, one per question, as under Report answers" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see" }
          ])}
          ${endpointCard("POST", "/reports", "Create a Report", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The organisation" },
            { name: "deadline_id", in: "body", type: "integer", required: false, desc: "A Reporting Cycle's Deadline: its name, Report Template, timeframe, projects, albums, guidance and people are copied, and what else you send replaces them" },
            { name: "report_template_id", in: "body", type: "integer", required: false, desc: "The Report Template. Needed unless the Deadline has one" },
            { name: "name", in: "body", type: "string", required: false, desc: "Needed without a Deadline" },
            { name: "writer", in: "body", type: "string", required: false, desc: "<code>self</code> (the default) or <code>report_maker</code>, which starts ReportMaker on the first draft straight away" },
            { name: "recipient", in: "body", type: "string", required: false, desc: "Who it is for. Left out, the Reporting Cycle's" },
            { name: "reporting_cycle_id", in: "body", type: "integer", required: false, desc: "The Reporting Cycle it belongs to" },
            { name: "timeframe_from", in: "body", type: "string", required: false, desc: "YYYY-MM-DD, with <code>timeframe_to</code>: the days it covers" },
            { name: "submission_deadline", in: "body", type: "string", required: false, desc: "YYYY-MM-DD" },
            { name: "project_ids", in: "body", type: "array", required: false, desc: "Work to include: projects you can view. <code>album_ids</code>: albums" },
            { name: "editor_ids", in: "body", type: "array", required: false, desc: "Users who may change the Report. <code>reporter_ids</code>: users who may write its answers" },
            { name: "reporting_guidance", in: "body", type: "string", required: false, desc: "What the recipient asks for. <code>nuance</code>: what the writer should bear in mind" },
            { name: "exclusive_focus_filter_data", in: "body", type: "object", required: false, desc: "The Contact filters the Report is limited to" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Report, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't an Organisation Admin of" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>, e.g. <code>Reporters must be users in your organisation</code>" }
          ], "Saves what the Create a Report page saves. Every id must belong to the organisation.")}
          ${endpointCard("POST", "/reports/{id}/report_maker", "Start ReportMaker on a Report", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Report" }
          ], [
            { code: "202", cls: "response-2xx", desc: "ReportMaker has started: the Report, in <code>data</code>" },
            { code: "403", cls: "response-4xx", desc: "A Report Reporter: only a Report Editor or an Organisation Admin can start it" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see" },
            { code: "422", cls: "response-4xx", desc: "ReportMaker is still writing this Report" }
          ], "Every answer already there is replaced, including ones people wrote. When the writing has stalled, carries on with the answers still waiting, as Start Again does.")}
        </div>
      </section>

      <!-- Report answers (CP-9390) -->
      <section class="section" id="report-answers">
        <div class="section-eyebrow">Reporting</div>
        <h2 class="section-title">Report answers</h2>
        <div class="section-desc">
          <p>A Report's answers (Report Contents), one per question of its Report Template, as Write the Content shows them. A Table answer is <code>table_rows</code>: one array of cells per row, in the order of the template's columns.</p>
          <p>A question whose answer comes from your data (<code>makerble_data</code>) also has <code>data_status</code> (<code>empty</code>, <code>queued</code>, <code>filling</code>, <code>filled</code> or <code>failed</code>), <code>data_block</code> (its figures, frozen as they were taken until it is refreshed: <code>columns</code>, <code>rows</code>, <code>notes</code>, <code>missing_metrics</code> and, for a chart, <code>chart</code>; or <code>error</code>), <code>data_taken_at</code>, <code>data_scope</code>, <code>data_scope_changed</code>, <code>data_settings</code> (this Report's own metrics) and <code>written_against_data_at</code>. A figure about fewer than 5 Contacts is <code>"&lt;5"</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/reports/{report_id}/contents", "List a Report's answers", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Answers per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Every question's answer, answered or not, with <code>question_id</code>, <code>question_title</code>, <code>section</code> (true when it was added to this Report alone), <code>expected_output_types</code>, <code>output_settings</code>, <code>narrative_content</code>, <code>number_content</code>, <code>word_count</code>, <code>words_over_limit</code>, <code>table_columns</code>, <code>table_rows</code>, <code>table_changed_in_template</code>, <code>ai_status</code>, <code>data_gaps</code>, <code>source_story_ids</code> (the stories ReportMaker drew on), <code>chart_image_urls</code> (links that work for an hour) and <code>updated_at</code>" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see" }
          ])}
          ${endpointCard("GET", "/reports/{report_id}/contents/{question_id}", "Get a Report's answer to one question", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's Report Template" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The answer as above, in <code>data</code>" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" }
          ])}
          ${endpointCard("PATCH", "/reports/{report_id}/contents/{question_id}", "Write a Report's answer to one question", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's Report Template" },
            { name: "narrative_content", in: "body", type: "string", required: false, desc: "HTML, as the rich text editor saves it" },
            { name: "number_content", in: "body", type: "number", required: false, desc: "The figure" },
            { name: "show_contact_names", in: "body", type: "boolean", required: false, desc: "For a question that shows a Custom Table: shows or hides the Contacts' names, for this Report only and straight away" },
            { name: "table_rows", in: "body", type: "array", required: false, desc: "Replaces the whole table. Cells beyond the columns and empty rows are dropped; a Number column's cells must be numbers; with fixed rows the first cell of each row is the template's label" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The saved answer, in <code>data</code>. A Narrative over its word limit is saved, with <code>words_over_limit</code> saying by how much" },
            { code: "403", cls: "response-4xx", desc: "Not a Report Editor, Report Reporter or Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>, e.g. <code>Row 1: Target must be a number</code>" }
          ])}
          ${endpointCard("GET", "/reports/{report_id}/contents/{question_id}/rows", "List the rows of the Custom Table a Report shows", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's template that shows a Custom Table" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Rows per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "One page: <code>headers</code>, and in <code>data</code> a row per Contact with <code>contact_id</code> and <code>values</code> in the order of the headers. <code>total_count</code> is every Contact in the table" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" },
            { code: "422", cls: "response-4xx", desc: "A question that doesn't show a Custom Table" }
          ], "The rows are as they were when the Report's data was taken. Columns showing Contacts' names are left out while the Report hides them.")}
          ${endpointCard("POST", "/reports/{report_id}/contents/{question_id}/refresh_data", "Fill or refresh an answer's figures from your data", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's template whose answer comes from your data (makerble_data)" },
            { name: "metrics", in: "body", type: "array", required: false, desc: "This Report's own metrics, e.g. <code>[\"Change:12\"]</code>, when its template's aren't the organisation's (<code>data_block.missing_metrics</code>). The template is unchanged" }
          ], [
            { code: "202", cls: "response-2xx", desc: "The fill is queued: the answer, in <code>data</code>, with <code>data_status</code> <code>queued</code>. Read it again until it is <code>filled</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Report Editor, Report Reporter or Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" },
            { code: "422", cls: "response-4xx", desc: "A question that shows no figures from your data, or <code>metrics</code> that name none" }
          ], "Fill from data / Refresh from data on Write the Content. The figures are taken in the background and stay frozen until refreshed again.")}
          ${endpointCard("POST", "/reports/{report_id}/contents/{question_id}/rewrite", "Have ReportMaker rewrite one answer", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's Report Template" },
            { name: "brief", in: "body", type: "string", required: false, desc: "The whole prompt to write from, up to 20,000 characters. Leave out to use the last one again (Try Again)" }
          ], [
            { code: "202", cls: "response-2xx", desc: "The rewrite is queued: the answer, in <code>data</code>. Read it again until <code>ai_status</code> is <code>written</code> or <code>failed</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Report Editor, Report Reporter or Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" },
            { code: "422", cls: "response-4xx", desc: "An answer that is already being written or hasn't been written yet, or a brief that is too long" }
          ], "Rewrite and Try Again on Write the Content. The other answers are left alone.")}
          ${endpointCard("GET", "/reports/{report_id}/contents/{question_id}/agent_runs", "List ReportMaker's runs on one answer", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's Report Template" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Runs per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only runs that changed after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Oldest first, each with <code>id</code>, <code>trigger</code> (<code>initial</code> or <code>rewrite</code>), <code>status</code>, <code>brief</code>, <code>triggered_by</code>, <code>model_used</code>, <code>created_at</code>, <code>started_at</code> and <code>finished_at</code>. An Organisation Admin or a Report Editor also gets <code>output</code>, <code>error_message</code>, <code>input_tokens</code>, <code>output_tokens</code>, <code>cache_read_tokens</code>, <code>cache_write_tokens</code> and <code>cost</code>" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" }
          ], "What Refine the Prompt shows.")}
          ${endpointCard("PATCH", "/reports/{report_id}/contents/{question_id}/sources", "Change what one Report's answer is written from", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "question_id", in: "path", type: "integer", required: true, desc: "A question of the Report's template" },
            { name: "sources", in: "body", type: "array", required: false, desc: "What ReportMaker writes from, replacing the current list, e.g. <code>[\"SurveyQuestion:31\"]</code>. An empty list lets ReportMaker choose again, unless the template's question has to have one" },
            { name: "metrics", in: "body", type: "array", required: false, desc: "The metrics whose figures are shown (Totals, Against target)" },
            { name: "breakdown_by", in: "body", type: "string", required: false, desc: "Breakdown by a field: <code>age_band</code> or a Bio form Dropdown field's ID. <code>second_breakdown_by</code> splits by another" },
            { name: "tracker_id", in: "body", type: "integer", required: false, desc: "Change over time: a Choice metric with a success direction" },
            { name: "custom_table", in: "body", type: "integer", required: false, desc: "The ID of another Custom Table to show" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The answer, in <code>data</code>, with its <code>sources</code>. <code>data_status</code> is <code>queued</code> when its figures are being filled again, and <code>commentary_outdated</code> is true when it already has a Narrative" },
            { code: "403", cls: "response-4xx", desc: "Not a Report Editor, Report Reporter or Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question from another template" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>, e.g. a source of another organisation" }
          ], "Change sources on Write the Content. Changes this Report only; the template and other Reports stay as they are.")}
          ${endpointCard("POST", "/reports/{report_id}/sections", "Add figures from your data to one Report", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "preset", in: "body", type: "string", required: true, desc: "What to show, from <code>GET /report_data_presets</code>" },
            { name: "settings", in: "body", type: "object", required: false, desc: "The preset's settings, e.g. <code>{\"metrics\": [\"Change:12\"]}</code>" },
            { name: "title", in: "body", type: "string", required: false, desc: "The new section's title. Required unless <code>question_id</code> is given" },
            { name: "question_id", in: "body", type: "integer", required: false, desc: "Fill this question instead of adding a section. It must have the same preset and no figures yet" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>report_id</code>, <code>question_id</code>, <code>question_title</code>, <code>section</code>, <code>data_status</code> and <code>settings</code>, in <code>data</code>" },
            { code: "403", cls: "response-4xx", desc: "Not a Reporter or Editor of the Report, or an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>, e.g. a source that isn't your organisation's" }
          ], "A section comes after the questions of the Report Template, which stays as it is. The figures are worked out in the background for the Report's own timeframe and projects: get the answer until its <code>data_status</code> is <code>filled</code>.")}
          ${endpointCard("DELETE", "/reports/{report_id}/sections/{id}", "Remove a section from a Report", true, [
            { name: "report_id", in: "path", type: "integer", required: true, desc: "The Report" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The section's <code>question_id</code>" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed, with its figures" },
            { code: "403", cls: "response-4xx", desc: "Not a Reporter or Editor of the Report, or an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "A Report you can't see, or a question of its Report Template" }
          ])}
        </div>
      </section>

      <!-- Explore Forms -->
      <section class="section" id="explore-forms">
        <div class="section-eyebrow">Forms and surveys</div>
        <h2 class="section-title">Explore Forms</h2>
        <div class="section-desc">
          <p>Explore Forms lists the forms published to the Makerble&reg; ImpactStore&trade; and approved by Makerble: Contact Forms (bio forms), Case Forms, Custom Forms for Contacts, Event Forms and Project Forms. The API gives the same search, filters, counts and sort as the Explore Forms page. Every caller sees the same forms; only <code>yours</code> depends on your organisations.</p>
          <p>Each form's <code>id</code> is a key naming its type and number, such as <code>contact-4</code> or <code>case-5</code>. Filters take option keys, as arrays (<code>type[]=case_form</code>) or comma-separated (<code>type=case_form,event_form</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/forms", "Explore Forms", true, [
            { name: "query", type: "string", required: false, desc: "Words in the form's name, or a Contact Form's description" },
            { name: "type", type: "string", required: false, desc: "Type of form: <code>contact_form</code>, <code>case_form</code>, <code>custom_contact_form</code>, <code>event_form</code>, <code>project_form</code>" },
            { name: "theme", type: "string", required: false, desc: "<code>referral_and_intake</code>, <code>equality_monitoring</code>, <code>safeguarding</code>, <code>events</code>, <code>project_information</code>" },
            { name: "fields", type: "string", required: false, desc: "Number of fields: <code>up_to_10</code>, <code>11_to_25</code>, <code>over_25</code>" },
            { name: "includes", type: "string", required: false, desc: "<code>consent</code> (a consent question), <code>standard_dropdowns</code> (Dropdowns from the ImpactStore), <code>address</code> (an address or postcode field)" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Referral</code>, <code>Equality monitoring</code>, <code>Safeguarding</code>, <code>Registration</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (used by the most organisations first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Forms per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only forms updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Forms with <code>id</code>, <code>name</code>, <code>type</code>, <code>field_count</code>, <code>uses_standard_dropdowns</code>, <code>themes</code>, <code>shared_by</code>, <code>used_by_count</code>, <code>yours</code> and <code>public_url</code> (Contact Forms and Case Forms), plus <code>facets</code>: each filter's options with how many forms each would return given the other filters" }
          ])}
          ${endpointCard("GET", "/explore/forms/{id}", "Preview an Explore Form", true, [
            { name: "id", in: "path", type: "string", required: true, desc: "The form's key from Explore Forms, e.g. <code>case-5</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The form's fields as above plus the name of every field it asks, in order, as <code>fields</code>" },
            { code: "404", cls: "response-4xx", desc: "Not listed on Explore Forms (not published or not approved), or no such form" }
          ], "To use a form, add it to your organisation in Makerble with Add to organisation on Explore Forms.")}
        </div>
      </section>

      <!-- Explore Dropdowns -->
      <section class="section" id="explore-dropdowns">
        <div class="section-eyebrow">Forms and surveys</div>
        <h2 class="section-title">Explore Dropdowns</h2>
        <div class="section-desc">
          <p>Explore Dropdowns lists the Dropdowns (answer-choice lists, Ratio Sets) shared to the Makerble&reg; ImpactStore&trade; and approved: standard scales and category lists that make results compare cleanly across organisations. The API gives the same search, filters, counts and sort as the Explore Dropdowns page. Every caller sees the same Dropdowns; only <code>yours</code> depends on your organisations.</p>
          <p>Filters take option keys, as arrays (<code>theme[]=scales</code>) or comma-separated (<code>choices=up_to_10,11_to_100</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/dropdowns", "Explore Dropdowns", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Dropdown's title or any of its answer choices" },
            { name: "designed_for", type: "string", required: false, desc: "<code>surveys_and_trackers</code>, <code>forms</code> (bio, event and project forms)" },
            { name: "choices", type: "string", required: false, desc: "Number of answer choices: <code>up_to_10</code>, <code>11_to_100</code>, <code>over_100</code>" },
            { name: "theme", type: "string", required: false, desc: "<code>scales</code>, <code>demographics</code>" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Scales</code>, <code>Demographics</code>, <code>Equality monitoring</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (used in the most surveys, trackers and forms first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Dropdowns per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Dropdowns updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Dropdowns with <code>id</code>, <code>title</code>, <code>choice_count</code>, <code>designed_for</code>, <code>themes</code>, <code>shared_by</code>, <code>used_in_count</code> (surveys, trackers and forms using it) and <code>yours</code>, plus <code>facets</code>: each filter's options with how many Dropdowns each would return given the other filters" }
          ])}
          ${endpointCard("GET", "/explore/dropdowns/{id}", "Preview an Explore Dropdown", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Dropdown's id from Explore Dropdowns" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Dropdown's fields as above plus every one of its answer <code>choices</code>, in order" },
            { code: "404", cls: "response-4xx", desc: "Not listed on Explore Dropdowns (not shared or not approved)" }
          ], "To use a Dropdown, copy it into your organisation in Makerble with Add to organisation on Explore Dropdowns.")}
        </div>
      </section>

      <!-- Explore Checklist Templates -->
      <section class="section" id="explore-checklist-templates">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Explore Checklist Templates</h2>
        <div class="section-desc">
          <p>Explore Checklist Templates lists the Checklist Templates shared to the Makerble&reg; ImpactStore&trade; and approved. A Checklist Template is a ready-made Checklist (participant journey) without an organisation's own content: each step carries a hint for what counts as done, such as "a baseline wellbeing survey", which is matched to your own Surveys, forms and statuses when you use it. The API gives the same search, filters, counts and sort as the Explore Checklist Templates page. Every caller sees the same templates; only <code>yours</code> depends on your organisations.</p>
          <p>Filters take option keys, as arrays (<code>shape[]=with_stages</code>) or comma-separated (<code>journey_part=referral,enrolment</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/checklist_templates", "Explore Checklist Templates", true, [
            { name: "query", type: "string", required: false, desc: "Words in the template's name, description, or its steps' titles and hints" },
            { name: "designed_for", type: "string", required: false, desc: "<code>young_people</code>, <code>adults</code>, <code>families</code>, <code>volunteers</code>, <code>everyone</code>" },
            { name: "journey_part", type: "string", required: false, desc: "Part of the journey: <code>referral</code>, <code>enrolment</code>, <code>safeguarding</code>, <code>exit_and_alumni</code>" },
            { name: "shape", type: "string", required: false, desc: "<code>with_stages</code>, <code>without_stages</code>" },
            { name: "shared_by", type: "string", required: false, desc: "<code>makerble</code>, <code>others</code>" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Referral</code>, <code>Safeguarding</code>, <code>Enrolment</code>, <code>Volunteers</code>, <code>Bursary</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>used</code> (used by the most organisations first, default), <code>new</code>, <code>az</code> or <code>steps</code> (fewest steps first)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Templates per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only templates updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Templates with <code>id</code>, <code>name</code>, <code>description</code>, <code>steps_count</code>, <code>stages_count</code>, <code>designed_for</code>, <code>journey_part</code>, <code>shared_by</code>, <code>used_by</code> (organisations), <code>published_at</code> and <code>yours</code>, plus <code>facets</code>" }
          ])}
          ${endpointCard("GET", "/explore/checklist_templates/{id}", "Preview an Explore Checklist Template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The template's id from Explore Checklist Templates" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The template's fields as above plus its <code>stages</code> (name, icon) and <code>steps</code> (title, action type and the <code>hint</code> for what counts as done)" },
            { code: "404", cls: "response-4xx", desc: "Not listed on Explore Checklist Templates (not shared or not approved)" }
          ], "To use a template, get its suggested mapping with <code>GET /checklist_templates/{id}/mapping</code>, then create the Checklist with <code>POST /checklist_templates/{id}/use</code>.")}
        </div>
      </section>

      <!-- Explore Impact Frameworks -->
      <section class="section" id="explore-impact-frameworks">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Explore Impact Frameworks</h2>
        <div class="section-desc">
          <p>Explore Impact Frameworks lists the public, approved Impact Frameworks (Templates) in the Makerble&reg; ImpactStore&trade;: sets of outcomes and progress trackers across the stages of change. The API gives the same search, filters, counts and sort as the Explore Impact Frameworks page. Every caller sees the same Impact Frameworks; only <code>yours</code> depends on your organisations.</p>
          <p>Filters take option keys, as arrays (<code>theme[]=inclusion</code>) or comma-separated (<code>size=up_to_5,6_to_10</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/impact_frameworks", "Explore Impact Frameworks", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Impact Framework's name or description" },
            { name: "theme", type: "string", required: false, desc: "<code>mental_health_and_wellbeing</code>, <code>children_and_young_people</code>, <code>employment_and_skills</code>, <code>community_and_culture</code>, <code>health</code>, <code>organisational</code>, <code>global_goals</code>, <code>inclusion</code>, <code>education_and_training</code>, <code>leadership</code>" },
            { name: "set", type: "string", required: false, desc: "Part of a Framework Set: a platform-wide Framework Set's id (listed in <code>facets</code>), or <code>none</code>" },
            { name: "size", type: "string", required: false, desc: "Number of outcomes: <code>up_to_5</code>, <code>6_to_10</code>, <code>over_10</code>" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>SDGs</code>, <code>Inclusion</code>, <code>Employment</code>, <code>Wellbeing</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (on the most organisations' projects first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Impact Frameworks per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Impact Frameworks updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Impact Frameworks with <code>id</code>, <code>name</code>, <code>description</code>, <code>themes</code>, <code>framework_sets</code> (each with <code>id</code>, <code>name</code> and <code>short_code</code>), <code>outcome_count</code>, <code>progress_tracker_count</code>, <code>shared_by</code>, <code>libraries_count</code> (organisations using it on a project) and <code>yours</code>, plus <code>facets</code>" }
          ])}
          ${endpointCard("GET", "/explore/impact_frameworks/{id}", "Preview an Explore Impact Framework", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Impact Framework's id from Explore Impact Frameworks" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Impact Framework's fields as above plus <code>stages</code>, each stage of change with its <code>title</code> (Activities, Engagement, Ability, Behaviour or Effect) and its outcomes and progress trackers as <code>items</code>" },
            { code: "404", cls: "response-4xx", desc: "Not public and approved" }
          ], "To use an Impact Framework, add it to projects in Makerble with Add to projects on Explore Impact Frameworks.")}
        </div>
      </section>

      <!-- Explore Ideas -->
      <section class="section" id="explore-ideas">
        <div class="section-eyebrow">Learning</div>
        <h2 class="section-title">Explore Ideas</h2>
        <div class="section-desc">
          <p>Explore Ideas lists the approved Ideas (Tips) shared with everyone in the Makerble&reg; ImpactStore&trade;: what other organisations tried, how it went and what they would change. The API gives the same search, filters, counts and sort as the Explore Ideas page. <code>shared_by</code>, <code>person</code> and <code>yours</code> depend on you: your colleagues, the people you follow and you.</p>
          <p>Filters take option keys, as arrays (<code>theme[]=leadership</code>) or comma-separated (<code>shared_by=colleagues,following</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("POST", "/ideas", "Create an Idea", true, [
            { name: "organisation_id", type: "integer", required: true, desc: "The Organisation that will own it; you must belong to it" },
            { name: "title", type: "string", required: true, desc: "What it helps with, at most 255 characters" },
            { name: "description", type: "string", required: true, desc: "The advice: plain text, with a blank line between paragraphs and <code>- </code> or <code>1. </code> starting a list line, or simple HTML" },
            { name: "metric_ids", type: "array", required: false, desc: "The Metrics it helps with. Also <code>outcome_ids</code> and <code>activity_tracker_ids</code>" },
            { name: "causes", type: "array", required: false, desc: "Names. Also <code>sub_causes</code>, each under one of the causes" },
            { name: "approved", type: "boolean", required: false, desc: "Makerble staff only: share it with everyone on Explore Ideas" },
            { name: "force", type: "boolean", required: false, desc: "Create it although Ideas with near-identical titles exist" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Idea: <code>id</code>, <code>type</code>, <code>name</code>, <code>owner</code>, <code>description</code> and <code>approved</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "The Organisation or a tagged item isn't one you can use; the error names it" },
            { code: "409", cls: "response-4xx", desc: "The title is in use, or is near-identical to an Idea you could reuse" },
            { code: "422", cls: "response-4xx", desc: "Something in it isn't valid; the error names it" }
          ], "Everyone in your Organisation can see the Idea. Anyone in the Organisation can create one, as on the Create an idea page.")}
          ${endpointCard("GET", "/explore/ideas", "Explore Ideas", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Idea's title or text" },
            { name: "shared_by", type: "string", required: false, desc: "<code>anyone</code>, <code>colleagues</code>, <code>following</code>, <code>me</code>" },
            { name: "theme", type: "string", required: false, desc: "<code>mental_health_and_wellbeing</code>, <code>children_and_young_people</code>, <code>employment_and_skills</code>, <code>community_and_culture</code>, <code>health</code>, <code>organisational</code>, <code>global_goals</code>, <code>inclusion</code>, <code>education_and_training</code>, <code>leadership</code>" },
            { name: "audience", type: "string", required: false, desc: "<code>public_impact</code>, <code>personal</code>, <code>professional</code>" },
            { name: "person", type: "string", required: false, desc: "User ids of colleagues or people you follow; any other id is ignored" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Community</code>, <code>Young people</code>, <code>Training</code>, <code>Leadership</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (saved to the most collections first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Ideas per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Ideas updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Ideas with <code>id</code>, <code>title</code>, <code>themes</code>, <code>reading_minutes</code>, <code>shared_by</code>, <code>saved_count</code> (collections it is saved to) and <code>yours</code>, plus <code>facets</code>" }
          ])}
          ${endpointCard("GET", "/explore/ideas/{id}", "Read an Explore Idea", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Idea's id from Explore Ideas" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Idea's fields as above plus its <code>text</code>, without formatting" },
            { code: "404", cls: "response-4xx", desc: "Not approved and shared with everyone" }
          ], "To keep an Idea, save it to a collection in Makerble with Save idea on Explore Ideas.")}
        </div>
      </section>

      <!-- Makerble Experts -->
      <section class="section" id="experts">
        <div class="section-eyebrow">Learning</div>
        <h2 class="section-title">Makerble Experts</h2>
        <div class="section-desc">
          <p>Makerble Experts are consultancies and freelancers the Makerble team has reviewed and listed in the Makerble&reg; ImpactStore&trade; to help organisations with impact measurement, evaluation and setting up Makerble. List them with the same search, filters, counts and sort as the Explore Experts page, read an Expert's profile, the same as the Expert profile page shows it, request an introduction, and list your organisation's introductions as My Introductions does. An Expert is a Certified Implementer while one of its people holds a current Makerble implementation certification, and a Makerble Expert otherwise. There are no ratings and no paid placement.</p>
          <p>Filters take option keys, as arrays (<code>service[]=integrations</code>) or comma-separated (<code>service=integrations,staff_training</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/experts", "Explore Experts", true, [
            { name: "query", type: "string", required: false, desc: "Words in the Expert's name, headline or bio" },
            { name: "service", type: "string", required: false, desc: "<code>theory_of_change</code>, <code>choosing_measures</code>, <code>survey_design</code>, <code>setup_and_migration</code>, <code>integrations</code>, <code>independent_evaluation</code>, <code>interviews</code>, <code>analysis_and_reporting</code>, <code>staff_training</code>" },
            { name: "level", type: "string", required: false, desc: "<code>certified</code> (Makerble Certified Implementer) or <code>expert</code> (Makerble Expert)" },
            { name: "toolkit", type: "string", required: false, desc: "Ids of Toolkits the Expert knows" },
            { name: "works", type: "string", required: false, desc: "<code>remotely</code>, or an <code>in_person_&lt;region&gt;</code> key from the facets" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Evaluation</code>, <code>Makerble setup</code>, <code>Theory of Change</code>, <code>IT and integrations</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>match</code> (Experts who know a Toolkit your organisation uses first, then the most recently active; default), <code>active</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Experts per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Experts updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Experts with <code>id</code>, <code>name</code>, <code>level</code>, <code>headline</code>, <code>logo_url</code>, <code>how_they_work</code>, <code>taking_introductions</code> (false while Paused), <code>services</code>, <code>toolkits</code>, <code>matching_toolkit</code> (a Toolkit they know that your organisation uses, or null) and <code>profile_url</code>, plus <code>facets</code>" }
          ])}
          ${endpointCard("GET", "/experts/{id}", "Read a Makerble Expert's profile", true, [
            { name: "id", in: "path", type: "string", required: true, desc: "The Expert's id, alone (<code>12</code>) or with the organisation's name from the profile page URL (<code>12-ellison-associates</code>)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The profile: <code>name</code>, <code>level</code>, <code>headline</code>, <code>bio</code>, <code>logo_url</code>, <code>how_they_work</code>, <code>taking_introductions</code> (false while Paused), <code>reviewed_on</code>, <code>website</code>, <code>typical_project_size</code>, <code>profile_url</code>, <code>services</code> (each with its description in the Expert's own words), <code>certified_people</code> (<code>name</code>, <code>certified_until</code>), <code>ideas</code> (the newest six) and <code>toolkits</code>" },
            { code: "404", cls: "response-4xx", desc: "Removed, Declined or not yet listed" }
          ], "To get in touch, request an introduction: <code>POST /experts/{id}/introductions</code>, or Request an Introduction on the Expert's profile page in Makerble.")}
          ${endpointCard("POST", "/experts/{id}/introductions", "Request an introduction to a Makerble Expert", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Expert's id" },
            { name: "service", type: "string", required: true, desc: "One of the Expert's own services, e.g. <code>staff_training</code>" },
            { name: "message", type: "string", required: true, desc: "What to tell the Expert about the work (2,000 characters at most)" },
            { name: "timescale", type: "string", required: true, desc: "<code>within_a_month</code>, <code>in_1_to_3_months</code> or <code>just_exploring</code>" },
            { name: "budget", type: "string", required: false, desc: "<code>not_sure</code>, <code>under_2000</code>, <code>2000_to_10000</code> or <code>over_10000</code>" },
            { name: "share_setup_summary", type: "boolean", required: false, desc: "Let the Expert see a summary of your organisation's Makerble setup: the Toolkits it uses and how many projects, Surveys and colleagues it has. No contact records are shared" },
            { name: "organisation_id", type: "integer", required: false, desc: "The organisation the request is for, if you belong to several (default: the one you last worked in)" },
            { name: "source", type: "string", required: false, desc: "<code>explore</code> (default), <code>profile</code>, <code>toolkit</code>, <code>idea</code> or <code>onboarding</code>" },
            { name: "source_id", type: "integer", required: false, desc: "The Toolkit's or Idea's id, when <code>source</code> is <code>toolkit</code> or <code>idea</code>" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The saved request: <code>id</code>, <code>expert_id</code>, <code>expert_name</code>, <code>organisation_id</code>, <code>service</code>, <code>service_name</code>, <code>message</code>, <code>timescale</code>, <code>budget</code>, <code>share_setup_summary</code>, <code>source</code>, <code>source_id</code>, <code>status</code> (<code>new</code> until the Expert updates it) and <code>created_at</code>" },
            { code: "404", cls: "response-4xx", desc: "Removed, Declined or not yet listed" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: the Expert is Paused, the service isn't one they offer, the organisation isn't yours, or it is the Expert's own organisation" }
          ], "Makerble emails the Expert, with you in copy and the Makerble team in blind copy, so the Expert can reply to you directly.")}
          ${endpointCard("GET", "/introductions", "List your organisation's introductions to Makerble Experts", true, [
            { name: "organisation_id", type: "integer", required: false, desc: "Only this organisation's requests" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Introductions per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only introductions updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Your organisations' requests, newest first, as My Introductions lists them, each with the same fields as <code>POST /experts/{id}/introductions</code> returns; <code>status</code> is set by the Expert" },
            { code: "404", cls: "response-4xx", desc: "<code>organisation_id</code> is not one of your organisations" }
          ], "Everyone in an organisation sees all of its requests, whoever made them.")}
          ${endpointCard("DELETE", "/introductions/{id}/setup_summary", "Stop sharing your setup summary with a Makerble Expert", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The introduction's id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The request, with <code>share_setup_summary: false</code>" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' requests" }
          ], "Stop Sharing Setup Summary on My Introductions. Anyone in the requesting organisation can do this.")}
        </div>
        <div class="section-desc">
          <p><strong>Your own listing.</strong> If your organisation is a Makerble Expert, these endpoints give you Organisation Settings &rsaquo; Makerble Expert: your listing's status and stats, the introductions you have received, how far your Ideas reached, and Pause new introductions. Only an Organisation Admin of an organisation that is Listed or Paused can use them.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/expert_listing", "Read your Makerble Expert listing", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>status</code> (<code>listed</code> or <code>paused</code>), <code>taking_introductions</code>, <code>certified_implementers</code> (<code>name</code>, <code>certified_until</code>) and <code>stats</code>: <code>profile_views</code> (organisations that looked at your profile in the last 30 days), <code>introductions</code> (since you were listed), <code>work_won</code> and <code>ideas_suggested</code> (times your Ideas were suggested on a contact profile)" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/expert_listing", "Pause or resume new introductions", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" },
            { name: "paused", in: "body", type: "boolean", required: true, desc: "<code>true</code> to pause new introductions (your profile stays visible), <code>false</code> to take them again" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The listing, with its new status" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" },
            { code: "422", cls: "response-4xx", desc: "<code>paused</code> is missing" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/expert_listing/introductions", "List the introductions you have received", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Introductions per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only introductions updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Newest first: the requesting organisation, <code>service</code>, <code>message</code>, <code>timescale</code>, <code>budget</code>, <code>came_from</code> (Explore Experts, Your profile, Toolkit page, Setup milestone, or the title of one of your Ideas), <code>setup_summary</code> (the requester's Toolkits and number of projects, or null when not shared) and <code>status</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/expert_listing/introductions/{id}", "Set an introduction's status", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The introduction's id" },
            { name: "status", in: "body", type: "string", required: true, desc: "<code>new</code>, <code>in_conversation</code>, <code>won</code> or <code>not_a_fit</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The introduction, with its new status" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" },
            { code: "422", cls: "response-4xx", desc: "Not one of the four statuses" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/expert_listing/ideas", "List your Ideas and how far they reached", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Ideas per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only Ideas updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Newest first: <code>title</code>, <code>suggested_on_contact_profiles</code>, <code>saved_by</code> (people who saved it to their Favourites) and <code>introductions</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/expert_listing/profile", "Read your editable Expert profile", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>headline</code>, <code>bio</code>, <code>services</code>, <code>service_descriptions</code>, <code>toolkit_ids</code>, <code>regions</code>, <code>works_remotely</code>, <code>website</code> and <code>typical_project_size</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/expert_listing/profile", "Edit your Expert profile", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Your organisation, whose Makerble Expert listing this is" },
            { name: "headline", in: "body", type: "string", required: false, desc: "Up to 120 characters" },
            { name: "bio", in: "body", type: "string", required: false, desc: "Up to 600 characters" },
            { name: "services", in: "body", type: "array", required: false, desc: "Service keys you offer; at least one" },
            { name: "service_descriptions", in: "body", type: "object", required: false, desc: "A short description (up to 140 characters) for each service you offer, keyed by service" },
            { name: "toolkit_ids", in: "body", type: "array", required: false, desc: "Listed Toolkits you implement" },
            { name: "regions", in: "body", type: "array", required: false, desc: "Regions you work in" },
            { name: "works_remotely", in: "body", type: "boolean", required: false, desc: "Whether you work remotely" },
            { name: "website", in: "body", type: "string", required: false, desc: "An http(s) address" },
            { name: "typical_project_size", in: "body", type: "string", required: false, desc: "Your typical project size" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The profile, as saved. Only the fields you send change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the organisation" },
            { code: "404", cls: "response-4xx", desc: "The organisation isn't listed as a Makerble Expert, or isn't Listed or Paused" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>: what to fix (for example, no services chosen or a headline that is too long); nothing is saved" }
          ])}
        </div>
      </section>

      <!-- Explore Metrics -->
      <section class="section" id="explore-metrics">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Explore Metrics</h2>
        <div class="section-desc">
          <p>Explore Metrics lists the published, approved metrics of the Makerble&reg; ImpactStore&trade; across the stages of change: progress trackers (<code>kind</code> <code>change</code>: Activities and Engagement), outcome indicators (<code>indicator</code>: Ability, Behaviour and Effect) and Financial Values (<code>financial_value</code>). The API gives the same search, filters, counts and sort as the Explore Metrics page. Every caller sees the same metrics; only <code>yours</code> depends on your organisations.</p>
          <p>Filters take option keys, as arrays (<code>stage[]=ability</code>) or comma-separated (<code>answer_format=scale,yes_no</code>). Options in one filter match any of them; different filters must all match.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/explore/metrics", "Explore Metrics", true, [
            { name: "query", type: "string", required: false, desc: "Words in the metric's name or description" },
            { name: "stage", type: "string", required: false, desc: "<code>activities</code>, <code>engagement</code>, <code>ability</code>, <code>behaviour</code>, <code>effect</code>, <code>financial_values</code>" },
            { name: "answer_format", type: "string", required: false, desc: "<code>count</code>, <code>scale</code>, <code>yes_no</code>, <code>value</code>" },
            { name: "audience", type: "string", required: false, desc: "<code>public_impact</code>, <code>personal</code>, <code>professional</code>" },
            { name: "shared_by", type: "string", required: false, desc: "<code>makerble</code>, <code>others</code>" },
            { name: "chip", type: "string", required: false, desc: "A Popular chip: <code>Wellbeing</code>, <code>Employment</code>, <code>Housing</code>, <code>Attendance</code>, <code>SDGs</code>" },
            { name: "sort", type: "string", required: false, desc: "<code>added</code> (on the most organisations' projects first, default), <code>new</code> or <code>az</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Metrics per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only metrics updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Metrics with <code>kind</code>, <code>id</code>, <code>name</code>, <code>stage</code>, <code>whats_inside</code> (e.g. 5-level scale), <code>shared_by</code>, <code>libraries_count</code> and <code>yours</code>, plus <code>facets</code>" }
          ])}
          ${endpointCard("GET", "/explore/metrics/{kind}/{id}", "Preview an Explore Metric", true, [
            { name: "kind", in: "path", type: "string", required: true, desc: "<code>change</code>, <code>indicator</code> or <code>financial_value</code>" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The metric's id from Explore Metrics" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The metric's fields as above plus <code>description</code>, <code>details</code> (its key facts by label) and the <code>choices</code> of a scale or yes-or-no indicator" },
            { code: "404", cls: "response-4xx", desc: "Not published and approved" }
          ], "To use a tracker or indicator, add it to a project in Makerble with Add to a project on Explore Metrics.")}
        </div>
      </section>

      <!-- Financial Values -->
      <section class="section" id="financial-values">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Financial Values</h2>
        <div class="section-desc">
          <p>A Financial Value is a published money value per person for an outcome, e.g. "Moving into work: £1,234 a year" from HACT, in the currency of its country. A project puts Financial Values against its Metrics (Changes and Indicators) on its Financial Value calculator (project &rsaquo; More Options &rsaquo; Financial Values). The project's financial value is each Metric's result times the amounts of its Financial Values, as on its Financial Calculator tile, added up separately for each currency.</p>
          <p>You can use your own Financial Values, your organisations', those shared with you and those shared with everyone. One shared with <code>only_project_colleagues</code> can only be used in the projects in its <code>project_ids</code>.</p>
          <p>A <strong>localised</strong> Financial Value depends on where the work happens or the industry, like the TOM System's local employment (the region's median wage) and local spend Measures. Its <code>formula</code> names factors from <code>GET /factor_options</code>, and each project values it with its own Region and Industry, or else its organisation's. Where neither is set, its national amount applies.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Search <code>GET /financial_values</code> before creating one. Then put it against a project's Metric with <code>POST /projects/{project_id}/financial_values</code>, which also turns on the project's Financial Calculator.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/financial_values", "Search the Financial Values you may use", true, [
            { name: "search", type: "string", required: false, desc: "Part of the name or code, case-insensitive" },
            { name: "category_id", type: "integer", required: false, desc: "Only this Methodology (Financial Value Category)" },
            { name: "source_id", type: "integer", required: false, desc: "Only those from this Source" },
            { name: "country_id", type: "integer", required: false, desc: "Only those for this country" },
            { name: "verified", type: "boolean", required: false, desc: "true for only those Makerble has checked, false for only unchecked ones" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Financial Values, by name: <code>id</code>, <code>name</code>, <code>code</code>, <code>amount</code>, <code>currency</code>, <code>year</code>, <code>country</code>, <code>category</code>, <code>sources</code>, <code>publisher</code>, <code>short_description</code>, <code>calculation_description</code>, <code>verified</code>, <code>owner_type</code> (Organisation or User), <code>owner_id</code>, <code>privacy</code>, <code>project_ids</code>, and for a localised one its <code>formula</code>, <code>localised</code> and <code>national_amount</code>" },
            { code: "422", cls: "response-4xx", desc: "per_page over 200" }
          ])}
          ${endpointCard("GET", "/financial_values/{id}", "Get a Financial Value", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Financial Value ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Financial Value" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you may use" }
          ])}
          ${endpointCard("POST", "/financial_values", "Create a Financial Value", true, [], [
            { code: "201", cls: "response-2xx", desc: "The new Financial Value" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin of <code>organisation_id</code>" },
            { code: "422", cls: "response-4xx", desc: "Something was wrong, e.g. a country that doesn't exist; <code>existing_id</code> when its owner already has a Financial Value with this name" }
          ], "Body: <code>name</code>, <code>amount</code> (per person, no currency symbol), <code>year</code>, <code>country</code> (a name; sets the currency) and <code>privacy</code> (Project colleagues only, Organisation colleagues only, Network &amp; organisation colleagues only or Everyone) are required. Optional: <code>organisation_id</code> (leave out to make it your own), <code>project_ids</code> (for Project colleagues only), <code>code</code>, <code>category</code> and <code>sources</code> (names), <code>publisher</code>, <code>short_description</code>, <code>calculation_description</code>, and <code>formula</code> to make it localised (then <code>amount</code> is the national amount).")}
          ${endpointCard("GET", "/factor_options", "List the Regions and Industries", true, [
            { name: "dimension", type: "string", required: false, desc: "Only <code>region</code> or only <code>industry</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated options in table order: <code>id</code>, <code>name</code>, <code>dimension</code>, <code>dimension_name</code>, <code>edition</code>, <code>year</code>, <code>position</code>, <code>factors</code> (<code>key</code>, <code>name</code>, <code>value</code>) and <code>updated_at</code>" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "per_page over 200" }
          ], "The Regions and Industries an Organisation or Project can choose for localised Financial Values, from the tables Makerble publishes (e.g. the TOM System 2024 Location and Industry sheets). A formula names a factor as <code>dimension.key</code>, e.g. <code>region.median_wage</code>.")}
          ${endpointCard("GET", "/projects/{project_id}/financial_values", "List a project's Financial Values and their total", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>project_id</code>, <code>financial_calculator_enabled</code>, <code>totals</code> (one per currency) and a page of attachments: <code>id</code>, <code>metric_type</code>, <code>metric_id</code>, <code>metric_name</code>, <code>color</code>, <code>financial_value</code>, <code>quantity</code> (the Metric's result) and <code>sub_total</code>" },
            { code: "403", cls: "response-4xx", desc: "You aren't a Project Manager or Organisation Admin of the project" },
            { code: "404", cls: "response-4xx", desc: "A project outside your organisations" }
          ])}
          ${endpointCard("POST", "/projects/{project_id}/financial_values", "Put a Financial Value against a project's Metric", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The attachment" },
            { code: "403", cls: "response-4xx", desc: "You aren't a Project Manager or Organisation Admin of the project" },
            { code: "404", cls: "response-4xx", desc: "A project outside your organisations" },
            { code: "422", cls: "response-4xx", desc: "Not one of the project's Metrics, a Financial Value you may not use or one shared with other projects only, or a bad colour" }
          ], "Body: <code>metric_type</code> (Change or Indicator), <code>metric_id</code>, <code>financial_value_id</code> and optional <code>color</code> (hex). Turns on the project's Financial Calculator if it is off. Attaching one that is already there only changes its colour.")}
          ${endpointCard("DELETE", "/projects/{project_id}/financial_values/{id}", "Take a Financial Value off a project's Metric", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The attachment id, from the list" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed" },
            { code: "403", cls: "response-4xx", desc: "You aren't a Project Manager or Organisation Admin of the project" },
            { code: "404", cls: "response-4xx", desc: "Not one of this project's attachments" }
          ])}
        </div>
      </section>

      <!-- Framework Sets -->
      <section class="section" id="framework-sets">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Framework Sets</h2>
        <div class="section-desc">
          <p>A Framework Set groups Impact Frameworks (<code>template</code> in the API) into one thing an organisation reports its contribution towards. For example, the 17 SDG Impact Frameworks form the set "UN Sustainable Development Goals"; others are TOMs, a funder's outcomes framework or an organisation's own strategy. Each set names its two levels, e.g. Goal &rsaquo; Target: level 1 is an Impact Framework and level 2 an Outcome inside it.</p>
          <p><code>availability</code> decides who can use a set: <code>platform</code> (every organisation; created by System Access users), <code>network</code> (every organisation in a Network; created by that Network's admins) or <code>charity</code> (one organisation; created by its organisation admins).</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> List the sets an organisation can already use before creating one. To make an organisation's own Indicators count towards a set, link them to its Outcomes with <code>POST /framework_links</code>. A set whose <code>value_source</code> is <code>set_values</code> uses the Financial Value it defines for each Outcome (<code>financial_values</code>) instead of the organisation's own.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/framework_sets", "List the Framework Sets an organisation can use", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID; the user must belong to it" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated live sets available to the organisation, plus drafts the user can edit" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't belong to the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Unknown Organisation" }
          ])}
          ${endpointCard("GET", "/framework_sets/{id}", "Get a Framework Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Framework Set ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The set, with <code>frameworks</code> in order and <code>financial_values</code>. Each financial value gives its <code>financial_value_name</code>, <code>amount</code> and <code>currency</code> as well as its ids" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not available to the user" }
          ])}
          ${endpointCard("POST", "/framework_sets", "Create a Framework Set", true, [], [
            { code: "201", cls: "response-2xx", desc: "Framework Set created" },
            { code: "403", cls: "response-4xx", desc: "The user may not create a set with this <code>availability</code>" },
            { code: "404", cls: "response-4xx", desc: "Unknown Organisation" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. no name or no Impact Frameworks" }
          ], "Body: <code>charity_id</code>, <code>name</code>, <code>availability</code>, <code>network_id</code>, <code>level1_singular</code>, <code>level1_plural</code>, <code>level2_singular</code>, <code>level2_plural</code>, <code>level3_singular</code>, <code>level3_plural</code> (the name of each Outcome's own Indicators, e.g. Measure), <code>value_source</code>, <code>version_label</code>, <code>supersedes_id</code>, <code>status</code>, <code>frameworks: [{template_id, short_code, colour, text_colour}]</code> in order, and <code>new_frameworks: [name]</code> to create new Impact Frameworks.")}
          ${endpointCard("PATCH", "/framework_sets/{id}", "Update a Framework Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Framework Set ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Framework Set updated" },
            { code: "403", cls: "response-4xx", desc: "The user can't edit this set" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not available to the user" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Same body as create; only the fields sent change. <code>frameworks</code> (when sent) replaces the ordered list; <code>financial_values: [{outcome_id, indicator_id, financial_value_id}]</code> replaces the Financial Values chosen for the set: leave out <code>indicator_id</code> for an Outcome's own value, or give one of the Outcome's own Indicators (e.g. a TOMs Measure) to value it separately. An Indicator's value is used instead of its Outcome's.")}
          ${endpointCard("GET", "/framework_sets/{id}/contribution", "Get an organisation's contribution to a Framework Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Framework Set ID" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID; the user must belong to it" },
            { name: "project_id", type: "integer", required: false, desc: "Only count Stories in this project" },
            { name: "bundle_id", type: "integer", required: false, desc: "Only count Stories in the projects of this Album" },
            { name: "period", type: "string", required: false, desc: "<code>all_time</code> (default), <code>last_12_months</code>, <code>financial_year</code> (from 5 April) or <code>custom</code>" },
            { name: "from", type: "string", required: false, desc: "First day of a custom period (YYYY-MM-DD)" },
            { name: "to", type: "string", required: false, desc: "Last day of a custom period (YYYY-MM-DD)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>summary</code> (frameworks contributed to, Stories, Contacts reached, entries, financial value, each counted once for the whole set) and <code>frameworks</code>, each with the Outcomes it has a contribution to and their Core and Linked indicators" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't belong to the Organisation" },
            { code: "404", cls: "response-4xx", desc: "The set isn't available to the Organisation, or the project or Album isn't the Organisation's" }
          ], "The figures on the Contribution page. A Story counts towards an Outcome when it records a value against a Core indicator inside it, or against one of the Organisation's Linked indicators in a project the link covers. Framework and Outcome figures overlap, so never add them up into a total; use <code>summary</code>.")}
          ${endpointCard("POST", "/framework_sets/{id}/migrate_links", "Copy Linked indicators onto a new version of a Framework Set", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The new version's Framework Set ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>carried</code> and <code>not_carried</code> links" },
            { code: "403", cls: "response-4xx", desc: "Not an organisation admin, or the set replaces no older version" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not available to the Organisation" }
          ], "Body: <code>charity_id</code>. Copies the Organisation's links from the version this set replaces (<code>supersedes_id</code>) wherever the same Outcome, or one with the same title, is in this version. The old links stay, so past reports don't change.")}
          ${endpointCard("GET", "/framework_links", "List an organisation's Linked indicators", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID; the user must belong to it" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated links with <code>indicator_name</code>, <code>outcome_title</code>, <code>framework_indicator_id</code> and <code>framework_indicator_name</code> (which of the Outcome's own Indicators it counts as, if any), <code>project_ids</code> and <code>all_projects</code>" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't belong to the Organisation" }
          ])}
          ${endpointCard("POST", "/framework_links", "Link an Indicator to an Outcome in a Framework Set", true, [], [
            { code: "201", cls: "response-2xx", desc: "The Linked indicator" },
            { code: "403", cls: "response-4xx", desc: "Not an organisation admin" },
            { code: "422", cls: "response-4xx", desc: "Not one of the organisation's Indicators or projects, an Outcome outside the sets it can use, or already linked" }
          ], "Body: <code>charity_id</code>, <code>indicator_id</code>, <code>outcome_id</code>, <code>framework_indicator_id</code> (optional: which of the Outcome's own Indicators it counts as, e.g. a TOMs Measure; can't be changed on an existing link), <code>project_ids</code> (empty: every project). Linking again with more projects adds them to the existing link.")}
          ${endpointCard("DELETE", "/framework_links/{id}", "Remove a Linked indicator", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Linked indicator ID" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed" },
            { code: "403", cls: "response-4xx", desc: "Not an organisation admin" },
            { code: "404", cls: "response-4xx", desc: "Not one of the organisation's links" }
          ])}
        </div>
      </section>

      <!-- Suggested Merges and Merge Rules -->
      <section class="section" id="suggested-merges">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Suggested Merges and Merge Rules</h2>
        <div class="section-desc">
          <p>A Suggested Merge is a set of two or more Contacts that Makerble thinks are the same person, waiting for someone to merge them or mark them as Not duplicates. Suggestions come from Merge Rules set to Suggest mode (<code>source: merge_rule</code>) and from contacts with similar names (<code>source: name_scan</code>). Merge Rules say which Contact fields must be identical and whether matches are merged automatically or suggested for review.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> List the suggestions for a Contact with <code>GET /suggested_merges?beneficiary_id=</code>, show them to the person, and merge or reject only after they confirm. Set a Merge Rule to <code>merge_mode: suggest</code> to review its matches before anything is merged.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/suggested_merges", "List Suggested Merges", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "status", type: "string", required: false, desc: "<code>pending</code> (default), <code>merged</code>, <code>rejected</code> (Not duplicates) or <code>stale</code>" },
            { name: "source", type: "string", required: false, desc: "<code>merge_rule</code> or <code>name_scan</code>" },
            { name: "beneficiary_id", type: "integer", required: false, desc: "Only suggestions that include this Contact" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (at most 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list: <code>id, status, source, merge_rule {id, name}, match_strength, matched_fields, contacts [{id, name, created_at, created_by}], reviewed_by, reviewed_at</code>. Only suggestions where you can see every Contact; High first, then newest" },
            { code: "403", cls: "response-4xx", desc: "You can't merge Contacts in the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>status</code> or <code>source</code>" }
          ])}
          ${endpointCard("POST", "/suggested_merges/{id}/merge", "Merge a Suggested Merge", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "The Suggested Merge ID" },
            { name: "winner_id", type: "integer", required: false, in: "body", desc: "The Contact to keep. Default: the one created first" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Merging has begun: <code>suggested_merge</code> (now <code>merged</code>) and <code>merge_request_ids</code>. Undo with Unmerge on the Merge Contacts page" },
            { code: "404", cls: "response-4xx", desc: "Not a suggestion you can see" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: the Contact to keep isn't one of its Contacts, or it has already been reviewed" }
          ])}
          ${endpointCard("POST", "/suggested_merges/{id}/reject", "Mark a Suggested Merge as Not duplicates", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "The Suggested Merge ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>suggested_merge</code>, now <code>rejected</code>. The pair won't be suggested again" },
            { code: "404", cls: "response-4xx", desc: "Not a suggestion you can see" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: it has already been reviewed" }
          ])}
          ${endpointCard("GET", "/merge_rules", "List an Organisation's Merge Rules", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (at most 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list: <code>id, name, conditions [{id, field_name}], match_type, merge_mode, status, created_by, last_edited_by, last_edited_at</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Admin or Creator of the Organisation" }
          ])}
          ${endpointCard("GET", "/merge_rules/{id}", "Get a Merge Rule", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "The Merge Rule ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Merge Rule" },
            { code: "404", cls: "response-4xx", desc: "Not a rule of an Organisation you manage" }
          ])}
          ${endpointCard("POST", "/merge_rules", "Create a Merge Rule", true, [], [
            { code: "201", cls: "response-2xx", desc: "The new, Active Merge Rule" },
            { code: "403", cls: "response-4xx", desc: "Not an Admin or Creator of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors}</code>: no mode chosen, conditions not from this Organisation, or an invalid choice" }
          ], "Body: <code>charity_id</code>, <code>name</code>, <code>conditions</code> (Contact field ids that must be identical), <code>match_type</code> (<code>and</code>: every condition; <code>or</code>: any one; default <code>and</code>), <code>merge_mode</code> (required: <code>automatic</code> merges matching Contacts within 2 hours, keeping the one created first; <code>suggest</code> puts matches in Suggested Merges).")}
          ${endpointCard("PATCH", "/merge_rules/{id}", "Update a Merge Rule", true, [
            { name: "id", type: "integer", required: true, in: "path", desc: "The Merge Rule ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated Merge Rule" },
            { code: "404", cls: "response-4xx", desc: "Not a rule of an Organisation you manage" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors}</code>" }
          ], "Body: any of <code>name</code>, <code>conditions</code>, <code>match_type</code>, <code>merge_mode</code>, <code>status</code> (<code>Active</code> or <code>Inactive</code>). Anything not sent is kept.")}
        </div>
      </section>

      <!-- Field Visibility -->
      <section class="section" id="field-visibility">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Field Visibility</h2>
        <div class="section-desc">
          <p>Who can see each Contact field, as the Field Visibility settings page shows it. A field is <code>default</code> (everyone who can view the Contact) or <code>restricted</code>: only users in one of its Teams, or colleagues in any role on one of its Projects, see the value. Organisation Admins get no exception, and a restriction never gives anyone access to a Contact they can't already view. <code>visible_to_guests</code> says whether external guest users added through a Contact's Override see the field. Only Organisation Admins can read or change these settings.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/field_visibility_rules", "List who can see each Contact field", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "search", type: "string", required: false, desc: "Part of the field name" },
            { name: "form", type: "string", required: false, desc: "Only fields on this Contact form (its name)" },
            { name: "visibility", type: "string", required: false, desc: "<code>default</code> or <code>restricted</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (at most 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list: <code>field_class_name, field_key, name, forms, visibility, teams [{id, name}], projects [{id, name}], visible_to_guests</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" }
          ])}
          ${endpointCard("PATCH", "/field_visibility_rules", "Change who can see Contact fields", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: the changed fields" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors}</code>: a Restricted field with no Team or Project, a Team or Project from another Organisation, or an unknown field. Nothing is saved" }
          ], "Body: <code>charity_id</code> and <code>rules</code>, a list of fields, each with <code>field_class_name</code> and <code>field_key</code> (from the list) and any of <code>visibility</code>, <code>team_ids</code>, <code>project_ids</code>, <code>visible_to_guests</code>. A Restricted field needs at least one Team or Project. Anything not sent is kept. PUT does the same.")}
        </div>
      </section>

      <!-- Duplicate Contacts -->
      <section class="section" id="duplicate-contacts">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Duplicate Contacts</h2>
        <div class="section-desc">
          <p>Scan for duplicate contacts finds sets of Contacts that look like the same person, as the Duplicate Contacts page does. <code>match=similar</code> (the default) ignores titles (Mr, Mrs, Dr), capital letters, punctuation, word order and small spelling differences; <code>match=exact</code> finds only names spelt exactly the same. Each set has a <code>match_strength</code>: <code>high</code> when the names are the same once normalised or the Contacts share a date of birth, email or mobile, otherwise <code>medium</code>. Only Contacts you could merge are scanned, and sets marked as Not duplicates are left out.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> A similar-name scan of a large Organisation runs in the background: while <code>GET /duplicate_contacts</code> answers <code>202</code> with <code>status: running</code>, wait <code>retry_after</code> seconds and call again. Show the sets to the person, and merge or mark Not duplicates only after they confirm.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/duplicate_contacts", "Scan for duplicate Contacts", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "match", type: "string", required: false, desc: "<code>similar</code> (default) or <code>exact</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (at most 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list with <code>match, status: completed, scanned_at</code>: each set has <code>contacts [{id, name, created_at, created_by}], match_strength, reasons</code>. High first" },
            { code: "202", cls: "response-2xx", desc: "A similar-name scan is running: <code>{match, status: running, retry_after}</code>. Call again after <code>retry_after</code> seconds" },
            { code: "403", cls: "response-4xx", desc: "You can't merge Contacts in the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Unknown <code>match</code>" }
          ])}
          ${endpointCard("POST", "/duplicate_contacts/not_duplicates", "Mark Contacts as Not duplicates", true, [
            { name: "contact_ids", type: "array", required: true, in: "body", desc: "At least two Contacts" },
            { name: "match_strength", type: "string", required: false, in: "body", desc: "<code>high</code> or <code>medium</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{contact_ids, message}</code>. They won't be suggested together again, from any source" },
            { code: "403", cls: "response-4xx", desc: "You can't merge Contacts in the Organisation" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: fewer than two Contacts, or one you can't merge" }
          ])}
          ${endpointCard("POST", "/duplicate_contacts/merge", "Merge a set of duplicate Contacts", true, [
            { name: "contact_ids", type: "array", required: true, in: "body", desc: "At least two Contacts" },
            { name: "winner_id", type: "integer", required: false, in: "body", desc: "The Contact to keep. Default: the one created first" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Merging has begun: <code>{winner_id, merge_request_ids, message}</code>. Undo with Unmerge on the Merge Contacts page" },
            { code: "403", cls: "response-4xx", desc: "You can't merge Contacts in the Organisation" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: fewer than two Contacts, one you can't merge, or a Contact to keep that isn't one of them" }
          ])}
          ${endpointCard("GET", "/duplicate_contacts/settings", "Read \"Suggest possible duplicates when contacts are created\"", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{charity_id, suggest_on_create}</code>. When on (the default), new Contacts with similar names appear in Suggested Merges each hour" },
            { code: "403", cls: "response-4xx", desc: "You can't merge Contacts in the Organisation" }
          ])}
          ${endpointCard("PATCH", "/duplicate_contacts/settings", "Change \"Suggest possible duplicates when contacts are created\"", true, [
            { name: "charity_id", type: "integer", required: true, in: "body", desc: "The Organisation ID" },
            { name: "suggest_on_create", type: "boolean", required: true, in: "body", desc: "<code>true</code> or <code>false</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{charity_id, suggest_on_create}</code>" },
            { code: "403", cls: "response-4xx", desc: "You aren't an Organisation Admin" },
            { code: "422", cls: "response-4xx", desc: "<code>suggest_on_create</code> isn't true or false" }
          ])}
        </div>
      </section>

      <!-- Checklists -->
      <section class="section" id="checklists">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Checklists</h2>
        <div class="section-desc">
          <p>A Checklist is an ordered list of actions an Organisation expects to be done for each Contact, e.g. give them a Role, complete the Alpha Contact Form, invite them to an induction event. Each action's <code>criteria</code> say what counts as done. Projects offer a Checklist to their Contacts by hand (<code>manual</code>) or add it to every Contact automatically (<code>automatic</code>), and each Contact's profile shows which actions are done.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Get the action types and their criteria keys with <code>GET /checklists/action_types</code>, create the Checklist, then offer it in a Project with <code>PATCH /checklists/{id}/projects/{project_id}</code>. Check a Contact's progress, and who is responsible for each action, with <code>GET /beneficiaries/{beneficiary_id}/checklists</code>.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/checklists", "List an Organisation's Checklists", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "project_id", type: "integer", required: false, desc: "Only the Checklists added to this Project of the Organisation" },
            { name: "album_id", type: "integer", required: false, desc: "Only the Checklists added to this Album's Projects" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of the Checklists you can see, with <code>actions_count</code>: all of them for the Organisation's editors and reporters and its Project managers, and only those added to your Projects for a Project reporter or observer (the same ones as the Checklist tabs on Today › Focus)" },
            { code: "403", cls: "response-4xx", desc: "You can see none of the Organisation's Checklists" },
            { code: "404", cls: "response-4xx", desc: "Unknown Organisation, or a <code>project_id</code> that isn't the Organisation's" }
          ])}
          ${endpointCard("GET", "/checklists/action_types", "List the actions a Checklist can contain", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>{data: [{action_type, name, criteria_keys, any_name, project_scopable}]}</code>; <code>any_name</code> names the \"Any\" choice, e.g. \"Any relationship\" (<code>criteria: {any: true}</code>); <code>project_scopable</code> types can take <code>only_this_project</code>" }
          ], "Criteria values are strings: IDs, or pairs such as <code>project_states</code> \"&lt;project_id&gt;:&lt;state_id&gt;\", <code>project_event_categories</code> \"&lt;project_id&gt;:&lt;event_category_id&gt;\", <code>relationship_sides</code> \"&lt;category_id&gt;:parent|child\" and <code>survey_waves</code>: \"&lt;Survey Campaign id&gt;:&lt;Wave id, or 0&gt;\" for that Survey Campaign, \"survey:&lt;Survey id&gt;\" for that Survey in any Project, or \"shared:&lt;Survey id&gt;:&lt;Shared Wave id&gt;\" for that Shared Interval of the Survey in any Project. <code>action_type</code> values never change, so match on them; <code>name</code>, <code>any_name</code> and <code>action_name</code> are on-screen wording and can change. Since CP-9308, <code>add_role</code> is \"Add to an audience\" (was \"Add a role\", with <code>any_name</code> \"Any audience\"), <code>send_email</code> is \"Send an email to a contact\" (was \"Send an Email\") and <code>receive_email</code> is \"Receive an email\".")}
          ${endpointCard("GET", "/checklists/owner_options", "List the choices for who is responsible for an action", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{kinds: [{owner_kind, name}], teams: [{id, name}], relationship_sides: [{owner_relationship_side, name}]}</code>" },
            { code: "403", cls: "response-4xx", desc: "No role in the Organisation that can see Checklists" }
          ], "<code>owner_kind</code>: <code>none</code> (nobody in particular), <code>adder</code> (the colleague who added the Checklist, or the Project's Project Managers when a Project added it), <code>user</code> (<code>owner_user_id</code>, from <code>GET /users</code>), <code>team</code> (<code>owner_team_id</code>: anyone in the Team who can see the Contact) or <code>relationship</code> (<code>owner_relationship_side</code> \"&lt;category_id&gt;:parent|child\").")}
          ${endpointCard("GET", "/checklists/{id}/skips", "List a Checklist's skipped steps", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only skips saved after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated, newest first: <code>{id, beneficiary_id, checklist_action_id, action_title, skipped_actions, reason, user_id, user_name, story_id, created_at}</code>" }
          ], "When colleagues did an action before the earlier steps were done: the exceptions on the Checklist's Board. Only Contacts the user can see.")}
          ${endpointCard("GET", "/checklists/{id}", "Get a Checklist", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Checklist with <code>stages</code> (<code>id, name, icon, position, colour</code>), <code>actions</code> (each with <code>stage_id</code>, <code>due_within_days</code>, <code>video_url</code>, its owner fields and <code>owner_description</code>; <code>action_name</code> is \"Not set yet\" while no type is chosen), <code>projects</code> and <code>contacts_count</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's" }
          ])}
          ${endpointCard("GET", "/checklists/{id}/summary", "Get a Checklist Summary across the projects you oversee", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "album_id", type: "integer", required: false, desc: "Summarise this Album's Projects instead, for anyone who can see the Album" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Projects per page (default 10, max 200)" },
            { name: "sort", type: "string", required: false, desc: "<code>project</code> (default), <code>managed_by</code>, <code>colleagues</code> or <code>step_&lt;number&gt;</code>" },
            { name: "direction", type: "string", required: false, desc: "<code>asc</code> (default) or <code>desc</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{checklist_id, checklist_name, sort, direction, steps: [{id, number, action_type, title}], page, page_size, page_count, total_count, data: [{project_id, project_name, managed_by, workspace_colleagues, contacts_count, steps: [{action_id, number, done_count, percent}]}]}</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, Team Leader or Album Editor" },
            { code: "404", cls: "response-4xx", desc: "None of your projects uses this Checklist" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>sort</code> or <code>direction</code>" }
          ], "The Summary tab of the Focus page: a row per project (Workspace) you oversee that uses the Checklist, with its Project Managers (\"Managed by\"), its reporters and observers (\"Workspace colleagues\"), and for each step how many of the project's contacts with the Checklist have done it. Only contacts you may see, not deleted and still active in the project, are counted.")}
          ${endpointCard("POST", "/checklists", "Create a Checklist", true, [], [
            { code: "201", cls: "response-2xx", desc: "The new Checklist" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "e.g. an action with every option unticked" }
          ], "Body: <code>charity_id</code>, <code>checklist: {name, description, stages: [{key, name, icon}], actions: [{action_type, title, description, video_url, stage_key, criteria, only_this_project, due_within_days, allow_manual_completion, if_earlier_steps_not_done, owner_kind, owner_user_id, owner_team_id, owner_relationship_side}]}</code>. <code>stages</code> are the optional Participant Journey stages, in order: each action joins one by naming its <code>key</code> in <code>stage_key</code>, and each stage's actions are kept together. <code>icon</code> is one of <code>GET /checklists/stage_icons</code> (<code>clipboard</code> by default). An action without an <code>action_type</code> is saved as \"Not set yet\" and can't be done until a type is chosen. <code>criteria</code> holds specific values under the type's <code>criteria_keys</code>, or <code>{any: true}</code> for any record of the kind; an action with neither is saved as \"Not set yet\" and can't be done until it is set. The owner fields are optional. <code>allow_manual_completion: true</code> (\"Allow colleagues to tick this off by hand with a note\") lets colleagues mark the action done by hand. <code>if_earlier_steps_not_done</code> (\"If earlier steps aren't done\") is <code>remind</code> (the default: a reminder colleagues can dismiss) or <code>ask_reason</code> (they must give a reason to skip the earlier steps). <code>only_this_project: true</code> (\"Only count records in this project\") counts only records made in the Project the Checklist was added to the Contact through. <code>due_within_days</code> (\"Due within N days of the checklist being added\", 0 to 3650) gives the action a deadline; leave it out for none. <code>video_url</code> (\"Video (optional)\") is a web link to a video about the step, shown in Watch the journey on the Checklist's page: YouTube, Vimeo, Loom and Google Drive videos play in place, other links open in a new tab.")}
          ${endpointCard("PATCH", "/checklists/{id}", "Update a Checklist", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated Checklist" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" }
          ], "Actions with an <code>id</code> change; <code>{id, _destroy: true}</code> removes one; actions without an <code>id</code> are added. <code>due_within_days: null</code> removes an action's deadline. An empty <code>video_url</code> removes an action's video. <code>stages</code> work the same way (<code>{id, name, icon, position}</code>, <code>{id, _destroy: true}</code>, or a new one with a <code>key</code>); an action's <code>stage_key</code> is a new stage's key or an existing stage's id, empty for no stage. A stage left without actions is removed.")}
          ${endpointCard("GET", "/checklists/stage_icons", "List the icons a Checklist stage can have", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>{data: [{icon, name}]}</code>: clipboard, calendar, people, chart, flag, message, home, heart, school, book" }
          ])}
          ${endpointCard("GET", "/checklists/sketch", "Draft a Checklist from a Project's setup", true, [
            { name: "charity_id", in: "query", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "project_id", in: "query", type: "integer", required: false, desc: "Draft from this Project instead of the one Makerble would choose" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{project_id, project_name, name, summary, checklist: {name, stages: [{key, name, icon, position}], actions: [{title, action_type, criteria, stage_key, position}]}}</code>, all null when no Project has enough to draft from" },
            { code: "403", cls: "response-4xx", desc: "Can't create Checklists for the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's Project" }
          ], "\"Sketched from your setup\" on the Checklists page. Nothing is saved. Without <code>project_id</code>, drafts from the running Project with the most Contacts that has at least two of: an active Signup Page, a Contact Form (other than the default), a Waiting List or Alumni status, and a Survey. The draft uses the five Participant Journey stages, leaving out any with nothing found: Sign up (one \"Complete a form\" step per Signup Page), Arrange support (the Contact Forms, then Waiting List → Enrolled), Provide support (each Survey's first Wave, and \"Invite to an event\" for the Project's Event Formats), Monitor progress (later Waves) and Achieve the goal (Move to Alumni). Every step already says what counts as done, and <code>checklist</code> can be sent to <code>POST /checklists</code> as it is.")}
          ${endpointCard("GET", "/checklists/{id}/journey", "Get a Checklist's Participant Journey", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "project_id", type: "integer", required: false, desc: "Count only the Contacts in this Project, one the Checklist is added to" },
            { name: "album_id", type: "integer", required: false, desc: "Count only the Contacts in this Album's Projects" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>contacts_count</code> and <code>columns</code> in order, each <code>{stage_id, name, icon, colour, steps: [{action_id, number, title, action_type, action_name, done_count, waiting_count}]}</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, another Organisation's, or a <code>project_id</code> the Checklist isn't added to" }
          ], "The Journey view on the Checklist's profile page: its stages left to right, each with its steps. Without stages, each step is its own column, \"Step 1\", \"Step 2\" and so on. <code>done_count</code>: Contacts who have done the step. <code>waiting_count</code>: Contacts for whom it is the first step not done. Only Contacts the user can see are counted. With <code>project_id</code>, only that Project's Contacts, as the Checklist panel on its profile page counts them.")}
          ${endpointCard("PATCH", "/checklists/{id}/projects/{project_id}", "Set how a Project offers a Checklist", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "mode", type: "string", required: false, desc: "<code>none</code>, <code>manual</code> or <code>automatic</code>; required unless only <code>on_leave</code> is sent" },
            { name: "on_leave", type: "string", required: false, desc: "For an <code>automatic</code> Checklist, what happens when a Contact leaves the Project, moves to a closed status in it (Alumni or Declined) or is archived: <code>keep</code> (default) or <code>remove_if_incomplete</code>. A removed Checklist keeps the Contact's progress and comes back when they rejoin" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{project_id, assignment_mode, on_leave}</code>" },
            { code: "404", cls: "response-4xx", desc: "A Project the user can't edit" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>mode</code>, or <code>on_leave</code> for a Checklist that isn't <code>automatic</code> in the Project" }
          ])}
          ${endpointCard("GET", "/checklists/{id}/progress", "Get a Checklist's progress", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "project_id", type: "integer", required: false, desc: "Only Contacts in this Project, one the Checklist is added to" },
            { name: "album_id", type: "integer", required: false, desc: "Only Contacts in this Album's Projects; <code>project_id</code> must then be one of them" },
            { name: "responsible", type: "string", required: false, desc: "Only Contacts whose waiting action this person or Team is responsible for: <code>me</code>, <code>user:&lt;id&gt;</code> or <code>team:&lt;id&gt;</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>contacts_count</code>, <code>complete_count</code>, <code>overdue_count</code>, <code>list_limit</code>, <code>complete</code> and, for each action in order, <code>completed_count</code>, <code>furthest_count</code> and <code>waiting_count</code>, each with the first <code>list_limit</code> Contacts as <code>{beneficiary_id, name, actions_done}</code> (<code>actions_done</code>: how many of the Checklist's actions they have done); waiting Contacts also have <code>days_waiting</code>, <code>overdue</code>, <code>skipped_a_step</code> and <code>responsible</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, another Organisation's, or a Project the Checklist isn't added to" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>responsible</code> value" }
          ], "The Progress section of the Checklist's profile page, Table and Board. <code>completed</code>: Contacts who have done the action. <code>furthest</code>: Contacts for whom it is the furthest action done. <code>waiting</code>: Contacts for whom it is the first action not done, so someone who did steps 1 and 3 is waiting on step 2. Only Contacts the user can see are counted.")}
          ${endpointCard("GET", "/checklists/{id}/progress/contacts", "List every Contact behind a progress count", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "list", type: "string", required: true, desc: "<code>completed</code>, <code>furthest</code> or <code>waiting</code> (the Table's lists for <code>action_id</code>), <code>board</code> (the Board column for <code>action_id</code>) or <code>complete</code> (Fully complete)" },
            { name: "action_id", type: "integer", required: false, desc: "The action whose list it is; required for every list but <code>complete</code>" },
            { name: "project_id", type: "integer", required: false, desc: "Only Contacts in this Project, one the Checklist is added to" },
            { name: "album_id", type: "integer", required: false, desc: "Only Contacts in this Album's Projects; <code>project_id</code> must then be one of them" },
            { name: "responsible", type: "string", required: false, desc: "Only Contacts whose waiting action this person or Team is responsible for: <code>me</code>, <code>user:&lt;id&gt;</code> or <code>team:&lt;id&gt;</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Contacts per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated <code>{page, page_size, page_count, total_count, data}</code>: each Contact as <code>{beneficiary_id, name, actions_done}</code>, plus <code>days_waiting</code>, <code>overdue</code>, <code>skipped_a_step</code> and <code>responsible</code> in the <code>waiting</code> and <code>board</code> lists" },
            { code: "404", cls: "response-4xx", desc: "Not found, another Organisation's, or a Project the Checklist isn't added to" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>list</code>, a missing or unknown <code>action_id</code>, or an unknown <code>responsible</code> value" }
          ], "The rest of each list after the first 30 that <code>GET /checklists/{id}/progress</code> gives, as the Show N more buttons on the Checklist's page do. Only Contacts the user can see are counted.")}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/checklists", "Get a Contact's Checklists", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated: each Checklist with <code>done_count</code>, <code>actions_count</code> and its actions' <code>done</code> and <code>completion</code> (<code>completed_at</code>, <code>completed_by_user_id</code>, <code>completed_by_name</code>, <code>completion_method</code>, <code>proof_type</code>, <code>proof_id</code>, <code>proof_deleted</code>; null until done), <code>due_on</code>, <code>done_late</code> and <code>overdue</code> (when the Checklist gives the action a deadline), <code>allow_manual_completion</code>, owner fields, <code>owner_overridden</code>, <code>owner_description</code>, <code>responsible_user_ids</code> and <code>owner_warning</code>" },
            { code: "404", cls: "response-4xx", desc: "A Contact the user can't see" }
          ])}
          ${endpointCard("PATCH", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/owner", "Change who is responsible for an action for one Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The Checklist action's ID" },
            { name: "owner_kind", type: "string", required: true, desc: "<code>none</code>, <code>adder</code>, <code>user</code>, <code>team</code> or <code>relationship</code>" },
            { name: "owner_user_id", type: "integer", required: false, desc: "For <code>user</code>" },
            { name: "owner_team_id", type: "integer", required: false, desc: "For <code>team</code>" },
            { name: "owner_relationship_side", type: "string", required: false, desc: "For <code>relationship</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{checklist_id, action_id, owner_kind, …, owner_overridden, owner_description, responsible_user_ids, owner_warning}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can see the Contact but not edit it" },
            { code: "422", cls: "response-4xx", desc: "e.g. a Team from another Organisation" }
          ], "For this Contact only; other Contacts keep the Checklist's default.")}
          ${endpointCard("DELETE", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/owner", "Go back to the Checklist's own owner for one Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The Checklist action's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The action's owner fields, as for the PATCH" },
            { code: "403", cls: "response-4xx", desc: "Can see the Contact but not edit it" }
          ])}
          ${endpointCard("POST", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/completion", "Mark a Contact's Checklist action as done by hand", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The Checklist action's ID" },
            { name: "completed_on", type: "string", required: true, desc: "Date it happened, <code>YYYY-MM-DD</code>; today or earlier" },
            { name: "note", type: "string", required: true, desc: "What happened; saved as a Story on the Contact's timeline" },
            { name: "evidence", type: "file", required: false, desc: "A file to attach to that Story (multipart form data)" },
            { name: "project_id", type: "integer", required: false, desc: "The Project to record the Story in, when there is more than one" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{checklist_id, action_id, done: true, completion}</code> with <code>completion_method: manual</code> and the Story as <code>proof_type</code>/<code>proof_id</code>" },
            { code: "403", cls: "response-4xx", desc: "Can see the Contact but not edit it" },
            { code: "422", cls: "response-4xx", desc: "e.g. a future date, no note, already done, or an action that can't be ticked off by hand" }
          ], "For steps that leave no record Makerble can detect (a phone call, a home visit, a paper form). Only actions with <code>allow_manual_completion: true</code>.")}
          ${endpointCard("DELETE", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/completion", "Undo marking a Contact's Checklist action as done by hand", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The Checklist action's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{checklist_id, action_id, done, completion}</code>; Makerble looks again for a record that proves the action done" },
            { code: "403", cls: "response-4xx", desc: "Can see the Contact but not edit it" },
            { code: "422", cls: "response-4xx", desc: "Not the colleague who marked it, nor an Organisation Admin" }
          ], "The Story stays on the Contact's timeline.")}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/checklists/next_step", "Get a Contact's next step", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{all_done, others_count, data: [...]}</code>: the first action not done on each Checklist, most pressing first (overdue, then earliest <code>due_on</code>, then Checklist name). Each has <code>checklist_id</code>, <code>checklist_name</code>, <code>number</code> of <code>total</code>, <code>action_id</code>, <code>action_type</code>, <code>action_name</code>, <code>title</code>, <code>due_on</code>, <code>overdue</code>, <code>if_earlier_steps_not_done</code> and the owner fields" }
          ], "As on the Next step card of the Contact's profile. <code>data[0]</code> is the next step.")}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/gate", "Check the earlier steps before a Checklist action", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The action about to be done" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{gated, reason_required, missing: [{action_id, number, action_type, title, required_first}]}</code>" }
          ], "The soft gate shown on the profile when an action is started before the earlier steps are done. Nothing is blocked; record going past it with <code>POST .../skips</code>.")}
          ${endpointCard("POST", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}/actions/{action_id}/skips", "Skip the earlier steps of a Checklist action", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" },
            { name: "action_id", in: "path", type: "integer", required: true, desc: "The action being done early" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The skip: <code>{id, checklist_action_id, action_title, skipped_actions, reason, user_id, user_name, story_id, created_at}</code>" },
            { code: "422", cls: "response-4xx", desc: "No reason when a missing step is Required first, or nothing to skip" }
          ], "Body: <code>{reason}</code>. Saved with the Contact's Checklist and as a story on their timeline. Needs edit access to the Contact.")}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/checklists/available", "List the Checklists that can be added to a Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{data: [{id, name, projects: [{id, name}]}]}</code>: the Projects each can be added through" }
          ])}
          ${endpointCard("POST", "/beneficiaries/{beneficiary_id}/checklists", "Add a Checklist to a Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", type: "integer", required: true, desc: "A Checklist from the available list" },
            { name: "project_id", type: "integer", required: false, desc: "The Project to add it through, from its <code>projects</code>; required when there is more than one" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{checklist_id, beneficiary_id, added_by_user_id, project_id, created_at}</code>" },
            { code: "422", cls: "response-4xx", desc: "That Checklist can't be added to this Contact, or no <code>project_id</code> when it can be added through several Projects" }
          ])}
          ${endpointCard("DELETE", "/beneficiaries/{beneficiary_id}/checklists/{checklist_id}", "Remove a Checklist from a Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "Contact ID" },
            { name: "checklist_id", in: "path", type: "integer", required: true, desc: "Checklist ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{checklist_id, beneficiary_id, removed_at, removed_by_user_id}</code>. The Contact's progress is kept: adding the Checklist again restores it. An Organisation Admin can add back one a Project adds automatically" },
            { code: "403", cls: "response-4xx", desc: "Only an Organisation Admin, or a colleague who can add this Checklist to the Contact, can remove it" },
            { code: "404", cls: "response-4xx", desc: "A Contact the user can't see, or a Checklist the Contact doesn't have" }
          ])}
        </div>
      </section>

      <!-- Checklist Templates -->
      <section class="section" id="checklist-templates">
        <div class="section-eyebrow">Contacts</div>
        <h2 class="section-title">Checklist Templates</h2>
        <div class="section-desc">
          <p>A Checklist Template is a ready-made Checklist without an organisation's own content. Each step carries a <strong>hint</strong> for what counts as done, such as "a caregiver relationship", in place of the organisation's own Relationship Category, Survey, form or status. Your organisation's templates are on My Checklist Templates (the Templates tab of Manage Checklists); publishing one sends it to Makerble for approval before it is listed in the ImpactStore. Organisation Admins save, change, publish and delete templates; anyone who can create Checklists can use one.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> To use a template, call <code>GET /checklist_templates/{id}/mapping</code>, show the person each step's suggested match and let them confirm or change it, then <code>POST /checklist_templates/{id}/use</code>. Leave a step for later rather than guess: it shows as Needs setting up until someone chooses what counts.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/checklist_templates", "List My Checklist Templates", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this one of your organisations" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Templates per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 — only templates updated after this" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Templates with <code>sharing</code> (<code>organisation</code>, <code>waiting_for_approval</code> or <code>published</code>), <code>saved_from_checklist</code>, <code>steps_count</code>, <code>hints_needed</code>, <code>hints_set</code>, <code>used_by_checklists</code> and <code>used_by_organisations</code>" }
          ])}
          ${endpointCard("GET", "/checklist_templates/{id}", "Get one of My Checklist Templates", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The template's id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The template with its <code>stages</code> and <code>steps</code>, each with its <code>hint</code>, <code>needs_hint</code>, <code>toolkit_item_kind</code> and <code>toolkit_item</code> (<code>{type, id, name}</code> or <code>null</code>)" },
            { code: "404", cls: "response-4xx", desc: "Not one of your organisations' templates" }
          ])}
          ${endpointCard("POST", "/checklist_templates", "Save a Checklist as a template", true, [
            { name: "checklist_id", in: "body", type: "integer", required: true, desc: "The Checklist to save" },
            { name: "name", in: "body", type: "string", required: false, desc: "Defaults to the Checklist's name" },
            { name: "designed_for", in: "body", type: "string", required: false, desc: "<code>young_people</code>, <code>adults</code>, <code>families</code>, <code>volunteers</code>, <code>everyone</code> (default)" },
            { name: "journey_part", in: "body", type: "string", required: false, desc: "<code>referral</code>, <code>enrolment</code>, <code>safeguarding</code>, <code>exit_and_alumni</code>" },
            { name: "hints", in: "body", type: "object", required: false, desc: "The Checklist's step ids → hint. Steps left out start with a hint made from what they count" },
            { name: "share", in: "body", type: "string", required: false, desc: "<code>organisation</code> (default) or <code>impact_store</code> to publish it for approval" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The template with its stages and steps" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "Checklist not found" },
            { code: "422", cls: "response-4xx", desc: "<code>errors</code>; publishing with a hint missing also gives <code>missing_hint_step_ids</code> and the saved <code>template_id</code>" }
          ])}
          ${endpointCard("PATCH", "/checklist_templates/{id}", "Change, publish or stop sharing a template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The template's id" },
            { name: "hints", in: "body", type: "object", required: false, desc: "The template's step ids → hint" },
            { name: "share", in: "body", type: "string", required: false, desc: "<code>impact_store</code> publishes it for Makerble's approval; <code>organisation</code> stops sharing it" },
            { name: "toolkit_id", in: "body", type: "integer", required: false, desc: "A Toolkit holding this template, that you can edit, for <code>toolkit_items</code>" },
            { name: "toolkit_items", in: "body", type: "object", required: false, desc: "The template's step ids → one of the Toolkit's own items, as <code>StoryCategory:12</code> (Survey), <code>BeneficiaryCategory:5</code> (Contact Form) or <code>Label:7</code> (story Label), or <code>\"\"</code> for the hint alone. Installing the Toolkit sets those steps up with no mapping" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed template" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, or you can't edit the Toolkit" },
            { code: "404", cls: "response-4xx", desc: "Not one of your templates, or the Toolkit doesn't hold it" },
            { code: "422", cls: "response-4xx", desc: "A step that needs a hint has none: <code>missing_hint_step_ids</code>; or a step's Toolkit item isn't one of the Toolkit's" }
          ])}
          ${endpointCard("DELETE", "/checklist_templates/{id}", "Delete a template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The template's id" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted. Checklists made from it don't change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" }
          ])}
          ${endpointCard("GET", "/checklist_templates/{id}/mapping", "Suggested mapping for using a template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "An ImpactStore template, or one of your own" },
            { name: "charity_id", type: "integer", required: false, desc: "Which of your organisations is using it" },
            { name: "toolkit_id", type: "integer", required: false, desc: "Installing this Toolkit: steps pointing at its own Surveys, Contact Forms and story Labels default to <code>toolkit</code>, the copies the install added" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each step's <code>hint</code>, <code>options</code>, <code>suggested</code> match, <code>original</code> (your own template), <code>toolkit</code> (installing a Toolkit), <code>can_create</code> and <code>default</code> (<code>toolkit</code>, <code>original</code>, <code>suggested</code>, <code>leave</code> or <code>none</code>)" },
            { code: "404", cls: "response-4xx", desc: "Another organisation's unpublished template, or one that isn't in the Toolkit" }
          ])}
          ${endpointCard("POST", "/checklist_templates/{id}/use", "Use a template", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The template's id" },
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "Which of your organisations is using it" },
            { name: "toolkit_id", in: "body", type: "integer", required: false, desc: "Installing this Toolkit; <code>item_id: toolkit</code> then uses its installed item" },
            { name: "name", in: "body", type: "string", required: false, desc: "The new Checklist's name" },
            { name: "mapping", in: "body", type: "array", required: false, desc: "Per step: <code>{step_id, item_id}</code>, <code>{step_id, create}</code> or <code>{step_id, leave: true}</code>. Steps left out take their default" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>checklist</code> and the <code>needs_setting_up</code> steps" },
            { code: "422", cls: "response-4xx", desc: "A choice that wasn't offered, or a new item that couldn't be created" }
          ])}
        </div>
      </section>

      <!-- Add Metric To (CP-559) -->
      <section class="section" id="add-metric-to">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Add Metric To</h2>
        <div class="section-desc">
          <p>The Add metric to popup: the places a metric can be added to, and adding or removing it there. A metric is a Change (<code>change</code>), an Outcome (<code>outcome</code>) or an Indicator (<code>indicator</code>). Destinations are Projects (<code>projects</code>), Impact Frameworks (<code>impact_frameworks</code>, the frameworks you created), Surveys (<code>surveys</code>, Story Categories you can edit: the metric becomes the last, optional question; remove questions by editing the Survey) and Collections (<code>collections</code>, your own and your Organisations'). An Indicator is never added to a Project or Impact Framework directly, only through one of its Outcomes, but it can go in a Collection. An Indicator can be added to Outcomes you can edit (<code>outcomes</code>), and an Outcome you can edit can be made the parent of Indicators (<code>indicators</code>); search both with <code>q</code>. <code>removable: false</code> means stories have recorded the Indicator under that Outcome, so it can't be unlinked. A Cohort or Workflow Tracker (<code>cohort_tracker</code>, <code>workflow_tracker</code>) can go to <code>projects</code> and <code>impact_frameworks</code> in the Impact Scorecard <code>column</code> you pass (<code>activities</code>, <code>engagement</code> by default, <code>potential</code>, <code>behaviour</code> or <code>growth</code>); each listed item then has its <code>column</code>. Progress Boards (<code>progress_boards</code>, the boards you created or are a Board Admin of, for a Change or an Indicator) are offered only when you pass <code>project_id</code> or <code>bundle_id</code> (an Album): the card shows that Project's or Album's results. Pass the same one when adding or removing.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> List the destination types with <code>GET /metrics/{metric_type}/{metric_id}/destinations</code>, list the places of one type with <code>GET .../destinations/projects</code> (each has <code>added</code>), then <code>POST</code> or <code>DELETE .../destinations/projects/{target_id}</code>.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/metrics/{metric_type}/{metric_id}/destinations", "List where a metric can be added", true, [
            { name: "metric_type", in: "path", type: "string", required: true, desc: "<code>change</code>, <code>outcome</code> or <code>indicator</code>" },
            { name: "metric_id", in: "path", type: "integer", required: true, desc: "The metric's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{data: [{key, label}]}</code>, e.g. <code>{key: \"projects\", label: \"Projects\"}</code>" },
            { code: "404", cls: "response-4xx", desc: "A metric you can't see" }
          ])}
          ${endpointCard("GET", "/metrics/{metric_type}/{metric_id}/destinations/{destination}", "List the places a metric can be added to", true, [
            { name: "destination", in: "path", type: "string", required: true, desc: "<code>projects</code>, <code>impact_frameworks</code>, <code>surveys</code>, <code>collections</code>, <code>outcomes</code>, <code>indicators</code> or <code>progress_boards</code>" },
            { name: "project_id", type: "integer", required: false, desc: "For progress_boards: the Project whose results the card shows" },
            { name: "bundle_id", type: "integer", required: false, desc: "For progress_boards: the Album whose results the card shows" },
            { name: "q", type: "string", required: false, desc: "Search by name (outcomes and indicators)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated places, alphabetically, each with <code>id</code>, <code>name</code>, <code>added</code> and its <code>organisation</code>. For projects: the open Projects whose metrics you can edit" },
            { code: "404", cls: "response-4xx", desc: "A metric you can't see, or a destination it can't go to" }
          ])}
          ${endpointCard("POST", "/metrics/{metric_type}/{metric_id}/destinations/{destination}", "Create a Progress Board with a metric on it", true, [
            { name: "destination", in: "path", type: "string", required: true, desc: "<code>progress_boards</code> (the only destination that supports this)" },
            { name: "project_id", type: "integer", required: false, desc: "The Project whose results the card shows, or" },
            { name: "bundle_id", type: "integer", required: false, desc: "the Album whose results the card shows" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{added: true, data: {id, name}}</code>" },
            { code: "404", cls: "response-4xx", desc: "No Project or Album you can see, or a destination that can't do this" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: an Album that isn't in an Organisation" }
          ], "Creates a Managed Progress Board named \"&lt;your name&gt;'s Progress Board\" for the Project's Organisation, with the Project on it and the metric as its card. No request body.")}
          ${endpointCard("POST", "/metrics/{metric_type}/{metric_id}/destinations/{destination}/{target_id}", "Add a metric to a Project, Impact Framework or Collection", true, [
            { name: "target_id", in: "path", type: "integer", required: true, desc: "The Project, Impact Framework or Collection ID" },
            { name: "column", type: "string", required: false, desc: "For a Cohort or Workflow Tracker: the Impact Scorecard column (default <code>engagement</code>)" },
            { name: "indicator_ids", in: "body", type: "array", required: false, desc: "For an Outcome added to <code>projects</code> or <code>impact_frameworks</code>: only these of its Indicators. Leave out to add all of them" }
          ], [
            { code: "201", cls: "response-2xx", desc: "<code>{added: true}</code>" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: a Project you can't edit the metrics of, one that already has the metric, or an <code>indicator_ids</code> entry that isn't an Indicator of the Outcome you can see" }
          ], "Adds a Change or Outcome as Edit Project Metrics does: in the Impact Scorecard column of its own stage, after the metrics already there, and to the Project's Default Survey. An Outcome brings all its Indicators unless you give <code>indicator_ids</code>; Indicators added to the Outcome later then don't join that Project.")}
          ${endpointCard("DELETE", "/metrics/{metric_type}/{metric_id}/destinations/{destination}/{target_id}", "Remove a metric from a Project, Impact Framework or Collection", true, [
            { name: "target_id", in: "path", type: "integer", required: true, desc: "The Project, Impact Framework or Collection ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{added: false}</code>" },
            { code: "422", cls: "response-4xx", desc: "<code>{error}</code>: a Project you can't edit the metrics of, or one without the metric" }
          ])}
        </div>
      </section>

      <!-- Cohort Trackers -->
      <section class="section" id="cohort-trackers">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Cohort Trackers</h2>
        <div class="section-desc">
          <p>A Cohort Tracker is a metric that counts the Contacts in a Project or Album who meet a set of Contact Filter criteria, e.g. "Children attending 75%+". It is placed in an Impact Scorecard column like other metrics and targeted with a number of Contacts to reach. With <code>result_type: percentage</code> it shows the result as a percentage of its <code>denominator</code>: <code>members</code> (Contacts in this Project / Album), <code>enough_data</code> (Contacts with enough data to be judged on every criterion) or <code>filtered</code> (members who also meet <code>denominator_criteria</code>, e.g. "of the girls in this project"), e.g. "84% Children attending 75%+" with "42 of 50 contacts with enough data". Every tracker counts only members of the Project or Album it is placed on: <code>membership</code> is <code>ever_enrolled</code> (anyone whose status History shows them Enrolled at any time) or <code>currently_enrolled</code>.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Check criteria with <code>POST /cohort_trackers/preview</code>, create the tracker, then place it on a Project with <code>POST /cohort_trackers/{id}/projects/{project_id}</code>. Albums pick it up from their Projects.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/cohort_trackers", "List an Organisation's Cohort Trackers", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_sync_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Cohort Trackers" },
            { code: "403", cls: "response-4xx", desc: "No editor or reporter role in the Organisation" }
          ])}
          ${endpointCard("GET", "/cohort_trackers/{id}", "Get a Cohort Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Cohort Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The tracker, with <code>usage</code> and <code>names_projects_or_albums</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's" }
          ])}
          ${endpointCard("POST", "/cohort_trackers/preview", "Preview Cohort Tracker criteria", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>count</code> of matching Contacts and the normalised <code>criteria</code>" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>membership</code>" }
          ], "Body: <code>charity_id</code>, <code>cohort_tracker: {criteria, membership}</code>. <code>criteria</code> takes any key the Contacts page's Filters sidebar sends. <code>project_ids</code>, <code>bundle_ids</code>, <code>narrow_bundle_ids</code>, <code>projects_states_hash</code>, <code>project_beneficiary_states</code>, <code>project_story_category_ids</code>, <code>attendance_rate</code>, <code>same_day_rate</code> (Same-day rate), <code>distance_travelled</code> (Distance Travelled Direction; <code>match: any|all|at_least</code> with <code>match_count</code> sets how many of its Choice Trackers a Contact must meet, e.g. improved in at least 2 of 3 goals, and the <code>reached_top</code> direction matches a latest answer that is the best on the scale; optional <code>story_category_ids</code> compares only answers from those Surveys and <code>responses_between</code> (<code>dd/mm/yyyy - dd/mm/yyyy</code>) only answers dated in that range), <code>indicator_comparisons</code> and <code>indicator_sub_ratios_hash</code> follow the Project or Album and the reporting period; the other sections (e.g. <code>group_ids</code>, <code>age_from</code>) apply to the Contacts' current details. Keys no filter reads are dropped.")}
          ${endpointCard("POST", "/cohort_trackers", "Create a Cohort Tracker", true, [], [
            { code: "201", cls: "response-2xx", desc: "Cohort Tracker created" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Body: <code>cohort_tracker: {charity_id, name, description, membership, criteria, result_type, denominator, denominator_criteria}</code>. <code>result_type</code> is <code>number</code> (default) or <code>percentage</code>; a percentage's <code>denominator</code> is <code>members</code> (default), <code>enough_data</code> or <code>filtered</code>, which needs <code>denominator_criteria</code> (Contact Filter criteria, the same keys as <code>criteria</code>).")}
          ${endpointCard("PATCH", "/cohort_trackers/{id}", "Update a Cohort Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Cohort Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Cohort Tracker updated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation editor or the reporter who created it" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, or a result_type switch that would clear targets without <code>confirm_clear_targets</code>" }
          ], "Only the fields sent change. Changes apply everywhere the tracker is used. Switching <code>result_type</code> clears the tracker's targets on every Project and Album, so while it has targets it is refused unless the body also has <code>confirm_clear_targets: true</code>.")}
          ${endpointCard("DELETE", "/cohort_trackers/{id}", "Delete a Cohort Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Cohort Tracker ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted" },
            { code: "422", cls: "response-4xx", desc: "Still used on a Project, Album or Scorecard Template" }
          ])}
          ${endpointCard("POST", "/cohort_trackers/{id}/projects/{project_id}", "Add a Cohort Tracker to a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Cohort Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "column", type: "string", required: true, desc: "<code>activities</code>, <code>engagement</code>, <code>potential</code>, <code>behaviour</code> or <code>growth</code>" },
            { name: "target", type: "integer", required: false, desc: "One-off target: a number of Contacts to reach" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Placed: <code>{cohort_tracker_id, project_id, column, target}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" },
            { code: "422", cls: "response-4xx", desc: "Unknown column, or already on the Project" }
          ])}
          ${endpointCard("GET", "/cohort_trackers/{id}/projects/{project_id}", "Get a Cohort Tracker's targets on a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Cohort Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{cohort_tracker_id, project_id, column, target, deadlines: [{date, number}]}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" }
          ])}
          ${endpointCard("PATCH", "/cohort_trackers/{id}/projects/{project_id}", "Set a Cohort Tracker's targets on a Project", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target: a number of Contacts to reach (0-100 for a percentage tracker), not a total that adds up across periods" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date: \"YYYY-MM-DD\", number}]</code>, replacing this tracker's deadline targets; <code>[]</code> clears them" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" },
            { code: "422", cls: "response-4xx", desc: "Bad deadlines, a percentage outside 0-100, or neither field sent" }
          ])}
          ${endpointCard("GET", "/cohort_trackers/{id}/albums/{bundle_id}", "Get a Cohort Tracker's targets on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{cohort_tracker_id, album_id, album_target_type, target, deadlines}</code>" },
            { code: "404", cls: "response-4xx", desc: "The Album has no Project using the tracker" }
          ])}
          ${endpointCard("PATCH", "/cohort_trackers/{id}/albums/{bundle_id}", "Set a Cohort Tracker's targets on an Album", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target for the Album; never the sum of its Projects'" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date, number}]</code>, saved as the Album's manual targets" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Album's targets" }
          ])}
          ${endpointCard("GET", "/cohort_trackers/{id}/projects/{project_id}/results", "Get a Cohort Tracker's result on a Project", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default). Each is worked out afresh: Year to Date is not the sum of the periods" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on (default: the next Target Deadline, or today)" },
            { name: "cohort", type: "string", required: false, desc: "<code>in</code> (default) lists the cohort; for a percentage, <code>not_in</code> lists the rest of the denominator" },
            { name: "page", type: "integer", required: false, desc: "Page of Contacts" },
            { name: "per_page", type: "integer", required: false, desc: "Contacts per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{count, eligible_count, result_type, denominator, denominator_count, percentage, target, starts_on, ends_on, cohort, page, page_size, page_count, total_count, data: [{id, name, qualifying_value}]}</code>. A Contact you can't read is <code>{restricted: true}</code>. <code>percentage</code> is null for a number, or when nobody is in the denominator" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Project's Results Canvas" },
            { code: "404", cls: "response-4xx", desc: "The tracker isn't on the Project" },
            { code: "422", cls: "response-4xx", desc: "Unknown timeframe or bad date" }
          ])}
          ${endpointCard("GET", "/cohort_trackers/{id}/albums/{bundle_id}/results", "Get a Cohort Tracker's result on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default)" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on" },
            { name: "cohort", type: "string", required: false, desc: "<code>in</code> (default) or, for a percentage, <code>not_in</code>" },
            { name: "page", type: "integer", required: false, desc: "Page of Contacts" },
            { name: "per_page", type: "integer", required: false, desc: "Contacts per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "As for a Project. Each Contact counts once across the Album's Projects, so the result is never the sum of the Projects'" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Album" },
            { code: "404", cls: "response-4xx", desc: "No Project in the Album uses the tracker" }
          ])}
          ${endpointCard("DELETE", "/cohort_trackers/{id}/projects/{project_id}", "Remove a Cohort Tracker from a Project", true, [], [
            { code: "204", cls: "response-2xx", desc: "Removed" },
            { code: "404", cls: "response-4xx", desc: "Not on the Project" }
          ])}
        </div>
      </section>

      <!-- Workflow Trackers -->
      <section class="section" id="workflow-trackers">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Workflow Trackers</h2>
        <div class="section-desc">
          <p>A Workflow Tracker is a metric that counts records Makerble's own features create, rather than Contacts tagged in updates. Its <code>source</code> says what it counts: <code>signpostings</code> (Signpostings made from the Project, counted once whether they name the Organisation signposted to, the Person, or both; signpostings saved without a Project aren't counted anywhere), <code>internal_referrals</code> (Contacts in the Project who are added to another of the Organisation's Projects, dated by the Status in Projects history), <code>cases_created</code> (Cases created on the Project), <code>cases_closed</code> (each time one of those Cases is closed), <code>cases_open</code> (the Cases open at the end of each timeframe; always a snapshot) or <code>time_spent</code> (hours logged in Timesheets, to 1 decimal place: Task and Update Timesheets dated by their Update or by when the Task was done, and Event Timesheets dated by when the Event started, so time logged later lands in the period the work happened; Timesheets on draft Updates aren't counted; its <code>unit</code> is <code>hours</code>). <code>count_mode</code> is <code>items</code> (each signposting, referral, Case or closing; adds up across periods, except <code>cases_open</code>) or <code>contacts</code> (each Contact once; a snapshot). Confidential Cases are counted, but only listed to people who can see them. It is placed in an Impact Scorecard column like other metrics. Set <code>contact_criteria</code> (\"Only count contacts who match\") to count only the items of Contacts who meet Contact Filters criteria, in the same shape as a Cohort Tracker's <code>criteria</code>; they are matched on each Contact's current details, so editing a Contact can change past results.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Check the count with <code>POST /workflow_trackers/preview</code>, create the tracker, then place it on a Project with <code>POST /workflow_trackers/{id}/projects/{project_id}</code>. Albums pick it up from their Projects.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/workflow_trackers", "List an Organisation's Workflow Trackers", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Workflow Trackers, each with its <code>conditions</code> and a <code>count_label</code> saying what it counts" },
            { code: "403", cls: "response-4xx", desc: "No editor or reporter role in the Organisation" }
          ])}
          ${endpointCard("GET", "/workflow_trackers/{id}", "Get a Workflow Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Workflow Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The tracker, with <code>usage</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's" }
          ])}
          ${endpointCard("POST", "/workflow_trackers/preview", "Preview a Workflow Tracker", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>results: {period, year_to_date, all_time}</code> on the Project, and the latest <code>records</code> counted that the user may see, each with the <code>source_name</code> of the condition it was counted for when there are several, with <code>hidden_count</code> for the rest" },
            { code: "404", cls: "response-4xx", desc: "The Project isn't the Organisation's" },
            { code: "422", cls: "response-4xx", desc: "Unknown source or count_mode, or bad settings" }
          ], "Body: <code>charity_id</code>, <code>project_id</code>, <code>workflow_tracker: {source, count_mode, settings, contact_criteria}</code>, or <code>conditions</code> in place of <code>source</code>, <code>count_mode</code> and <code>settings</code>. The Period ends at the Project's next deadline, or today when it has none ahead.")}
          ${endpointCard("POST", "/workflow_trackers", "Create a Workflow Tracker", true, [], [
            { code: "201", cls: "response-2xx", desc: "Workflow Tracker created" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Body: <code>workflow_tracker: {charity_id, name, description, source, count_mode, settings, contact_criteria}</code>. To count more than one thing, send <code>conditions: [{source, count_mode, settings}, ...]</code> instead of <code>source</code>, <code>count_mode</code> and <code>settings</code>: two or more from the same group, each source once, e.g. <code>signpostings</code> and <code>internal_referrals</code>. When every condition counts <code>contacts</code>, a Contact who meets several counts once; otherwise the counts are added up. <code>contact_criteria</code> (optional): Contact Filters criteria a Contact must meet for their items to count, e.g. <code>{age_to: {year: \"17\"}}</code>; <code>{}</code> counts every Contact. For <code>internal_referrals</code>, <code>settings</code> choose which Projects count as a referral: <code>{destinations: \"any\"}</code>, <code>{destinations: \"only\", project_ids: [...]}</code> or <code>{destinations: \"except\", project_ids: [...]}</code> (the default, with none listed). For the Cases sources, <code>settings: {case_form_id: ...}</code> counts only the Cases created with that Case Form; leave it out for any. For <code>time_spent</code>, <code>settings: {kinds: [...], user_ids: [...], roles: [...]}</code>: <code>kinds</code> are any of <code>updates_and_tasks</code>, <code>event_staff</code> (Event Workers and Event Managers) and <code>event_guests</code> (default the first two); <code>user_ids</code> and <code>roles</code> (<code>editor</code>: Organisation Admins and Project Managers, <code>reporter</code>: Changemakers, <code>observer</code>: Observers) count only those colleagues' time, and leave Event guests' time as it is. <code>count_mode</code> is always <code>items</code>.")}
          ${endpointCard("PATCH", "/workflow_trackers/{id}", "Update a Workflow Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Workflow Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Workflow Tracker updated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation editor or the reporter who created it" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change; sending <code>conditions</code> replaces them all. Changes apply everywhere the tracker is used.")}
          ${endpointCard("DELETE", "/workflow_trackers/{id}", "Delete a Workflow Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Workflow Tracker ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted" },
            { code: "422", cls: "response-4xx", desc: "Still used on a Project, Album or Scorecard Template" }
          ])}
          ${endpointCard("POST", "/workflow_trackers/{id}/projects/{project_id}", "Add a Workflow Tracker to a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Workflow Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "column", type: "string", required: true, desc: "<code>activities</code>, <code>engagement</code>, <code>potential</code>, <code>behaviour</code> or <code>growth</code>" },
            { name: "target", type: "integer", required: false, desc: "One-off target" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Placed: <code>{workflow_tracker_id, project_id, column, target}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" },
            { code: "422", cls: "response-4xx", desc: "Unknown column, or already on the Project" }
          ])}
          ${endpointCard("GET", "/workflow_trackers/{id}/projects/{project_id}", "Get a Workflow Tracker's targets on a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Workflow Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{workflow_tracker_id, project_id, column, target, deadlines: [{date, number}]}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" }
          ])}
          ${endpointCard("PATCH", "/workflow_trackers/{id}/projects/{project_id}", "Set a Workflow Tracker's targets on a Project", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date: \"YYYY-MM-DD\", number}]</code>, replacing this tracker's deadline targets; <code>[]</code> clears them. A tracker counting items adds them up across deadlines; one counting each Contact once uses each on its own." }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" },
            { code: "422", cls: "response-4xx", desc: "Bad deadlines, or neither field sent" }
          ])}
          ${endpointCard("GET", "/workflow_trackers/{id}/albums/{bundle_id}", "Get a Workflow Tracker's targets on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{workflow_tracker_id, album_id, album_target_type, target, deadlines}</code>" },
            { code: "404", cls: "response-4xx", desc: "The Album has no Project using the tracker" }
          ])}
          ${endpointCard("PATCH", "/workflow_trackers/{id}/albums/{bundle_id}", "Set a Workflow Tracker's targets on an Album", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target for the Album; never the sum of its Projects'" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date, number}]</code>, saved as the Album's manual targets" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Album's targets" }
          ])}
          ${endpointCard("GET", "/workflow_trackers/{id}/projects/{project_id}/results", "Get a Workflow Tracker's result on a Project", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default). Counting each item adds up across periods; counting each Contact once is a snapshot, worked out for each window on its own" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on (default: the next Target Deadline, or today)" },
            { name: "page", type: "integer", required: false, desc: "Page of items" },
            { name: "per_page", type: "integer", required: false, desc: "Items per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{number, target, result_kind, as_of, starts_on, ends_on, page, page_size, page_count, total_count, hidden_count, data: [{contact_id, contact_name, detail, project_id, happened_at, source_name}]}</code>, newest first; <code>source_name</code> is the condition an item was counted for, on a tracker that counts several. For <code>time_spent</code>, <code>number</code> is hours and each item also has <code>user_id</code>, <code>user_name</code>, <code>hours</code> and the <code>story_id</code>, <code>task_id</code> or <code>event_id</code> it was logged on. Items you may not see are counted in <code>hidden_count</code>, never listed" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Project's Results Canvas" },
            { code: "404", cls: "response-4xx", desc: "The tracker isn't on the Project" },
            { code: "422", cls: "response-4xx", desc: "Unknown timeframe or bad date" }
          ])}
          ${endpointCard("GET", "/workflow_trackers/{id}/albums/{bundle_id}/results", "Get a Workflow Tracker's result on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default)" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on" },
            { name: "page", type: "integer", required: false, desc: "Page of items" },
            { name: "per_page", type: "integer", required: false, desc: "Items per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "As for a Project. Each item, or each Contact, counts once across the Album's Projects, so the result is never the sum of the Projects'" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Album" },
            { code: "404", cls: "response-4xx", desc: "No Project in the Album uses the tracker" }
          ])}
          ${endpointCard("DELETE", "/workflow_trackers/{id}/projects/{project_id}", "Remove a Workflow Tracker from a Project", true, [], [
            { code: "204", cls: "response-2xx", desc: "Removed" },
            { code: "404", cls: "response-4xx", desc: "Not on the Project" }
          ])}
        </div>
      </section>

      <section class="section" id="automations">
        <div class="section-eyebrow">Case management</div>
        <h2 class="section-title">Automations</h2>
        <div class="section-desc">
          <p><strong>Contact Automations</strong> watch the Contacts in a Project and, when one meets the criteria (for example, enrolled for an hour, or a Survey verdict), run actions: send a Survey, show an in-app alert, change their status or add Flags. Each acts once per Contact until that alert is resolved. <strong>Project Automations</strong> copy their settings (Contact Forms, statuses, baseline Surveys, Event Formats, Cases, default privacy) onto every Project that matches a saved project filter when it is created or edited. <strong>Automation Templates</strong> are saved Contact Automations that can be applied to other Projects. Everything made here is the same as one made on the automation pages, and a paused automation (<code>active: false</code>) does nothing until it is resumed.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Look for an existing automation or template first. Get the choices from <code>/contact_automations/options</code>, create the automation with <code>active: false</code>, check who it would act on with <code>/contact_automations/{id}/matching_contacts</code>, then <code>resume</code> it.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/contact_automations", "List Contact Automations", true, [
            { name: "project_id", type: "integer", required: false, desc: "Only this Project's" },
            { name: "flag_id", type: "integer", required: false, desc: "Only those whose actions add this Flag to Contacts" },
            { name: "story_category_id", type: "integer", required: false, desc: "Only those whose Send Survey to Contacts or Send 360° Survey action sends this Survey (Story Category)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of the Contact Automations you can see" }
          ])}
          ${endpointCard("GET", "/contact_automations/options", "What a new Contact Automation can use", true, [
            { name: "project_id", type: "integer", required: true, desc: "The Project" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>criteria</code> (contact_fields, survey_fields, other_fields, relationships, event_states, each with its conditions) and <code>actions</code> (surveys, statuses, flags, colleagues, in_app_alert_recipients)" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Organisation or the Project" }
          ])}
          ${endpointCard("POST", "/contact_automations", "Create a Contact Automation", true, [], [
            { code: "201", cls: "response-2xx", desc: "Contact Automation created" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Organisation or the Project" },
            { code: "422", cls: "response-4xx", desc: "An id not in the options, or the form's own validation; each named" }
          ], "Body: <code>project_id</code>, <code>active</code> (default true), <code>criteria: {field | current_field_id | relationship_category_id | event_state_id, condition, value, state_ids, text, survey_id, verdict_ids}</code> and <code>actions: {send_survey: {survey_id, via_email, via_sms, email_message, sms_message, expire}, in_app_alert: {message, recipients, user_ids}, change_status: [{status_id}], flags: [{flag_id, description}]}</code>. <code>value</code> is in minutes for the \"Amount of time\" fields.")}
          ${endpointCard("GET", "/contact_automations/{id}", "Get a Contact Automation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Contact Automation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Contact Automation, with its criteria and actions" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not one you can see" }
          ])}
          ${endpointCard("GET", "/contact_automations/{id}/matching_contacts", "Contacts it would act on now", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Contact Automation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Contacts (id, name) you can see; works on a paused automation" }
          ])}
          ${endpointCard("POST", "/contact_automations/{id}/pause", "Pause a Contact Automation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Contact Automation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paused" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Organisation or the Project" }
          ], "<code>POST /contact_automations/{id}/resume</code> resumes it.")}
          ${endpointCard("GET", "/project_automations", "List Project Automations", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list, in priority order" }
          ])}
          ${endpointCard("GET", "/project_automations/options", "What a new Project Automation can use", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "saved_filters, contact_forms, surveys, event_formats, colleagues, contact_automation_templates, settings and default_story_privacy_values" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Organisation" }
          ])}
          ${endpointCard("POST", "/project_automations", "Create a Project Automation", true, [], [
            { code: "201", cls: "response-2xx", desc: "Project Automation created" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "An unknown setting or an id not in the options; each named" }
          ], "Body: <code>charity_id</code>, <code>name</code>, <code>saved_filter_id</code>, <code>active</code> (default true) and <code>settings</code>. Settings not sent take the page's defaults for a new automation.")}
          ${endpointCard("GET", "/project_automations/{id}", "Get a Project Automation", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project Automation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Project Automation, with its settings" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's" }
          ], "<code>POST /project_automations/{id}/pause</code> and <code>/resume</code> pause and resume it (Organisation editors).")}
          ${endpointCard("GET", "/automation_templates", "List Automation Templates", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's" },
            { name: "status", type: "string", required: false, desc: "<code>available</code> or <code>hide</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list, each with the Contact Automation it copies and the Projects it is on" }
          ], "<code>GET /automation_templates/{id}</code> gets one.")}
          ${endpointCard("POST", "/automation_templates/{id}/apply", "Apply an Automation Template to a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Automation Template ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new Contact Automation on the Project" },
            { code: "403", cls: "response-4xx", desc: "Not an editor of the Project, or a Project of another Organisation" },
            { code: "422", cls: "response-4xx", desc: "The Project lacks the template's Survey, Events or Event Format (named), or already has it" }
          ], "Body: <code>project_id</code> and <code>active</code> (default true).")}
        </div>
      </section>

      <!-- Formula Trackers -->
      <section class="section" id="formula-trackers">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Formula Trackers</h2>
        <div class="section-desc">
          <p>A Formula Tracker is a metric worked out from the Organisation's other trackers with + − × ÷, numbers and brackets, e.g. Referrals completed = External referrals + Internal referrals, or % of children receiving support = Children supported ÷ Children enrolled × 100. Its <code>expression</code> is the formula as an ordered list of tokens, never free text: <code>{kind: "tracker", type, id}</code>, <code>{kind: "operator", value: "+" | "-" | "*" | "/"}</code>, <code>{kind: "number", value}</code>, <code>{kind: "open"}</code> and <code>{kind: "close"}</code>. × and ÷ are worked out before + and −, brackets first. A tracker token's <code>type</code> is <code>Change</code> (Activity or Engagement tracker), <code>Indicator</code> (Achievement or Numerical tracker; not a Choice tracker), <code>CohortTracker</code>, <code>WorkflowTracker</code>, <code>FilteredMetric</code> or <code>FormulaTracker</code>.</p>
          <p>For each timeframe, each tracker's result is worked out first, then the formula, so a Year to Date percentage is Year to Date numerator ÷ Year to Date denominator. <code>result_kind</code> is <code>additive</code> only when the formula adds and subtracts trackers that add up, with no numbers; otherwise <code>snapshot</code>. Dividing by 0 gives no result. It is placed in an Impact Scorecard column like other metrics.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> List the trackers a formula can use with <code>GET /formula_trackers/operands</code>, check the result with <code>POST /formula_trackers/preview</code>, create the tracker, then place it on a Project with <code>POST /formula_trackers/{id}/projects/{project_id}</code>. Albums pick it up from their Projects.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/formula_trackers", "List an Organisation's Formula Trackers", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "metric_type", type: "string", required: false, desc: "With <code>metric_id</code>: <code>Change</code>, <code>Indicator</code>, <code>CohortTracker</code>, <code>WorkflowTracker</code>, <code>FilteredMetric</code> or <code>FormulaTracker</code>" },
            { name: "metric_id", type: "integer", required: false, desc: "With <code>metric_type</code>: only the Formula Trackers whose formula uses this metric, or a filtered version of it" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Formula Trackers, each with <code>expression</code>, <code>formula_text</code>, <code>display_format</code>, <code>decimal_places</code>, <code>unit_label</code> and <code>result_kind</code>" },
            { code: "403", cls: "response-4xx", desc: "No editor or reporter role in the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Unknown Organisation, or a metric its formulas can't use" }
          ], "Send <code>metric_type</code> and <code>metric_id</code> to see which Formula Trackers depend on a metric, as its About page shows under \"Formula Trackers this metric is in\": for example before changing or archiving it.")}
          ${endpointCard("GET", "/formula_trackers/operands", "List the trackers a formula can use", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated <code>data: [{type, id, name, type_name, unit, result_kind}]</code>, by name: the <code>type</code> and <code>id</code> to send in a tracker token" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" }
          ])}
          ${endpointCard("GET", "/formula_trackers/{id}", "Get a Formula Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Formula Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The tracker, with <code>usage</code> and <code>warnings</code>" },
            { code: "404", cls: "response-4xx", desc: "Not found, or another Organisation's" }
          ])}
          ${endpointCard("POST", "/formula_trackers/preview", "Preview a Formula Tracker", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>results: {period, year_to_date, all_time}</code> on the Project (null where it divides by 0), each tracker's own <code>results</code> under <code>trackers</code>, <code>result_kind</code> and <code>warnings</code>" },
            { code: "404", cls: "response-4xx", desc: "The Project isn't the Organisation's" },
            { code: "422", cls: "response-4xx", desc: "The formula has errors: <code>{errors, warnings}</code>" }
          ], "Body: <code>charity_id</code>, <code>project_id</code>, <code>formula_tracker: {expression, display_format}</code>, and <code>formula_tracker_id</code> when editing one. Warnings don't stop it being saved: a tracker used twice is counted twice; a Numerical tracker added to a count; trackers with different units added together; dividing by a tracker that could be 0.")}
          ${endpointCard("POST", "/formula_trackers", "Create a Formula Tracker", true, [], [
            { code: "201", cls: "response-2xx", desc: "Formula Tracker created" },
            { code: "403", cls: "response-4xx", desc: "Not an editor or reporter of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "The formula is empty, starts or ends with an operator, has two operators or values in a row, unmatched or empty brackets, uses another Organisation's tracker, or uses itself" }
          ], "Body: <code>formula_tracker: {charity_id, name, description, expression, display_format, decimal_places, unit_label}</code>. <code>display_format</code> is <code>number</code> (default) or <code>percentage</code>; <code>decimal_places</code> 0 to 3; <code>unit_label</code> e.g. \"h per child\".")}
          ${endpointCard("PATCH", "/formula_trackers/{id}", "Update a Formula Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Formula Tracker ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Formula Tracker updated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation editor or the reporter who created it" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change; <code>expression</code> replaces the whole formula. Changes apply everywhere the tracker is used.")}
          ${endpointCard("DELETE", "/formula_trackers/{id}", "Delete a Formula Tracker", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Formula Tracker ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted" },
            { code: "422", cls: "response-4xx", desc: "Still used on a Project, Album or Scorecard Template" }
          ])}
          ${endpointCard("POST", "/formula_trackers/{id}/projects/{project_id}", "Add a Formula Tracker to a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Formula Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "column", type: "string", required: true, desc: "<code>activities</code>, <code>engagement</code>, <code>potential</code>, <code>behaviour</code> or <code>growth</code>" },
            { name: "target", type: "integer", required: false, desc: "One-off target (a whole percentage, 0 to 100, for a percentage tracker)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Placed: <code>{formula_tracker_id, project_id, column, target}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" },
            { code: "422", cls: "response-4xx", desc: "Unknown column, or already on the Project" }
          ])}
          ${endpointCard("GET", "/formula_trackers/{id}/projects/{project_id}", "Get a Formula Tracker's targets on a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Formula Tracker ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{formula_tracker_id, project_id, column, target, deadlines: [{date, number}]}</code>" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" }
          ])}
          ${endpointCard("PATCH", "/formula_trackers/{id}/projects/{project_id}", "Set a Formula Tracker's targets on a Project", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date: \"YYYY-MM-DD\", number}]</code>, replacing this tracker's deadline targets; <code>[]</code> clears them. An additive tracker adds them up across deadlines; a snapshot uses each on its own. A percentage tracker's targets are whole percentages, 0 to 100." }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's targets" },
            { code: "422", cls: "response-4xx", desc: "Bad deadlines, or neither field sent" }
          ])}
          ${endpointCard("GET", "/formula_trackers/{id}/albums/{bundle_id}", "Get a Formula Tracker's targets on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{formula_tracker_id, album_id, album_target_type, target, deadlines}</code>" },
            { code: "404", cls: "response-4xx", desc: "The Album has no Project using the tracker" }
          ])}
          ${endpointCard("PATCH", "/formula_trackers/{id}/albums/{bundle_id}", "Set a Formula Tracker's targets on an Album", true, [
            { name: "target", type: "integer", required: false, desc: "One-off target for the Album; never the sum of its Projects'" },
            { name: "deadlines", type: "array", required: false, desc: "<code>[{date, number}]</code>, saved as the Album's manual targets" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Targets saved" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Album's targets" }
          ])}
          ${endpointCard("GET", "/formula_trackers/{id}/projects/{project_id}/results", "Get a Formula Tracker's result on a Project", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default). Each timeframe is worked out from its own tracker numbers, so Year to Date of a percentage is Year to Date numerator ÷ Year to Date denominator" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on (default: the next Target Deadline, or today)" },
            { name: "page", type: "integer", required: false, desc: "Page of items, when the formula adds trackers that count items" },
            { name: "per_page", type: "integer", required: false, desc: "Items per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{number, display_value, target, result_kind, as_of, starts_on, ends_on, formula, formula_with_values, trackers: [{type, id, name, type_name, unit, number}], itemised, page, page_size, page_count, total_count, hidden_count, data}</code>. <code>number</code> is null and <code>display_value</code> is \"–\" when there isn't enough data (a tracker has no result, or it divides by 0). When <code>itemised</code>, <code>data</code> lists the items counted, newest first; items you may not see are counted in <code>hidden_count</code>, never listed" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Project's Results Canvas" },
            { code: "404", cls: "response-4xx", desc: "The tracker isn't on the Project" },
            { code: "422", cls: "response-4xx", desc: "Unknown timeframe or bad date" }
          ])}
          ${endpointCard("GET", "/formula_trackers/{id}/albums/{bundle_id}/results", "Get a Formula Tracker's result on an Album", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" },
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default)" },
            { name: "as_of", type: "date", required: false, desc: "The deadline the window ends on" },
            { name: "page", type: "integer", required: false, desc: "Page of items" },
            { name: "per_page", type: "integer", required: false, desc: "Items per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "As for a Project. Each tracker is worked out on the Album as a whole, then the formula, so an Album percentage is the Album's numerator ÷ the Album's denominator" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Album" },
            { code: "404", cls: "response-4xx", desc: "The tracker isn't on any of the Album's Projects" },
            { code: "422", cls: "response-4xx", desc: "Unknown timeframe or bad date" }
          ])}
          ${endpointCard("DELETE", "/formula_trackers/{id}/projects/{project_id}", "Remove a Formula Tracker from a Project", true, [], [
            { code: "204", cls: "response-2xx", desc: "Removed" },
            { code: "404", cls: "response-4xx", desc: "Not on the Project" }
          ])}
        </div>
      </section>

      <!-- Filtered Metrics -->
      <section class="section" id="filtered-metrics">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Filtered Metrics</h2>
        <div class="section-desc">
          <p>A filtered version counts a standard metric again for only some responses and Contacts, e.g. "Session attendances — Female, under 21". The metric is a Change (Activity or Engagement tracker) or an Indicator (Choice, Achievement or Numerical tracker) already on the Project. It counts attendances or answers, not Contacts: to count Contacts, use a Cohort Tracker. It has its own row, name, column and targets on the Results Canvas, and Albums show every filtered version on their Projects.</p>
          <p><code>response_criteria</code> filters the responses, as a Progress Board's "Filter responses/stories by" does: <code>story_category_ids</code> (Surveys), <code>wave_ids</code> (Intervals), <code>date_range</code> (Date Happened, <code>"dd/mm/yyyy - dd/mm/yyyy"</code>), <code>label_ids</code> and <code>author_ids</code>. <code>contact_criteria</code> filters the Contacts tagged in them, in the Contact Filters format. Age is worked out at the date of each response; other Bio fields use the Contact's current value; the other sections are judged at the end of each reporting period.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Check the filters with <code>POST /projects/{project_id}/filtered_metrics/preview</code>, then add the filtered version with <code>POST /projects/{project_id}/filtered_metrics</code>. Read its figure with <code>GET .../filtered_metrics/{id}/results</code>.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/projects/{project_id}/filtered_metrics", "List a Project's filtered versions", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of filtered versions" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Project's Results Canvas" }
          ])}
          ${endpointCard("POST", "/projects/{project_id}/filtered_metrics/preview", "Preview a filtered version", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{count, total}</code>: how many of the metric's tagged responses pass the filters, and how many there are" },
            { code: "422", cls: "response-4xx", desc: "The metric isn't on the Project, or a filter can't be applied" }
          ], "Body: <code>filtered_metric: {parent_type, parent_id, response_criteria, contact_criteria}</code>.")}
          ${endpointCard("POST", "/projects/{project_id}/filtered_metrics", "Add a filtered version to a Project", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Added" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" },
            { code: "422", cls: "response-4xx", desc: "The metric isn't on the Project, or validation failed" }
          ], "Body: <code>filtered_metric: {parent_type: \"Change\"|\"Indicator\", parent_id, display_name, column, response_criteria, contact_criteria}</code>. A Change's version goes after it in its column unless <code>column</code> is given; an Indicator's sits under its Outcome.")}
          ${endpointCard("GET", "/projects/{project_id}/filtered_metrics/{id}", "Get a filtered version", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Filtered version ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The filtered version" },
            { code: "404", cls: "response-4xx", desc: "Not on the Project" }
          ])}
          ${endpointCard("PATCH", "/projects/{project_id}/filtered_metrics/{id}", "Update a filtered version", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Filtered version ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Updated" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Body: <code>filtered_metric: {display_name, response_criteria, contact_criteria}</code>. Criteria sent replace the stored ones.")}
          ${endpointCard("DELETE", "/projects/{project_id}/filtered_metrics/{id}", "Remove a filtered version from a Project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Filtered version ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed; deleted once it is on no other Project or Scorecard Template" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Project's metrics" }
          ])}
          ${endpointCard("GET", "/projects/{project_id}/filtered_metrics/{id}/results", "Get a filtered version's result on a Project", true, [
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default)" },
            { name: "as_of", type: "string", required: false, desc: "YYYY-MM-DD the timeframe ends; defaults to the next Target Deadline, or today" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{filtered_metric_id, timeframe, start_date, end_date, number, unit}</code>" },
            { code: "422", cls: "response-4xx", desc: "Unknown timeframe or bad date" }
          ])}
          ${endpointCard("GET", "/albums/{bundle_id}/filtered_metrics", "List an Album's filtered versions", true, [
            { name: "bundle_id", in: "path", type: "integer", required: true, desc: "Album ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list: every filtered version on the Album's Projects" },
            { code: "403", cls: "response-4xx", desc: "Can't see the Album" }
          ])}
          ${endpointCard("GET", "/albums/{bundle_id}/filtered_metrics/{id}", "Get a filtered version on an Album", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Filtered version ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The filtered version" },
            { code: "404", cls: "response-4xx", desc: "Not on any of the Album's Projects" }
          ])}
          ${endpointCard("GET", "/albums/{bundle_id}/filtered_metrics/{id}/results", "Get a filtered version's result on an Album", true, [
            { name: "timeframe", type: "string", required: false, desc: "<code>period</code>, <code>year_to_date</code> or <code>all_time</code> (default)" },
            { name: "as_of", type: "string", required: false, desc: "YYYY-MM-DD" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The result across the Album's open Projects" }
          ])}
        </div>
      </section>

      <!-- Maps -->
      <section class="section" id="maps">
        <div class="section-eyebrow">Impact framework</div>
        <h2 class="section-title">Maps</h2>
        <div class="section-desc">
          <p>A progress map (My Apps &gt; Maps) shows a metric's totals by area, filling each area with the colour of the threshold band its total falls in. The colours and the aggregation level the map opens at belong to the metric (an Indicator, i.e. a Progress Tracker, or a Change, i.e. an Engagement) and apply to its map wherever it is shown. Name the map as the Maps page does: a Project or Album, and a metric with results on its updates. A Project or Album you can't see, or a metric not on it, returns <code>404</code>.</p>
          <p>Bands are whole numbers and must follow on from each other with no gaps or overlaps, e.g. 0–9, 10–99, 100–999 (at most 20). Each colour needs at least 3:1 contrast with the map's black boundary lines, so very dark colours are refused.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/maps/settings", "Get a metric's progress map colours and aggregation level", true, [
            { name: "project_id", type: "integer", required: false, desc: "The Project the map is drawn from (or album_id)" },
            { name: "album_id", type: "integer", required: false, desc: "The Album the map is drawn from (or project_id)" },
            { name: "metric_type", type: "string", required: true, desc: "<code>Indicator</code> or <code>Change</code>" },
            { name: "metric_id", type: "integer", required: true, desc: "The metric" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>colours</code>, <code>thresholds</code> [{from, to, colour}], <code>aggregation_level</code>, <code>aggregation_levels</code>, <code>boundary_colour</code>" },
            { code: "404", cls: "response-4xx", desc: "Project, Album or metric not found, or not visible to you" }
          ])}
          ${endpointCard("PUT", "/maps/settings", "Set a metric's progress map colours and aggregation level", true, [
            { name: "project_id / album_id, metric_type, metric_id", type: "", required: true, in: "body", desc: "As for GET" },
            { name: "thresholds", type: "array", required: false, in: "body", desc: "Replaces the custom bands and switches the map to them: [{from, to, colour}]" },
            { name: "colours", type: "string", required: false, in: "body", desc: "<code>default</code> switches back to the default bands; <code>custom</code> to the saved custom ones" },
            { name: "aggregation_level", type: "string", required: false, in: "body", desc: "Wards, Districts, Counties, Regions, Countries or Continents" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The saved settings, as GET returns them" },
            { code: "403", cls: "response-4xx", desc: "You can see the map but aren't an editor or reporter of the organisation or Project" },
            { code: "422", cls: "response-4xx", desc: "<code>{errors}</code>, e.g. a gap or overlap between bands, or a colour too dark" }
          ])}
        </div>
      </section>

      <!-- Events -->
      <section class="section" id="events">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Events</h2>
        <div class="section-desc">
          <p>Events are sessions, classes, appointments and other gatherings run within a project. A recurring series starts with a <strong>master</strong> event, followed by its <strong>subsequent</strong> events. You see the same events as on the Manage Events page: Organisation Admins see every event in their organisation, and other users see the events of the projects they edit and the events they manage or work at.</p>
          <p>An event's details include its Event Format's custom fields and Dropdown answers, its Signup Page and Self Check-in Survey, its capacity settings, and the links guests use to sign up and check themselves in.</p>
          <p>Before creating or editing an event, list the Event Formats you can use in its project, then get the form for the one you choose. The form lists the format's fields and their Dropdown answer choices, the Surveys and Waves available for Self Check-in, the project's Signup Pages, the Guest Statuses a Signup Page can put guests into, and the Event Roles. Both return <code>403</code> unless you can create events in the project (or edit the event): the project must have events turned on, and you must be an Organisation Admin, a Project Manager, or a Project Reporter or Observer chosen as one of its Event Creators.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/events", "List events", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's events" },
            { name: "project_id", type: "integer", required: false, desc: "Only this project's events" },
            { name: "event_category_id", type: "integer", required: false, desc: "Only events of this Event Format" },
            { name: "event_type", type: "string", required: false, desc: "one-off, master or subsequent" },
            { name: "start_date", type: "string", required: false, desc: "Events starting on or after this date (YYYY-MM-DD)" },
            { name: "end_date", type: "string", required: false, desc: "Events starting on or before this date (YYYY-MM-DD)" },
            { name: "master_event_id", type: "integer", required: false, desc: "Every event in this recurring series" },
            { name: "form_field_filters", type: "object", required: false, desc: "Event Creation Form answers to match, keyed by the filter_keys of GET /event_filter_fields, e.g. form_field_filters[custom_field_12]=archery. Text for a Text or Email Address field, digits for a Telephone field, yes or no for a Tickbox, Attachment or Signature field, &lt;key&gt;_from / &lt;key&gt;_to for a Number, Date (YYYY-MM-DD) or Time (HH:MM) range, and a list of answer choice ids for a Dropdown" },
            { name: "sort", type: "string", required: false, desc: "Sort the whole list by Event Creation Form fields: sort_key values from GET /event_filter_fields, each optionally followed by asc or desc, e.g. custom_field_12 desc. Blank answers come last" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of events, soonest first unless sorted" },
            { code: "404", cls: "response-4xx", desc: "charity_id is an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "An unknown form_field_filters or sort key" }
          ])}
          ${endpointCard("GET", "/event_filter_fields", "List the fields events can be filtered and sorted by", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's Event Creation Forms" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of the custom fields and Dropdowns on your Event Creation Forms, alphabetically, each with its key, data_type, filter_keys, filter_hint and sort_key" },
            { code: "404", cls: "response-4xx", desc: "charity_id is an organisation you are not in" }
          ])}
          ${endpointCard("GET", "/event_filter_fields/{id}/choices", "List a Dropdown's answer choices for filtering events", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Dropdown (Ratio Set) ID" },
            { name: "query", type: "string", required: false, desc: "Only answer choices whose name contains this" },
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's Event Creation Forms" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of answer choices {id, name}, alphabetically" },
            { code: "404", cls: "response-4xx", desc: "The Dropdown isn't on an Event Creation Form of your organisations" }
          ])}
          ${endpointCard("GET", "/events/{id}", "Get an event", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The event, with its fields, settings, series, links and event_surveys (with sent_count and responded_count)" },
            { code: "403", cls: "response-4xx", desc: "You are in the organisation but may not see this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" }
          ])}
          ${endpointCard("GET", "/projects/{id}/event_categories", "List a project's Event Formats", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of the Event Formats you can create events with in the project" },
            { code: "403", cls: "response-4xx", desc: "You can't create events in this project" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" }
          ])}
          ${endpointCard("GET", "/projects/{id}/event_form", "Get the Create or Edit Event form", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "event_category_id", type: "integer", required: true, desc: "The Event Format chosen for the event" },
            { name: "event_id", type: "integer", required: false, desc: "The event being edited, for the Edit Event form" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The form's fields and Dropdown choices, Self Check-in Surveys and Waves, Signup Pages, Guest Statuses and Event Roles" },
            { code: "403", cls: "response-4xx", desc: "You can't create events in this project, or edit this event" },
            { code: "404", cls: "response-4xx", desc: "The project or the Event Format isn't available to you" }
          ])}
          ${endpointCard("POST", "/events", "Create an event", true, [
            { name: "project_id", type: "integer", required: true, desc: "The project the event belongs to" },
            { name: "event_category_id", type: "integer", required: true, desc: "One of the project's Event Formats" },
            { name: "name", type: "string", required: true, desc: "Event name" },
            { name: "start_datetime", type: "string", required: true, desc: "ISO 8601; without an offset it is local to timezone" },
            { name: "end_datetime", type: "string", required: true, desc: "ISO 8601, after the start" },
            { name: "timezone", type: "string", required: false, desc: "IANA time zone name; defaults to yours" },
            { name: "custom_fields", type: "object", required: false, desc: "Custom field id => value" },
            { name: "dropdowns", type: "object", required: false, desc: "Dropdown id => answer choice ids" },
            { name: "manager_ids / worker_ids", type: "array", required: false, desc: "Event Managers and Workers; you are the manager by default" },
            { name: "signup_page_id", type: "integer", required: false, desc: "One of the project's active Signup Pages" },
            { name: "self_check_in", type: "object", required: false, desc: "{ project_story_category_id, wave_id }" },
            { name: "capacity / listing", type: "object", required: false, desc: "Guest and worker limits, after-full settings, timesheets; event listing. With a waiting list (guests fixed, allow_signup_after_full true), guest_status_after_full_id is required and can't be the Event Format's default guest status" },
            { name: "recurring_schedule", type: "object", required: false, desc: "{ frequency, interval, days_of_week, days_of_month } for a series" },
            { name: "recurring_end_date", type: "string", required: false, desc: "YYYY-MM-DD; required with recurring_schedule" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The new event; for a series, the master event" },
            { code: "403", cls: "response-4xx", desc: "You can't create events in this project" },
            { code: "404", cls: "response-4xx", desc: "The project belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "Every problem with the request, as errors; also a waiting list with no guest_status_after_full_id, or with the Event Format's default guest status" }
          ])}
          ${endpointCard("PATCH", "/events/{id}", "Update an event", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" },
            { name: "(any create field)", type: "", required: false, desc: "Only the fields you give change" },
            { name: "apply_to", type: "string", required: false, desc: "this_event (default) or all_events_in_series, for a master event" },
            { name: "recurring_schedule / recurring_end_date", type: "object / string", required: false, desc: "Master event only: a new schedule or end date for the whole series. Preview it first" },
            { name: "keep_event_ids / delete_event_ids", type: "array", required: false, desc: "With a schedule change: every event that no longer fits, kept or deleted" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated event" },
            { code: "403", cls: "response-4xx", desc: "You may not edit this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "Every problem with the request, as errors; also a locked field such as the project, an event that no longer fits and isn't kept or deleted, or a waiting list with no guest_status_after_full_id or with the Event Format's default guest status" }
          ])}
          ${endpointCard("POST", "/events/{id}/series_schedule_preview", "Preview a series schedule change", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The master event (first of the series)" },
            { name: "recurring_schedule", type: "object", required: false, desc: "{ frequency, interval, days_of_week, days_of_month }; leave out to keep it" },
            { name: "recurring_end_date", type: "string", required: false, desc: "YYYY-MM-DD; leave out to keep it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "required_dates (existing or to be created) and no_longer_fitting_events, with has_stories and has_timesheets. Nothing is changed" },
            { code: "403", cls: "response-4xx", desc: "You may not edit this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "Not a master event, or a schedule or end date that can't be used" }
          ])}
          ${endpointCard("DELETE", "/events/{id}", "Delete an event", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID; a master event deletes its whole series" },
            { name: "delete_option", in: "query", type: "string", required: false, desc: "this_event (default), current_and_upcoming_series_events or all_series_events" }
          ], [
            { code: "200", cls: "response-2xx", desc: "deleted_event_ids" },
            { code: "403", cls: "response-4xx", desc: "You may not delete this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "An unknown delete_option" }
          ])}
          ${endpointCard("GET", "/registers", "List my Registers", true, [
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The series you are an Event Worker or Manager in, by your next event in each" }
          ])}
          ${endpointCard("POST", "/registers", "Start a Register", true, [
            { name: "name", type: "string", required: true, desc: "What the register is for; the series is named after it" },
            { name: "start_datetime / end_datetime", type: "string", required: true, desc: "The first session, ISO 8601; without an offset it is local to timezone" },
            { name: "recurring_schedule", type: "object", required: true, desc: "{ frequency, interval, days_of_week, days_of_month }" },
            { name: "recurring_end_date", type: "string", required: true, desc: "YYYY-MM-DD, the last day of the series. Up to 200 sessions" },
            { name: "timezone", type: "string", required: false, desc: "IANA time zone name; defaults to yours" },
            { name: "project_id", type: "integer", required: false, desc: "A project you edit; defaults to the one made with your organisation" },
            { name: "charity_id", type: "integer", required: false, desc: "Without project_id, which organisation to use; defaults to the newest you administer" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The first event of the series" },
            { code: "403", cls: "response-4xx", desc: "You can't start a register here" },
            { code: "404", cls: "response-4xx", desc: "Not a project you can use for a register" },
            { code: "422", cls: "response-4xx", desc: "Every problem with the request, as errors" }
          ])}
          ${endpointCard("GET", "/events/{id}/register", "Get an event series' Register", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Any event in the series" },
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination of guests" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The series, its columns and events, and a page of guests with their answers per event" },
            { code: "403", cls: "response-4xx", desc: "You may not see this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, not part of a series, or in an organisation you are not in" }
          ])}
          ${endpointCard("PATCH", "/events/{id}/register/cells", "Save one answer on an event series' Register", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The event the answer is for" },
            { name: "contact_id", type: "integer", required: false, desc: "The guest; leave out for an Activity metric total" },
            { name: "current_field_id", type: "integer", required: true, desc: "The question" },
            { name: "value", type: "mixed", required: true, desc: "Answer choice ids, true/false, a number, text, YYYY-MM-DD or HH:MM; empty clears" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The saved answer and its story" },
            { code: "403", cls: "response-4xx", desc: "You may not edit this event" },
            { code: "404", cls: "response-4xx", desc: "Not found, or in an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "Not a guest, not a question on the register, or an answer the question can't take" }
          ])}
          ${endpointCard("GET", "/events/{id}/guests", "List an event's guests", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" },
            { name: "search", type: "string", required: false, desc: "Part of a guest's name or Contact ID" },
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated guests (Contacts) with Guest Status and Event Role" },
            { code: "403", cls: "response-4xx", desc: "You may not see this event" }
          ])}
          ${endpointCard("POST", "/events/{id}/guests", "Add guests to an event", true, [
            { name: "contact_ids", type: "array", required: false, desc: "Contacts in the event's project. Leave out to choose them with <code>filter_data</code>" },
            { name: "filter_data", type: "object", required: false, desc: "Instead of <code>contact_ids</code>: everyone matching the Manage Contacts filters, e.g. <code>{\"beneficiary_state_ids\": [\"1\"]}</code>" },
            { name: "excluded_ids", type: "integer[]", required: false, desc: "With <code>filter_data</code>: Contacts matching the filters to leave out" },
            { name: "project_id", type: "integer", required: false, desc: "With <code>filter_data</code>: shortcut for the Contacts in this Project" },
            { name: "guest_status_id", type: "integer", required: false, desc: "One of the Event Format's Guest Statuses; its requirements are checked" },
            { name: "event_role_id", type: "integer", required: false, desc: "One of the Event Format's Event Roles for guests (<code>contact_ids</code> only)" },
            { name: "apply_to", type: "string", required: false, desc: "this_event (default) or this_and_upcoming_events (<code>contact_ids</code> only)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>filter_data</code>, up to 50 Contacts added straight away: <code>id</code>, <code>status</code>, <code>changed_count</code>, <code>skip_counts</code>, <code>summary</code>, <code>event_id</code> and <code>guests_count</code>" },
            { code: "201", cls: "response-2xx", desc: "<code>contact_ids</code>: event_id and guests_count" },
            { code: "202", cls: "response-2xx", desc: "<code>filter_data</code>, more than 50 Contacts: added in the background. Poll <code>GET /beneficiaries/bulk_actions/{id}</code> with the <code>id</code>" },
            { code: "422", cls: "response-4xx", desc: "Every problem: Contacts outside the project, an unmet requirement, a full event... (<code>contact_ids</code>), or a Guest Status not on the Event Format" }
          ], "With <code>contact_ids</code> all the Contacts are added or none are. With <code>filter_data</code> (<strong>Add to › An event</strong> for the Contacts selected on Manage Contacts) each Contact is added in turn, and those that can't be are skipped and counted in <code>skip_counts</code>: <code>headline_only</code>, <code>not_in_project</code>, <code>event_full</code>, <code>requirements_not_met</code>. Contacts already on the event keep their Guest Status.")}
          ${endpointCard("PATCH", "/events/{id}/guests/{contact_id}", "Change a guest's Guest Status or Event Role", true, [
            { name: "guest_status_id", type: "integer", required: false, desc: "New Guest Status; its requirements are checked" },
            { name: "event_role_id", type: "integer | null", required: false, desc: "New Event Role, or null to clear it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "event_id and guests_count" },
            { code: "422", cls: "response-4xx", desc: "Not a guest, an unmet requirement, or a role not on the Event Format" }
          ])}
          ${endpointCard("DELETE", "/events/{id}/guests/{contact_id}", "Remove a guest", true, [
            { name: "apply_to", in: "query", type: "string", required: false, desc: "this_event (default) or this_and_upcoming_events" }
          ], [
            { code: "200", cls: "response-2xx", desc: "event_id and guests_count" },
            { code: "422", cls: "response-4xx", desc: "Not a guest of this event" }
          ])}
          ${endpointCard("GET", "/events/{id}/guests/{contact_id}/calendar_links", "Get a guest's Add to Calendar links", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" },
            { name: "contact_id", in: "path", type: "integer", required: true, desc: "The guest's Contact (beneficiary) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "google_calendar_url, outlook_url, office365_url, ics_url and cancel_url (null when the Event Format doesn't let guests cancel). The .ics and cancel links work without signing in, for this guest only" },
            { code: "404", cls: "response-4xx", desc: "Not a guest of this event, or an event you can't see" }
          ])}
          ${endpointCard("POST", "/events/{id}/event_surveys", "Add an event survey to an event", true, [
            { name: "survey_id", type: "integer", required: true, desc: "A Survey used in the event's Project" },
            { name: "timing", type: "string", required: true, desc: "during_event, one_day_after or after_event" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The event survey: id, survey_id, survey_name, timing, source, scheduled_send_at, sent_count, responded_count" },
            { code: "422", cls: "response-4xx", desc: "A Survey outside the Project, an unknown timing, or one the event already has at that timing" }
          ], "New events copy their Event Format's default event surveys; this adds one to this event only.")}
          ${endpointCard("DELETE", "/events/{id}/event_surveys/{event_survey_id}", "Remove an event survey", true, [], [
            { code: "204", cls: "response-2xx", desc: "Removed" }
          ])}
          ${endpointCard("POST", "/events/{id}/event_surveys/{event_survey_id}/send", "Send an event survey to the event's guests", true, [
            { name: "send_at", type: "string", required: false, desc: "now (default) or event_end to send when the event ends" },
            { name: "channel", type: "string", required: false, desc: "email (default) or sms" },
            { name: "guest_status_ids", type: "integer[]", required: false, desc: "Only guests with these Guest Statuses" },
            { name: "event_role_ids", type: "integer[]", required: false, desc: "Only guests with these Event Roles" },
            { name: "is_anonymised", type: "boolean", required: false, desc: "Responses aren't linked to the Contact" }
          ], [
            { code: "201", cls: "response-2xx", desc: "send_survey_id, event_survey_id, sent_count and skipped counts" },
            { code: "202", cls: "response-2xx", desc: "<code>send_at: event_end</code>: event_survey_id and scheduled_send_at" },
            { code: "422", cls: "response-4xx", desc: "None of the chosen guests can be sent it (with <code>skipped</code>), or SMS isn't turned on" }
          ], "A guest is never sent the same event survey twice. Guests are skipped and counted in <code>skipped</code>: <code>already_sent</code>, <code>not_in_project</code>, <code>no_email_address</code> or <code>no_mobile_number</code>.")}
          ${endpointCard("DELETE", "/events/{id}/event_surveys/{event_survey_id}/scheduled_send", "Cancel a scheduled event survey send", true, [], [
            { code: "204", cls: "response-2xx", desc: "Cancelled" }
          ])}
          ${endpointCard("GET", "/events/{id}/event_surveys/{event_survey_id}/responses", "List the responses to an event survey", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" },
            { name: "event_survey_id", in: "path", type: "integer", required: true, desc: "From the event's <code>event_surveys</code>" },
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination (per_page max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "Only responses changed after this time" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated responses, newest first: story_id, submitted_at, anonymised, contact_id and contact_name (null when anonymised)" },
            { code: "403", cls: "response-4xx", desc: "You may not see this event" },
            { code: "404", cls: "response-4xx", desc: "Another organisation's event, or a survey not on this event" }
          ], "The Results page of an event survey. Drafts and Self Check-in answers are left out. How many guests were sent it and responded are <code>sent_count</code> and <code>responded_count</code> on the event's <code>event_surveys</code>.")}
          ${endpointCard("GET", "/events/{id}/staff", "List an event's Event Managers and Workers", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event ID" },
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated staff with roles (manager / worker) and Event Role" },
            { code: "403", cls: "response-4xx", desc: "You may not see this event" }
          ])}
          ${endpointCard("POST", "/events/{id}/staff", "Add Event Managers or Workers", true, [
            { name: "user_ids", type: "array", required: true, desc: "Colleagues in the project or organisation" },
            { name: "role", type: "string", required: true, desc: "manager or worker" },
            { name: "event_role_id", type: "integer", required: false, desc: "One of the Event Format's Event Roles for Event Managers and Workers" },
            { name: "apply_to", type: "string", required: false, desc: "this_event (default) or all_events_in_series, for a master event" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The event" },
            { code: "403", cls: "response-4xx", desc: "You may not edit this event" },
            { code: "422", cls: "response-4xx", desc: "Not colleagues, the worker limit, or a role not on the Event Format" }
          ])}
          ${endpointCard("PATCH", "/events/{id}/staff/{user_id}", "Change an Event Manager's or Worker's Event Role", true, [
            { name: "event_role_id", type: "integer | null", required: true, desc: "New Event Role, or null to clear it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The event" },
            { code: "422", cls: "response-4xx", desc: "Not on the event's staff, or a role not on the Event Format" }
          ])}
          ${endpointCard("DELETE", "/events/{id}/staff/{user_id}", "Remove an Event Manager or Worker", true, [
            { name: "role", in: "query", type: "string", required: false, desc: "manager or worker; both if left out" },
            { name: "apply_to", in: "query", type: "string", required: false, desc: "this_event (default) or all_events_in_series" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The event" },
            { code: "422", cls: "response-4xx", desc: "The last Event Manager, or not on the event's staff" }
          ])}
          ${endpointCard("GET", "/sessions_and_attendance", "Get sessions run and attendance", true, [
            { name: "project_ids", type: "integer[]", required: false, desc: "Projects to include, as <code>project_ids[]=619</code> or a JSON array string. Defaults to every Project you can view" },
            { name: "start_date", type: "string", required: false, desc: "First Event start date to include, YYYY-MM-DD. Omit both dates for all time" },
            { name: "end_date", type: "string", required: false, desc: "Last Event start date to include, YYYY-MM-DD" },
            { name: "group_by", type: "string", required: false, desc: "<code>project</code>, <code>event_format</code> or <code>month</code>: <code>data</code> then holds one row per group (every month in the dates, empty ones included)" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Groups per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "totals, plus start_date, end_date, project_ids, group_by and the paginated groups in data" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "422", cls: "response-4xx", desc: "Invalid project_ids, date, group_by or per_page" }
          ], "How many Events (sessions) the Projects you can view ran, and how well they were attended, for Events starting in the dates. <code>events_scheduled</code> counts every Event; <code>events_held</code> those already started; <code>hours_delivered</code> adds up the Events held. <code>invited_contacts</code> counts distinct guests; <code>attending_contacts</code> distinct Contacts with attendance recorded on an attendance form. <code>attendance_rates</code> gives, per Engagement tracker on the attendance forms, <code>attendance_rate</code>: <code>attendances</code> divided by <code>invitations</code>, as the Event Attendance page's Total across all guests row shows it. It counts attendance records, so it can exceed 100% when an Event has duplicate attendance Stories. Deleted Contacts are left out; Makerble doesn't record cancelled Events.")}
        </div>
      </section>

      <!-- Event Formats -->
      <section class="section" id="staff-capacity">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Staff Capacity</h2>
        <div class="section-desc">
          <p>How much a colleague can take on in an Organisation. There are two kinds of cap, and a blank (<code>null</code>) cap means no limit. They appear in the Capacity column of the Staff availability page, e.g. "6 sessions a day · 4 appointments a day · 12 Contacts".</p>
          <p><strong>Sessions</strong> are every event in the Organisation where the colleague is an Event Worker, group sessions and appointments alike: maximum sessions a day and a week.</p>
          <p><strong>Appointments</strong> are events whose Event Format has the Appointment type (<code>appointment_type: one_to_one</code>). An appointment is with one Contact and can have more than one staff member; it counts once for each of its Event Workers. Group sessions are not appointments. Caps: maximum appointments a day and a week, and maximum ongoing Contacts with appointments (Contacts with an upcoming appointment with them).</p>
          <p>A colleague is fully booked on a day when they reach either cap. <code>usage</code> counts today's and this week's sessions and appointments, Monday to Sunday in the Organisation's timezone, and the colleague's ongoing appointment Contacts.</p>
          <p>Anyone who sees the colleague on Staff availability can read their capacity: the colleague themselves, their Team Leaders, Project Editors of their Projects and Organisation Admins. Only Organisation Admins, and Team Leaders of a Team the colleague is in, can change it, and nobody can change their own.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/users/{user_id}/capacity", "Get a colleague's capacity", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation" }
          ], [
            { code: "200", cls: "response-2xx", desc: "max_sessions_per_day, max_sessions_per_week, max_per_day, max_per_week, max_one_to_one_contacts, can_edit and usage" },
            { code: "403", cls: "response-4xx", desc: "You can't see this colleague on Staff availability" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Organisation you are not in" }
          ])}
          ${endpointCard("PATCH", "/users/{user_id}/capacity", "Set a colleague's capacity", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation" },
            { name: "max_sessions_per_day", in: "body", type: "integer", required: false, desc: "Maximum sessions (any event they are an Event Worker on) a day, or null for no limit" },
            { name: "max_sessions_per_week", in: "body", type: "integer", required: false, desc: "Maximum sessions a week, or null for no limit" },
            { name: "max_per_day", in: "body", type: "integer", required: false, desc: "Maximum appointments a day, or null for no limit" },
            { name: "max_per_week", in: "body", type: "integer", required: false, desc: "Maximum appointments a week, or null for no limit" },
            { name: "max_one_to_one_contacts", in: "body", type: "integer", required: false, desc: "Maximum ongoing Contacts with appointments, or null for no limit" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Saved — returns the caps and usage" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin or a Team Leader of the colleague, or your own capacity" },
            { code: "404", cls: "response-4xx", desc: "Not found, or an Organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "A cap is not a whole number from 0 to 1000" }
          ])}
        </div>
      </section>

      <section class="section" id="staff-matching">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Staff Matching</h2>
        <div class="section-desc">
          <p>Find when a colleague is free for an appointment, and which colleagues could take on a Contact for one-to-one appointments. A start time is free when the appointment, with its Event Format's preparation and debrief times, fits inside the colleague's availability on the Staff availability page, misses their unavailability and the events they already work on (each with its own preparation and debrief times), and keeps them within their caps. Start times fall on the quarter hour, in the Organisation's timezone.</p>
          <p>Suggestions for a Contact come from the Project's colleagues. A colleague with 6 free weekly sessions starting in the next 8 weeks is suggested; anyone else is listed as fully booked, with the date they free up if it is within 16 weeks. Suggestions are ranked by having every Essential need as a Specialism, then Desirable needs matched, then the earliest slot inside the Contact's Weekly availability, then the lightest one-to-one load. Each one gives its reasons in words, such as "Eating disorders ✓ (essential) · Music ✗ (desirable)" and "Mondays 10:00–11:00 from 24 Nov".</p>
          <p>Any member of the Organisation can see a colleague's free slots. Suggestions need you to see the Contact's profile and the Project's events (an Organisation Admin or an Editor of the Project). Caps and load are only shown for colleagues you see on Staff availability.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/users/{user_id}/free_slots", "Find a colleague's free slots", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation" },
            { name: "event_category_id", type: "integer", required: true, desc: "The Event Format; it needs a Default length" },
            { name: "project_id", type: "integer", required: false, desc: "The Project the appointment is for; availability limited to other Projects is left out" },
            { name: "from", type: "date", required: false, desc: "First date (YYYY-MM-DD), default today" },
            { name: "to", type: "date", required: false, desc: "Last date, at most 26 weeks after from; default 8 weeks after from" },
            { name: "weekly_sessions", type: "integer", required: false, desc: "Return weekly series of this many sessions (1 to 52), each from its first free date" },
            { name: "page / per_page", type: "integer", required: false, desc: "Pagination (default 1 / 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The free slots or weekly series, each with a summary such as \"Mondays 10:00–11:00 from 24 Nov\"; capacity if you see the colleague on Staff availability" },
            { code: "404", cls: "response-4xx", desc: "An Organisation you are not in, or a colleague, Event Format or Project not in it" },
            { code: "422", cls: "response-4xx", desc: "The Event Format has no Default length, or the dates or weekly_sessions are invalid" }
          ])}
          ${endpointCard("GET", "/beneficiaries/{beneficiary_id}/staff_suggestions", "Suggest colleagues for a Contact", true, [
            { name: "beneficiary_id", in: "path", type: "integer", required: true, desc: "The Contact" },
            { name: "project_id", type: "integer", required: true, desc: "The Project the appointments are for; the Contact must be in it" },
            { name: "event_category_id", type: "integer", required: true, desc: "A one-to-one Event Format with a Default length" }
          ], [
            { code: "200", cls: "response-2xx", desc: "suggestions (best fit first, with specialisms, first_slot, inside_contact_availability and load) and fully_booked (with free_from and a summary)" },
            { code: "403", cls: "response-4xx", desc: "You can't see the Project's events" },
            { code: "404", cls: "response-4xx", desc: "A Contact you can't see, or a Project or Event Format outside the Contact's Organisation" },
            { code: "422", cls: "response-4xx", desc: "The Contact isn't in the Project, or the Event Format isn't one-to-one" }
          ])}
        </div>
      </section>

      <section class="section" id="staff-unavailability">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Staff Unavailability</h2>
        <div class="section-desc">
          <p>Record when a colleague can't work for an Organisation: annual leave, sick leave, training or anything else, for whole days or part of a day. It appears on the Staff availability page. Makerble won't assign someone to an event automatically while they're unavailable, and warns when someone tries to assign them by hand. Dates and times are in the Organisation's timezone, and a colleague in several Organisations has separate unavailability in each, so every call takes <code>charity_id</code>.</p>
          <p>Anyone can see and change their own. Team Leaders can see and change it for their Team, Project Editors for the colleagues in their Project, and Organisation Admins (Charity Editors) for everyone in the Organisation. Anyone else gets <code>403</code>. <code>private_note</code> is returned only to the colleague themselves and to Organisation Admins, because sick leave reasons are health information.</p>
          <p>When a new or changed range overlaps upcoming events the colleague is already an Event Worker on, the response lists them in <code>conflicting_events</code>, each saying whether you may edit it. Send the ids you want them taken off in <code>unassign_event_ids</code> in the same call. Each affected event's Event Managers are emailed either way.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/users/{user_id}/unavailabilities", "List a colleague's unavailability", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated ranges, oldest first" },
            { code: "403", cls: "response-4xx", desc: "You can't see this colleague's unavailability" },
            { code: "404", cls: "response-4xx", desc: "Organisation not found" }
          ])}
          ${endpointCard("POST", "/users/{user_id}/unavailabilities", "Record when a colleague is unavailable", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The range, with conflicting_events" },
            { code: "403", cls: "response-4xx", desc: "You can't change this colleague's unavailability" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. To is not after From, or no type" }
          ], "Body: <code>from_date</code>, <code>to_date</code>, <code>all_day</code> (default true), <code>from_time</code> and <code>to_time</code> (HH:MM, for part of a day), <code>reason_type</code> (<code>annual_leave</code>, <code>sick_leave</code>, <code>training</code> or <code>other</code>), <code>private_note</code> (up to 150 characters), <code>unassign_event_ids</code>.")}
          ${endpointCard("PATCH", "/users/{user_id}/unavailabilities/{id}", "Change when a colleague is unavailable", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The range" },
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The range, with conflicting_events if its dates or times changed" },
            { code: "403", cls: "response-4xx", desc: "You can't change this colleague's unavailability" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change. A Team Leader or Project Editor can't change the private note.")}
          ${endpointCard("DELETE", "/users/{user_id}/unavailabilities/{id}", "Remove a range of unavailability", true, [
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague (User)" },
            { name: "id", in: "path", type: "integer", required: true, desc: "The range" },
            { name: "charity_id", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed. Events the colleague was taken off are not changed back" },
            { code: "403", cls: "response-4xx", desc: "You can't change this colleague's unavailability" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
        </div>
      </section>

      <section class="section" id="event-formats">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Event Formats</h2>
        <div class="section-desc">
          <p>Event Formats (Event Categories in the API) are the templates an organisation's events are created from, such as Workshops, Classes or Meetings. Only an Organisation Admin can list, read, create, edit or delete an organisation's Event Formats. An Event Format can be deleted only once it has no events and is not added to any project; the list says which ones can be deleted and why not. Default formats can be deleted under the same rules.</p>
          <p><strong>Appointments:</strong> an Event Format's Appointment type can be Appointment (<code>appointment_type</code> <code>one_to_one</code>: with one Contact, and it can have more than one staff member) or Group (<code>group</code>); <code>null</code> means "Not an appointment". <code>default_length_minutes</code> (5-minute steps) sets the end time on the Create Event page, and <code>preparation_minutes</code> and <code>debrief_minutes</code> are the time a colleague needs either side of each appointment.</p>
          <p><strong>Organisation default:</strong> an organisation can make one Event Format its default (<code>is_organisation_default</code>), as <b>Make default</b> on the Manage Event Formats page does. It is added to a project whenever events are turned on there, unless the project's Event Formats are chosen at the same time.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/event_categories", "List Event Formats", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's Event Formats" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list — each with is_organisation_default, events_count, projects_count, can_delete and delete_blocked_reason" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin (of charity_id, if given)" }
          ])}
          ${endpointCard("POST", "/event_categories", "Create an Event Format", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation the Event Format belongs to" },
            { name: "name", in: "body", type: "string", required: true, desc: "Name, e.g. Therapy session" },
            { name: "guest_status_ids", in: "body", type: "integer[]", required: false, desc: "The organisation's Guest Statuses its events use, in order. If left out, a new Event Format gets Invited then Cancelled" },
            { name: "attendance_form_id", in: "body", type: "integer", required: false, desc: "The Survey (Story Category) used to record attendance, or null" },
            { name: "survey_kiosk_enabled", in: "body", type: "boolean", required: false, desc: "Self Check-in" },
            { name: "survey_kiosk_registration_enabled", in: "body", type: "boolean", required: false, desc: "Let new people register at Self Check-in" },
            { name: "enable_guest_fields", in: "body", type: "boolean", required: false, desc: "Guest fields" },
            { name: "enable_guest_booking_form", in: "body", type: "boolean", required: false, desc: "Guest booking form" },
            { name: "assign_guests_to_workers_setting", in: "body", type: "string", required: false, desc: "<code>default</code>, <code>skill</code> or <code>limit</code>" },
            { name: "suggest_shortened_address", in: "body", type: "boolean", required: false, desc: "Suggest a shortened address" },
            { name: "apply_shortened_address", in: "body", type: "boolean", required: false, desc: "Apply the shortened address" },
            { name: "enable_event_roles", in: "body", type: "boolean", required: false, desc: "Turn on Event Roles" },
            { name: "event_role_ids_for_event_managers_and_workers", in: "body", type: "integer[]", required: false, desc: "The organisation's Event Roles that Event Managers and Workers can have" },
            { name: "event_role_ids_for_guests", in: "body", type: "integer[]", required: false, desc: "The organisation's Event Roles that guests can have" },
            { name: "appointment_type", in: "body", type: "string", required: false, desc: "<code>one_to_one</code> (shown as Appointment), <code>group</code>, or null for Not an appointment" },
            { name: "default_length_minutes", in: "body", type: "integer", required: false, desc: "Usual length, in 5-minute steps up to 1440, or null" },
            { name: "preparation_minutes", in: "body", type: "integer", required: false, desc: "Preparation time before each appointment, 0–1440 (default 0)" },
            { name: "debrief_minutes", in: "body", type: "integer", required: false, desc: "Debrief time after each appointment, 0–1440 (default 0)" },
            { name: "send_add_to_calendar_email", in: "body", type: "boolean", required: false, desc: "Send an 'Add to Calendar' email to each guest added to an event of this format. Needs the organisation's email messaging turned on" },
            { name: "allow_guests_to_cancel", in: "body", type: "boolean", required: false, desc: "Let guests cancel from that email. Only kept while send_add_to_calendar_email is true" },
            { name: "cancellation_guest_status_id", in: "body", type: "integer", required: false, desc: "The Guest Status a guest who cancels is moved to: one of the Event Format's own. Required when allow_guests_to_cancel is true" },
            { name: "event_surveys", in: "body", type: "object[]", required: false, desc: "Default event surveys new events of this format copy: <code>[{ survey_id, timing }]</code>, timing during_event, one_day_after or after_event. Replaces the list; [] clears it. Each Survey must be used in one of the format's projects" },
            { name: "activity_tracker_id", in: "body", type: "integer", required: false, desc: "The Activity Tracker that counts the format's events: yours, the organisation's or one of its projects', or null" },
            { name: "new_activity_tracker_name", in: "body", type: "string", required: false, desc: "Creates an Activity Tracker with this name and uses it. Not with activity_tracker_id" },
            { name: "event_fields", in: "body", type: "object[]", required: false, desc: "The additional fields on the form for creating an event, in order: <code>[{ field_class, field_id, is_mandatory, choice, choice_value }]</code>. field_class is CustomField or RatioSet (a Dropdown); choice is single_choice, limited_choice (with choice_value) or unlimited_choice. Replaces the list; [] clears it. The name and dates always stay" },
            { name: "booking_form_field_ids", in: "body", type: "integer[]", required: false, desc: "The custom fields on the Guest Booking Form, in order. Replaces the list. Needs enable_guest_booking_form on" },
            { name: "guest_information_field_ids", in: "body", type: "integer[]", required: false, desc: "The Bio Form fields shown beside each guest. Replaces the list. Needs enable_guest_fields on" },
            { name: "show_guest_age", in: "body", type: "boolean", required: false, desc: "Show each guest's age with the guest information" },
            { name: "default_guest_status_id", in: "body", type: "integer", required: false, desc: "The Guest Status a guest starts with when added to an event without one being chosen: one of the Event Format's own. Left out: on create, Invited where the format uses it, otherwise its first Guest Status; on edit, it stays as it is while it's still one of the format's, otherwise the first. Can't be the cancellation Guest Status while guests can cancel." }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — returns the Event Format with its settings" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of charity_id" },
            { code: "422", cls: "response-4xx", desc: "A setting is invalid — errors lists each problem" }
          ])}
          ${endpointCard("GET", "/event_categories/field_options", "List the fields Event Formats can use", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation" },
            { name: "used_for", type: "string", required: true, desc: "<code>event_fields</code> (the form for creating an event), <code>booking_form</code> or <code>guest_information</code>. Ids are not interchangeable between them" },
            { name: "search", type: "string", required: false, desc: "Only fields whose name contains this" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list by name — each with field_class, id, name and field_data_type" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of charity_id" },
            { code: "404", cls: "response-4xx", desc: "An organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "used_for is missing or unknown" }
          ])}
          ${endpointCard("GET", "/event_categories/{id}", "Get an Event Format", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Format (Event Category) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Event Format with is_organisation_default, its settings, Guest Statuses, default_guest_status_id, project_ids, appointment settings, Add to Calendar email settings, default event_surveys, activity_tracker_id, event_fields, booking_form_field_ids, guest_information_field_ids and show_guest_age" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the owning organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" }
          ])}
          ${endpointCard("PATCH", "/event_categories/{id}", "Edit an Event Format", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Format (Event Category) ID" },
            { name: "name", in: "body", type: "string", required: false, desc: "New name" },
            { name: "guest_status_ids", in: "body", type: "integer[]", required: false, desc: "The organisation's Guest Statuses its events use, in order" },
            { name: "attendance_form_id", in: "body", type: "integer", required: false, desc: "The Survey (Story Category) used to record attendance, or null" },
            { name: "survey_kiosk_enabled", in: "body", type: "boolean", required: false, desc: "Self Check-in" },
            { name: "survey_kiosk_registration_enabled", in: "body", type: "boolean", required: false, desc: "Let new people register at Self Check-in" },
            { name: "enable_guest_fields", in: "body", type: "boolean", required: false, desc: "Guest fields" },
            { name: "enable_guest_booking_form", in: "body", type: "boolean", required: false, desc: "Guest booking form" },
            { name: "assign_guests_to_workers_setting", in: "body", type: "string", required: false, desc: "<code>default</code>, <code>skill</code> or <code>limit</code>" },
            { name: "suggest_shortened_address", in: "body", type: "boolean", required: false, desc: "Suggest a shortened address" },
            { name: "apply_shortened_address", in: "body", type: "boolean", required: false, desc: "Apply the shortened address" },
            { name: "enable_event_roles", in: "body", type: "boolean", required: false, desc: "Turn on Event Roles" },
            { name: "event_role_ids_for_event_managers_and_workers", in: "body", type: "integer[]", required: false, desc: "The organisation's Event Roles that Event Managers and Workers can have" },
            { name: "event_role_ids_for_guests", in: "body", type: "integer[]", required: false, desc: "The organisation's Event Roles that guests can have" },
            { name: "appointment_type", in: "body", type: "string", required: false, desc: "<code>one_to_one</code> (shown as Appointment), <code>group</code>, or null for Not an appointment" },
            { name: "default_length_minutes", in: "body", type: "integer", required: false, desc: "Usual length, in 5-minute steps up to 1440, or null" },
            { name: "preparation_minutes", in: "body", type: "integer", required: false, desc: "Preparation time before each appointment, 0–1440 (default 0)" },
            { name: "debrief_minutes", in: "body", type: "integer", required: false, desc: "Debrief time after each appointment, 0–1440 (default 0)" },
            { name: "send_add_to_calendar_email", in: "body", type: "boolean", required: false, desc: "Send an 'Add to Calendar' email to each guest added to an event of this format. Needs the organisation's email messaging turned on" },
            { name: "allow_guests_to_cancel", in: "body", type: "boolean", required: false, desc: "Let guests cancel from that email. Only kept while send_add_to_calendar_email is true" },
            { name: "cancellation_guest_status_id", in: "body", type: "integer", required: false, desc: "The Guest Status a guest who cancels is moved to: one of the Event Format's own. Required when allow_guests_to_cancel is true" },
            { name: "activity_tracker_id", in: "body", type: "integer", required: false, desc: "The Activity Tracker that counts the format's events: yours, the organisation's or one of its projects', or null" },
            { name: "new_activity_tracker_name", in: "body", type: "string", required: false, desc: "Creates an Activity Tracker with this name and uses it. Not with activity_tracker_id" },
            { name: "event_fields", in: "body", type: "object[]", required: false, desc: "The additional fields on the form for creating an event, in order: <code>[{ field_class, field_id, is_mandatory, choice, choice_value }]</code>. field_class is CustomField or RatioSet (a Dropdown); choice is single_choice, limited_choice (with choice_value) or unlimited_choice. Replaces the list; [] clears it. The name and dates always stay" },
            { name: "booking_form_field_ids", in: "body", type: "integer[]", required: false, desc: "The custom fields on the Guest Booking Form, in order. Replaces the list. Needs enable_guest_booking_form on" },
            { name: "guest_information_field_ids", in: "body", type: "integer[]", required: false, desc: "The Bio Form fields shown beside each guest. Replaces the list. Needs enable_guest_fields on" },
            { name: "show_guest_age", in: "body", type: "boolean", required: false, desc: "Show each guest's age with the guest information" },
            { name: "default_guest_status_id", in: "body", type: "integer", required: false, desc: "The Guest Status a guest starts with when added to an event without one being chosen: one of the Event Format's own. Left out: on create, Invited where the format uses it, otherwise its first Guest Status; on edit, it stays as it is while it's still one of the format's, otherwise the first. Can't be the cancellation Guest Status while guests can cancel." },
            { name: "is_organisation_default", in: "body", type: "boolean", required: false, desc: "true makes this the organisation's default Event Format, added to a project whenever events are turned on there (it moves from any other); false stops it being the default" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Edited — only the settings sent change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the owning organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "A setting is invalid, e.g. a length not in 5-minute steps" }
          ])}
          ${endpointCard("POST", "/event_categories/{id}/projects", "Add an Event Format to a project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Format (Event Category) ID" },
            { name: "project_id", type: "integer", required: true, desc: "A project in the same organisation; adding one also turns events on for it" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Added — status: added" },
            { code: "200", cls: "response-2xx", desc: "It was already added — status: already_added" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the owning organisation" },
            { code: "404", cls: "response-4xx", desc: "Event Format or project not found, or in an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "The project isn't in the Event Format's organisation" }
          ])}
          ${endpointCard("DELETE", "/event_categories/{id}/projects/{project_id}", "Remove an Event Format from a project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Format (Event Category) ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Removed — status: removed. Events already using it keep it" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the owning organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or the Event Format isn't added to the project" }
          ])}
          ${endpointCard("DELETE", "/event_categories/{id}", "Delete an Event Format", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Format (Event Category) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Deleted — returns id and message" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the owning organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "Has events or is added to projects — error gives the reason and counts" }
          ])}
        </div>
      </section>

      <!-- Guest Statuses -->
      <section class="section" id="guest-statuses">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Guest Statuses</h2>
        <div class="section-desc">
          <p>Guest Statuses (Event States in the API) say where a guest stands with an event, such as Invited, Attended or Cancelled. Each Event Format chooses which ones its events use, with <code>guest_status_ids</code>. Only an Organisation Admin can list or create an organisation's Guest Statuses.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/guest_statuses", "List Guest Statuses", true, [
            { name: "charity_id", type: "integer", required: false, desc: "Only this Organisation's Guest Statuses" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list — each with id, name, color and charity_id" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin (of charity_id, if given)" }
          ])}
          ${endpointCard("POST", "/guest_statuses", "Create a Guest Status", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation it belongs to" },
            { name: "name", in: "body", type: "string", required: true, desc: "Name, e.g. Arrived late" },
            { name: "color", in: "body", type: "string", required: false, desc: "A hex colour, e.g. #A5D6A7. Left out, it gets a random light one" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — returns the Guest Status" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of charity_id" },
            { code: "404", cls: "response-4xx", desc: "An organisation you are not in" },
            { code: "422", cls: "response-4xx", desc: "No name, or the colour isn't a hex colour" }
          ])}
        </div>
      </section>

      <!-- Event Roles -->
      <section class="section" id="event-roles">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Event Roles</h2>
        <div class="section-desc"><p>The role a guest or member of staff has at an event, such as Lead facilitator. An event only accepts the roles its Event Format offers.</p></div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/event_roles", "List Event Roles", true, [
            { name: "charity_id", in: "query", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Default 10, max 200" },
            { name: "last_synced_datetime", in: "query", type: "string", required: false, desc: "Only Event Roles changed since then" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>data</code>: each Event Role's <code>id</code>, <code>name</code> and <code>charity_id</code>, by name, in the paginated envelope" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" }
          ], "Any member of the organisation can list them.")}
          ${endpointCard("POST", "/event_roles", "Create an Event Role", true, [
            { name: "charity_id", in: "body", type: "integer", required: false, desc: "The organisation. Optional if you belong to only one" },
            { name: "name", in: "body", type: "string", required: true, desc: "Name, e.g. Lead facilitator" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The Event Role" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "An organisation you aren't in" },
            { code: "422", cls: "response-4xx", desc: "No name" }
          ], "Creates an Event Role as the <strong>Create an event role</strong> page does.")}
        </div>
      </section>

      <!-- Event Catalogues -->
      <section class="section" id="event-catalogues">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Event Catalogues</h2>
        <div class="section-desc">
          <p>An Event Catalogue is a public page listing an organisation's upcoming events that people can book onto, at its <code>public_url</code>, which can also be embedded on a website. It shows only events that haven't started, have a Signup Page and have their listing turned on, narrowed by its filters. Organisation Admins, Organisation Reporters and Project Managers can list and read catalogues; Organisation Admins and Project Managers can create and edit them.</p>
          <p>Contacts can also see a catalogue on their Contacts' Portal. Each project decides who: every Contact enrolled in the project, or only the Contacts ticked. The project's Project Managers and the organisation's Admins can change it.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/event_catalogues", "List an organisation's Event Catalogues", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list by name — each with filters and public_url" },
            { code: "403", cls: "response-4xx", desc: "You can't see this organisation's catalogues" },
            { code: "404", cls: "response-4xx", desc: "Organisation not found, or you are not in it" }
          ])}
          ${endpointCard("GET", "/event_catalogues/{id}", "Get an Event Catalogue", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Catalogue ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The catalogue, with upcoming_events_count" },
            { code: "403", cls: "response-4xx", desc: "You can't see this organisation's catalogues" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" }
          ])}
          ${endpointCard("POST", "/event_catalogues", "Create an Event Catalogue", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation that will own it" },
            { name: "name", type: "string", required: true, desc: "e.g. Drop-ins" },
            { name: "filters", type: "object", required: false, desc: "project_ids, event_category_ids, user_ids, beneficiary_ids, event_types, date_from" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — returns the catalogue with its public_url" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin or Project Manager" },
            { code: "422", cls: "response-4xx", desc: "errors lists every problem" }
          ])}
          ${endpointCard("PATCH", "/event_catalogues/{id}", "Edit an Event Catalogue", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Catalogue ID" },
            { name: "name", type: "string", required: false, desc: "Give only what changes" },
            { name: "filters", type: "object", required: false, desc: "Replaces all its filters" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Updated — the public_url stays the same" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin or Project Manager" },
            { code: "404", cls: "response-4xx", desc: "Not found, or belongs to an organisation you are not in" }
          ])}
          ${endpointCard("GET", "/event_catalogues/{id}/projects/{project_id}/access", "Get who can see an Event Catalogue in a project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Catalogue ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "mode (every_enrolled or specific) and the ticked contact_ids" },
            { code: "404", cls: "response-4xx", desc: "Not found, or the catalogue doesn't show this project's events" }
          ])}
          ${endpointCard("PATCH", "/event_catalogues/{id}/projects/{project_id}/access", "Change who can see an Event Catalogue in a project", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Event Catalogue ID" },
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "mode", type: "string", required: false, desc: "every_enrolled (drops the ticks) or specific" },
            { name: "add_contact_ids", type: "array", required: false, desc: "Contacts in the project to tick, under specific" },
            { name: "remove_contact_ids", type: "array", required: false, desc: "Contacts to untick" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Who can now see it" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Manager of the project or an Organisation Admin" },
            { code: "422", cls: "response-4xx", desc: "e.g. a Contact who isn't in the project, or ticks under every_enrolled" }
          ])}
        </div>
      </section>

      <!-- Contacts' Portal -->
      <section class="section" id="contacts-portal">
        <div class="section-eyebrow">Events</div>
        <h2 class="section-title">Contacts' Portal</h2>
        <div class="section-desc">
          <p>Each Contact has their own link to the Contacts' Portal, where they see the Event Catalogues their project lets them see and book onto events. These endpoints do what a project's Portal Links page does: list the Contacts who can see at least one Event Catalogue, and send them their link by email or SMS. The link itself is never returned, because it signs the Contact in to their Portal.</p>
          <p>To give a Contact Portal access, first let them see an Event Catalogue (<code>PATCH /event_catalogues/{id}/projects/{project_id}/access</code>), then send them their link. Project Managers, Reporters and Organisation Admins and Reporters can list; only Project Managers and Organisation Admins can send.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/projects/{project_id}/portal_links", "List Contacts' Portal links in a project", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Each Contact's link_status (active, deactivated or none), last_sent_at, last_sent_channel, can_email and can_sms" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Manager or Reporter of the project, or an Organisation Admin or Reporter" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/projects/{project_id}/portal_links/send", "Send Contacts their Portal link", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "Project ID" },
            { name: "contact_ids", type: "array", required: true, desc: "Contacts in the project who can see an Event Catalogue" },
            { name: "channel", type: "string", required: true, desc: "email or sms" }
          ], [
            { code: "200", cls: "response-2xx", desc: "sent (how many) and skipped (names of Contacts with no email address or mobile number)" },
            { code: "403", cls: "response-4xx", desc: "Not a Project Manager of the project or an Organisation Admin" },
            { code: "422", cls: "response-4xx", desc: "e.g. a Contact who can't see any Event Catalogue yet, or none can receive it" }
          ])}
        </div>
      </section>

      <!-- Guidance Panels -->
      <section class="section" id="guidance-panels">
        <div class="section-eyebrow">Site content</div>
        <h2 class="section-title">Guidance Panels</h2>
        <div class="section-desc">
          <p>A Guidance Panel is the Show/Hide Guidance introduction at the top of a Manage page, such as Manage Events or Manage Contact Groups: an eyebrow, a one-line headline, 2 to 5 points that each start with a short bold lead, the sentence shown to people who can't use the page's main button, a <strong>Learn more</strong> link to the page's article in the Makerble User Guide, and an optional Vimeo video. Panels are the same for every Organisation.</p>
          <p><strong>Who can use these endpoints:</strong> only Makerble staff with System Access, with their own <code>X-User-Email</code> and <code>X-User-Token</code>. Anyone else, an API key and a connected app all get <code>403</code>. The same changes can be made in Site Overview › Guidance Panels, and every change, wherever it is made, is kept as a version that can be seen and restored.</p>
          <p><strong>Rules:</strong> a headline of at most 80 characters; 2 to 5 points, each with a <code>lead</code> (up to 40 characters) and <code>text</code> (up to 200); a <code>user_guide_url</code> in the Makerble User Guide (<code>https://makerble.atlassian.net/wiki/spaces/MCPD/…</code>); and a <code>vimeo_url</code> that is empty or one of <code>https://vimeo.com/&lt;id&gt;</code>, <code>https://vimeo.com/&lt;id&gt;/&lt;hash&gt;</code> (unlisted) or <code>https://player.vimeo.com/video/&lt;id&gt;?h=&lt;hash&gt;</code>.</p>
          <p><strong>Animation storyboard:</strong> when there is no Vimeo link, a panel can show a looping animation of Makerble building blocks, drawn in the page's module colour from its <code>storyboard</code>. A storyboard has an <code>archetype</code> (<code>assemble</code>, <code>flow</code>, <code>journey</code> or <code>concept</code>), <code>loop_seconds</code> (4 to 20), <code>alt</code> (10 to 250 characters describing the animation for screen readers) and 1 to 24 <code>steps</code>. An <code>appear</code> step puts a <code>block</code> on the stage (<code>top_bar</code>, <code>sidebar_item</code>, <code>table_row</code>, <code>card</code>, <code>button</code>, <code>field</code>, <code>chip</code>, <code>avatar</code>, <code>chart_bar</code>, which needs a <code>value</code> from 0 to 100, <code>cell</code>, <code>timeline_item</code> or <code>calendar_event</code>), with an optional <code>id</code> and <code>text</code> (up to 40 characters). <code>move_cursor</code>, <code>click</code>, <code>highlight</code>, <code>check</code>, <code>type</code> (into a <code>field</code>) and <code>swap</code> (new <code>text</code>) act on the block whose <code>id</code> is their <code>target</code>; <code>cut</code> clears the stage for the next scene. For a <code>journey</code>, where one piece of data turns up on page after page by itself: <code>frame</code>, a scene's first step, draws the scene as a simplified page captioned with its <code>text</code> (<code>register</code>, <code>profile</code>, <code>table</code>, <code>web_page</code>, <code>calendar</code> or <code>compare</code>); <code>carry</code> lifts its <code>target</code> and, after the next <code>cut</code>, flies it onto the block whose <code>id</code> is its <code>to</code>; <code>zoom</code> scales in on its <code>target</code> for two beats, then back out. The <code>cell</code> (a tickable Register cell), <code>timeline_item</code> and <code>calendar_event</code> blocks (whose <code>value</code> is the weekday, 1 to 5) belong to those pages, and an <code>avatar</code>, <code>table_row</code>, <code>card</code> or <code>timeline_item</code> can show a <code>face</code> from 1 to 5, one of the Makerble avatars. An <code>icon</code> block shows one of twelve named icons beside its <code>text</code> (its <code>icon</code> is <code>pin</code>, <code>map</code>, <code>calendar</code>, <code>clock</code>, <code>document</code>, <code>chart</code>, <code>people</code>, <code>home</code>, <code>envelope</code>, <code>phone</code>, <code>star</code> or <code>heart</code>), for a concept's metaphor. A chip, card or row shows a tick box only if a <code>check</code> step ticks it. People who turn off motion see the last frame. The response's <code>visual</code> is <code>storyboard</code> while one is showing.</p>
          <p><strong>Illustration storyboards:</strong> instead of blocks, a storyboard can name an <code>illustration</code>, one of the flat drawings of a feature's screens listed by <code>GET /guidance_panels/illustrations</code>, and animate its parts across scenes. <code>appear</code> shows a <code>part</code> with a <code>motion</code> (<code>fade</code>, <code>rise</code>, <code>lift</code> or <code>pop</code>); <code>move_cursor</code> (optional <code>seconds</code>), <code>click</code>, <code>highlight</code> and <code>zoom</code> act on a part; <code>type</code> and <code>swap</code> fill in a <code>field</code> part; <code>scroll</code> moves a <code>scroll</code> part <code>to</code> 0 (top) or 1 (bottom) over <code>seconds</code>; and <code>scene</code> moves to another <code>illustration</code> with a <code>cut</code>, <code>fade</code> or <code>slide</code> (whose <code>moving</code> part slides out left and in from the right while the header stays put). Any storyboard can time its steps with <code>at</code> (seconds from the start of the loop, on every step or none) and set <code>hold_seconds</code> (2 to 8). An illustration storyboard can also push the <code>camera</code> in slowly, and <code>crop</code> its first illustration for the small Intro panel; announcements play it uncropped. It may run up to 40 seconds, 40 steps and 12,000 characters.</p>
          <p><strong>End card:</strong> any storyboard can end on a call to action with <code>end_card: { headline, button }</code>, such as "Make your events bookable" and "+ Create an Event Catalogue". The headline must start with "Make your", and each is up to 40 characters; the player adds "on Makerble". It shows after the last step and holds for <code>hold_seconds</code> (3 by default) before the loop restarts. Its button is part of the picture: set <code>visual_deep_link</code> to make the whole animation, video or image open the feature.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/guidance_panels", "List the Guidance Panels", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of panels, by page name" },
            { code: "403", cls: "response-4xx", desc: "No System Access, or called with an API key or connected app" }
          ])}
          ${endpointCard("GET", "/guidance_panels/illustrations", "List the illustrations an animation can play", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of illustrations: each one's <code>name</code>, <code>view_box</code> and <code>parts</code>, each a <code>{name, kind}</code> where kind is <code>part</code>, <code>field</code> or <code>scroll</code>" },
            { code: "403", cls: "response-4xx", desc: "No System Access" }
          ])}
          ${endpointCard("GET", "/guidance_panels/{key}", "Get a Guidance Panel and its recent changes", true, [
            { name: "key", in: "path", type: "string", required: true, desc: "The panel's key, e.g. <code>events</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The panel, with its last 10 versions: who, when, and what changed from what to what, the feature tour it offers (<code>feature_tour_id</code>, <code>feature_tour_name</code>), and <code>icon_url</code>, its uploaded icon or <code>null</code>" },
            { code: "403", cls: "response-4xx", desc: "No System Access" },
            { code: "404", cls: "response-4xx", desc: "No panel with that key" }
          ])}
          ${endpointCard("PATCH", "/guidance_panels/{key}", "Change a Guidance Panel's wording, video or animation", true, [
            { name: "key", in: "path", type: "string", required: true, desc: "The panel's key, e.g. <code>events</code>" },
            { name: "guidance_panel[eyebrow]", in: "body", type: "string", required: false, desc: "e.g. Makerble® Events" },
            { name: "guidance_panel[headline]", in: "body", type: "string", required: false, desc: "One line, at most 80 characters" },
            { name: "guidance_panel[points]", in: "body", type: "array", required: false, desc: "2 to 5 <code>{lead, text}</code>, in order; replaces the whole list" },
            { name: "guidance_panel[staff_text]", in: "body", type: "string", required: false, desc: "Shown instead of the main action to people who can't use it" },
            { name: "guidance_panel[user_guide_url]", in: "body", type: "string", required: false, desc: "A page in the Makerble User Guide" },
            { name: "guidance_panel[vimeo_url]", in: "body", type: "string", required: false, desc: "A Vimeo link, or empty to show the page's own image or animation" },
            { name: "guidance_panel[visual_deep_link]", in: "body", type: "string", required: false, desc: "Where clicking the animation, video or image goes: a name from <code>GET /deep_links</code>, usually the feature's create link; null for none" },
            { name: "guidance_panel[storyboard]", in: "body", type: "object", required: false, desc: "The animation shown when there is no Vimeo link (see above), or <code>null</code> to remove it" },
            { name: "guidance_panel[icon]", in: "body", type: "file", required: false, desc: "An SVG, PNG or WebP icon, up to 500 KB, shown beside the eyebrow in place of the coloured square. Send the request as <code>multipart/form-data</code>" },
            { name: "guidance_panel[remove_icon]", in: "body", type: "boolean", required: false, desc: "<code>true</code> takes the icon away, so the coloured square shows again" },
            { name: "guidance_panel[feature_tour_id]", in: "body", type: "integer", required: false, desc: "The feature tour this Intro offers with \"Take the tour\", or <code>null</code> for none. Any other tour pointing here is unlinked and named in <code>notices</code>. Refused when the tour is live and another live tour is already on this Intro" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed panel and its last 10 versions; the page shows the change from its next load" },
            { code: "403", cls: "response-4xx", desc: "No System Access" },
            { code: "404", cls: "response-4xx", desc: "No panel with that key" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
        </div>
      </section>

      <!-- Autopilot Next Steps (CP-9446) -->
      <section class="section" id="autopilot-next-steps">
        <div class="section-eyebrow">Site content</div>
        <h2 class="section-title">Autopilot Next Steps</h2>
        <div class="section-desc">
          <p>When someone saves a draft that Autopilot made, Autopilot suggests up to three next steps under its reply: for example <strong>Create a Signup Page</strong> after a Contact Form, or <strong>Send it automatically</strong> after a Survey. These settings decide which next steps are offered, in order of <code>position</code>; the AI never chooses them. Each has <code>after</code> (the kind of draft it follows: <code>contact_form</code>, <code>survey</code>, <code>event</code> or <code>checklist</code>), <code>suggest</code> (the key of the Intro of the feature it suggests), <code>maker</code> (the Autopilot maker that builds it), <code>label</code> (the button, up to 40 characters), <code>ask</code> (the message the button sends, up to 500 characters; <code>{name}</code> and <code>{id}</code> are the saved draft's, and <code>{id}</code> is required), <code>why</code> (the reason Autopilot is given; the user doesn't see it), <code>conditions</code> (checks that must all pass) and <code>active</code>.</p>
          <p><strong>Who can use these endpoints:</strong> only Makerble staff with System Access at Admin level, with their own <code>X-User-Email</code> and <code>X-User-Token</code>. Anyone else, an API key and a connected app all get <code>403</code>. The same changes can be made in Site Overview › AI Agents › Autopilot next steps, and every change is kept as a version.</p>
          ${endpointCard("GET", "/autopilot_next_steps", "List the Autopilot next steps", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of next steps, in the order Autopilot offers them" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level, or called with an API key or connected app" }
          ])}
          ${endpointCard("GET", "/autopilot_next_steps/options", "List what a next step's settings may hold", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>after</code> (the kinds of draft), <code>makers</code>, and <code>conditions</code> for each kind" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level" }
          ])}
          ${endpointCard("GET", "/autopilot_next_steps/{id}", "Get an Autopilot next step", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The next step's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The next step" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level" },
            { code: "404", cls: "response-4xx", desc: "No next step with that ID" }
          ])}
          ${endpointCard("POST", "/autopilot_next_steps", "Add an Autopilot next step", true, [
            { name: "autopilot_next_step[after]", in: "body", type: "string", required: true, desc: "<code>contact_form</code>, <code>survey</code>, <code>event</code> or <code>checklist</code>" },
            { name: "autopilot_next_step[suggest]", in: "body", type: "string", required: true, desc: "The key of the suggested feature's Intro, e.g. <code>sign_up_pages</code>" },
            { name: "autopilot_next_step[maker]", in: "body", type: "string", required: true, desc: "One of <code>options.makers</code>, e.g. <code>FormMaker</code>" },
            { name: "autopilot_next_step[label]", in: "body", type: "string", required: true, desc: "The button, up to 40 characters" },
            { name: "autopilot_next_step[ask]", in: "body", type: "string", required: true, desc: "What the button sends; must include <code>{id}</code>" },
            { name: "autopilot_next_step[why]", in: "body", type: "string", required: true, desc: "Why it is a good next step, for Autopilot" },
            { name: "autopilot_next_step[conditions]", in: "body", type: "array", required: false, desc: "Names from <code>options.conditions</code> for this <code>after</code>" },
            { name: "autopilot_next_step[position]", in: "body", type: "integer", required: false, desc: "Lower is offered first" },
            { name: "autopilot_next_step[active]", in: "body", type: "boolean", required: false, desc: "<code>false</code> stops it being offered" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The next step that was added" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("PATCH", "/autopilot_next_steps/{id}", "Change an Autopilot next step", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The next step's ID" },
            { name: "autopilot_next_step[...]", in: "body", type: "object", required: false, desc: "Any of the settings above; only those given change" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed next step" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level" },
            { code: "404", cls: "response-4xx", desc: "No next step with that ID" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("DELETE", "/autopilot_next_steps/{id}", "Delete an Autopilot next step", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The next step's ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted; Autopilot stops offering it straight away" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Admin level" },
            { code: "404", cls: "response-4xx", desc: "No next step with that ID" }
          ])}
        </div>
      </section>

      <!-- Autopilot Welcome Messages (CP-9537) -->
      <section class="section" id="autopilot-welcome-messages">
        <div class="section-eyebrow">Site content</div>
        <h2 class="section-title">Autopilot Welcome Messages</h2>
        <div class="section-desc">
          <p>The headline and byline at the top of the Autopilot New Chat page, for example <strong>What would you like to get done?</strong> over <strong>Ask a question, create something new, or get more from your work on Makerble.</strong> Each person sees one of the messages that are on (<code>active</code>), and it stays the same for them all day; with none on, everyone sees that default. Each has <code>headline</code> (up to 120 characters), <code>byline</code> (up to 200, optional), <code>position</code> (the order in Site Overview) and <code>active</code>. <code>{time_of_day}</code> in either line shows as "this morning", "this afternoon" or "this evening" in the reader's own time; it is the only token allowed.</p>
          <p><strong>Who can use these endpoints:</strong> only Makerble staff with System Access at Marketing or Admin level, with their own <code>X-User-Email</code> and <code>X-User-Token</code>. Anyone else, an API key and a connected app all get <code>403</code>. The same changes can be made in Site Overview › AI Agents › Autopilot welcome messages, and every change is kept as a version.</p>
          ${endpointCard("GET", "/autopilot_welcome_messages", "List the Autopilot welcome messages", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of welcome messages, in position order" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level, or called with an API key or connected app" }
          ])}
          ${endpointCard("GET", "/autopilot_welcome_messages/{id}", "Get an Autopilot welcome message", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The welcome message's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The welcome message" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No welcome message with that ID" }
          ])}
          ${endpointCard("POST", "/autopilot_welcome_messages", "Add an Autopilot welcome message", true, [
            { name: "autopilot_welcome_message[headline]", in: "body", type: "string", required: true, desc: "Up to 120 characters, e.g. <code>What would you like to get done {time_of_day}?</code>" },
            { name: "autopilot_welcome_message[byline]", in: "body", type: "string", required: false, desc: "Up to 200 characters" },
            { name: "autopilot_welcome_message[position]", in: "body", type: "integer", required: false, desc: "The order in Site Overview" },
            { name: "autopilot_welcome_message[active]", in: "body", type: "boolean", required: false, desc: "<code>false</code> stops it being shown" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The welcome message that was added" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("PATCH", "/autopilot_welcome_messages/{id}", "Change an Autopilot welcome message", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The welcome message's ID" },
            { name: "autopilot_welcome_message[...]", in: "body", type: "object", required: false, desc: "Any of the settings above; only those given change" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed welcome message" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No welcome message with that ID" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("DELETE", "/autopilot_welcome_messages/{id}", "Delete an Autopilot welcome message", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The welcome message's ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted; the New Chat page stops showing it straight away" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No welcome message with that ID" }
          ])}
        </div>
      </section>

      <!-- Autopilot Example Prompts (CP-9537) -->
      <section class="section" id="autopilot-example-prompts">
        <div class="section-eyebrow">Site content</div>
        <h2 class="section-title">Autopilot Example Prompts</h2>
        <div class="section-desc">
          <p>The suggested questions Autopilot offers as buttons on its New Chat page and in an empty chat window, for example <strong>Find quiet participants</strong>, which sends <strong>Which participants haven't attended an event recently?</strong> Each person is offered up to three (four in the chat window) of the prompts that are on (<code>active</code>) and aimed at them, the same ones all day. Each has <code>name</code> (the button, up to 80 characters), <code>prompt</code> (what it sends, up to 1000), <code>context</code> (notes for whoever edits it), <code>category</code> (<code>find_out</code>, <code>create</code> or <code>improve</code>, optional), <code>user_roles</code>, <code>component_ids</code>, <code>position</code>, <code>active</code> and <code>usage_count</code> (how many chats have been started from it).</p>
          <p><strong>Who sees a prompt:</strong> with no <code>user_roles</code> it is aimed at everyone; with some, at anyone who holds at least one of them in their organisation. With <code>component_ids</code>, an organisation that has a contract or order sees it only if one of those components is in its current contracts or its orders. <code>GET /autopilot_example_prompts/options</code> lists the categories, the user roles (each with its key and its name in Makerble), the components, the kinds of attached file and the makers.</p>
          <p><strong>Prompts for an attached file:</strong> a prompt with <code>attachment_kinds</code> (<code>spreadsheet</code>, <code>document</code> for a PDF or Word file, or <code>image</code>) is offered above the chat box once someone attaches that kind of file, up to two at a time, instead of in a new chat. Give <code>maker</code> (e.g. <code>ImportMaker</code>) when it asks for one: it is then offered only to people who can use that maker, and on its own when the chat has just named it.</p>
          <p><strong>Who can use these endpoints:</strong> only Makerble staff with System Access at Marketing or Admin level, with their own <code>X-User-Email</code> and <code>X-User-Token</code>. Anyone else, an API key and a connected app all get <code>403</code>. The same changes can be made in Site Overview › AI Agents › Autopilot example prompts, and every change is kept as a version.</p>
          ${endpointCard("GET", "/autopilot_example_prompts", "List the Autopilot example prompts", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of example prompts, in position order" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level, or called with an API key or connected app" }
          ])}
          ${endpointCard("GET", "/autopilot_example_prompts/options", "List what an example prompt's settings may hold", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>categories</code>, <code>user_roles</code> and <code>attachment_kinds</code> (each a <code>key</code> and <code>label</code>), <code>components</code> (each an <code>id</code> and <code>name</code>) and <code>makers</code> (names)" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" }
          ])}
          ${endpointCard("GET", "/autopilot_example_prompts/{id}", "Get an Autopilot example prompt", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The example prompt's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The example prompt" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No example prompt with that ID" }
          ])}
          ${endpointCard("POST", "/autopilot_example_prompts", "Add an Autopilot example prompt", true, [
            { name: "autopilot_example_prompt[name]", in: "body", type: "string", required: true, desc: "The button, up to 80 characters, e.g. <code>Find quiet participants</code>" },
            { name: "autopilot_example_prompt[prompt]", in: "body", type: "string", required: true, desc: "What the button sends to Autopilot, up to 1000 characters" },
            { name: "autopilot_example_prompt[context]", in: "body", type: "string", required: false, desc: "Notes for whoever edits the prompt" },
            { name: "autopilot_example_prompt[category]", in: "body", type: "string", required: false, desc: "<code>find_out</code>, <code>create</code> or <code>improve</code>; empty for none" },
            { name: "autopilot_example_prompt[user_roles]", in: "body", type: "array", required: false, desc: "Keys from <code>options.user_roles</code>; empty means everyone" },
            { name: "autopilot_example_prompt[component_ids]", in: "body", type: "array", required: false, desc: "IDs from <code>options.components</code>; empty means any organisation" },
            { name: "autopilot_example_prompt[attachment_kinds]", in: "body", type: "array", required: false, desc: "<code>spreadsheet</code>, <code>document</code> or <code>image</code>: offers it when that kind of file is attached; empty means in a new chat" },
            { name: "autopilot_example_prompt[maker]", in: "body", type: "string", required: false, desc: "For an attached file, the maker it asks for, from <code>options.makers</code>; empty for none" },
            { name: "autopilot_example_prompt[position]", in: "body", type: "integer", required: false, desc: "The order in Site Overview" },
            { name: "autopilot_example_prompt[active]", in: "body", type: "boolean", required: false, desc: "<code>false</code> stops it being offered" }
          ], [
            { code: "201", cls: "response-2xx", desc: "The example prompt that was added" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("PATCH", "/autopilot_example_prompts/{id}", "Change an Autopilot example prompt", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The example prompt's ID" },
            { name: "autopilot_example_prompt[...]", in: "body", type: "object", required: false, desc: "Any of the settings above; only those given change. <code>user_roles: []</code> or <code>component_ids: []</code> aims it at everyone again" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed example prompt" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No example prompt with that ID" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
          ${endpointCard("DELETE", "/autopilot_example_prompts/{id}", "Delete an Autopilot example prompt", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The example prompt's ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted; Autopilot stops offering it straight away. Chats started from it are kept" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No example prompt with that ID" }
          ])}
        </div>
      </section>

      <!-- Autopilot Maker Cards (CP-9537) -->
      <section class="section" id="autopilot-maker-cards">
        <div class="section-eyebrow">Site content</div>
        <h2 class="section-title">Autopilot Maker Cards</h2>
        <div class="section-desc">
          <p>The cards for each maker Autopilot can hand over to (SurveyMaker, SpaceMaker and so on) on its New Chat page, in name order. Each person sees the cards for the makers they may use that are aimed at them, four at a time with arrows to page through the rest. Each card has <code>name</code> and <code>maker_name</code> (the maker, which can't be changed here), <code>user_description</code> (one sentence under the name, up to 120 characters), <code>icon</code> (a Font Awesome 4 icon name without the <code>fa-</code> prefix, e.g. <code>list-alt</code>), <code>icon_image_url</code> (an uploaded icon shown instead of <code>icon</code>), <code>starter_prompt</code> (what the card sends to Autopilot; the maker's name when empty), <code>menu_module</code> and <code>menu_tint</code> (the Create menu section whose colour the card takes, and that colour), <code>user_roles</code> and <code>component_ids</code>.</p>
          <p><strong>Who sees a card:</strong> with no <code>user_roles</code> it is aimed at everyone; with some, at anyone who holds at least one of them in their organisation. With <code>component_ids</code>, an organisation that has a contract or order sees it only if one of those components is in its current contracts or its orders. A card only hides or shows a suggestion: it never changes who may use a maker. <code>GET /autopilot_maker_cards/options</code> lists the Create menu sections (each with its colour), the user roles (each with its key and its name in Makerble) and the components.</p>
          <p>There is one card for each maker, so there is no create or delete. <strong>Who can use these endpoints:</strong> only Makerble staff with System Access at Marketing or Admin level, with their own <code>X-User-Email</code> and <code>X-User-Token</code>. Anyone else, an API key and a connected app all get <code>403</code>. The same changes can be made in Site Overview › AI Agents › Autopilot maker cards, and every change is kept as a version.</p>
          ${endpointCard("GET", "/autopilot_maker_cards", "List the Autopilot Maker Cards", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of Maker Cards, in name order" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level, or called with an API key or connected app" }
          ])}
          ${endpointCard("GET", "/autopilot_maker_cards/options", "List what a Maker Card's settings may hold", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>menu_modules</code> (each a <code>key</code>, <code>label</code> and <code>tint</code>), <code>user_roles</code> (each a <code>key</code> and <code>label</code>) and <code>components</code> (each an <code>id</code> and <code>name</code>)" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" }
          ])}
          ${endpointCard("GET", "/autopilot_maker_cards/{id}", "Get an Autopilot Maker Card", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Maker Card's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Maker Card" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No Maker Card with that ID" }
          ])}
          ${endpointCard("PATCH", "/autopilot_maker_cards/{id}", "Change an Autopilot Maker Card", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The Maker Card's ID" },
            { name: "autopilot_maker_card[user_description]", in: "body", type: "string", required: false, desc: "One sentence under the maker's name, up to 120 characters" },
            { name: "autopilot_maker_card[icon]", in: "body", type: "string", required: false, desc: "A Font Awesome 4 icon name without the <code>fa-</code> prefix" },
            { name: "autopilot_maker_card[starter_prompt]", in: "body", type: "string", required: false, desc: "What the card sends to Autopilot; empty for the maker's name" },
            { name: "autopilot_maker_card[menu_module]", in: "body", type: "string", required: false, desc: "A key from <code>options.menu_modules</code>; the card takes that section's colour" },
            { name: "autopilot_maker_card[user_roles]", in: "body", type: "array", required: false, desc: "Keys from <code>options.user_roles</code>; empty means everyone" },
            { name: "autopilot_maker_card[component_ids]", in: "body", type: "array", required: false, desc: "IDs from <code>options.components</code>; empty means any organisation" },
            { name: "autopilot_maker_card[icon_image]", in: "body", type: "file", required: false, desc: "<code>multipart/form-data</code> only: a PNG, JPEG, WebP or SVG of 1 MB at most, shown instead of <code>icon</code>" },
            { name: "autopilot_maker_card[remove_icon_image]", in: "body", type: "boolean", required: false, desc: "<code>true</code> removes the uploaded icon image" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The changed Maker Card. Only the settings given change; a blank one is cleared" },
            { code: "403", cls: "response-4xx", desc: "Not System Access at Marketing or Admin level" },
            { code: "404", cls: "response-4xx", desc: "No Maker Card with that ID" },
            { code: "422", cls: "response-4xx", desc: "A rule was broken: every message is in <code>errors</code>" }
          ])}
        </div>
      </section>

      <!-- API keys -->
      <section class="section" id="api-keys">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">API keys</h2>
        <div class="section-desc">
          <p>An API key lets a custom integration call the API for one Organisation without using a person's own token. An Organisation Admin creates one in Makerble under <strong>Data In &amp; Out → Integrations → API keys</strong>, or with <code>POST /api_keys</code> below. The key itself (<code>mk_live_…</code>) is shown only once, when it is created.</p>
          <p><strong>Using a key:</strong> send <code>Authorization: Bearer mk_live_…</code> on every request. The key acts as the colleague chosen when it was created: it can see and do only what they can, in its Organisation only. It can call the same endpoints as a connected app (OAuth); any other answers <code>403</code> with <code>not_available_to_connected_apps</code>. A revoked key, or one whose colleague has left the Organisation, gets <code>401</code>. Calls made with an Organisation's API keys count towards its monthly API usage.</p>
          <p><strong>Which endpoints a key can call:</strong> an Organisation API key is limited to one Organisation, so it can only call endpoints that have been checked to return that Organisation's data and nothing else. Those are listed below. Any other endpoint answers <code>403</code> with <code>not_available_to_connected_apps</code>, even when the same request works with a person's <code>X-User-Email</code> and <code>X-User-Token</code>. A person's own token can call every endpoint, and sees everything that person can see in every Organisation they belong to. More endpoints are added to this list as they are checked; if you need one that isn't here, contact Makerble support.</p>
          <details class="api-key-endpoints">
            <summary>Endpoints an Organisation API key or connected app can call (74)</summary>
            <ul style="list-style:none;padding-left:0;margin-top:12px">
              <li><span class="method-badge method-GET">GET</span> <code>/access_logs</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/audit_trail</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiaries</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/beneficiaries</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiaries/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiaries/advanced_custom_fields</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiaries/impact_box_data</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiary_categories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiary_categories/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiary_categories/current_fields</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiary_types</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/beneficiary_types_categories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/calendar_feeds</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/calendar_feeds</code></li>
              <li><span class="method-badge method-DELETE">DELETE</span> <code>/calendar_feeds/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/calendar_feeds/{id}</code></li>
              <li><span class="method-badge method-PATCH">PATCH</span> <code>/calendar_feeds/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/cases</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/cases</code></li>
              <li><span class="method-badge method-PATCH">PATCH</span> <code>/cases/{id}</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/cases/{id}/close</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/cases/{id}/reopen</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/cases_stories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/changes</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/charities</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/charities/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/custom_field_categories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/custom_fields</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/draft_stories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/event_categories</code></li>
              <li><span class="method-badge method-DELETE">DELETE</span> <code>/event_categories/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/health</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/indicators</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/indicators/{id}</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/indicators/create_v2</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/media_items</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/outcome_indicators</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/outcomes</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/outcomes/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/project_beneficiaries</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/project_story_categories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/project_story_categories/{project_story_category_id}/survey_links</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/project_story_categories/{project_story_category_id}/survey_links</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/project_story_categories/{project_story_category_id}/survey_waves</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/projects</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/projects/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/projects_beneficiaries_cases</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/ratio_set_choiceables</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/ratio_sets</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/referral_link_details/{id}/definition</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/scale_indicator_choices</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/stories</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/stories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/stories/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/stories/{id}/attachments</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/stories/attachments</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/stories/create2</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_beneficiaries</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_categories</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_categories/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_categories/{id}/verdicts</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_change_beneficiaries</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_changes</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_indicator_beneficiaries</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/story_indicators</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/sub_ratios</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/sub_ratios/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/users</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/users/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/users/permissions</code></li>
              <li><span class="method-badge method-PATCH">PATCH</span> <code>/users/update_information</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/versions</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/versions/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/webhook_endpoints</code></li>
              <li><span class="method-badge method-POST">POST</span> <code>/webhook_endpoints</code></li>
              <li><span class="method-badge method-DELETE">DELETE</span> <code>/webhook_endpoints/{id}</code></li>
              <li><span class="method-badge method-GET">GET</span> <code>/webhook_endpoints/{id}</code></li>
            </ul>
          </details>
          <p><strong>Managing keys:</strong> only the Organisation's admins can list, create and revoke its keys, and only with their own <code>X-User-Email</code> and <code>X-User-Token</code>: an API key, an AI assistant link or a connected app can't create or revoke keys.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/api_keys", "List an Organisation's API keys", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of keys, including revoked ones, without secrets" },
            { code: "403", cls: "response-4xx", desc: "Not an admin of this Organisation, or called with an API key or connected app" }
          ])}
          ${endpointCard("POST", "/api_keys", "Create an API key", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "api_key[name]", in: "body", type: "string", required: true, desc: "What the key is for" },
            { name: "api_key[user_id]", in: "body", type: "integer", required: true, desc: "The colleague the key acts as (a User in the Organisation)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — includes the key in secret, shown only this once" },
            { code: "403", cls: "response-4xx", desc: "Not an admin of this Organisation" },
            { code: "422", cls: "response-4xx", desc: "No name, or the user isn't a colleague in the Organisation" }
          ])}
          ${endpointCard("GET", "/api_keys/{id}", "Get an API key", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "API key ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The key, without its secret" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not an admin of its Organisation" }
          ])}
          ${endpointCard("DELETE", "/api_keys/{id}", "Revoke an API key", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "API key ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The revoked key: it stops working at once, and this can't be undone" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not an admin of its Organisation" }
          ])}
        </div>
      </section>

      <!-- AI assistant link -->
      <section class="section" id="ai-assistant-link">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">AI assistant link</h2>
        <div class="section-desc">
          <p>Your own link for connecting an AI assistant such as Claude or ChatGPT to Makerble through the <a href="https://mcp.makerble.com/connect">Makerble MCP</a>. In Makerble it is under <strong>User Settings → AI assistants</strong>. You choose which Organisation it is billed to: every call an assistant makes with it counts towards that Organisation's monthly API usage.</p>
          <p><strong>What the link can do:</strong> it acts as you, with everything you can see and do in Makerble, so every MCP tool works. It can't create, list or revoke API keys, and can't change your email address or password (<code>403</code> with <code>not_available_to_ai_assistants</code>). It stops working when you turn it off, get a new one, or leave the Organisation it is billed to.</p>
          <p>These endpoints need your own <code>X-User-Email</code> and <code>X-User-Token</code>: an API key, an AI assistant link or a connected app gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/ai_assistant_link", "Read your AI assistant link", true, [], [
            { code: "200", cls: "response-2xx", desc: "Your link without its secret (or null), and the Organisations you can bill it to" }
          ])}
          ${endpointCard("POST", "/ai_assistant_link", "Get a new AI assistant link", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation the link's API usage is billed to (one you work in)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — includes the link in url, shown only this once. Any earlier link stops working" },
            { code: "422", cls: "response-4xx", desc: "Not an Organisation you work in" }
          ])}
          ${endpointCard("DELETE", "/ai_assistant_link", "Turn off your AI assistant link", true, [], [
            { code: "200", cls: "response-2xx", desc: "Turned off — any assistant using it stops working at once" }
          ])}
        </div>
      </section>

      <!-- Custom domains -->
      <section class="section" id="custom-domains">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Custom domains</h2>
        <div class="section-desc">
          <p>An organisation can ask to run Makerble on its own domain, such as <code>impact.your-brand.com</code>, and follow its request. Only its Organisation Admins can, and only for paying organisations; anyone else gets <code>403</code>. Until custom domains are turned on in Makerble, these endpoints answer <code>404</code>. Makerble's team approves, denies and turns off domains, so there are no endpoints for that.</p>
          <p><strong>DNS record:</strong> the organisation adds a <code>CNAME</code> record with its DNS provider. Name: the first part of the address, such as <code>impact</code>. Value: <code>customers.makerble.com</code>. TTL: default or automatic. Proxy: off. If the address is already used for something else, don't change its DNS until the request is approved, or the address will stop working until Makerble is ready.</p>
          <p><strong>Statuses:</strong> <code>requested</code> (Makerble is reviewing it), <code>approved</code> (waiting for the DNS record), <code>live</code> (people can use Makerble at this address), <code>denied</code> (Makerble can't set up this domain) and <code>off</code> (no longer used for Makerble). <code>status_description</code> says the same in words you can show people.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/custom_domains", "List an organisation's custom domains", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list, newest request first" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this organisation, or it isn't paying" },
            { code: "404", cls: "response-4xx", desc: "Custom domains aren't turned on yet" }
          ])}
          ${endpointCard("POST", "/custom_domains", "Request a custom domain", true, [
            { name: "custom_domain[charity_id]", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "custom_domain[domain]", in: "body", type: "string", required: true, desc: "The domain, with a prefix: www.your-brand.com or impact.your-brand.com, not your-brand.com" },
            { name: "custom_domain[dns_provider]", in: "body", type: "string", required: false, desc: "Who the organisation manages its domain with, such as GoDaddy" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Saved as requested, and emailed to Makerble's team to review" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this organisation, or it isn't paying" },
            { code: "404", cls: "response-4xx", desc: "Custom domains aren't turned on yet" },
            { code: "422", cls: "response-4xx", desc: "The domain isn't accepted, or the organisation's Makerble subdomain is turned on" }
          ])}
          ${endpointCard("GET", "/custom_domains/{id}", "Get a custom domain", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Custom domain ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The request and its status" },
            { code: "403", cls: "response-4xx", desc: "Its organisation isn't paying" },
            { code: "404", cls: "response-4xx", desc: "No such request in an organisation you are an Organisation Admin of, or custom domains aren't turned on yet" }
          ])}
        </div>
      </section>

      <!-- Webhooks -->
      <section class="section" id="webhooks">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Webhooks</h2>
        <div class="section-desc">
          <p>Instead of polling, an Organisation's admins can register webhook endpoints: HTTPS URLs that Makerble sends a signed JSON <code>POST</code> to when records change. Only the Organisation's admins can manage them, and only once an admin has ticked <strong>Turn on Webhooks</strong> in the Organisation's Settings (Preferences) page; until then these endpoints answer <code>403</code>. A colleague who is not an Organisation Admin also gets <code>403</code>, with an <code>error</code> message that can be shown to them as it is.</p>
          <p><strong>Automation platforms:</strong> a connector such as the Power Automate one creates an endpoint for each flow with a Makerble trigger, usually for one event, and deletes it when the flow is deleted. The create response's <code>Location</code> header is the endpoint's full address to send that <code>DELETE</code> to, and deleting is idempotent (<code>204</code> again if it has already gone). Such endpoints have a <code>source</code> of <code>power_automate</code>, <code>zapier</code> or <code>dynamics</code>, set by Makerble from the connected app (an OAuth connection, which may list, get, create and delete webhook endpoints in the one Organisation it was connected to), and their own limit of 100 per Organisation, separate from the 10 added by hand (<code>source: manual</code>). Power Automate flows can't check the signature themselves; they rely on the callback address being secret, which Microsoft generates for each flow.</p>
          <p><strong>Events:</strong> <code>contact.created</code>, <code>contact.updated</code> (with <code>changed_fields</code>), <code>story.created</code> (about 30 seconds after the Story is posted, so survey answers are included; drafts are not sent), <code>story.updated</code> (including a draft being published), <code>project.created</code>, <code>project.updated</code> (update events are sent about 10 seconds after the change, so several saves of one change arrive as one event), <code>import.completed</code> (once per finished spreadsheet import; its rows send no events of their own) and <code>webhook.test</code>. The <code>data</code> of a Contact, Story or Project event is the same JSON as <code>GET /beneficiaries/{id}</code>, <code>GET /stories/{id}</code> or <code>GET /projects/{id}</code>, as the record is when the request is sent. A changed dropdown answer on a Contact sends <code>contact.updated</code> with <code>custom_fields.&lt;dropdown title&gt;</code> in <code>changed_fields</code>.</p>
          <p><strong>Removal and membership events:</strong> <code>contact.deleted</code> (<code>id</code>, <code>deleted_at</code>; no personal data), <code>contact.merged</code> (<code>kept_contact_id</code>, <code>merged_contact_ids</code>, <code>merged_at</code>; no <code>contact.deleted</code> is sent for a merged Contact), <code>contact.restored</code> (the full Contact, when a deleted Contact is restored or a merge undone), <code>story.deleted</code> (<code>id</code>, <code>project_id</code>, <code>contact_ids</code>, <code>deleted_at</code>), <code>project.deleted</code> (<code>id</code>, <code>name</code>, <code>deleted_at</code>), and <code>project.contact_added</code> / <code>project.contact_removed</code> (<code>project_id</code>, <code>project_name</code>, <code>contact_id</code>, <code>contact_state</code>). Their <code>data</code> is recorded when the event happens. Webhooks created before these events existed receive them only once an admin ticks them. Once an endpoint has 100 events waiting, further ones are spaced out at 5 a second, so a bulk action on thousands of records may take some minutes to arrive in full.</p>
          <p><strong>Envelope:</strong> <code>{ "id": "evt_…", "event": "contact.updated", "occurred_at": "2026-10-04T09:15:00Z", "charity_id": 123, "changed_fields": ["name"], "data": { … } }</code>. Headers: <code>X-Makerble-Event</code>, <code>X-Makerble-Delivery</code> (the <code>id</code>), <code>User-Agent: Makerble-Webhooks/1</code> and <code>X-Makerble-Signature: t=&lt;unix time&gt;,v1=&lt;signature&gt;</code>.</p>
          <p><strong>Verifying the signature:</strong> <code>v1</code> is the hex HMAC-SHA256 of <code>"&lt;t&gt;.&lt;raw request body&gt;"</code>, keyed with the endpoint's secret (shown once, when the endpoint is created or its secret rotated). Compare in constant time and reject timestamps more than 5 minutes old.</p>
          <p><strong>Retries:</strong> respond with any 2xx within 10 seconds. Anything else, a timeout or a refused connection is retried 8 more times over about 25 hours. Redirects are not followed. After 10 deliveries in a row fail, or 7 days without a success, the endpoint is switched off and the Organisation's admins are emailed. Delivery is at least once and unordered: de-duplicate on <code>id</code>.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Create the endpoint and store the <code>secret</code> it returns, send a test event with <code>POST /webhook_endpoints/{id}/test</code>, then check the result in <code>GET /webhook_endpoints/{id}/deliveries</code>.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/webhook_endpoints", "List an Organisation's webhook endpoints", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated list of endpoints, without secrets" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, or Webhooks are not turned on for this Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not a member of this Organisation" }
          ])}
          ${endpointCard("POST", "/webhook_endpoints", "Register a webhook endpoint", true, [
            { name: "webhook_endpoint[charity_id]", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "webhook_endpoint[url]", in: "body", type: "string", required: true, desc: "HTTPS URL of the receiver" },
            { name: "webhook_endpoint[description]", in: "body", type: "string", required: false, desc: "What it is for" },
            { name: "webhook_endpoint[event_types]", in: "body", type: "array", required: false, desc: "Events to send (default: all)" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Created — includes the secret, shown only this once. The Location header is the endpoint's full address" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, or Webhooks are not turned on for this Organisation" },
            { code: "422", cls: "response-4xx", desc: "Invalid URL or events, or the Organisation already has 10 endpoints (100 from automation platforms)" }
          ])}
          ${endpointCard("GET", "/webhook_endpoints/{id}", "Get a webhook endpoint", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The endpoint, without its secret" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of its Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found, or not a member of its Organisation" }
          ])}
          ${endpointCard("PATCH", "/webhook_endpoints/{id}", "Change, pause or resume a webhook endpoint", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" },
            { name: "webhook_endpoint[active]", in: "body", type: "boolean", required: false, desc: "false pauses; true resumes and turns back on an endpoint that was switched off" },
            { name: "webhook_endpoint[url] / [description] / [event_types]", in: "body", type: "string", required: false, desc: "Fields to change" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The updated endpoint" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ])}
          ${endpointCard("DELETE", "/webhook_endpoints/{id}", "Delete a webhook endpoint", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted, with its delivery log, or already gone" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of its Organisation" }
          ])}
          ${endpointCard("POST", "/webhook_endpoints/{id}/rotate_secret", "Rotate a webhook endpoint's secret", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The endpoint with its new secret, shown only this once" }
          ])}
          ${endpointCard("POST", "/webhook_endpoints/{id}/test", "Send a test event", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" }
          ], [
            { code: "202", cls: "response-2xx", desc: "The queued webhook.test delivery" }
          ])}
          ${endpointCard("GET", "/webhook_endpoints/{id}/deliveries", "List a webhook endpoint's deliveries", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated delivery log, newest first, kept for 30 days" }
          ])}
          ${endpointCard("POST", "/webhook_endpoints/{id}/deliveries/{delivery_id}/replay", "Send a delivery again", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Endpoint ID" },
            { name: "delivery_id", in: "path", type: "integer", required: true, desc: "Delivery ID" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Queued again, with the same event id" },
            { code: "404", cls: "response-4xx", desc: "No such delivery for this endpoint" }
          ])}
        </div>
      </section>

      <!-- Eventbrite -->
      <section class="section" id="eventbrite">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Eventbrite</h2>
        <div class="section-desc">
          <p>An Organisation can connect Makerble to its Eventbrite account to bring Eventbrite events, ticket holders and check-ins into Makerble as Events, Contacts and attendance Stories. Only the Organisation's admins can see or change the connection; anyone else gets <code>403</code>, and someone outside the Organisation <code>404</code>.</p>
          <p>Once connected, Eventbrite events come in as Events (Eventbrite wins for mapped fields; a cancelled event is flagged, never deleted), ticket holders as Contacts and guests (matched by email, only blank fields filled in; unclear matches go on the Suggested Merges list), and check-ins as one attendance Story per ticket holder. Changes arrive by webhook within seconds, with a catch-up every 3 hours. See the sync log for what came in and why.</p>
          <p>Signing in to Eventbrite needs a browser, so an admin connects (and reconnects) on the <strong>Connect &gt; Eventbrite</strong> page in Makerble, returned as <code>page_url</code>. The API reports the connection's <code>status</code>: <code>not_connected</code>, <code>choosing_organisation</code> (the sign-in belongs to several Eventbrite organisations; choose one from <code>available_organizations</code>), <code>active</code>, or <code>reconnect_required</code> (Eventbrite no longer accepts the sign-in; the admins are emailed). The Eventbrite token is never returned.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/eventbrite_connection", "Get the Organisation's Eventbrite connection", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The connection, or status not_connected, with page_url" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin" },
            { code: "404", cls: "response-4xx", desc: "Not in this Organisation" }
          ])}
          ${endpointCard("PATCH", "/eventbrite_connection", "Choose the Eventbrite organisation", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "eventbrite_connection[eventbrite_organization_id]", in: "body", type: "string", required: true, desc: "An id from available_organizations" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The connection, now active" },
            { code: "404", cls: "response-4xx", desc: "Eventbrite isn't connected for this Organisation" },
            { code: "422", cls: "response-4xx", desc: "Not one of available_organizations" }
          ])}
          ${endpointCard("POST", "/eventbrite_connection/test", "Test the Eventbrite connection", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The connection with test_succeeded; a revoked sign-in becomes reconnect_required" },
            { code: "404", cls: "response-4xx", desc: "Eventbrite isn't connected for this Organisation" }
          ])}
          ${endpointCard("POST", "/eventbrite_connection/sync", "Sync with Eventbrite now", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "202", cls: "response-2xx", desc: "Queued; syncing is true until it has run" },
            { code: "404", cls: "response-4xx", desc: "Eventbrite isn't connected for this Organisation" }
          ])}
          ${endpointCard("GET", "/eventbrite_connection/sync_log", "List the Eventbrite sync log", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated: what came in, was skipped or removed, and why, newest first" }
          ])}
          ${endpointCard("PATCH", "/eventbrite_connection/settings", "Choose what to bring in from Eventbrite", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "eventbrite_connection[project_id] / [event_category_id]", in: "body", type: "integer", required: false, desc: "Workspace and Event format for new Events" },
            { name: "eventbrite_connection[import_mode]", in: "body", type: "string", required: false, desc: "all_upcoming or selected" },
            { name: "eventbrite_connection[contact_project_id] / [beneficiary_category_id]", in: "body", type: "integer", required: false, desc: "Workspace and Contact Bio Form (one the Workspace creates Contacts with) for new Contacts" },
            { name: "eventbrite_connection[change_id] / [story_category_id]", in: "body", type: "integer", required: false, desc: "Engagement tracker and Event attendance survey (running on the Workspace) for check-ins" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The connection with its settings; a sync starts" },
            { code: "422", cls: "response-4xx", desc: "E.g. the Event format isn't one of the Workspace's" }
          ])}
          ${endpointCard("GET", "/eventbrite_connection/events", "List the Eventbrite events to pick from", true, [
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Upcoming Eventbrite events, with selected and makerble_event_id" },
            { code: "502", cls: "response-4xx", desc: "Eventbrite couldn't list them" }
          ])}
          ${endpointCard("PUT", "/eventbrite_connection/events", "Pick the Eventbrite events to bring in", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "eventbrite_event_ids", in: "body", type: "array", required: true, desc: "Eventbrite event IDs" }
          ], [
            { code: "200", cls: "response-2xx", desc: "import_mode becomes selected" }
          ])}
          ${endpointCard("GET", "/eventbrite_connection/mappings/{object_type}", "Get an Eventbrite field mapping", true, [
            { name: "object_type", in: "path", type: "string", required: true, desc: "event or attendee" },
            { name: "charity_id", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Pairs, plus the fields each Eventbrite field can go into" }
          ])}
          ${endpointCard("PUT", "/eventbrite_connection/mappings/{object_type}", "Replace an Eventbrite field mapping", true, [
            { name: "object_type", in: "path", type: "string", required: true, desc: "event or attendee" },
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" },
            { name: "mappings", in: "body", type: "array", required: true, desc: "[{ eventbrite_field, makerble_field, paused }]" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The saved mapping" },
            { code: "422", cls: "response-4xx", desc: "Incompatible types, or a field in two pairs" }
          ])}
          ${endpointCard("POST", "/eventbrite_connection/refresh_questions", "Re-read the order form questions", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The ticket holder mapping, with the questions as answer:<question> fields" }
          ])}
          ${endpointCard("DELETE", "/eventbrite_connection", "Disconnect Eventbrite", true, [
            { name: "charity_id", in: "body", type: "integer", required: true, desc: "The Organisation ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Disconnected; records already brought in from Eventbrite stay" }
          ])}
        </div>
      </section>

      <!-- Seats -->
      <section class="section" id="seats">
        <div class="section-eyebrow">Billing</div>
        <h2 class="section-title">Seats</h2>
        <div class="section-desc">
          <p>Seats per Colleague: which seat each colleague holds on each of an Organisation's current Contracts (what it has bought, e.g. Makerble CRM · Standard), and changing one. This is the <strong>Our Account › Seats</strong> page. On Role-based Pricing seats come in Billing Roles (Organiser, Practitioner, Helper), and a colleague's roles decide the lowest one they need; on Flat Pricing any seat covers any role.</p>
          <p>Each colleague's <code>status</code> is <code>covered</code>, <code>no_seat</code> (a role that needs a seat but no seat), <code>seat_too_low</code> (a seat below what their roles need) or <code>no_seat_needed</code> (they still hold a seat but no longer have a role that needs one). Nobody loses access because of their seat. When a colleague is given a role, Makerble gives them a free seat on the Contract marked <code>default_for_new_colleagues</code>, or records that the Organisation is over its seat count.</p>
          <p>Only the Organisation's admins can read or change seats; anyone else gets <code>404</code>.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> Call <code>GET /organisations/{organisation_id}/seats</code> for the <code>contract_id</code>, the Billing Role ids in each Contract's <code>lines</code> and the colleague's <code>user_id</code>, then <code>PUT</code> the change.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/seats", "List an Organisation's seats per colleague", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Colleagues per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "contracts (seats bought, assigned and over per Billing Role) and a paginated data list of colleagues with their seats, lowest_seat_allowed and status" },
            { code: "404", cls: "response-4xx", desc: "Not an admin of this Organisation" }
          ])}
          ${endpointCard("PUT", "/organisations/{organisation_id}/seats/{user_id}", "Change a colleague's seat on one Contract", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "user_id", in: "path", type: "integer", required: true, desc: "The colleague's user ID" },
            { name: "contract_id", in: "body", type: "integer", required: true, desc: "One of the Organisation's current Contracts" },
            { name: "billing_role_id", in: "body", type: "integer", required: false, desc: "Role-based Pricing: the Billing Role to give, or null to take the seat away" },
            { name: "has_seat", in: "body", type: "boolean", required: false, desc: "Flat Pricing: true gives a seat, false takes it away" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The colleague with their seats after the change" },
            { code: "403", cls: "response-4xx", desc: "Makerble Support, who can only look" },
            { code: "404", cls: "response-4xx", desc: "Not an admin of this Organisation, or the Contract, colleague or Billing Role isn't one of its own" },
            { code: "422", cls: "response-4xx", desc: "A billing_role_id on a Flat Pricing Contract" }
          ])}
        </div>
      </section>

      <!-- Usage -->
      <section class="section" id="usage">
        <div class="section-eyebrow">Billing</div>
        <h2 class="section-title">Usage</h2>
        <div class="section-desc">
          <p>An Organisation's usage against the allowances in its plan: Contacts, Stories (survey responses), automation runs, API and integration runs, file storage uploaded, SMS and email. This is the <strong>Our Account › Usage</strong> page. For this calendar month it gives each usage type's quantity so far, allowance, <code>percent_used</code>, <code>status</code> (<code>within</code>, <code>near</code> at 80% or more, <code>over</code> or <code>waived</code>), the quantity expected by the end of the month at the current rate, the price over the allowance, and the charge so far and expected. Amounts are in the Organisation's billing currency, before VAT, and use its own prices.</p>
          <p>File storage is what was uploaded this month, in GB, not what is stored. Contacts are the current total, archived ones included, and their bundle is charged every month the total is over the allowance. A charge is <code>null</code> when no price is set, and <code>unpriced</code> is then <code>true</code>. Going over an allowance never stops anyone working.</p>
          <p>Only the Organisation's admins (and Makerble staff) can read it; anyone else gets <code>404</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/usage", "Get an Organisation's usage this month", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "month, currency, charge_so_far, expected_charge, unpriced, and data: one entry per usage type used or allowed, with quantity, allowance, percent_used, status, expected_quantity, price, charge_so_far and expected_charge" },
            { code: "404", cls: "response-4xx", desc: "Not an admin of this Organisation" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/usage/history", "Get an Organisation's usage in the previous 12 months", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "data: the 12 months before this one, newest first, each with its currency, charge and usage (quantity, allowance, charge and waived per usage type)" },
            { code: "404", cls: "response-4xx", desc: "Not an admin of this Organisation" }
          ])}
        </div>
      </section>

      <!-- Onboarding -->
      <section class="section" id="onboarding">
        <div class="section-eyebrow">Organisation</div>
        <h2 class="section-title">Onboarding</h2>
        <div class="section-desc">
          <p>Set up an area of work (a programme or service) for an Organisation, as the onboarding journey does after an Organisation is created: one workspace per name with a Toolkit installed, extra workspaces such as Referrals or Volunteers, each with its own Project Type, and a Checklist (participant journey) that every contact in the area's workspaces gets.</p>
          <p><code>spacing</code> says how the area is split into workspaces: <code>facilitator</code>, <code>site</code>, <code>cohort</code> or <code>single</code>. The workspaces are made in the background: POST answers <code>202</code> with <code>status: building</code>; ask GET until it is <code>completed</code> or <code>failed</code>. Charity Editors and Charity Reporters of the Organisation can use it.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("POST", "/organisations/{organisation_id}/onboarding_journeys", "Set up an area of work from a Toolkit or your own stages", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "area_of_work", in: "body", type: "string", required: true, desc: "The area of work's name, up to 100 characters" },
            { name: "toolkit_id", in: "body", type: "integer", required: false, desc: "A listed Toolkit, installed into each of the area's workspaces. Give this or <code>stages</code>" },
            { name: "stages", in: "body", type: "array", required: false, desc: "Instead of a Toolkit, the stages of your own process, as the Personalise path does: up to 20 of <code>{name, action}</code>, each becoming a step of the same name in the Checklist. <code>action</code> is what happens at the stage, such as <code>complete_form_external</code>, <code>complete_form_internal</code>, <code>complete_survey</code>, <code>add_to_project</code>, <code>add_flag</code> or <code>invite_to_event</code>" },
            { name: "spacing", in: "body", type: "string", required: true, desc: "<code>facilitator</code>, <code>site</code>, <code>cohort</code> or <code>single</code>" },
            { name: "workspace_names", in: "body", type: "array", required: false, desc: "One name per workspace, up to 50. For <code>single</code>, the area of work's name when empty" },
            { name: "workspace_colours", in: "body", type: "array", required: false, desc: "Each workspace's colour as a six-digit hex colour, in the same order as workspace_names; a missing or invalid one gets the next Makerble brand colour" },
            { name: "extra_ids", in: "body", type: "array", required: false, desc: "Extras from GET /onboarding_extras" }
          ], [
            { code: "202", cls: "response-2xx", desc: "The set-up, with status building" },
            { code: "403", cls: "response-4xx", desc: "Not a Charity Editor or Charity Reporter of this Organisation" },
            { code: "404", cls: "response-4xx", desc: "No such Organisation" },
            { code: "422", cls: "response-4xx", desc: "A missing name, unknown spacing, unlisted Toolkit, unknown stage action or too many workspaces; nothing is saved" }
          ])}
          ${endpointCard("GET", "/onboarding_journeys/{id}", "Get an area of work set-up", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The set-up's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "status (building, completed or failed), the answers, and once completed workspace_ids and checklist_id" },
            { code: "404", cls: "response-4xx", desc: "No such set-up, or someone else's" }
          ])}
          ${endpointCard("GET", "/onboarding_extras", "List the extra workspaces an area of work can have", true, [
            { name: "page", in: "query", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", in: "query", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "page, page_size, page_count, total_count and data: each extra's id, name, description, project_type_id, project_type_name and icon" }
          ])}
        </div>
      </section>

      <!-- Setup guide -->
      <section class="section" id="setup-guide">
        <div class="section-eyebrow">Organisation</div>
        <h2 class="section-title">Setup guide</h2>
        <div class="section-desc">
          <p>An Organisation's Setup guide: the main things to set up in Makerble, how far each has got and whether it is done. This is the <strong>Setup guide</strong> page, under <strong>Help › Setup guide</strong>. Makerble ticks each item off when it sees it done, and once done an item stays done; <code>progress</code> always shows the current picture in words, for example "3 of 5 workspaces".</p>
          <p>Items (<code>key</code>): <code>teams</code> (only for Organisations with 11 or more staff), <code>workspaces</code>, <code>another_area</code> (Set up another area of work; only while the onboarding journey is on), <code>welcome_tour</code>, <code>welcome_journey</code> (only for the person who created the Organisation), <code>specialisms</code> (shown once a Specialism isn't linked to a Ratio Set), <code>checklists</code>, and under "Automate your reporting" (<code>section</code>): <code>reporting_requirements</code>, <code>demographics</code> and <code>metrics</code>. Closed Workspaces, and the one Makerble creates with the Organisation, never count. An item marked "Not relevant to us" leaves <code>total_count</code>; <code>finished</code> is <code>true</code> once every item is done or not relevant.</p>
          <p>Only the Organisation's Organisation Admins and Makerble staff can use it, and only while the Setup guide is switched on for the Organisation (it is on for Organisations created since it was released). Anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/setup_guide", "Get an Organisation's Setup guide", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "organisation_id, done_count, total_count, finished, and data: each item's key, title, section, progress, done_when, done and not_relevant" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this Organisation, or its Setup guide is switched off" },
            { code: "404", cls: "response-4xx", desc: "No such Organisation" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/setup_guide/items/{item_key}", "Mark a Setup guide item Not relevant, or undo it", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "item_key", in: "path", type: "string", required: true, desc: "The item's <code>key</code>, e.g. <code>checklists</code>" },
            { name: "not_relevant", in: "body", type: "boolean", required: true, desc: "<code>true</code> marks it Not relevant to us (recording who and when); <code>false</code> is Undo. Whether it is done is unchanged." }
          ], [
            { code: "200", cls: "response-2xx", desc: "The whole Setup guide after the change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this Organisation, or its Setup guide is switched off" },
            { code: "422", cls: "response-4xx", desc: "No such item, or not_relevant isn't true or false" }
          ])}
        </div>
      </section>

      <!-- Task suggestions -->
      <section class="section" id="task-suggestions">
        <div class="section-eyebrow">Tasks</div>
        <h2 class="section-title">Task suggestions</h2>
        <div class="section-desc">
          <p>When someone saves a Story in the Makerble web app, AI Autopilot can suggest up to three tasks from what it says someone will do. No task exists until the Story's author adds it, and only the author can see the suggestions. Stories created over this API or imported are never read.</p>
          <p>It is off until an Organisation Admin turns on <strong>Suggest tasks from stories</strong> in Organisation Preferences and chooses the Surveys to read. While it is on, the text of stories from those Surveys is sent to our AI provider.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/task_suggestion_settings", "See whether an Organisation gets task suggestions", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "organisation_id, enabled, and surveys: each chosen Survey's id and name" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this Organisation" },
            { code: "404", cls: "response-4xx", desc: "No such Organisation" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/task_suggestion_settings", "Turn task suggestions on or off and choose their Surveys", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "enabled", in: "body", type: "boolean", required: false, desc: "Left out: unchanged" },
            { name: "survey_ids", in: "body", type: "array", required: false, desc: "Replaces the whole list. Each must be a Survey the Organisation owns or one of its Projects uses. Left out: unchanged" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of this Organisation" },
            { code: "422", cls: "response-4xx", desc: "A Survey that isn't found, or enabled isn't true or false. Nothing is changed" }
          ])}
          ${endpointCard("GET", "/stories/{story_id}/task_suggestions", "List the tasks suggested from a Story", true, [
            { name: "story_id", in: "path", type: "integer", required: true, desc: "The Story ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "story_id, status (<code>pending</code>, <code>completed</code> or <code>failed</code>) and data: each suggestion's id, name, deadline, contact, source_sentence, outcome, edited and task_id" },
            { code: "404", cls: "response-4xx", desc: "Not your Story, or it wasn't read" }
          ])}
          ${endpointCard("POST", "/task_suggestions/{id}/add", "Add a suggested task", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The suggestion's id" },
            { name: "name", in: "body", type: "string", required: false, desc: "A different name" },
            { name: "deadline", in: "body", type: "string", required: false, desc: "A different deadline, e.g. <code>2027-01-01</code>, or empty for none" },
            { name: "assignee_id", in: "body", type: "integer", required: false, desc: "A colleague to give it to. Left out: you" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The suggestion, with the task_id of the new task. Adding it again returns the same task" },
            { code: "404", cls: "response-4xx", desc: "No such suggestion, or it isn't yours" },
            { code: "422", cls: "response-4xx", desc: "The task isn't valid, or the suggestion was dismissed" }
          ])}
          ${endpointCard("POST", "/task_suggestions/{id}/dismiss", "Dismiss a suggested task", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The suggestion's id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The suggestion, with outcome <code>dismissed</code>" },
            { code: "404", cls: "response-4xx", desc: "No such suggestion, or it isn't yours" },
            { code: "422", cls: "response-4xx", desc: "It was already added" }
          ])}
        </div>
      </section>

      <!-- Autopilot access -->
      <section class="section" id="autopilot-access">
        <div class="section-eyebrow">Organisation</div>
        <h2 class="section-title">Autopilot access</h2>
        <div class="section-desc">
          <p>AI Autopilot is a chat that sets Makerble up for you. These endpoints say whether you can use it, turn it on for everyone in an Organisation and ask an Organisation Admin to. This is <strong>Create › AI Autopilot chat</strong>.</p>
          <p>Only an Organisation Admin can turn it on or off, and only for their own Organisation. Anyone else can ask one of their Organisation Admins, who gets an email.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/autopilot_access", "See whether you have AI Autopilot", true, [], [
            { code: "200", cls: "response-2xx", desc: "available; organisations: each one's id, name, enabled and can_change; administrators you can ask: each one's id, name, organisation_id and organisation_name" }
          ])}
          ${endpointCard("PATCH", "/autopilot_access", "Turn AI Autopilot on or off for an Organisation", true, [
            { name: "organisation_id", in: "body", type: "integer", required: true, desc: "The Organisation (Charity) ID, from <code>organisations</code>" },
            { name: "enabled", in: "body", type: "boolean", required: true, desc: "<code>true</code> turns it on for everyone in the Organisation; <code>false</code> turns it off" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Your access after the change, as GET gives it" },
            { code: "404", cls: "response-4xx", desc: "You aren't an Organisation Admin of that Organisation" },
            { code: "422", cls: "response-4xx", desc: "enabled isn't true or false" }
          ])}
          ${endpointCard("POST", "/autopilot_access/request_admin", "Ask an Organisation Admin to turn AI Autopilot on", true, [
            { name: "administrator_id", in: "body", type: "integer", required: true, desc: "An <code>id</code> from <code>administrators</code>. It is not a User ID." }
          ], [
            { code: "200", cls: "response-2xx", desc: "message: who was emailed" },
            { code: "404", cls: "response-4xx", desc: "Not one of the Organisation Admins you can ask" }
          ])}
        </div>
      </section>

      <!-- Announcements -->
      <section class="section" id="announcements">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Announcements</h2>
        <div class="section-desc">
          <p>An Announcement is a popup that each signed-in user in its audience sees once, between its start and end dates. There are two kinds. Makerble's own "What's new in Makerble" popups, for example "Projects are now Workspaces", are written by Makerble staff in Site Overview › Announcements; their <code>scope_type</code> is <code>null</code>. An Organisation's, Workspace's or Team's announcements are written by the people who look after it, for the colleagues there: <code>scope_type</code> is <code>Charity</code>, <code>Project</code> or <code>Team</code>, with <code>scope_id</code>.</p>
          <p>System Access users can see and change every announcement. Anyone else can see and change only those for places where they hold the role now: an Organisation Admin, for their Organisation and its Workspaces and Teams; a Workspace editor (Project Editor), for that Workspace; a Team leader, for that Team. Someone who can make announcements nowhere gets <code>403</code>.</p>
          <p><code>visual_type</code> is <code>name_change</code> (an animation of 1 to 3 <code>name_changes</code>, old name → new name), <code>vimeo</code> (a Vimeo video at <code>vimeo_url</code>), <code>image</code> (an uploaded picture, such as a screenshot, shown whole with its <code>image_alt</code> for screen readers; returned as <code>image_url</code>), <code>intro_animation</code> (the animation of a feature's Intro, by its <code>intro_key</code>; the popup plays the Intro's storyboard as it is when shown, and nothing if the Intro loses it), <code>storyboard</code> (an animation of its own, with the same rules as an Intro's <code>storyboard</code>, for when the Intro's doesn't fit) or <code>none</code>. The two animations are for Makerble's own only. <code>audience</code> is <code>everyone</code>, <code>colleagues</code> (everyone except Contacts with a login) or <code>administrators</code> (Organisation Admins); a place's announcement is always for its colleagues (an Organisation's colleagues, a Workspace's editors, reporters and observers, or a Team's members and leaders), can't use <code>name_change</code>, and its <code>learn_more_url</code> can be any https page. <code>status</code> stores <code>draft</code> or <code>scheduled</code>; <code>current_status</code> also says whether a scheduled one is <code>live</code> or has <code>ended</code>.</p>
          <p>Makerble's own can be narrowed further. <code>roles</code> shows it only to people holding at least one of the listed roles, in place of <code>audience</code>: <code>organisation_admin</code>, <code>editor</code> (Workspace editor), <code>reporter</code>, <code>observer</code>, <code>team_leader</code>, <code>active_participant</code> (Contact with a login) and <code>survey_portal_user</code>; Contacts with a login and Survey Portal users are left out unless their own role is listed. <code>audience_rules</code> targets people by behaviour, as JSON over named facts, for example <code>{"all": [{"fact": "distance_travelled_not_set_up"}]}</code> for people whose organisation hasn't set up Distance Travelled. Each rule is exactly one of <code>{fact, params}</code>, <code>{all: [rules]}</code>, <code>{any: [rules]}</code> or <code>{not: rule}</code>, at most 5 deep and 10 facts. List Announcement Facts gives the facts and their params; an unknown fact or param returns <code>422</code> naming the rule. Both are for System Access users only.</p>
          <p>Makerble's own can show on the screen a new organisation sees while Makerble builds its first workspaces after the onboarding journey, instead of in the popup: set <code>placement</code> to <code>during_build</code> (the default is <code>popup</code>). "During build" announcements never pop up and aren't listed in What's new. While live, they take turns on that screen in <code>priority</code> order (1 first), each for <code>display_seconds</code> (3 to 120, default 10), until the build finishes.</p>
          <p>Makerble's own can also be limited to some pages with <code>page_keys</code>, so a feature is announced where it lives: <code>["contacts"]</code> shows it only when someone opens Manage Contacts, including when they move there from another page without reloading. A page key is the key of the page's Intro (its Show/Hide Guidance panel), such as <code>contacts</code>, <code>events</code>, <code>checklists</code>, <code>surveys</code> or <code>tasks</code>; pages without an Intro can't be chosen. An empty list (the default) means any page. An unknown key returns <code>422</code> listing the keys available. System Access users only.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Writing tip:</strong> Write the headline in sentence case, saying plainly what changed, and a message that says what the person needs to do, which is often nothing. Save as a draft first; send <code>status: scheduled</code> when it's ready. To end one early, set <code>ends_on</code> to today.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/announcements", "List Announcements", true, [
            { name: "scope_type", type: "string", required: false, desc: "With <code>scope_id</code>, only this place's: <code>Charity</code>, <code>Project</code> or <code>Team</code>" },
            { name: "scope_id", type: "integer", required: false, desc: "The Organisation, Workspace or Team ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Announcements the user may see, newest first, each with <code>scope_type</code>, <code>scope_id</code>, <code>seen_count</code>, <code>seen_counts_by_source</code> (<code>popup</code> and <code>whats_new</code>: where people first saw it) and <code>learn_more_click_count</code>" },
            { code: "403", cls: "response-4xx", desc: "The user can make announcements nowhere" }
          ])}
          ${endpointCard("GET", "/announcements/facts", "List Announcement Facts", true, [], [
            { code: "200", cls: "response-2xx", desc: "Every fact <code>audience_rules</code> can use, on one page, each with <code>key</code>, <code>label</code>, <code>description</code> and <code>params</code> (each param's <code>values</code>, <code>default</code> and <code>description</code>)" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ], "A fact about a person's organisations takes <code>across</code>: for someone in several organisations, whether it must hold for any one of them (<code>any_organisation</code>, the default), every one (<code>all_organisations</code>) or the oldest one they belong to (<code>first_organisation</code>). Facts are written in Makerble's code, so this list only changes with a release.")}
          ${endpointCard("GET", "/deep_links", "List Deep Links", true, [], [
            { code: "200", cls: "response-2xx", desc: "Every deep link, on one page, each with <code>name</code>, <code>label</code>, <code>group</code>, <code>role</code> (<code>user</code>, <code>member</code> or <code>editor</code>) and <code>record</code>" },
            { code: "401", cls: "response-4xx", desc: "Missing or invalid token" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ], "The pages a link can open in the person's own organisation, such as Manage Checklists (<code>checklists</code>), the same links the User Guide uses as <code>/deeplink/&lt;name&gt;</code>. Use a <code>name</code> as an announcement's <code>button_deep_link</code>. The list only changes with a release.")}
          ${endpointCard("GET", "/announcements/{id}", "Get an Announcement", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Announcement ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Announcement, with its seen and Learn more click counts" },
            { code: "403", cls: "response-4xx", desc: "Not one the user may see" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/announcements", "Create an Announcement", true, [], [
            { code: "201", cls: "response-2xx", desc: "Announcement created (a draft unless <code>status</code> is <code>scheduled</code>)" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't hold the role on that place, or (with no place) doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "The Organisation, Workspace or Team doesn't exist" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. no headline, a headline over 90 characters, a Vimeo visual with a YouTube link, an image without alt text, an <code>intro_key</code> whose Intro has no animation, a storyboard that breaks the rules, a file that isn't a PNG, JPG, GIF or WebP image or is over 5 MB, or the name change animation for a place" }
          ], "Body: <code>scope_type</code> and <code>scope_id</code> (whose announcement; leave out for one of Makerble's own), <code>title</code> (headline, up to 90), <code>body</code> (message, up to 280), <code>visual_type</code>, <code>name_changes: [{old_name, new_name}]</code> (1 to 3), <code>vimeo_url</code>, <code>image</code> and <code>image_alt</code> (for <code>image</code>: a PNG, JPG, GIF or WebP file of up to 5 MB, sent as a file in a <code>multipart/form-data</code> request or in JSON as <code>{filename, data}</code> with the data in base64, and its alt text, up to 250 characters, both required), <code>intro_key</code> (for <code>intro_animation</code>), <code>storyboard</code> (for <code>storyboard</code>), <code>learn_more_url</code> (a Makerble User Guide page for Makerble's own; any https page for a place's), <code>training_material_id</code> (a place's announcement only: one of its Organisation's Training materials, linked for the colleagues it is shared with), <code>button_label</code> (default \"Got it\"), <code>button_deep_link</code> (Makerble's own only: a deep link name from List Deep Links; the button then opens that page in the person's own organisation and closes the popup), <code>visual_deep_link</code> (Makerble's own only: the deep link that clicking the animation, video or image opens, usually the feature's create link; left empty, it follows <code>button_deep_link</code>, then the link of the Intro whose animation it plays, then the launch's), <code>feature_tour_id</code> (Makerble's own only: a feature tour; while it is live the button says \"Take the tour\" and starts it), <code>feature_launch_id</code> (Makerble's own only: the feature launch it announces; wherever <code>body</code>, <code>learn_more_url</code>, <code>button_deep_link</code> or <code>feature_tour_id</code> is empty the launch's own is used, so <code>body</code> may be left empty while the launch has a short description), <code>audience</code>, <code>roles</code>, <code>audience_rules</code> and <code>page_keys</code> (Makerble's own only; see above), <code>placement</code>, <code>priority</code> and <code>display_seconds</code> (Makerble's own only; see above), <code>starts_on</code>, <code>ends_on</code>, <code>status</code>.")}
          ${endpointCard("PATCH", "/announcements/{id}", "Update an Announcement", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Announcement ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Announcement updated" },
            { code: "403", cls: "response-4xx", desc: "Not one the user may change" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. 4 name changes" }
          ], "Same body as create; only the fields sent change. Leave <code>image</code> out to keep the saved image; changing <code>visual_type</code> away from <code>image</code> removes it and its alt text. Without <code>status</code>, a draft stays a draft and a scheduled announcement stays scheduled. Editing a live announcement doesn't show it again to people who have already seen it. An announcement never moves to another place, so <code>scope_type</code> and <code>scope_id</code> are ignored. For one of Makerble's own, send <code>schedule_on_next_free_days: true</code> to schedule it from the first day, from today, on which no other Makerble announcement starts, keeping its own length (14 days if it has no dates yet); any <code>status</code>, <code>starts_on</code> and <code>ends_on</code> sent are replaced. People see at most one Makerble announcement a day, so overlapping ones take turns. For a place's announcement this returns <code>422</code>.")}
        </div>
      </section>

      <!-- Wishlist -->
      <section class="section" id="wishlist">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Wishlist</h2>
        <div class="section-desc">
          <p>Wishlist is the page behind the gift icon. <strong>Your wishlist</strong> holds the feature requests and feedback a person has sent, and where each one is; you only ever see your own, never a colleague's. A feature request also goes to Makerble's Helpdesk, and its <code>status</code> follows it: "Received", "We are looking at this", "Estimate sent to your bill payer", "Being built", "Shipped" and so on. Feedback stays in Makerble and reads "Read by the Makerble team".</p>
          <p><strong>Coming soon</strong> (Roadmap items) is what Makerble has committed to building, under <code>building_now</code> and <code>up_next</code>, with no dates. Everyone can read the published items. Makerble staff (System Access) also see unpublished ones, can create and change them, and see <code>stale</code> on any unchanged for 60 days. Anyone else gets <code>403</code> when writing. <strong>What's new</strong> lists Makerble's <a href="#announcements">Announcements</a> that have gone live for you, as tiles that open each one; <code>GET /whats_new</code> gives the same list.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Before you send a request:</strong> don't include details of people you support. If a feature request needs custom work, Makerble sends an estimate to the organisation's bill payer, not to the person who asked.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/whats_new", "List your What's new", true, [
            { name: "section", type: "string", required: false, desc: "Only <code>new_since_joined</code> or <code>before_joined</code>; leave out for both" },
            { name: "filter", type: "string", required: false, desc: "<code>unread</code>: only the ones you haven't opened yet (What's new › Unread); <code>read</code>: only those you have; leave out for both" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated What's new announcements for you, most recently written first (not by start date): Makerble's own that have gone live for an audience you're in, and scheduled ones still to start that you can read early. Each has its <code>section</code>, <code>includes_tour</code>, <code>asked_for</code> (it answered one of your requests), <code>seen</code> and <code>seen_at</code>" },
            { code: "422", cls: "response-4xx", desc: "An unknown <code>section</code> or <code>filter</code>" }
          ], "Listing them doesn't mark them seen: you still get an unseen one in the popup. Opening one in Wishlist › What's new marks it seen there.")}
          ${endpointCard("GET", "/wishes", "List your Wishlist", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Wishes, your own only, newest first, each with <code>kind</code>, <code>status</code> and, for a feature request, its <code>helpdesk_key</code> once the ticket exists" }
          ])}
          ${endpointCard("POST", "/wishes", "Request a feature or give feedback", true, [], [
            { code: "201", cls: "response-2xx", desc: "The Wish you sent. A feature request shows \"Received\" straight away" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. empty text, an unknown <code>kind</code>, or an organisation you're not part of" }
          ], "Body: <code>kind</code> (<code>feature_request</code> or <code>feedback</code>), <code>body</code> (up to 2,000 characters), <code>charity_id</code> (which of your organisations it's about; needed only if you belong to more than one).")}
          ${endpointCard("GET", "/roadmap_items", "List Coming soon", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated items, Building now before Up next, each in order. Published items only, unless you have System Access" }
          ])}
          ${endpointCard("POST", "/roadmap_items", "Create a Coming soon item", true, [], [
            { code: "201", cls: "response-2xx", desc: "Item created, at the end of its stage" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. no title, or a description over 280 characters" }
          ], "Body: <code>title</code> (up to 90), <code>body</code> (up to 280, in customer language, no dates), <code>stage</code> (<code>building_now</code> or <code>up_next</code>), <code>published</code>.")}
          ${endpointCard("PATCH", "/roadmap_items/{id}", "Update a Coming soon item", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Item ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Item updated" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Same body as create; only the fields sent change. Moving an item to another stage puts it at the end of that stage. Set <code>published</code> to false to take it out of Coming soon.")}
        </div>
      </section>

      <!-- Helpdesk -->
      <section class="section" id="helpdesk">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Helpdesk</h2>
        <div class="section-desc">
          <p>Raise a ticket with the Makerble support team (the Helpdesk), as Autopilot's <strong>Raise a ticket</strong> and <strong>Send to support</strong> do. The ticket is raised on the signed-in person's behalf, so it appears under their name and they get the Helpdesk's emails about it; anyone who has never used the Help Centre gets an account made for them. The response gives the ticket's number and its page in the Help Centre.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Before you raise a ticket:</strong> don't include details of people you support. Say what you were doing, what you expected, what happened instead and what you have tried.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("POST", "/helpdesk_tickets", "Raise a Helpdesk ticket", true, [], [
            { code: "201", cls: "response-2xx", desc: "The ticket you raised: its <code>key</code> (e.g. MC-321) and <code>url</code>, its page in the Help Centre" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. an unknown <code>type</code>, no summary, or an organisation you're not part of" },
            { code: "503", cls: "response-5xx", desc: "The Helpdesk couldn't be reached. Nothing was raised; try again later" }
          ], "Body: <code>type</code> (<code>bug</code>, <code>technical_support</code>, <code>feature</code> or <code>other</code>), <code>summary</code> (one line, up to 120 characters), <code>what_happened</code> (up to 5,000 characters), <code>charity_id</code> (which of your organisations it's about; needed only if you belong to more than one).")}
        </div>
      </section>

      <!-- Welcome Tours -->
      <section class="section" id="welcome-tours">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Welcome Tours</h2>
        <div class="section-desc">
          <p>A Welcome Tour is the guided tour of Makerble's own pages that a new colleague is offered after adding their name and photo. Each stop dims the page except one area, such as the Spaces menu or the Contacts table, and either waits for Next or asks the person to click something (<code>action: click</code>). A tour belongs to an Organisation and, optionally, one of its Teams; <code>team_id: null</code> is the Organisation's default tour. Only a <code>live</code> tour is shown, and each Team (and the default) has at most one.</p>
          <p>Makerble staff (System Access) see and change every tour. An Organisation Admin sees their own Organisation's tours and changes what their Welcome journey settings page changes: how strict a tour is (<code>mode</code>, where <code>required</code> is shown as Mandatory; <code>start_skippable</code>; <code>later_limit</code>, how many times someone can choose "I'll do this later", 1 to 10), and for each stop whether it is <code>included</code>, its wording (<code>body</code>, up to 280 characters; empty uses Makerble's <code>default_body</code>) and whether a click stop is <code>skippable</code>. Essentials stops are always included. Both can choose up to 2 Checklists, <code>watch_checklist_ids</code>, that Watch the journey shows a new colleague straight after the tour. They can also see who has finished a tour and send reminders. Anyone else gets <code>403</code>.</p>
          <p>Stop keys: <code>navbar_spaces</code>, <code>navbar_user</code>, <code>focus_table</code>, <code>contacts_table</code>, <code>contacts_search</code>, <code>contacts_filters</code>, <code>events_table</code>, <code>event_guests</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/tours", "List Welcome Tours", true, [
            { name: "organisation_id", type: "integer", required: false, desc: "Only this Organisation's tours" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Welcome Tours, each with its stops in order" },
            { code: "403", cls: "response-4xx", desc: "Not System Access or an Organisation Admin, or another Organisation's <code>organisation_id</code>" }
          ])}
          ${endpointCard("GET", "/tours/{id}", "Get a Welcome Tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Welcome Tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The Welcome Tour with its stops" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of its Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/tours", "Create a Welcome Tour", true, [], [
            { code: "201", cls: "response-2xx", desc: "Welcome Tour created (a draft unless <code>status</code> is <code>live</code>)" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. no name, an unknown stop_key, or a second live tour for the Team" }
          ], "Body: <code>name</code>, <code>organisation_id</code>, <code>team_id</code>, <code>mode</code>, <code>status</code>, <code>start_skippable</code>, <code>later_limit</code>, <code>watch_checklist_ids</code>, <code>stops: [{stop_key, position, group_name, title, body, action_text, after_text, skippable}]</code>.")}
          ${endpointCard("PATCH", "/tours/{id}", "Update a Welcome Tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Welcome Tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Welcome Tour updated" },
            { code: "403", cls: "response-4xx", desc: "Not allowed, e.g. an Organisation Admin changing the name, status or a stop's wording" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. a later_limit of 11, or more than 2 watch_checklist_ids" }
          ], "Only the fields sent change. Staff can send everything, and <code>_destroy: true</code> on a stop removes it. An Organisation Admin can send <code>mode</code>, <code>start_skippable</code>, <code>later_limit</code>, <code>watch_checklist_ids</code>, <code>training_material_id</code> (one of the Organisation's Training materials, linked as the Full guide on the last stop; <code>null</code> clears it) and <code>stops: [{id or stop_key, included, body, skippable}]</code>; a <code>stop_key</code> the tour doesn't have yet adds that stop. <code>watch_checklist_ids</code> takes up to 2 of the Organisation's Checklists, in order; a person sees only those on their own workspaces. Send <code>[]</code> to fall back to up to 2 Checklists on their workspaces, most recently updated first.")}
          ${endpointCard("GET", "/tours/{id}/progress", "See who has finished a Welcome Tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Welcome Tour ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated colleagues in the tour's Team (everyone for a default tour), each with <code>status</code>, <code>tour</code> (e.g. \"Paused at stop 3 of 7\"), <code>later_used</code>, <code>last_active_at</code> and <code>reminded_at</code>, plus a <code>summary</code> of finished, part-way, not started and average minutes" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of its Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "Colleagues only, never Contacts or active participants. <code>average_minutes</code> counts only tours finished without \"I'll do this later\".")}
          ${endpointCard("POST", "/tours/{id}/reminders", "Remind a colleague to finish their Welcome Tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Welcome Tour ID" },
            { name: "user_id", in: "body", type: "integer", required: true, desc: "The colleague to remind" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Reminder emailed: <code>user_id</code>, <code>reminded_at</code> and <code>next_reminder_from</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of its Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Already reminded in the last 7 days, already finished, or not a colleague in the Organisation" }
          ], "Emails a link that opens the tour at the stop they reached. Once every 7 days per person.")}
          ${endpointCard("GET", "/organisations/{organisation_id}/welcome_journey_settings", "Get an Organisation's welcome journey settings", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>photo_skippable</code>, <code>watch_skippable</code> and the Organisation's <code>tour_ids</code>" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/welcome_journey_settings", "Update an Organisation's welcome journey settings", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "photo_skippable", in: "body", type: "boolean", required: false, desc: "Whether people can skip adding a profile picture" },
            { name: "watch_skippable", in: "body", type: "boolean", required: false, desc: "Whether people can skip Watch the journey, the Checklists shown after the Welcome Tour" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Neither photo_skippable nor watch_skippable sent" }
          ], "Send either setting or both.")}
        </div>
      </section>

      <!-- Feature Launches -->
      <section class="section" id="feature-launches">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Feature Launches</h2>
        <div class="section-desc">
          <p>A feature launch is one record per Makerble feature holding its launch content: the feature's <code>name</code> as people see it in Makerble (such as Registers), its <code>tier</code> (<code>minor</code>, <code>standard</code> or <code>major</code>), the <code>short_description</code> its announcements show, a longer <code>email_description</code> for the feature launch emails, its links (<code>user_guide_url</code>, <code>blog_url</code>, <code>deep_link</code>, <code>feature_tour_id</code>, <code>intro_key</code>), its email visual (<code>gif</code>, <code>still_frame</code>, <code>image</code> or <code>none</code>) and which of its links the email shows (<code>email_primary_link</code> as the main button and up to two <code>email_text_links</code>).</p>
          <p>An announcement for a launch (<code>feature_launch_id</code> on the announcement) shows the launch's short description, User Guide link, deep link and feature tour wherever it has none of its own. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
          <p><strong>Video:</strong> send <code>make_video: true</code> on a create or update to make an MP4 of the feature's animation (the one its email GIF is made from) in the background: 1920 by 1080, or the shape of an illustration storyboard's crop at 1920 wide, 30 frames a second, the finished picture's hold and then one loop. It takes a few minutes. The response's <code>notices</code> says whether it is being made, or why it can't be (the launch has no animation), and <code>video_url</code> gives it once it is ready. Making it again replaces the last one.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/feature_launches", "List feature launches", true, [
            { name: "search", type: "string", required: false, desc: "Only launches whose name contains this text, ignoring case" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated feature launches, each with the ids of the announcements for it" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ])}
          ${endpointCard("GET", "/feature_launches/{id}", "Get a feature launch", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature launch ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The feature launch, with its uploaded image's, GIF's, still frame's and video's addresses once there are any" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/feature_launches", "Create a feature launch", true, [], [
            { code: "201", cls: "response-2xx", desc: "Feature launch created" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. a name already taken, a User Guide link outside the Makerble User Guide, or a main button whose link the launch doesn't have" }
          ], "Body: <code>name</code> (required, unique), <code>tier</code>, <code>short_description</code> (up to 280), <code>email_description</code> (2 to 4 sentences, up to 600), <code>user_guide_url</code> (a Makerble User Guide page), <code>blog_url</code> (https), <code>deep_link</code> (a name from List Deep Links), <code>feature_tour_id</code>, <code>intro_key</code>, <code>email_visual</code>, <code>email_visual_alt</code> (required unless the visual is <code>none</code>), <code>email_image</code> (for <code>image</code>: a file in a <code>multipart/form-data</code> request, or <code>{filename, data}</code> in base64), <code>email_primary_link</code> and <code>email_text_links</code> (each <code>deep_link</code>, <code>tour</code>, <code>user_guide</code> or <code>blog</code>, one the launch has), <code>jira_keys</code>, <code>released_on</code>, <code>make_video</code> (true to make the video, see above).")}
          ${endpointCard("PATCH", "/feature_launches/{id}", "Update a feature launch", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature launch ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Feature launch updated" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change; null or an empty string clears one. <code>jira_keys</code> and <code>email_text_links</code> replace the whole list. A new <code>email_image</code> replaces the saved one, and changing <code>email_visual</code> away from <code>image</code> removes it. <code>make_video: true</code> makes the video again (see above).")}
          ${endpointCard("POST", "/feature_launches/email_preview", "Preview the feature launch email", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>subject</code>, <code>to</code>, and the <code>html</code> and plain-text (<code>text</code>) versions. Nothing is sent" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "No feature launches, more than 10, one that doesn't exist, or no user with that email address" }
          ], "The feature launch email (the email that tells people about new features) for up to 10 launches, as one person gets it. Body: <code>feature_launch_ids</code> (required, in the order to show them), <code>user_email</code> (see it as that Makerble user; leave it out for someone without an account), <code>intro</code> (an opening paragraph), <code>subject</code> (leave it out to name the features). Links into Makerble, such as Open Registers and Take the tour, show only for a user whose account can open them; everyone else gets the User Guide and blog links.")}
          ${endpointCard("POST", "/feature_launches/email_test", "Send yourself a test of the feature launch email", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>message</code> and <code>to</code>: the test is on its way to you" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "As for the preview" }
          ], "Sends the email from Preview the feature launch email to you and no one else, with a subject starting [Test]. Takes the same body.")}
        </div>
      </section>

      <!-- Weekly Email -->
      <section class="section" id="weekly-email">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Weekly Email</h2>
        <div class="section-desc">
          <p>The weekly email of feature announcements, as on Site Overview › Weekly email. Each week (Monday to Sunday) has one email, filled automatically with the feature launches of Makerble's own announcements that start that week. Makerble staff can add, remove and reorder its items, write a subject and an opening paragraph, pause it, preview it as a chosen user gets it, and Approve and send it. A setting says whether it sends automatically on its day and hour (UK time, default Monday 10:00) or only once approved.</p>
          <p>Each person gets only the items whose announcement they are in the audience of (its roles, audience and behaviour rules, as for the popup). Contacts with a login, Survey Portal users and people who turned it off in Notification settings get nothing, and a week with no items sends nothing. A week is named by <code>week</code>, any date in it (<code>2026-12-07</code>); without it, the coming week's email: this week's until it has been sent, then next week's. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/weekly_feature_email", "Get a week's weekly email", true, [
            { name: "week", type: "string", required: false, desc: "Any date in the week (YYYY-MM-DD). Leave out for the coming week" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The week's email: <code>status</code> (<code>open</code> or <code>sent</code>), <code>editable</code>, <code>paused</code>, <code>subject</code>, <code>intro</code>, <code>send_at</code>, <code>waiting_for_approval</code>, <code>items</code> in order (<code>feature_launch_id</code>, <code>name</code>, <code>position</code>, <code>source</code>), <code>sent_at</code>, <code>recipients_count</code>, and <code>setting</code>" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "<code>week</code> isn't a date" }
          ], "A week's email is made the first time it is asked for.")}
          ${endpointCard("PATCH", "/weekly_feature_email", "Change a week's weekly email", true, [], [
            { code: "200", cls: "response-2xx", desc: "The week's email, after the change" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "A feature launch that doesn't exist, more than 10, a <code>paused</code> that isn't true or false, or a week that has been sent or is over" }
          ], "Body: <code>week</code>, <code>feature_launch_ids</code> (every item, in order; launches left out are removed and stay removed when the week fills again), <code>subject</code> (up to 150; empty to name the features), <code>intro</code> (up to 1000), <code>paused</code>. Only what you send changes.")}
          ${endpointCard("POST", "/weekly_feature_email/preview", "Preview a week's weekly email as a user gets it", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>to</code>, <code>gets_email</code>, and either <code>subject</code>, <code>feature_launch_ids</code>, <code>html</code> and <code>text</code>, or <code>left_out</code> saying why they get none. Nothing is sent" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "No user with that email address" }
          ], "Body: <code>week</code>, <code>user_email</code> (leave it out to see your own). Shows only the items that user gets, with their name and unsubscribe link.")}
          ${endpointCard("POST", "/weekly_feature_email/approve", "Approve and send a week's weekly email", true, [], [
            { code: "200", cls: "response-2xx", desc: "The week's email, now sent" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "No items, or already sent or over" }
          ], "Body: <code>week</code>. Records that you approved it, resumes it if paused, and sends it to everyone who gets it straight away.")}
          ${endpointCard("PATCH", "/weekly_feature_email/setting", "Change how the weekly email is sent", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>send_mode</code>, <code>send_day</code>, <code>send_hour</code> and <code>time_zone</code>" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "A mode, day or hour that doesn't exist" }
          ], "Body: <code>send_mode</code> (<code>automatic</code> or <code>approval</code>), <code>send_day</code> (1 Monday to 7 Sunday), <code>send_hour</code> (0 to 23, UK time). Only what you send changes.")}
          ${endpointCard("GET", "/weekly_feature_emails", "List weekly emails", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated weekly emails, newest week first" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ])}
        </div>
      </section>

      <!-- Capabilities -->
      <section class="section" id="new-organisations">
        <h2 class="section-title">New organisations</h2>
        <div class="section-desc">
          <p>The organisations created recently, oldest first, each with the person who created it (its <code>creator</code>): first name, last name, email and whether they are Makerble staff (<code>in_house</code>). Makerble staff use it to welcome new organisations, for example to draft an email offering a walkthrough call.</p>
          <p>Each organisation also has its <code>description</code>, its <code>website_url</code> (from its organisation details, if given), its <code>pipeline_stage</code> on the Pipeline in Site Overview, and <code>possible_duplicate_of_ids</code>: older organisations with the same name, ignoring case and spaces. By default it lists organisations created in the last 7 days and at least 30 minutes ago. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/new_organisations", "List new organisations", true, [
            { name: "created_after", type: "string", required: false, desc: "Only organisations created after this ISO 8601 date and time, at most 30 days ago (default 7 days ago)" },
            { name: "min_age_minutes", type: "integer", required: false, desc: "Only organisations created at least this many minutes ago, 0 to 1440 (default 30)" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated new organisations, each with its creator" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "<code>created_after</code> or <code>min_age_minutes</code> can't be read or is out of range" }
          ])}
        </div>
      </section>

      <section class="section" id="capabilities">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Capabilities</h2>
        <div class="section-desc">
          <p>A capability names one piece of Makerble functionality once (such as Contacts, Events or Area of work) and links everything about it: its <code>pages</code> (where people create, manage and view it), its Intro (<code>intro_key</code>), its promotional and monochrome icons, its menu-apps (with the main one), Features, Feature Tours and Feature Launches, the announcements of those launches, its own social posts, its <code>user_guide_articles</code> (each in a category such as <code>create</code> or <code>manage</code>), its <code>deep_links</code> (each with its <code>url</code>), its visual assets (an AppCards image and GIF, four AppCards Vimeo videos, <code>app_usage_animations</code> and titled Vimeo <code>videos</code>), the Create menu button it overrides (<code>create_menu_item_id</code>, with <code>create_menu_headline</code>, <code>create_menu_description</code> and <code>create_menu_imagery</code>) and what that button shows in the Immersive view (<code>immersive_icon_url</code>, <code>immersive_title</code> and <code>immersive_descriptions</code>), its card on a Customisations page (<code>module_key</code>, the module that chooses the page and the card's colour, and <code>customisation_description</code>, the card's text), and the <code>llm_tools</code>, <code>api_endpoints</code> and <code>mcp_tools</code> that work with it. Its <code>key</code>, <code>llm_tools</code>, <code>api_endpoints</code> and <code>mcp_tools</code> come from Makerble's code and the MCP server, and can't be set here.</p>
          <p><code>has</code> and <code>missing</code> say which completeness checks a capability passes: <code>intro</code>, <code>tour</code>, <code>user_guide</code>, <code>deep_links</code>, <code>appcards</code>, <code>api</code> and <code>mcp</code>. This is Site Overview › Platform Content › Capabilities. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/capabilities", "List capabilities", true, [
            { name: "search", type: "string", required: false, desc: "Only capabilities whose name contains this text, ignoring case" },
            { name: "missing", type: "string", required: false, desc: "Only capabilities failing this check: <code>intro</code>, <code>tour</code>, <code>user_guide</code>, <code>deep_links</code>, <code>appcards</code>, <code>api</code> or <code>mcp</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated capabilities, each with everything linked to it and its <code>coverage</code>: what is available, a gap or not needed through LLM tools, the API and the MCP, and the Jira issue planned for each gap that has one" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ])}
          ${endpointCard("GET", "/capabilities/{id}", "Get a capability", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Capability ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The capability, with its icons' addresses once there are any" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/capabilities", "Create a capability", true, [], [
            { code: "201", cls: "response-2xx", desc: "Capability created" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. a name already taken, an Intro already linked to another capability, or a deep link that doesn't exist" }
          ], "Body: <code>name</code> (required, unique), <code>intro_key</code>, <code>main_menu_app_id</code> (one of its menu-apps), <code>promotional_icon</code> and <code>monochrome_icon</code> (SVG, PNG or WebP up to 500 KB: a file in a <code>multipart/form-data</code> request, or <code>{filename, data}</code> in base64), <code>pages</code> (each <code>kind</code> <code>create</code>, <code>manage</code> or <code>view</code>, <code>path</code> and <code>note</code>), <code>menu_app_ids</code>, <code>feature_ids</code>, <code>feature_tour_ids</code>, <code>feature_launch_ids</code>, <code>user_guide_articles</code> (each <code>category</code>, <code>title</code> and https <code>url</code>), <code>deep_links</code> (each <code>category</code> and a <code>name</code> from List Deep Links), <code>coverage_not_needed</code> (what it will never need on a surface, each \"surface:action\" such as <code>llm_tools:delete</code>), <code>coverage_planned</code> (the Jira issue that will fill each gap, by \"surface:action\", such as <code>{\"llm_tools:create\": \"CP-1234\"}</code>; replaces all of them), <code>appcards_image</code> (PNG, JPG, WebP or SVG up to 5 MB) and <code>appcards_gif</code> (a GIF up to 15 MB), sent like the icons, <code>appcards_zero_loop_colour_url</code>, <code>appcards_zero_loop_white_url</code>, <code>appcards_looping_colour_url</code> and <code>appcards_looping_white_url</code> (Vimeo links), <code>app_usage_animations</code> (existing CSS animation names, e.g. <code>checklists_journey</code>), <code>videos</code> (each <code>title</code> and Vimeo <code>vimeo_url</code>), <code>create_menu_item_id</code> (a Create menu item, e.g. <code>contact</code>; one capability per item), <code>create_menu_headline</code>, <code>create_menu_description</code> and <code>create_menu_imagery</code> (<code>appcards:&lt;video&gt;</code>, <code>animation:&lt;name&gt;</code> or <code>video:&lt;id&gt;</code>, from what the capability has; null shows its Intro), <code>immersive_icon</code> (the 3D icon for the Create menu's Immersive view: SVG, PNG or WebP up to 2 MB, sent like the icons), <code>immersive_title</code> (up to 60 characters) and <code>immersive_descriptions</code> (up to 6 messages of up to 200 characters, replacing the whole list), <code>module_key</code> (<code>spaces</code>, <code>crm</code>, <code>scheduling</code>, <code>surveys</code>, <code>impact</code> or <code>admin</code>) and <code>customisation_description</code> (up to 300 characters).")}
          ${endpointCard("PATCH", "/capabilities/{id}", "Update a capability", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Capability ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Capability updated" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change. A list of ids or names replaces the whole list; send <code>[]</code> to clear it. In <code>pages</code>, <code>user_guide_articles</code>, <code>deep_links</code> and <code>videos</code>, a row without <code>id</code> is added, a row with <code>id</code> is changed and <code>{id, _destroy: true}</code> removes it; rows not sent are kept. <code>remove_promotional_icon</code>, <code>remove_monochrome_icon</code>, <code>remove_appcards_image</code> and <code>remove_appcards_gif</code> take a file away.")}
          ${endpointCard("DELETE", "/capabilities/{id}", "Delete a capability", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Capability ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted, with its pages, user guide articles, deep links and its own social posts" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "The menu-apps, Features, Feature Tours, Feature Launches and Intro it links to are kept.")}
        </div>
      </section>

      <!-- Social Posts -->
      <section class="section" id="social-posts">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Social Posts</h2>
        <div class="section-desc">
          <p>A social post is a post for Makerble's own LinkedIn company page, Instagram or X, about one of Makerble's feature launches (at most one per <code>channel</code>, <code>linkedin</code>, <code>instagram</code> or <code>x</code>, for each launch) or a capability (any number, with media <code>image</code> or <code>none</code>). Social posts are never about an organisation's data. Each has its copy (<code>body</code>), <code>media</code> (the launch's <code>still_frame</code>, <code>gif</code> or <code>video</code>, an uploaded <code>image</code>, or <code>none</code>) with <code>media_alt</code> and <code>media_url</code>, a <code>link_url</code>, a <code>planned_at</code> time and a <code>status</code>: <code>draft</code>, <code>approved</code>, <code>scheduled</code>, <code>published</code> or <code>failed</code>. Makerble staff review them in Site Overview › Social posts.</p>
          <p><strong>Channel rules</strong>, checked on every save: X allows 280 characters, counting a link as 23 (as X does). Instagram is for Major feature launches only, needs media and allows 2,200 characters. A caption's link isn't clickable, so an Instagram post with a link must say the settings' <code>instagram_link_wording</code> ("link in bio" to start with). LinkedIn allows 3,000 characters and an image or GIF, not a video.</p>
          <p>A new post's <code>planned_at</code> defaults to 10:00 UK time on the start date of the launch's first announcement, and its <code>link_url</code> to the blog post for a Major launch, otherwise the launch's deep link. A post must have a <code>planned_at</code> before it can be approved, and changing an approved post sends it back to draft. With <code>publish_mode</code> <code>once_approved</code> (the default) only approved posts are published; <code>automatically</code> publishes drafts too. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/social_posts", "List social posts", true, [
            { name: "feature_launch_id", type: "integer", required: false, desc: "Only this feature launch's posts" },
            { name: "capability_id", type: "integer", required: false, desc: "Only the posts about this capability itself" },
            { name: "channel", type: "string", required: false, desc: "<code>linkedin</code>, <code>instagram</code> or <code>x</code>" },
            { name: "status", type: "string", required: false, desc: "<code>draft</code>, <code>approved</code>, <code>scheduled</code>, <code>published</code> or <code>failed</code>" },
            { name: "week", type: "string", required: false, desc: "Only posts planned in the week (Monday to Sunday) holding this date, e.g. 2026-12-07" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated social posts, by planned time, those without one last" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "<code>week</code> isn't a date" }
          ])}
          ${endpointCard("GET", "/social_posts/{id}", "Get a social post", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Social post ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The social post" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("POST", "/social_posts", "Create a social post", true, [], [
            { code: "201", cls: "response-2xx", desc: "Social post created as a draft" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. the launch already has a post for that channel, the copy is too long for the channel, or an Instagram post has no media" }
          ], "Body: <code>feature_launch_id</code> or <code>capability_id</code> (one of them, not both), <code>channel</code> (required), <code>body</code> (required), <code>media</code>, <code>media_alt</code> (required unless the media is <code>none</code>), <code>image</code> (for <code>image</code>: a file in a <code>multipart/form-data</code> request, or <code>{filename, data}</code> in base64), <code>link_url</code> (https), <code>planned_at</code> (ISO 8601). Send <code>link_url</code> or <code>planned_at</code> as null to leave it empty instead of taking the default.")}
          ${endpointCard("PATCH", "/social_posts/{id}", "Update a social post", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Social post ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Social post updated" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, or the post is published" }
          ], "Only the fields sent change; null or an empty string clears one. The channel can't change. Changing an approved post sends it back to draft. A new <code>image</code> replaces the saved one, and changing <code>media</code> away from <code>image</code> removes it.")}
          ${endpointCard("POST", "/social_posts/{id}/approve", "Approve a social post", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Social post ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The post, now approved, with who approved it and when" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Not a draft, no planned time, or it breaks its channel's rules" }
          ])}
          ${endpointCard("POST", "/social_posts/{id}/send_back", "Send a social post back to draft", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Social post ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The post, now a draft" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Only an approved or failed post can be sent back" }
          ])}
          ${endpointCard("GET", "/social_post_settings", "Get the social post settings", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>publish_mode</code> and <code>instagram_link_wording</code>" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ])}
          ${endpointCard("PATCH", "/social_post_settings", "Update the social post settings", true, [
            { name: "publish_mode", in: "body", type: "string", required: false, desc: "<code>once_approved</code> or <code>automatically</code>" },
            { name: "instagram_link_wording", in: "body", type: "string", required: false, desc: "What an Instagram post with a link must say, up to 60 characters" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Not an allowed value" }
          ])}
        </div>
      </section>

      <!-- Feature Tours -->
      <section class="section" id="feature-tours">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Feature Tours</h2>
        <div class="section-desc">
          <p>A feature tour is a short guided tour that introduces one feature to people who already use Makerble. Unlike a Welcome Tour it belongs to no Organisation: Makerble staff write it once. Its <code>status</code> is <code>draft</code>, <code>amends_needed</code> (a draft that came back from review) or <code>live</code>; only a live tour is shown to anyone. A <code>live</code> tour with a <code>page_key</code> is offered by "Take the tour" on that page's Intro (the Show/Hide Guidance panel at the top of a Manage page, such as <code>contacts</code>); each Intro has at most one live tour. The link can also be set from the Intro's side, with <code>feature_tour_id</code> on <code>PATCH /guidance_panels/{key}</code>. <code>auto_prompt</code> offers it once, the first time someone opens its page. Each tour's <code>launch_url</code> starts it from its first stop for whoever opens it, while it is live, so it can be linked from a user guide article, an email, an announcement or a chat; someone signed out signs in first.</p>
          <p>Each stop is one of the stops Welcome Tours use, named by <code>stop_key</code>, and shows Makerble's <code>default_title</code> and <code>default_body</code> unless it has its own <code>title</code> or <code>body</code>. <code>GET /tour_stops</code> lists every stop Makerble knows, grouped by feature, with the page each opens and its default wording. System Access users (Makerble staff) only; anyone else gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/feature_tours", "List feature tours", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated feature tours, each with its stops in order" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ])}
          ${endpointCard("GET", "/tour_stops", "List the stops a tour can use", true, [
            { name: "group_name", type: "string", required: false, desc: "Only the stops in this feature group, e.g. <code>Registers</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated stops in registry order, each with its <code>key</code> (a tour stop's <code>stop_key</code>), <code>label</code>, <code>group_name</code>, <code>page</code>, <code>action</code>, default wording, <code>empty</code> variant, <code>shown_to</code>, and how many feature tours and Welcome Tours use it" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" }
          ], "The stops Welcome Tours and feature tours are built from. The list is the same for everyone and changes only when Makerble releases new stops.")}
          ${endpointCard("PATCH", "/tour_stops/{key}", "Change a stop's default wording", true, [
            { name: "key", in: "path", type: "string", required: true, desc: "The stop's key, from <code>GET /tour_stops</code>" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The stop with its new default wording" },
            { code: "403", cls: "response-4xx", desc: "The user isn't a Marketing or Admin user" },
            { code: "404", cls: "response-4xx", desc: "No stop has this key" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. a title over 120 characters" }
          ], "Body: <code>default_title</code>, <code>default_body</code>. Only the fields sent change; an empty one goes back to Makerble's original. Every tour stop without its own wording shows the new default.")}
          ${endpointCard("GET", "/feature_tours/{id}", "Get a feature tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The feature tour with its stops" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("GET", "/feature_tours/{id}/funnel", "Get a feature tour's funnel", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The tour's <code>totals</code> (<code>started</code>, <code>completed</code>, <code>in_progress</code>, <code>ended_early</code>) and, for each stop in order, how many people <code>reached</code>, <code>completed</code>, <code>skipped_by_user</code> and <code>skipped_by_system</code> it" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ], "The same numbers as the tour's Funnel page in Site Overview › Feature Tours, counting each person once per stop and event. Stop counts start on <code>counts_since</code>, the day they were first recorded; the totals cover everyone who has taken the tour.")}
          ${endpointCard("POST", "/feature_tours", "Create a feature tour", true, [], [
            { code: "201", cls: "response-2xx", desc: "Feature tour created (a draft unless <code>status</code> is <code>live</code>)" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. a key already taken, an unknown page_key or stop_key, or live with no stops" }
          ], "Body: <code>key</code> (unique, lowercase words joined by underscores), <code>name</code>, <code>status</code>, <code>page_key</code>, <code>auto_prompt</code>, <code>stops: [{stop_key, position, title, body}]</code>.")}
          ${endpointCard("PATCH", "/feature_tours/{id}", "Update a feature tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Feature tour updated" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. live with no stops, or a second live tour on the same Intro" }
          ], "Only the fields sent change. A stop with an <code>id</code> is changed, one without is added, and <code>_destroy: true</code> removes it. An empty <code>title</code> or <code>body</code> shows Makerble's default.")}
          ${endpointCard("DELETE", "/feature_tours/{id}", "Delete a feature tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature tour ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Deleted, with its stops and everyone's progress through it" },
            { code: "403", cls: "response-4xx", desc: "The user doesn't have System Access" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
        </div>
      </section>

      <section class="section" id="training-materials">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Training Materials</h2>
        <div class="section-desc">
          <p>An Organisation's Training materials are links to its own training documents and videos, such as crib sheets in Google Docs, Word Online or SharePoint, or Loom videos. They appear on the Training materials page under Helpdesk. Makerble keeps the link, not the document. Each material is for the whole Organisation (<code>all_organisation</code>), or for one or more Teams (<code>team_ids</code>) and Workspaces (<code>project_ids</code>).</p>
          <p>Anyone in the Organisation can list the materials they may see: those for everyone, for their Teams, and for Workspaces they have a role on. Organisation Admins and Makerble staff (System Access) see them all, add, change and remove them. Team Leaders and Project Editors add them, and change and remove the ones they own. Whoever may change a material sees <code>review_due</code> on it when it was last reviewed more than 12 months ago. Someone with no part in the Organisation gets <code>403</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/training_materials", "List an Organisation's Training materials", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "project_id", type: "integer", required: false, desc: "Only the materials linked to this Workspace" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "ISO 8601 incremental sync" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Paginated Training materials the user may see, by name" },
            { code: "403", cls: "response-4xx", desc: "The user has no part in the Organisation" },
            { code: "404", cls: "response-4xx", desc: "Organisation not found" }
          ])}
          ${endpointCard("POST", "/organisations/{organisation_id}/training_materials", "Add a Training material", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" }
          ], [
            { code: "201", cls: "response-2xx", desc: "Training material added" },
            { code: "403", cls: "response-4xx", desc: "Not an Organisation Admin, Team Leader or Project Editor of the Organisation" },
            { code: "422", cls: "response-4xx", desc: "Validation failed, e.g. no name, a link not starting https://, or not linked to anyone" }
          ], "Body: <code>name</code>, <code>url</code> (starting https://), <code>description</code>, <code>material_type</code> (<code>document</code> or <code>video</code>), <code>all_organisation</code>, <code>team_ids</code>, <code>project_ids</code> (at least one of the three), <code>owner_id</code> (an Organisation Admin, Team Leader or Project Editor; defaults to the user). Share the document with the same people, or they will see a request-access page.")}
          ${endpointCard("PATCH", "/organisations/{organisation_id}/training_materials/{id}", "Change a Training material", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "id", in: "path", type: "integer", required: true, desc: "Training material ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Training material updated" },
            { code: "403", cls: "response-4xx", desc: "Not allowed to change it: not an Organisation Admin, nor a Team Leader or Project Editor who owns it" },
            { code: "404", cls: "response-4xx", desc: "Not found" },
            { code: "422", cls: "response-4xx", desc: "Validation failed" }
          ], "Only the fields sent change; <code>team_ids</code> and <code>project_ids</code> replace who it is linked to. Send <code>mark_as_reviewed: true</code> to set its last reviewed date to now.")}
          ${endpointCard("DELETE", "/organisations/{organisation_id}/training_materials/{id}", "Remove a Training material", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "id", in: "path", type: "integer", required: true, desc: "Training material ID" }
          ], [
            { code: "204", cls: "response-2xx", desc: "Removed from Makerble; the document itself is untouched" },
            { code: "403", cls: "response-4xx", desc: "Not allowed to remove it: not an Organisation Admin, nor a Team Leader or Project Editor who owns it" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
        </div>
      </section>

      <!-- Training Tours -->
      <section class="section" id="training-tours">
        <div class="section-eyebrow">Integrations</div>
        <h2 class="section-title">Training Tours</h2>
        <div class="section-desc">
          <p>The guided tours on the Training materials page under Helpdesk. <strong>Tours picked for me</strong> lists the Welcome Tours picked for you in an Organisation: its tour for everyone, and the tour of each Team you are in there. <strong>All training tours</strong> lists every feature tour, the short tours that each introduce one feature, with how far you have got.</p>
          <p>Starting or restarting a tour sets it running from its first stop; it appears the next time you open a Makerble page. Someone with no part in the Organisation gets <code>403</code> for its Welcome Tours.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/picked_tours", "List the Welcome Tours picked for you", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{page, page_size, page_count, total_count, data: [{id, name, team, stop_count, status}]}</code>; status is <code>not_started</code>, <code>started</code> or <code>finished</code>" },
            { code: "403", cls: "response-4xx", desc: "You have no part in this Organisation" }
          ])}
          ${endpointCard("POST", "/organisations/{organisation_id}/picked_tours/{id}/restart", "Restart a Welcome Tour picked for you", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "Organisation ID" },
            { name: "id", in: "path", type: "integer", required: true, desc: "Welcome Tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{id, status: \"started\", url}</code>; url is the page its first stop opens" },
            { code: "422", cls: "response-4xx", desc: "The tour wasn't picked for you" }
          ])}
          ${endpointCard("GET", "/training_tours", "List every training tour", true, [
            { name: "status", type: "string", required: false, desc: "<code>ready_to_watch</code>, <code>started</code> or <code>completed</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page (default 10, max 200)" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{page, page_size, page_count, total_count, data: [{id, name, stop_count, status}]}</code>" },
            { code: "422", cls: "response-4xx", desc: "An unknown status" }
          ])}
          ${endpointCard("POST", "/training_tours/{id}/start", "Start a training tour", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Feature tour ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{id, status: \"started\", url}</code>" },
            { code: "422", cls: "response-4xx", desc: "The tour isn't live" }
          ])}
        </div>
      </section>

      <!-- Age Bands -->
      <section class="section" id="age-bands">
        <div class="section-eyebrow">Demographics</div>
        <h2 class="section-title">Age Bands</h2>
        <div class="section-desc">
          <p>Age bands group Contacts by age, worked out from each Contact's Date of Birth as of today, so a Contact moves band when their birthday passes. Bands are stored as the age each one starts at: <code>[0, 13, 18, 25]</code> means 0–12, 13–17, 18–24 and 25 and over.</p>
          <p>Every Organisation has age bands (by default 0–12, 13–17, 18–24 and 25 and over), set under <strong>Organisation Preferences › Age bands</strong>. An Album (Portfolio) or Project can have its own on its Preferences page, and otherwise uses its Organisation's; <code>source</code> says whose bands are in use. The <strong>Age band</strong> card on the Demographics tab of Manage Contacts uses the same bands.</p>
          <p>Anyone in the Organisation can read age bands and counts. Only the Organisation's admins can change its bands, an Album's managers its bands, and whoever can change Project Preferences a Project's. Another Organisation's records answer <code>404</code>.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> To report how many Contacts in a Project are in each age band, call <code>GET /organisations/{organisation_id}/age_band_counts?project_id=…</code>. Bands with fewer Contacts than the Organisation's Minimum Results Threshold come back with <code>contacts: null</code> and are added up under "Below Threshold".</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/organisations/{organisation_id}/age_bands", "Get an Organisation's age bands", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "source, starts (the age each band starts at) and bands (e.g. \"0–12\")" },
            { code: "404", cls: "response-4xx", desc: "Not in this Organisation" }
          ])}
          ${endpointCard("PUT", "/organisations/{organisation_id}/age_bands", "Set an Organisation's age bands", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "starts", in: "body", type: "integer[]", required: true, desc: "The age each band starts at (0 to 120), in any order; saved sorted and unique" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The age bands after the change" },
            { code: "403", cls: "response-4xx", desc: "Not an admin of this Organisation" },
            { code: "404", cls: "response-4xx", desc: "Not in this Organisation" },
            { code: "422", cls: "response-4xx", desc: "No starting ages" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/age_band_counts", "Count an Organisation's Contacts by age band", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "album_id", type: "integer", required: false, desc: "Count only this Album's Contacts, by its age bands" },
            { name: "project_id", type: "integer", required: false, desc: "Count only this Project's Contacts, by its age bands" }
          ], [
            { code: "200", cls: "response-2xx", desc: "source, total_count and data: [{band, contacts}], with \"Under X\", \"Date of birth in the future\" and \"No date of birth\" only when someone is in them" },
            { code: "404", cls: "response-4xx", desc: "Not in this Organisation, or the Album or Project isn't one of its own" }
          ])}
          ${endpointCard("GET", "/organisations/{organisation_id}/household_counts", "Count the households an Organisation's Contacts are in", true, [
            { name: "organisation_id", in: "path", type: "integer", required: true, desc: "The Organisation (Charity) ID" },
            { name: "filter_data", type: "object", required: false, desc: "Manage Contacts filters choosing the Contacts, e.g. <code>filter_data[created_at_from]=01/01/2026 - 31/03/2026</code>" },
            { name: "project_id", type: "integer", required: false, desc: "Count only this Project's Contacts" }
          ], [
            { code: "200", cls: "response-2xx", desc: "total_households, contacts_in_households, hidden_contacts and data: [{make_up, roles, households, hidden_contacts}], most common make-up first" },
            { code: "401", cls: "response-4xx", desc: "Not authenticated" },
            { code: "404", cls: "response-4xx", desc: "Not in this Organisation" }
          ], "The households panel on Manage Contacts. Contacts linked by Relationships in categories that count as a household, directly or through other Contacts, are one household. A household counts when one of its members matches the filters. Each make-up counts every member; hidden_contacts says how many you don't have permission to see.")}
          ${endpointCard("GET", "/albums/{album_id}/age_bands", "Get an Album's age bands", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Album's (Bundle's) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Its own bands (source: album), or its Organisation's (source: organisation)" },
            { code: "404", cls: "response-4xx", desc: "An Album you can't see" }
          ])}
          ${endpointCard("PUT", "/albums/{album_id}/age_bands", "Set an Album's age bands", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Album's (Bundle's) ID" },
            { name: "starts", in: "body", type: "integer[]", required: false, desc: "Its own bands: the age each starts at" },
            { name: "use_organisation_bands", in: "body", type: "boolean", required: false, desc: "true removes its own bands so it uses its Organisation's" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The age bands after the change" },
            { code: "403", cls: "response-4xx", desc: "Not one of the Album's managers" },
            { code: "404", cls: "response-4xx", desc: "An Album you can't see" },
            { code: "422", cls: "response-4xx", desc: "No starting ages" }
          ])}
          ${endpointCard("GET", "/projects/{project_id}/age_bands", "Get a Project's age bands", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Project's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Its own bands (source: project), or its Organisation's (source: organisation)" },
            { code: "404", cls: "response-4xx", desc: "Another Organisation's Project" }
          ])}
          ${endpointCard("PUT", "/projects/{project_id}/age_bands", "Set a Project's age bands", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Project's ID" },
            { name: "starts", in: "body", type: "integer[]", required: false, desc: "Its own bands: the age each starts at" },
            { name: "use_organisation_bands", in: "body", type: "boolean", required: false, desc: "true removes its own bands so it uses its Organisation's" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The age bands after the change" },
            { code: "403", cls: "response-4xx", desc: "Can't change this Project's Preferences" },
            { code: "404", cls: "response-4xx", desc: "Another Organisation's Project" },
            { code: "422", cls: "response-4xx", desc: "No starting ages" }
          ])}
        </div>
      </section>

      <!-- Focus -->
      <section class="section" id="focus">
        <div class="section-eyebrow">Today</div>
        <h2 class="section-title">Focus</h2>
        <div class="section-desc">
          <p>Focus, under <strong>Today</strong> in the sidebar, is one list of everything that needs you, grouped by when it's due: <strong>Overdue</strong>, <strong>Today</strong>, <strong>This week</strong> (the next 7 days) and <strong>Later</strong> (further away, or no due date). Its first source is <strong>Checklist Actions</strong>: for each Contact and Checklist, the next step not done, when you are responsible for it.</p>
          <p><code>scope=me</code> gives what you are responsible for, including "the colleague who added this checklist" when that was you; <code>scope=teams</code> adds what your Teams are responsible for. Only Contacts you can see are included, and there is no view of everyone's work.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/focus", "Get what needs you, as on your Focus page", true, [
            { name: "scope", type: "string", required: false, desc: "<code>me</code> (default) or <code>teams</code>, when you are in a Team" },
            { name: "type", type: "string", required: false, desc: "Only items from one source, e.g. <code>checklist_actions</code>" },
            { name: "section", type: "string", required: false, desc: "<code>overdue</code>, <code>today</code>, <code>this_week</code> or <code>later</code>" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Default 10, max 200" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{scope, teams, type, sources, counts, sections, page, page_size, page_count, total_count, data}</code>; each item has <code>id</code>, <code>type</code>, <code>title</code>, <code>contact</code>, <code>context</code>, <code>url</code>, <code>due_on</code>, <code>due_text</code>, <code>section</code> and <code>action</code>, most overdue first" },
            { code: "422", cls: "response-4xx", desc: "An unknown section" }
          ], "<code>counts</code>, <code>sections</code> and <code>sources</code> describe the whole list, whatever section or page you ask for.")}
          ${endpointCard("PATCH", "/focus/settings", "Choose what your Focus page shows", true, [
            { name: "shown_sources", in: "body", type: "string[]", required: true, desc: "The source keys to show; every other source is switched off; <code>[]</code> for none" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{sources: [{key, label, shown}]}</code>" },
            { code: "422", cls: "response-4xx", desc: "No <code>shown_sources</code>" }
          ], "As under ⚙ What Focus shows you. Saved for you only; your email and web notification settings are unchanged.")}
        </div>
      </section>

      <!-- Start page -->
      <section class="section" id="start-page">
        <div class="section-eyebrow">Today</div>
        <h2 class="section-title">Start page</h2>
        <div class="section-desc">
          <p>Your start page is where you land after signing in, and where <strong>Home</strong> and the Makerble logo take you. You choose it under <strong>Personal Settings › Preferences › Start page</strong> from the Today pages: <strong>Newsfeed</strong> (formerly My Home, the default), <strong>Focus</strong>, <strong>Snapshot</strong> and <strong>Autopilot</strong>.</p>
          <p>Focus and Snapshot are offered while they are in the Today section of your sidebar, and Autopilot while it is on for one of your Organisations. If the page you chose is no longer offered, Newsfeed is used instead. If you choose Focus but can neither see nor create a Checklist, Home takes you to Newsfeed with a note saying why.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/start_page", "Get your start page", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>{start_page, options: [{key, label, description}]}</code>" }
          ], "<code>options</code> lists only the pages you can choose.")}
          ${endpointCard("PATCH", "/start_page", "Choose your start page", true, [
            { name: "start_page", in: "body", type: "string", required: true, desc: "<code>newsfeed</code>, <code>focus</code>, <code>snapshot</code> or <code>autopilot</code>: one of the <code>options</code> GET returns" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{start_page, options}</code>, as GET returns" },
            { code: "422", cls: "response-4xx", desc: "No <code>start_page</code>, or a page not offered to you" }
          ], "Saved for you only.")}
        </div>
      </section>

      <!-- My Apps menu -->
      <section class="section" id="my-apps-menu">
        <div class="section-eyebrow">Navigation</div>
        <h2 class="section-title">My Apps menu</h2>
        <div class="section-desc">
          <p>Whether the <strong>My Apps</strong> button shows in your top menu. You choose it under <strong>Personal Settings › Preferences › Show My Apps in the top menu</strong>. Colleagues who joined before this setting existed have it on; new colleagues start with it off, as the Project Toolbar and sidebar take them to the same places.</p>
          <p>Contacts with a login and Survey Portal users have no My Apps menu, so <code>offered</code> is false for them and the setting can't be changed.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/my_apps_menu", "Get whether My Apps shows", true, [], [
            { code: "200", cls: "response-2xx", desc: "<code>{offered, shown}</code>" }
          ])}
          ${endpointCard("PATCH", "/my_apps_menu", "Show or hide My Apps", true, [
            { name: "shown", in: "body", type: "boolean", required: true, desc: "<code>true</code> to show My Apps in your top menu, <code>false</code> to hide it" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{offered, shown}</code>, as GET returns" },
            { code: "422", cls: "response-4xx", desc: "<code>shown</code> is not true or false, or you have no My Apps menu" }
          ], "Saved for you only. It takes effect the next time a page loads in full.")}
        </div>
      </section>

      <!-- Snapshot -->
      <section class="section" id="snapshot">
        <div class="section-eyebrow">Today</div>
        <h2 class="section-title">Snapshot</h2>
        <div class="section-desc">
          <p>The Snapshot, under <strong>Today</strong> in the sidebar, puts one Album's (Portfolio's) or Project's headline numbers on one page. <strong>Who we're working with</strong> shows how its Contacts split by a Ratio Set (as on the Demographics tab), by age band and, on an Album, by Project. <strong>How the work is going</strong> shows one headline number per Results Canvas column. <strong>Workload</strong> shows up to three Workflow, Cohort or Formula Trackers.</p>
          <p>The Album's or Project's editors choose what goes on it on the <strong>Snapshot</strong> tab of its Preferences. GET lists what it shows and every choice there is, each with a <code>key</code> such as <code>age_band</code>, <code>ratio_set:12</code> or <code>Change:31</code>; PUT takes those keys. Until anyone chooses, <code>customised</code> is false and the defaults apply: Age band and the first two Ratio Sets, the first metric in each column, and no Workload tiles.</p>
          <p><code>GET /snapshot</code> gives the numbers themselves, counted by the Demographics tab's rules for the Contacts you can view, with each tile's result for the Results Canvas's current period, or all time when there are no deadlines (<code>timeframe</code> says which). Without an id it reads your pinned Album or Project, or else the last one you viewed; <code>PUT /snapshot/pin</code> pins one.</p>
          <p><code>POST /snapshot/share_link</code> makes your read-only link to an Album's or Project's Snapshot, as the <strong>Share</strong> button does, or returns the one you already have. Anyone with the link can open the Snapshot without a Makerble account; it shows the numbers as you see them, and stops working when you turn it off with <code>DELETE</code> or can no longer see the Album or Project.</p>
          <p>Anyone in the Organisation (or who can see the Album) can read the settings. Only the Album's managers, or whoever can change a Project's Preferences, can change them. Another Organisation's records answer <code>404</code>.</p>
        </div>
        <div class="callout callout-tip">
          <span class="callout-icon">✓</span>
          <span><strong>Workflow tip:</strong> PUT changes only what you send, so <code>{"tiles": {"engagement": null}}</code> hides the Engagement tile and leaves everything else as it is.</span>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/snapshot", "Get an Album's or Project's Snapshot", true, [
            { name: "album_id", type: "integer", required: false, desc: "The Album's (Bundle's) ID" },
            { name: "project_id", type: "integer", required: false, desc: "The Project's ID. With neither, your pinned Album or Project, or else the last one you viewed" }
          ], [
            { code: "200", cls: "response-2xx", desc: "showing, contacts_count, timeframe, panels (rows of label, contacts, percent; contacts null below the threshold), tiles and workload (each with its value for timeframe)" },
            { code: "404", cls: "response-4xx", desc: "An Album or Project you can't see, or none named, pinned or viewed" }
          ])}
          ${endpointCard("PUT", "/snapshot/pin", "Pin an Album or Project as your Snapshot", true, [
            { name: "album_id", in: "body", type: "integer", required: false, desc: "The Album's (Bundle's) ID" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "The Project's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "pinned: the Album or Project now pinned" },
            { code: "404", cls: "response-4xx", desc: "An Album or Project you can't see" }
          ])}
          ${endpointCard("GET", "/snapshot/share_link", "Get your share link to a Snapshot", true, [
            { name: "album_id", type: "integer", required: false, desc: "The Album's (Bundle's) ID" },
            { name: "project_id", type: "integer", required: false, desc: "The Project's ID. Give this or album_id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "share_link: url, created_at and showing" },
            { code: "404", cls: "response-4xx", desc: "No working link, or an Album or Project you can't see" }
          ])}
          ${endpointCard("POST", "/snapshot/share_link", "Share an Album's or Project's Snapshot", true, [
            { name: "album_id", in: "body", type: "integer", required: false, desc: "The Album's (Bundle's) ID" },
            { name: "project_id", in: "body", type: "integer", required: false, desc: "The Project's ID. Give this or album_id" }
          ], [
            { code: "201", cls: "response-2xx", desc: "share_link: your working read-only link (url, created_at, showing), made or already there" },
            { code: "404", cls: "response-4xx", desc: "An Album or Project you can't see" }
          ])}
          ${endpointCard("DELETE", "/snapshot/share_link", "Turn off your share link to a Snapshot", true, [
            { name: "album_id", type: "integer", required: false, desc: "The Album's (Bundle's) ID" },
            { name: "project_id", type: "integer", required: false, desc: "The Project's ID. Give this or album_id" }
          ], [
            { code: "200", cls: "response-2xx", desc: "<code>{disabled: true}</code>; the link no longer opens" },
            { code: "404", cls: "response-4xx", desc: "No working link, or an Album or Project you can't see" }
          ])}
          ${endpointCard("GET", "/albums/{album_id}/snapshot_settings", "Get what an Album's Snapshot shows", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Album's (Bundle's) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "customised, panels, tiles (choice null = hidden), workload and choices" },
            { code: "404", cls: "response-4xx", desc: "An Album you can't see" }
          ])}
          ${endpointCard("PUT", "/albums/{album_id}/snapshot_settings", "Choose what an Album's Snapshot shows", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Album's (Bundle's) ID" },
            { name: "panels", in: "body", type: "string[]", required: false, desc: "Panel keys in display order; split_by_project is for Albums only; [] shows none" },
            { name: "tiles", in: "body", type: "object", required: false, desc: "Results Canvas column (activities, engagement, potential, behaviour, growth) => key, or null to hide the tile" },
            { name: "workload", in: "body", type: "string[]", required: false, desc: "Up to three tracker keys; null hides a tile" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Not one of the Album's managers" },
            { code: "404", cls: "response-4xx", desc: "An Album you can't see" },
            { code: "422", cls: "response-4xx", desc: "A key that can't go where it was put" }
          ])}
          ${endpointCard("GET", "/projects/{project_id}/snapshot_settings", "Get what a Project's Snapshot shows", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Project's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "customised, panels, tiles (choice null = hidden), workload and choices" },
            { code: "404", cls: "response-4xx", desc: "Another Organisation's Project" }
          ])}
          ${endpointCard("PUT", "/projects/{project_id}/snapshot_settings", "Choose what a Project's Snapshot shows", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Project's ID" },
            { name: "panels", in: "body", type: "string[]", required: false, desc: "Panel keys in display order; [] shows none" },
            { name: "tiles", in: "body", type: "object", required: false, desc: "Results Canvas column (activities, engagement, potential, behaviour, growth) => key, or null to hide the tile" },
            { name: "workload", in: "body", type: "string[]", required: false, desc: "Up to three tracker keys; null hides a tile" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Can't change this Project's Preferences" },
            { code: "404", cls: "response-4xx", desc: "Another Organisation's Project" },
            { code: "422", cls: "response-4xx", desc: "A key that can't go where it was put" }
          ])}
        </div>
      </section>

      <!-- Impact Celebrations (CP-9059) -->
      <section class="section" id="impact-celebrations">
        <div class="section-eyebrow">Workspaces &amp; Portfolios</div>
        <h2 class="section-title">Impact Celebrations</h2>
        <div class="section-desc">
          <p>Impact Celebrations announce good news for a Workspace (Project) or Portfolio (Album) automatically. Its editors switch them on and tick the metrics worth celebrating, on the <strong>Impact Celebrations</strong> tab of its Preferences. Every hour Makerble checks: when a ticked metric reaches its target (a dated target, or the one-off target when there are no dated ones), when a ticked Engagement Tracker reaches 10, 100, 1,000 and every tenfold after (whether or not it also has a target), or when at least 80% of the Contacts judged on a ticked Choice tracker have improved between their first and latest answers, its colleagues see a popup announcement for 7 days, with an animation and confetti.</p>
          <p>Each target, each milestone and each Choice tracker celebrates once. Anything already reached when first checked (just ticked, or a target just set or lowered) is recorded without a popup, with <code>recorded_silently: true</code>. GET lists every metric that can celebrate, each with a <code>key</code> such as <code>Change-12</code> that PATCH takes in <code>metric_keys</code>.</p>
          <p>A target or milestone fills a progress bar. When Contacts improve, the popup plays the animation in <code>improvement_animation</code>: <code>people</code> (People rising), <code>ring</code> (Ring passes 80%), <code>shift</code> (Answers shift up), or <code>random</code>, a different one each time (the default). Each celebration says which one it played in <code>animation</code>.</p>
          <p>Only whoever may edit the Workspace's or Portfolio's targets can read or change its Impact Celebrations; anyone else gets <code>403</code>. A Workspace or Portfolio that doesn't exist answers <code>404</code>.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/projects/{project_id}/celebration_settings", "Get a Workspace's Impact Celebrations settings", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Workspace's (Project's) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "enabled, improvement_animation, and metrics: every metric that can celebrate, with key, kind (target, milestone or improvement), celebrates_when, ticked and can_tick" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Workspace's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Workspace" }
          ])}
          ${endpointCard("PATCH", "/projects/{project_id}/celebration_settings", "Switch a Workspace's Impact Celebrations on or off, and choose the metrics", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Workspace's (Project's) ID" },
            { name: "enabled", in: "body", type: "boolean", required: false, desc: "Whether Impact Celebrations are on" },
            { name: "metric_keys", in: "body", type: "string[]", required: false, desc: "Keys of the metrics to tick; [] unticks every one" },
            { name: "improvement_animation", in: "body", type: "string", required: false, desc: "random, people, ring or shift: the animation when Contacts improve" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Workspace's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Workspace" },
            { code: "422", cls: "response-4xx", desc: "A metric that can't celebrate there, or an unknown animation" }
          ])}
          ${endpointCard("GET", "/projects/{project_id}/celebrations", "List a Workspace's Impact Celebrations so far", true, [
            { name: "project_id", in: "path", type: "integer", required: true, desc: "The Workspace's (Project's) ID" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Results per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "Only those changed after this datetime" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Newest first: kind, metric, target, reached_on, days_early, recorded_silently, animation and the announcement shown" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Workspace's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Workspace" }
          ])}
          ${endpointCard("GET", "/albums/{album_id}/celebration_settings", "Get a Portfolio's Impact Celebrations settings", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Portfolio's (Album's) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "As for a Workspace; its popups go to colleagues on its open Workspaces and its editors" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Portfolio's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Portfolio" }
          ])}
          ${endpointCard("PATCH", "/albums/{album_id}/celebration_settings", "Switch a Portfolio's Impact Celebrations on or off, and choose the metrics", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Portfolio's (Album's) ID" },
            { name: "enabled", in: "body", type: "boolean", required: false, desc: "Whether Impact Celebrations are on" },
            { name: "metric_keys", in: "body", type: "string[]", required: false, desc: "Keys of the metrics to tick; [] unticks every one" },
            { name: "improvement_animation", in: "body", type: "string", required: false, desc: "random, people, ring or shift: the animation when Contacts improve" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The settings after the change" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Portfolio's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Portfolio" },
            { code: "422", cls: "response-4xx", desc: "A metric that can't celebrate there, or an unknown animation" }
          ])}
          ${endpointCard("GET", "/albums/{album_id}/celebrations", "List a Portfolio's Impact Celebrations so far", true, [
            { name: "album_id", in: "path", type: "integer", required: true, desc: "The Portfolio's (Album's) ID" },
            { name: "page", type: "integer", required: false, desc: "Page number (default 1)" },
            { name: "per_page", type: "integer", required: false, desc: "Results per page (default 10, max 200)" },
            { name: "last_synced_datetime", type: "string", required: false, desc: "Only those changed after this datetime" }
          ], [
            { code: "200", cls: "response-2xx", desc: "As for a Workspace" },
            { code: "403", cls: "response-4xx", desc: "Can't edit this Portfolio's targets" },
            { code: "404", cls: "response-4xx", desc: "No such Portfolio" }
          ])}
          ${endpointCard("POST", "/celebrations/{id}/end", "End an Impact Celebration's popup now", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "The celebration's ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "The celebration, its announcement now ended" },
            { code: "403", cls: "response-4xx", desc: "Can't edit the Workspace's or Portfolio's targets" },
            { code: "404", cls: "response-4xx", desc: "No such celebration" },
            { code: "422", cls: "response-4xx", desc: "Its popup isn't showing" }
          ])}
        </div>
      </section>

      <!-- Ratio Sets -->
      <section class="section" id="ratio-sets">
        <div class="section-eyebrow">Reference data</div>
        <h2 class="section-title">Ratio Sets &amp; Sub Ratios</h2>
        <div class="section-desc">
          <p>Ratio Sets are reusable dropdown/list field definitions. Sub Ratios are the individual answer choices within a Ratio Set. Sub Ratio IDs are required when submitting Scale Indicator responses in a Story.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/ratio_sets", "List all Ratio Sets", true, [
            { name: "search", type: "string", required: false, desc: "Finds Dropdowns whose name, answer choices or places used (Contact Bio Forms, Project Templates, Event Forms, choice trackers and their Surveys) contain this text, ignoring case" },
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Paginated list — type: identity (Contact Bio Forms) or progress (Scale Indicators)" }])}
          ${endpointCard("GET", "/ratio_sets/{id}/records_populated", "Count the records holding answers from a Dropdown", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Dropdown (Ratio Set) ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Records populated, as on Manage Dropdowns: for Contacts, Stories, Projects, Events, Surveys and Ideas, the count in each organisation you are an Organisation Admin of, and external_usage (whether other organisations' records hold its answers). deletable is true once the Dropdown is in no form and no record holds its answers" },
            { code: "404", cls: "response-4xx", desc: "Not found, or a Dropdown you can't see" }
          ])}
          ${endpointCard("GET", "/sub_ratios", "List Sub Ratios (Answer Choices)", true, [
            { name: "ratio_set_ids[]", type: "integer", required: false, desc: "Filter by Ratio Set ID (repeat for multiple)" },
            { name: "page", type: "integer", required: false, desc: "Page number" }
          ], [{ code: "200", cls: "response-2xx", desc: "Answer choices with priority, default_criteria, and default_points for verdict scoring" }])}
          ${endpointCard("GET", "/sub_ratios/{id}", "Get a single Sub Ratio", true, [
            { name: "id", in: "path", type: "integer", required: true, desc: "Sub Ratio ID" }
          ], [
            { code: "200", cls: "response-2xx", desc: "Sub Ratio record" },
            { code: "404", cls: "response-4xx", desc: "Not found" }
          ])}
          ${endpointCard("GET", "/ratio_set_choiceables", "List Ratio Set selection rules", true, [
            { name: "beneficiary_category_ids[]", type: "integer", required: false, desc: "Filter by Contact Bio Form ID" }
          ], [{ code: "200", cls: "response-2xx", desc: "Single/limited_multiple/unlimited_multiple choice rules per Ratio Set" }])}
        </div>
      </section>

      <!-- Case Forms -->
      <section class="section" id="case-forms">
        <div class="section-eyebrow">Reference data</div>
        <h2 class="section-title">Case Forms</h2>
        <div class="section-desc">
          <p>Case Forms (Custom Field Categories in the API) define the structured fields available on a Case. Each form contains Custom Field Definitions — the reusable fields — and Custom Field Category Definitions — the record created when a field is added to a form.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/custom_field_categories", "List all Case Forms", true, [
            { name: "page", type: "integer", required: false, desc: "Page number" },
            { name: "per_page", type: "integer", required: false, desc: "Records per page" }
          ], [{ code: "200", cls: "response-2xx", desc: "Case Form schemas with field definition IDs and types" }])}
        </div>
      </section>

      <!-- Health -->
      <section class="section" id="health">
        <div class="section-eyebrow">Service</div>
        <h2 class="section-title">Health</h2>
        <div class="section-desc">
          <p>Checks that the service and its database are answering, and reports which build is running. No sign-in is needed. After a release, <code>commit</code> changes to the new build's commit and <code>uptime_seconds</code> starts again from a small number, so you can tell when the new version is live.</p>
        </div>
        <div class="endpoint-list">
          ${endpointCard("GET", "/health", "Check the service is up and which build is running", false, [], [
            { code: "200", cls: "response-2xx", desc: "status, database (true/false), uptime_seconds, commit (git SHA or null), built_at (ISO 8601 UTC or null) and environment" }
          ])}
        </div>
      </section>

    </main>

    <!-- Right code panel -->
    <aside class="panel" id="codePanel">
      <div class="panel-intro">
        <h3>Base URL</h3>
        <div class="code-block"><span class="s">https://makerble.com/api/v2</span></div>
        <h3>Authentication headers</h3>
        <div class="code-block"><span class="k">X-User-Email</span><span class="cm">: your@email.com</span>
<span class="k">X-User-Token</span><span class="cm">: your_token</span></div>
        <h3>Example request</h3>
        <div class="code-block"><span class="kw">curl</span> \\
  <span class="cm">https://makerble.com/api/v2/projects</span> \\
  <span class="cm">-H</span> <span class="s">"X-User-Email: you@org.com"</span> \\
  <span class="cm">-H</span> <span class="s">"X-User-Token: your_token"</span></div>
        <h3>Paginated response</h3>
        <div class="code-block">{
  <span class="k">"page"</span>: <span class="n">1</span>,
  <span class="k">"page_size"</span>: <span class="n">10</span>,
  <span class="k">"page_count"</span>: <span class="n">42</span>,
  <span class="k">"total_count"</span>: <span class="n">418</span>,
  <span class="k">"data"</span>: [ ... ]
}</div>
      </div>
      <div class="panel-mock-note">
        <strong>Mock server</strong> — test without real data:<br/>
        <code id="panelMockUrl" style="font-size:11px;font-family:var(--font-mono);color:#8fcf8e">/mock</code>
      </div>
      <div style="padding: 0 24px">
        <h3 style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.55);margin-bottom:12px">Creating a Story</h3>
        <div class="code-block" style="font-size:11px">{
  <span class="k">"story"</span>: {
    <span class="k">"story_group"</span>: <span class="s">"change_created"</span>,
    <span class="k">"story_format"</span>: <span class="s">"old"</span>,
    <span class="k">"project_id"</span>: <span class="n">572</span>,
    <span class="k">"story_category_id"</span>: <span class="n">327</span>,
    <span class="k">"text"</span>: <span class="s">"Session notes…"</span>,
    <span class="k">"created_at"</span>: <span class="s">"2024-06-01"</span>
  },
  <span class="k">"beneficiary_ids"</span>: [<span class="n">160498</span>],
  <span class="k">"story_changes"</span>: [{
    <span class="k">"change_id"</span>: <span class="n">199</span>,
    <span class="k">"number"</span>: <span class="n">1</span>
  }],
  <span class="k">"story_indicator_beneficiaries"</span>: [{
    <span class="k">"indicator_id"</span>: <span class="n">243</span>,
    <span class="k">"indicator_type"</span>: <span class="s">"scale"</span>,
    <span class="k">"outcome_id"</span>: <span class="n">145</span>,
    <span class="k">"sub_ratio_id"</span>: <span class="n">54</span>,
    <span class="k">"beneficiary_id"</span>: <span class="n">160498</span>
  }]
}</div>
      </div>
    </aside>

  </div>

  <script>
    // ── Set absolute URLs ──────────────────────────────────────────────
    const host = window.location.origin;
    document.getElementById('mockUrl').textContent = host + '/mock';
    document.getElementById('panelMockUrl').textContent = host + '/mock';
    document.getElementById('mockBtnTop').href = host + '/mock';

    // ── Toggle endpoint cards ──────────────────────────────────────────
    function toggle(header) {
      const body = header.nextElementSibling;
      body.classList.toggle('open');
    }

    // ── Highlight active nav link on scroll ───────────────────────────
    const sections = document.querySelectorAll('.section');
    const navLinks = document.querySelectorAll('.nav-link');

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach(link => {
            link.classList.toggle('active', link.getAttribute('href') === '#' + id);
          });
        }
      });
    }, { rootMargin: '-20% 0px -70% 0px' });

    sections.forEach(s => observer.observe(s));
  </script>
</body>
</html>`;
}

// ── Endpoint card template ────────────────────────────────────────────────────

function endpointCard(method, path, summary, requiresAuth, params = [], responses = [], extraDesc = "") {
  const badgeCls = `method-${method}`;
  const paramsHtml = params.length ? `
    <div class="subsection-label">Parameters</div>
    <table class="params-table">
      <thead><tr><th>Name</th><th>Type</th><th></th><th>Description</th></tr></thead>
      <tbody>
        ${params.map(p => `<tr>
          <td><span class="param-name">${p.name}</span><br/><span style="font-size:10px;color:#999">${p.in || "query"}</span></td>
          <td><span class="param-type">${p.type || "string"}</span></td>
          <td>${p.required ? '<span class="param-required">required</span>' : ''}</td>
          <td class="param-desc">${p.desc || ""}</td>
        </tr>`).join("")}
      </tbody>
    </table>` : "";

  const responsesHtml = responses.length ? `
    <div class="subsection-label">Responses</div>
    ${responses.map(r => `<div class="response-row"><span class="response-code ${r.cls}">${r.code}</span><span class="response-desc">${r.desc}</span></div>`).join("")}` : "";

  const authHtml = requiresAuth ? `<div class="auth-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Requires authentication</div>` : "";

  return `
    <div class="endpoint-card">
      <div class="endpoint-header" onclick="toggle(this)">
        <span class="method-badge ${badgeCls}">${method}</span>
        <div>
          <div class="endpoint-path">${path}</div>
          <div class="endpoint-summary">${summary}</div>
        </div>
      </div>
      <div class="endpoint-body">
        ${authHtml}
        ${extraDesc ? `<div class="endpoint-desc">${extraDesc}</div>` : ""}
        ${paramsHtml}
        ${responsesHtml}
      </div>
    </div>`;
}

// ─── Start ────────────────────────────────────────────────────────────────────

startPrism();

app.listen(PORT, () => {
  console.log(`\nMakerble API Docs running on http://localhost:${PORT}`);
  console.log(`  Docs:  http://localhost:${PORT}/`);
  console.log(`  Spec:  http://localhost:${PORT}/openapi.yaml`);
  console.log(`  Mock:  http://localhost:${PORT}/mock\n`);
});

export default app;
