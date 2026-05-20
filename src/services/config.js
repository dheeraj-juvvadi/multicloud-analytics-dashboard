// ═══════════════════════════════════════════════════
// API CONFIGURATION
// Point these to your deployed Lambda / Cloud Function URLs
// ═══════════════════════════════════════════════════

const config = {
  // ── GCP (Module 1b) ──────────────────────────────
  // Your GCP Cloud Function endpoint for user-activity data
  GCP_API_BASE: import.meta.env.VITE_GCP_API_BASE || '/api/gcp',

  // ── Azure (Module 1c) ────────────────────────────
  // Azure enterprise-context endpoints
  AZURE_API_BASE: import.meta.env.VITE_AZURE_API_BASE || '/api/azure',

  // ── Analytics engine (Module 2) ──────────────────
  // If you run a separate analytics service; otherwise processed client-side
  ANALYTICS_API_BASE: import.meta.env.VITE_ANALYTICS_API_BASE || null,

  // ── Polling ──────────────────────────────────────
  POLL_INTERVAL_MS: Number(import.meta.env.VITE_POLL_INTERVAL_MS) || 5_000, // 5 s — data fetch
  UI_REFRESH_MS: Number(import.meta.env.VITE_UI_REFRESH_MS) || 15_000, // 15 s — UI update

  // ── Request defaults ─────────────────────────────
  REQUEST_TIMEOUT_MS: 10_000,
};

export default config;
