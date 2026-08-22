# Nexus Ledger Multicloud Analytics Dashboard

Nexus Ledger correlates GCP commerce signals with Azure enterprise context and turns them into an operational decision surface. It provides KPI control metrics, trend analysis, forecast comparison, action audit trails, and explicit source health.

## Product Capabilities

- Dashboard, opportunities, analytics, and data-source routes.
- GCP BigQuery, Azure Blob, and AI forecast source health with latency and fallback status.
- Partial-failure handling: one unavailable provider no longer masks the remaining live data.
- Last-known-good local cache with retry, degraded-state messaging, and timeout-normalized API errors.
- Forecast modal with now-versus-then metrics, signed impact chart, refresh, commit, and rollback controls.
- Accessible modal behavior with initial focus, Escape support, focus trapping, focus restoration, and 44-pixel minimum controls.
- Responsive sidebar collapse, scroll-safe charts, and a warm archival operations aesthetic built on Fraunces and IBM Plex Mono.

## Technology

- React 18, Vite, React Router, Tailwind CSS, and Recharts.
- Express API for GCP BigQuery, Azure Blob telemetry, and Google Gemini forecast orchestration.
- Vitest, Testing Library, and Supertest for data orchestration, interaction, and API coverage.

## Local Development

Install both workspaces:

```bash
npm install
npm install --prefix server
```

Start the Vite client and Express API together:

```bash
npm run dev
```

The client runs on `http://localhost:3000` and proxies `/api` to `http://localhost:4000`.

## Quality Commands

```bash
npm run test
npm run build
npm run preview
npm start --prefix server
```

## Environment Variables

Server configuration remains private and is read by the Express API:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GOOGLE_APPLICATION_CREDENTIALS` | Required for BigQuery queries | Service-account JSON path |
| `GCP_PROJECT_ID` | Required for BigQuery queries | Google Cloud project |
| `GEMINI_API_KEY` | Optional | Enables AI forecast generation |
| `AZURE_STORAGE_ACCOUNT` | Optional | Azure storage account |
| `AZURE_STORAGE_KEY` or `AZURE_STORAGE_SAS_TOKEN` | Optional | Azure Blob access |
| `PORT` | Optional | Local API port, defaults to `4000` |

The server now starts without credentials and reports disconnected source health instead of exiting immediately. BigQuery-backed endpoints return explicit failures until credentials are supplied.

## Deployment Configuration

The repository includes Vercel configuration for the Vite frontend and SPA rewrites:

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist"
}
```

For full live API behavior, deploy `server/` separately to a Node runtime such as Render, Railway, Fly.io, Cloud Run, or Azure App Service. Then configure the deployed client with:

```text
VITE_GCP_API_BASE=https://your-api.example.com/api/gcp
VITE_AZURE_API_BASE=https://your-api.example.com/api/azure
```

The included `vercel.json` is suitable for the frontend and static preview. It does not turn the 1,900-line Express server into individual serverless functions; a persistent Node host is the correct target for BigQuery connection pooling, Azure Blob credentials, and Gemini caching.

## Security

Never commit `.env`, service-account JSON, storage keys, SAS tokens, or Gemini credentials. Use the deployment platform secret manager and grant the service account only the minimum BigQuery and storage permissions required.
