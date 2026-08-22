// ═══════════════════════════════════════════════════
// NEXUS API SERVER
// Connects to GCP BigQuery, serves REST endpoints
// for the React frontend to consume
// ═══════════════════════════════════════════════════

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { BigQuery } from '@google-cloud/bigquery';
import { BlobServiceClient, StorageSharedKeyCredential } from '@azure/storage-blob';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── Config ────────────────────────────────────────
const PORT = process.env.PORT || 4000;
const PROJECT_ID = process.env.GCP_PROJECT_ID;
const DATASET = process.env.BQ_DATASET || 'blinkit';
const DATASET_FALLBACKS = DATASET === 'blinkit'
  ? ['blinkit_analytics']
  : DATASET === 'blinkit_analytics'
    ? ['blinkit']
    : ['blinkit', 'blinkit_analytics'];
const CREDENTIALS_PATH = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_KEY_BACKUP = process.env.GEMINI_API_KEY_BACKUP;
const GEMINI_MODEL_PRIMARY = process.env.GEMINI_MODEL_PRIMARY || 'gemini-3-flash';
const GEMINI_MODEL_FALLBACK = 'gemini-2.5-flash';
const GEMINI_MODEL_DAILY_LIMIT = 20;
const GEMINI_MODEL_COOLDOWN_MS = 5 * 60 * 1000;
const GEMINI_FORECAST_CACHE_MS = 5 * 60 * 1000;
const GEMINI_FORECAST_PROMPT_PREFIX = `Project context: Blinkit is a grocery and delivery operations analytics product.
Audience: operators, category owners, city managers, support leads, and business stakeholders.
Tone: concrete, operational, concise, and business-first.
Focus on delivery reliability, retention, order flow, support load, revenue, and churn risk.
When describing impact, tie it to actual metric movement and the business lever behind it.
Avoid generic software wording, hype, or product-agnostic phrasing.`;
const AZURE_STORAGE_ACCOUNT = process.env.AZURE_STORAGE_ACCOUNT;
const AZURE_STORAGE_CONTAINER = process.env.AZURE_STORAGE_CONTAINER || 'azure-demo-datasets';
const AZURE_STORAGE_KEY = process.env.AZURE_STORAGE_KEY;
const AZURE_STORAGE_SAS_TOKEN = process.env.AZURE_STORAGE_SAS_TOKEN;
const AZURE_STORAGE_CONNECTION_STRING = process.env.AZURE_STORAGE_CONNECTION_STRING;
const AZURE_STORAGE_REQUIRE_LIVE = String(process.env.AZURE_STORAGE_REQUIRE_LIVE || 'true').toLowerCase() !== 'false';

const bq = CREDENTIALS_PATH
  ? new BigQuery({
      projectId: PROJECT_ID,
      keyFilename: CREDENTIALS_PATH,
    })
  : null;

const app = express();
app.use(cors());
app.use(express.json());

// In-memory audit trail for action execution lifecycle.
// For production, move this to a durable store.
const actionAuditLog = [];
let actionAuditId = 1;

function appendAuditLog(entry) {
  actionAuditLog.unshift({ id: actionAuditId++, createdAt: new Date().toISOString(), ...entry });
  if (actionAuditLog.length > 1000) actionAuditLog.pop();
}

const azureTableCache = new Map();
const AZURE_CACHE_TTL_MS = 30_000;
let azureContainerClient = null;
const geminiModelCooldowns = new Map();
const geminiModelUsage = new Map();
const geminiForecastCache = new Map();
const telemetryCache = new Map();
const TELEMETRY_CACHE_TTL_MS = 10_000;
const TELEMETRY_FILES = {
  forecastRuns: 'telemetry/forecast-runs.json',
  changeEvents: 'telemetry/change-events.json',
};
const forecastRuntimeState = {
  aiResponseMs: null,
  fallbackActivationMs: null,
  source: 'warming',
  correlated: false,
  updatedAt: null,
};

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const next = line[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
      continue;
    }

    cur += ch;
  }

  out.push(cur);
  return out;
}

function parseCsvText(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const headers = parseCsvLine(lines[0]);
  const rows = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const row = {};
    for (let j = 0; j < headers.length; j += 1) {
      row[headers[j]] = cols[j] ?? '';
    }
    rows.push(row);
  }

  return rows;
}

function asNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asBoolean(value) {
  if (typeof value === 'boolean') return value;
  const v = String(value ?? '').trim().toLowerCase();
  return v === 'true' || v === '1';
}

async function readAzureTable(tableName) {
  const key = tableName;
  const cached = azureTableCache.get(key);
  if (cached && (Date.now() - cached.loadedAt) < AZURE_CACHE_TTL_MS) {
    return cached.rows;
  }

  if (!azureContainerClient) {
    azureContainerClient = createAzureContainerClient();
  }

  const blobClient = azureContainerClient.getBlobClient(`${tableName}.csv`);
  const download = await blobClient.download();
  const body = await streamToString(download.readableStreamBody);
  const text = body || '';
  const rows = parseCsvText(text);
  azureTableCache.set(key, { rows, loadedAt: Date.now() });
  return rows;
}

function createAzureContainerClient() {
  if (AZURE_STORAGE_CONNECTION_STRING) {
    const service = BlobServiceClient.fromConnectionString(AZURE_STORAGE_CONNECTION_STRING);
    return service.getContainerClient(AZURE_STORAGE_CONTAINER);
  }

  if (AZURE_STORAGE_ACCOUNT && AZURE_STORAGE_KEY) {
    const cred = new StorageSharedKeyCredential(AZURE_STORAGE_ACCOUNT, AZURE_STORAGE_KEY);
    const service = new BlobServiceClient(`https://${AZURE_STORAGE_ACCOUNT}.blob.core.windows.net`, cred);
    return service.getContainerClient(AZURE_STORAGE_CONTAINER);
  }

  if (AZURE_STORAGE_ACCOUNT && AZURE_STORAGE_SAS_TOKEN) {
    const sas = AZURE_STORAGE_SAS_TOKEN.startsWith('?')
      ? AZURE_STORAGE_SAS_TOKEN
      : `?${AZURE_STORAGE_SAS_TOKEN}`;
    const service = new BlobServiceClient(`https://${AZURE_STORAGE_ACCOUNT}.blob.core.windows.net${sas}`);
    return service.getContainerClient(AZURE_STORAGE_CONTAINER);
  }

  throw new Error('Azure live storage credentials are not configured. Set AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_ACCOUNT with key/SAS.');
}

async function streamToString(readable) {
  if (!readable) return '';
  const chunks = [];
  for await (const chunk of readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function loadAzureDataset() {
  const [accounts, tickets, incidents, policies] = await Promise.all([
    readAzureTable('crm_accounts'),
    readAzureTable('support_tickets'),
    readAzureTable('cloud_incidents'),
    readAzureTable('policy_evaluations'),
  ]);

  return { accounts, tickets, incidents, policies };
}

async function readBlobJson(blobName, fallbackValue = []) {
  const cached = telemetryCache.get(blobName);
  if (cached && (Date.now() - cached.loadedAt) < TELEMETRY_CACHE_TTL_MS) {
    return cached.value;
  }

  const container = await getAzureContainerClient();
  const blob = container.getBlockBlobClient(blobName);

  try {
    const exists = await blob.exists();
    if (!exists) {
      telemetryCache.set(blobName, { value: fallbackValue, loadedAt: Date.now() });
      return fallbackValue;
    }

    const download = await blob.download();
    const text = await streamToString(download.readableStreamBody);
    const parsed = text ? JSON.parse(text) : fallbackValue;
    telemetryCache.set(blobName, { value: parsed, loadedAt: Date.now() });
    return parsed;
  } catch {
    return fallbackValue;
  }
}

async function writeBlobJson(blobName, value) {
  const container = await getAzureContainerClient();
  const blob = container.getBlockBlobClient(blobName);
  const payload = JSON.stringify(value, null, 2);
  await blob.upload(payload, Buffer.byteLength(payload), {
    blobHTTPHeaders: { blobContentType: 'application/json' },
  });
  telemetryCache.set(blobName, { value, loadedAt: Date.now() });
}

async function getAzureContainerClient() {
  if (!azureContainerClient) {
    azureContainerClient = createAzureContainerClient();
  }
  return azureContainerClient;
}

async function appendTelemetryEvent(type, payload) {
  const existing = await readBlobJson(TELEMETRY_FILES.changeEvents, []);
  const next = [
    {
      id: Date.now(),
      type,
      createdAt: new Date().toISOString(),
      ...payload,
    },
    ...existing,
  ].slice(0, 100);

  await writeBlobJson(TELEMETRY_FILES.changeEvents, next);
  return next[0];
}

async function clearCommittedTelemetryEvents() {
  const existing = await readBlobJson(TELEMETRY_FILES.changeEvents, []);
  const next = existing.filter((entry) => entry.type !== 'commit');
  await writeBlobJson(TELEMETRY_FILES.changeEvents, next);
  return {
    removedCount: existing.length - next.length,
    remainingCount: next.length,
  };
}

async function recordForecastRun(payload) {
  const existing = await readBlobJson(TELEMETRY_FILES.forecastRuns, []);
  const next = [
    {
      id: Date.now(),
      createdAt: new Date().toISOString(),
      ...payload,
    },
    ...existing,
  ].slice(0, 50);

  await writeBlobJson(TELEMETRY_FILES.forecastRuns, next);
  return next[0];
}

async function getTelemetrySnapshot() {
  const [forecastRuns, changeEvents] = await Promise.all([
    readBlobJson(TELEMETRY_FILES.forecastRuns, []),
    readBlobJson(TELEMETRY_FILES.changeEvents, []),
  ]);

  const committed = changeEvents.filter((entry) => entry.type === 'commit');
  const rolledBack = changeEvents.filter((entry) => entry.type === 'rollback');
  const forecastTotal = forecastRuns.length;

  return {
    forecastRuns,
    changeEvents,
    summary: {
      forecastTotal,
      committedTotal: committed.length,
      rollbackTotal: rolledBack.length,
      liveRetentionRate: forecastTotal > 0
        ? round(((committed.length - rolledBack.length) / forecastTotal) * 100, 1)
        : 0,
    },
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, digits = 1) {
  return Number(Number(value || 0).toFixed(digits));
}

function formatDurationMs(durationMs) {
  if (durationMs === null || durationMs === undefined) return '—';
  const ms = Number(durationMs);
  if (!Number.isFinite(ms)) return '—';
  return `${round(ms, 1)}ms`;
}

function updateForecastRuntimeState(meta = {}, context = {}) {
  const correlated = Boolean(context?.gcp?.orders && context?.azure?.accounts);
  if (Number.isFinite(Number(meta.aiResponseMs)) && Number(meta.aiResponseMs) > 0) {
    forecastRuntimeState.aiResponseMs = Number(meta.aiResponseMs);
  }
  if (Number.isFinite(Number(meta.fallbackActivationMs)) && Number(meta.fallbackActivationMs) > 0) {
    forecastRuntimeState.fallbackActivationMs = Number(meta.fallbackActivationMs);
  }
  forecastRuntimeState.source = meta.source || 'unknown';
  forecastRuntimeState.correlated = correlated;
  forecastRuntimeState.updatedAt = new Date().toISOString();
}

function formatLatency(durationNs) {
  const ms = Number(durationNs) / 1_000_000;
  if (ms < 1) return '<1ms';
  return `${round(ms, 1)}ms`;
}

function takeWords(text, maxWords = 15) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, maxWords).join(' ');
}

async function loadGcpOverviewSnapshot() {
  const [orders, delivery, marketing, feedback, products] = await Promise.all([
    query(`
      SELECT
        COUNT(*) AS totalOrders,
        ROUND(SUM(order_total), 2) AS totalRevenue,
        ROUND(AVG(order_total), 2) AS avgOrderValue,
        COUNT(DISTINCT customer_id) AS uniqueCustomers,
        COUNTIF(delivery_status = 'On Time') AS onTimeOrders,
        COUNTIF(delivery_status = 'Delayed') AS delayedOrders
      FROM \`${PROJECT_ID}.${DATASET}.orders\`
    `),
    query(`
      SELECT
        ROUND(AVG(delivery_time_minutes), 1) AS avgDeliveryMins,
        ROUND(AVG(distance_km), 2) AS avgDistanceKm,
        COUNT(DISTINCT delivery_partner_id) AS totalPartners
      FROM \`${PROJECT_ID}.${DATASET}.delivery_performance\`
    `),
    query(`
      SELECT
        COUNT(*) AS totalCampaigns,
        ROUND(SUM(spend), 2) AS totalSpend,
        ROUND(SUM(revenue_generated), 2) AS totalMarketingRevenue,
        ROUND(AVG(roas), 2) AS avgROAS,
        SUM(impressions) AS totalImpressions,
        SUM(conversions) AS totalConversions
      FROM \`${PROJECT_ID}.${DATASET}.marketing_performance\`
    `),
    query(`
      SELECT
        COUNT(*) AS totalFeedback,
        ROUND(AVG(rating), 2) AS avgRating,
        COUNTIF(sentiment = 'Positive') AS positiveCount,
        COUNTIF(sentiment = 'Negative') AS negativeCount,
        COUNTIF(sentiment = 'Neutral') AS neutralCount
      FROM \`${PROJECT_ID}.${DATASET}.customer_feedback\`
    `),
    query(`
      SELECT
        COUNT(*) AS totalProducts,
        COUNT(DISTINCT category) AS totalCategories,
        ROUND(AVG(margin_percentage), 1) AS avgMargin
      FROM \`${PROJECT_ID}.${DATASET}.products\`
    `),
  ]);

  return {
    orders: orders[0] || {},
    delivery: delivery[0] || {},
    marketing: marketing[0] || {},
    feedback: feedback[0] || {},
    products: products[0] || {},
  };
}

async function loadAzureOverviewSnapshot() {
  const { accounts, tickets, incidents, policies } = await loadAzureDataset();

  const openTickets = tickets.filter((t) => !['resolved', 'closed'].includes(String(t.status || '').toLowerCase()));
  const highSeverityTickets = tickets.filter((t) => ['high', 'critical'].includes(String(t.severity || '').toLowerCase()));
  const criticalIncidents = incidents.filter((i) => String(i.severity || '').toLowerCase() === 'critical');
  const unresolvedIncidents = incidents.filter((i) => !asBoolean(i.recovered));
  const policyViolations = policies.filter((p) => String(p.status || '').toUpperCase() === 'VIOLATION');
  const blockedActions = policies.filter((p) => asBoolean(p.action_blocked));

  const totalMrr = accounts.reduce((sum, a) => sum + asNumber(a.monthly_recurring_revenue), 0);
  const avgChurnRisk = accounts.length
    ? accounts.reduce((sum, a) => sum + asNumber(a.churn_risk_score), 0) / accounts.length
    : 0;

  return {
    accounts: {
      totalAccounts: accounts.length,
      totalMrr,
      avgChurnRisk: round(avgChurnRisk, 3),
    },
    support: {
      totalTickets: tickets.length,
      openTickets: openTickets.length,
      highSeverityTickets: highSeverityTickets.length,
    },
    incidents: {
      totalIncidents: incidents.length,
      criticalIncidents: criticalIncidents.length,
      unresolvedIncidents: unresolvedIncidents.length,
      estimatedRevenueAtRisk: incidents.reduce((sum, i) => sum + asNumber(i.estimated_revenue_at_risk), 0),
    },
    governance: {
      totalPolicyEvaluations: policies.length,
      violations: policyViolations.length,
      blockedActions: blockedActions.length,
    },
  };
}

function getGeminiForecastCacheKey(context) {
  return JSON.stringify({
    gcp: {
      orders: context?.gcp?.orders || {},
      feedback: context?.gcp?.feedback || {},
      marketing: context?.gcp?.marketing || {},
      products: context?.gcp?.products || {},
    },
    azure: {
      accounts: context?.azure?.accounts || {},
      support: context?.azure?.support || {},
      incidents: context?.azure?.incidents || {},
      governance: context?.azure?.governance || {},
    },
  });
}

function getGeminiDayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function getGeminiUsage(model) {
  const today = getGeminiDayKey();
  const usage = geminiModelUsage.get(model);
  if (!usage || usage.day !== today) {
    const freshUsage = { day: today, count: 0 };
    geminiModelUsage.set(model, freshUsage);
    return freshUsage;
  }
  return usage;
}

function hasGeminiQuota(model) {
  return getGeminiUsage(model).count < GEMINI_MODEL_DAILY_LIMIT;
}

function consumeGeminiQuota(model) {
  const usage = getGeminiUsage(model);
  usage.count += 1;
  geminiModelUsage.set(model, usage);
}

function getGeminiModelSequence() {
  const now = Date.now();
  const models = [GEMINI_MODEL_PRIMARY, GEMINI_MODEL_FALLBACK].filter(Boolean);
  const preferred = [];
  const cooling = [];

  for (const model of models) {
    if (!hasGeminiQuota(model)) {
      continue;
    }
    const blockedUntil = geminiModelCooldowns.get(model) || 0;
    if (blockedUntil > now) {
      cooling.push(model);
      continue;
    }
    if (!preferred.includes(model)) {
      preferred.push(model);
    }
  }

  return [...preferred, ...cooling.filter((model) => !preferred.includes(model))];
}

function isGeminiRateLimitError(err) {
  const status = Number(err?.status || err?.response?.status || err?.code || 0);
  const message = String(err?.message || '').toLowerCase();
  return status === 429 || status === 503 || /rate limit|quota|resource exhausted|too many requests/i.test(message);
}

function markGeminiModelCooldown(model) {
  geminiModelCooldowns.set(model, Date.now() + GEMINI_MODEL_COOLDOWN_MS);
}

async function requestGeminiModel(model, prompt, apiKey) {
  consumeGeminiQuota(model);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const error = new Error(`Gemini request failed with ${response.status}`);
    error.status = response.status;
    error.body = await response.text().catch(() => '');
    error.keyType = apiKey === GEMINI_API_KEY ? 'primary' : 'backup';
    throw error;
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  return JSON.parse(rawText || '{}');
}

function buildGeminiForecastPrompt(context) {
  const opportunityFocus = context?.opportunityFocus || null;
  const opportunityHint = opportunityFocus
    ? `
Opportunity focus:
- id: ${opportunityFocus.id}
- title: ${opportunityFocus.title}
- tag: ${opportunityFocus.tag}
- summary: ${opportunityFocus.summary}
- plannedAction: ${opportunityFocus.action}

Tailor recommendationText, commitPreview, and forecastNarrative specifically for this opportunity focus.
`
    : '';

  return `${GEMINI_FORECAST_PROMPT_PREFIX}

You are generating a concise dashboard forecast for the Blinkit multi-cloud control plane.

Use the provided Blinkit GCP metrics and Azure enterprise-context metrics.
Keep the response operational, direct, detailed, and short.

Favor concrete metrics, specific business actions, and compact but information-dense phrasing.
Write from a Blinkit operator or analytics lead perspective, not a generic software perspective.

Hard rules:
- Do not mention AI, Gemini, model, prompt, or system.
- Do not use markdown.
- Return JSON only.
- recommendationText must be normal product text and exactly 10-15 words.
- commitPreview must be a Blinkit-specific implementation note about delivery, store, city, support, routing, or churn.
- commitPreview must sound like a useful business change, not a UI note.
- forecastNarrative must be a single sentence.
- forecastNarrative should mention the business impact and the main metric movement.
- Prefer metric-linked language such as delayed orders, on-time rate, rating, churn risk, or revenue.
- Use conservative deltas if uncertain.
- If opportunity focus is provided, prioritize that opportunity in the recommendation.

Return JSON with this exact shape:
{
  "recommendationText": "...",
  "commitPreview": "...",
  "forecastNarrative": "...",
  "deltas": {
    "revenuePct": number,
    "deliveryPct": number,
    "ratingDelta": number,
    "riskPct": number
  }
}

Context:
${JSON.stringify(context, null, 2)}
${opportunityHint}`;
}

function buildFallbackForecast(context) {
  const onTimeRate = context.gcp.orders.totalOrders > 0
    ? (context.gcp.orders.onTimeOrders / context.gcp.orders.totalOrders) * 100
    : 0;
  const delayPressure = onTimeRate < 85 ? 'high' : 'moderate';

  return {
    recommendationText: 'Protect delivery reliability while targeting the highest-risk Blinkit city clusters.',
    commitPreview: 'Roll out delayed-order routing alerts and city-level watchlists for Blinkit.',
    forecastNarrative: `Delivery pressure is ${delayPressure}; routing alerts should lift on-time rate and reduce churn risk.`,
    deltas: {
      revenuePct: onTimeRate < 85 ? 3.2 : 2.1,
      deliveryPct: onTimeRate < 85 ? 4.4 : 2.2,
      ratingDelta: onTimeRate < 85 ? 0.18 : 0.12,
      riskPct: onTimeRate < 85 ? -3.5 : -2.1,
    },
  };
}

function normalizeBlinkitCommitPreview(text, fallbackText) {
  const value = String(text || '').trim();
  const hasBusinessContext = /delivery|order|store|city|route|support|churn|retention|merchant|fulfillment|pickup|inventory/i.test(value);
  if (!value || !hasBusinessContext) {
    return fallbackText;
  }
  return value;
}

function normalizeForecastNarrative(text, fallbackText, deltas) {
  const value = String(text || '').trim();
  if (!value) {
    return fallbackText;
  }

  const mentionsImpact = /impact|lift|reduce|improve|increase|decrease|risk|revenue|delivery|rating|churn/i.test(value);
  if (mentionsImpact) {
    return value;
  }

  const deliveryVerb = Number(deltas?.deliveryPct || 0) >= 0 ? 'lift' : 'pressure';
  return `${value} That should ${deliveryVerb} on-time performance and improve the business signal.`;
}

async function requestGeminiForecast(context) {
  const startedAt = Date.now();
  const correlationContext = { gcp: context?.gcp, azure: context?.azure };
  const fallback = buildFallbackForecast(context);
  const primaryKey = String(GEMINI_API_KEY || '').trim();
  const backupKey = String(GEMINI_API_KEY_BACKUP || '').trim();

  const cacheKey = getGeminiForecastCacheKey(context);
  const cached = geminiForecastCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const cachedResult = {
      ...cached.value,
      _meta: {
        source: 'cache',
        aiResponseMs: null,
        fallbackActivationMs: null,
      },
    };
    updateForecastRuntimeState(cachedResult._meta, correlationContext);
    return cachedResult;
  }

  if (!primaryKey) {
    const fallbackResult = {
      ...fallback,
      _meta: {
        source: 'fallback',
        aiResponseMs: null,
        fallbackActivationMs: Date.now() - startedAt,
      },
    };
    updateForecastRuntimeState(fallbackResult._meta, correlationContext);
    return fallbackResult;
  }

  try {
    const prompt = buildGeminiForecastPrompt(context);
    let parsed = null;
    let lastErr = null;

    for (const model of getGeminiModelSequence()) {
      try {
        try {
          parsed = await requestGeminiModel(model, prompt, primaryKey);
        } catch (primaryErr) {
          lastErr = primaryErr;
          if (backupKey && backupKey !== primaryKey) {
            console.warn(`[forecast] Gemini model ${model} failed on primary key, trying backup key.`);
            parsed = await requestGeminiModel(model, prompt, backupKey);
          } else {
            throw primaryErr;
          }
        }
        break;
      } catch (err) {
        lastErr = err;
        if (!isGeminiRateLimitError(err)) {
          console.warn(`[forecast] Gemini model ${model} request failed (${err?.status || 'unknown'}), trying next model.`);
          continue;
        }
        markGeminiModelCooldown(model);
        console.warn(`[forecast] Gemini model ${model} rate-limited, switching to fallback.`);
      }
    }

    if (!parsed) {
      throw lastErr || new Error('Gemini returned no usable forecast payload');
    }

    const result = {
      recommendationText: takeWords(parsed.recommendationText || fallback.recommendationText, 15),
      commitPreview: normalizeBlinkitCommitPreview(String(parsed.commitPreview || ''), fallback.commitPreview).slice(0, 120),
      forecastNarrative: normalizeForecastNarrative(String(parsed.forecastNarrative || ''), fallback.forecastNarrative, parsed?.deltas || fallback.deltas).slice(0, 220),
      deltas: {
        revenuePct: Number(parsed?.deltas?.revenuePct ?? fallback.deltas.revenuePct),
        deliveryPct: Number(parsed?.deltas?.deliveryPct ?? fallback.deltas.deliveryPct),
        ratingDelta: Number(parsed?.deltas?.ratingDelta ?? fallback.deltas.ratingDelta),
        riskPct: Number(parsed?.deltas?.riskPct ?? fallback.deltas.riskPct),
      },
      _meta: {
        source: 'gemini',
        aiResponseMs: Date.now() - startedAt,
        fallbackActivationMs: null,
      },
    };

    geminiForecastCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + GEMINI_FORECAST_CACHE_MS,
    });

    updateForecastRuntimeState(result._meta, correlationContext);

    return result;
  } catch (err) {
    console.warn('[forecast] Gemini forecast unavailable, using fallback:', err.message);
    const fallbackResult = {
      ...fallback,
      _meta: {
        source: 'fallback',
        aiResponseMs: null,
        fallbackActivationMs: Date.now() - startedAt,
      },
    };
    updateForecastRuntimeState(fallbackResult._meta, correlationContext);
    return fallbackResult;
  }
}

function buildForecastResponse({ gcp, azure, forecast }) {
  const currentRevenue = asNumber(gcp.orders.totalRevenue);
  const currentOrders = asNumber(gcp.orders.totalOrders);
  const currentOnTimeRate = currentOrders > 0
    ? round((asNumber(gcp.orders.onTimeOrders) / currentOrders) * 100, 1)
    : 0;
  const currentRating = asNumber(gcp.feedback.avgRating);
  const currentChurnRisk = round(asNumber(azure.accounts.avgChurnRisk) * 100, 1);

  const nextRevenue = round(currentRevenue * (1 + forecast.deltas.revenuePct / 100), 2);
  const nextOnTimeRate = round(clamp(currentOnTimeRate + forecast.deltas.deliveryPct, 0, 100), 1);
  const nextRating = round(clamp(currentRating + forecast.deltas.ratingDelta, 0, 5), 2);
  const nextChurnRisk = round(clamp(currentChurnRisk + forecast.deltas.riskPct, 0, 100), 1);

  return {
    recommendationText: takeWords(forecast.recommendationText, 15),
    commitPreview: forecast.commitPreview,
    forecastNarrative: forecast.forecastNarrative,
    now: {
      revenue: currentRevenue,
      orders: currentOrders,
      onTimeRate: currentOnTimeRate,
      avgRating: currentRating,
      churnRisk: currentChurnRisk,
    },
    then: {
      revenue: nextRevenue,
      orders: round(currentOrders * (1 + forecast.deltas.revenuePct / 250), 0),
      onTimeRate: nextOnTimeRate,
      avgRating: nextRating,
      churnRisk: nextChurnRisk,
    },
    chartData: [
      { metric: 'Revenue', now: currentRevenue, then: nextRevenue },
      { metric: 'Orders', now: currentOrders, then: round(currentOrders * (1 + forecast.deltas.revenuePct / 250), 0) },
      { metric: 'On-time %', now: currentOnTimeRate, then: nextOnTimeRate },
      { metric: 'Rating', now: currentRating, then: nextRating },
      { metric: 'Churn risk %', now: currentChurnRisk, then: nextChurnRisk },
    ],
    generatedAt: new Date().toISOString(),
  };
}

// ── Request Logger Middleware ─────────────────────
app.use((req, _res, next) => {
  const ts = new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' });
  console.log(`\n┌─ [${ts} IST] ${req.method} ${req.url}`);
  next();
});

// ── Helper: run BigQuery SQL ──────────────────────
async function query(sql) {
  if (!bq) {
    throw Object.assign(
      new Error('GCP BigQuery credentials are not configured. Set GOOGLE_APPLICATION_CREDENTIALS and GCP_PROJECT_ID.'),
      { statusCode: 503 },
    );
  }

  const candidates = [DATASET, ...DATASET_FALLBACKS.filter((name) => name !== DATASET)];
  let lastErr = null;

  for (const candidate of candidates) {
    const candidateSql = candidate === DATASET
      ? sql
      : sql.replaceAll(`.${DATASET}.`, `.${candidate}.`);

    try {
      const start = Date.now();
      const [rows] = await bq.query({ query: candidateSql, location: 'US', useQueryCache: false });
      const elapsed = Date.now() - start;
      const ts = new Date().toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' });
      console.log(`│  ⚡ BigQuery returned ${rows.length} rows in ${elapsed}ms`);
      if (rows.length > 0) {
        console.log(`│  📦 Sample row:`, JSON.stringify(rows[0]).slice(0, 200));
      }
      console.log(`└─ [${ts} IST] ✅ Done (${candidate})`);
      return rows;
    } catch (err) {
      lastErr = err;
      const message = String(err?.message || '');
      const canFallback = /Dataset .* was not found|Not found: Dataset|was not found in location/i.test(message);
      if (!canFallback || candidate === candidates[candidates.length - 1]) {
        throw err;
      }
      console.warn(`│  ↺ BigQuery dataset fallback from ${candidate} due to: ${message}`);
    }
  }

  throw lastErr || new Error('BigQuery query failed');
}

// ═══════════════════════════════════════════════════
// GCP ENDPOINTS  (consumed by gcpService.js on frontend)
// ═══════════════════════════════════════════════════

// GET /api/gcp/activity — monthly user activity metrics
app.get('/api/gcp/activity', async (_req, res) => {
  try {
    const sql = `
      SELECT
        FORMAT_DATE('%b', DATE(o.order_date)) AS month,
        EXTRACT(MONTH FROM DATE(o.order_date)) AS month_num,
        COUNT(DISTINCT o.customer_id) AS activeUsers,
        COUNT(o.order_id) AS sessions,
        ROUND(AVG(TIMESTAMP_DIFF(
          TIMESTAMP(o.actual_delivery_time),
          TIMESTAMP(o.order_date),
          MINUTE
        )), 1) AS avgSessionDuration,
        ROUND(
          COUNTIF(o.delivery_status = 'Delayed') * 100.0 / COUNT(o.order_id),
          1
        ) AS bounceRate,
        SUM(oi.quantity) AS apiCalls
      FROM \`${PROJECT_ID}.${DATASET}.orders\` o
      LEFT JOIN \`${PROJECT_ID}.${DATASET}.order_items\` oi ON o.order_id = oi.order_id
      GROUP BY month, month_num
      ORDER BY month_num
    `;
    const rows = await query(sql);
    const data = rows.map(r => ({
      month: r.month?.toUpperCase() || '',
      activeUsers: Number(r.activeUsers) || 0,
      sessions: Number(r.sessions) || 0,
      avgSessionDuration: Number(r.avgSessionDuration) || 0,
      bounceRate: Number(r.bounceRate) || 0,
      apiCalls: Number(r.apiCalls) || 0,
    }));
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/activity]', err.message);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// GET /api/gcp/activity/summary — aggregated user KPI snapshot
app.get('/api/gcp/activity/summary', async (_req, res) => {
  try {
    const sql = `
      SELECT
        COUNT(DISTINCT customer_id) AS totalActiveUsers,
        COUNT(order_id) AS totalSessions,
        ROUND(COUNTIF(delivery_status = 'Delayed') * 100.0 / COUNT(order_id), 1) AS avgBounceRate,
        ROUND(AVG(TIMESTAMP_DIFF(
          TIMESTAMP(actual_delivery_time),
          TIMESTAMP(order_date),
          MINUTE
        )), 1) AS avgSessionDuration
      FROM \`${PROJECT_ID}.${DATASET}.orders\`
    `;
    const rows = await query(sql);
    res.json({ ...rows[0], period: 'ALL TIME' });
  } catch (err) {
    console.error('[/api/gcp/activity/summary]', err.message);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// GET /api/gcp/health
app.get('/api/gcp/health', async (_req, res) => {
  const start = process.hrtime.bigint();
  try {
    const sql = `SELECT COUNT(*) as cnt FROM \`${PROJECT_ID}.${DATASET}.orders\``;
    const rows = await query(sql);
    res.json({
      status: 'connected',
      latency: formatLatency(process.hrtime.bigint() - start),
      lastSync: new Date().toISOString(),
      recordCount: Number(rows[0]?.cnt || 0),
    });
  } catch (err) {
    res.json({ status: 'disconnected', error: err.message, latency: formatLatency(process.hrtime.bigint() - start) });
  }
});

// GET /api/gcp/forecast/health
app.get('/api/gcp/forecast/health', async (_req, res) => {
  return res.json({
    status: 'connected',
    latency: formatDurationMs(forecastRuntimeState.aiResponseMs),
    fallbackActivation: formatDurationMs(forecastRuntimeState.fallbackActivationMs),
    lastSync: forecastRuntimeState.updatedAt,
    correlated: forecastRuntimeState.correlated,
    correlationNote: forecastRuntimeState.correlated
      ? 'Successfully correlated GCP commerce signals with Azure enterprise context'
      : 'Correlation warming up while dual-cloud forecast context initializes',
    source: forecastRuntimeState.source,
  });
});

// ═══════════════════════════════════════════════════
// AZURE ENDPOINTS (synthetic enterprise context + governance)
// ═══════════════════════════════════════════════════

// GET /api/azure/health
app.get('/api/azure/health', async (_req, res) => {
  const start = process.hrtime.bigint();
  try {
    // Force a live Azure round trip so latency reflects actual remote response time,
    // similar to how GCP health performs a live query.
    const container = await getAzureContainerClient();
    const probeBlob = container.getBlobClient('manifest.json');
    await probeBlob.exists();

    const { accounts, tickets, incidents, policies } = await loadAzureDataset();
    const recordCount = accounts.length + tickets.length + incidents.length + policies.length;
    return res.json({
      status: 'connected',
      latency: formatLatency(process.hrtime.bigint() - start),
      lastSync: new Date().toISOString(),
      recordCount,
      source: `azure-blob://${AZURE_STORAGE_ACCOUNT || 'unknown'}/${AZURE_STORAGE_CONTAINER}`,
      mode: 'live',
    });
  } catch (err) {
    if (AZURE_STORAGE_REQUIRE_LIVE) {
      return res.json({
        status: 'disconnected',
        latency: formatLatency(process.hrtime.bigint() - start),
        error: err.message,
        mode: 'live-required',
      });
    }

    return res.json({
      status: 'disconnected',
      latency: formatLatency(process.hrtime.bigint() - start),
      error: err.message,
    });
  }
});

// GET /api/azure/overview
app.get('/api/azure/overview', async (_req, res) => {
  try {
    const { accounts, tickets, incidents, policies } = await loadAzureDataset();

    const openTickets = tickets.filter((t) => !['resolved', 'closed'].includes(String(t.status || '').toLowerCase()));
    const highSeverityTickets = tickets.filter((t) => ['high', 'critical'].includes(String(t.severity || '').toLowerCase()));
    const criticalIncidents = incidents.filter((i) => String(i.severity || '').toLowerCase() === 'critical');
    const unresolvedIncidents = incidents.filter((i) => !asBoolean(i.recovered));
    const policyViolations = policies.filter((p) => String(p.status || '').toUpperCase() === 'VIOLATION');
    const blockedActions = policies.filter((p) => asBoolean(p.action_blocked));

    const totalMrr = accounts.reduce((sum, a) => sum + asNumber(a.monthly_recurring_revenue), 0);
    const avgChurnRisk = accounts.length
      ? +(accounts.reduce((sum, a) => sum + asNumber(a.churn_risk_score), 0) / accounts.length).toFixed(3)
      : 0;
    const revenueAtRisk = incidents.reduce((sum, i) => sum + asNumber(i.estimated_revenue_at_risk), 0);

    return res.json({
      accounts: {
        totalAccounts: accounts.length,
        totalMrr,
        avgChurnRisk,
      },
      support: {
        totalTickets: tickets.length,
        openTickets: openTickets.length,
        highSeverityTickets: highSeverityTickets.length,
      },
      incidents: {
        totalIncidents: incidents.length,
        criticalIncidents: criticalIncidents.length,
        unresolvedIncidents: unresolvedIncidents.length,
        estimatedRevenueAtRisk: revenueAtRisk,
      },
      governance: {
        totalPolicyEvaluations: policies.length,
        violations: policyViolations.length,
        blockedActions: blockedActions.length,
      },
    });
  } catch (err) {
    console.error('[/api/azure/overview]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/azure/tickets
app.get('/api/azure/tickets', async (_req, res) => {
  try {
    const { tickets } = await loadAzureDataset();
    const data = tickets.slice(0, 600).map((t) => ({
      ticketId: t.ticket_id,
      accountId: t.account_id,
      createdAt: t.created_at,
      channel: t.channel,
      category: t.category,
      severity: t.severity,
      status: t.status,
      firstResponseMinutes: asNumber(t.first_response_minutes),
      resolutionHours: t.resolution_hours ? asNumber(t.resolution_hours) : null,
      csatRating: t.csat_rating ? asNumber(t.csat_rating) : null,
    }));
    return res.json({ data });
  } catch (err) {
    console.error('[/api/azure/tickets]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/azure/incidents
app.get('/api/azure/incidents', async (_req, res) => {
  try {
    const { incidents } = await loadAzureDataset();
    const data = incidents.slice(0, 600).map((i) => ({
      incidentId: i.incident_id,
      eventTime: i.event_time,
      region: i.region,
      serviceName: i.service_name,
      severity: i.severity,
      outageMinutes: asNumber(i.outage_minutes),
      impactedAccounts: asNumber(i.impacted_accounts),
      estimatedRevenueAtRisk: asNumber(i.estimated_revenue_at_risk),
      recovered: asBoolean(i.recovered),
    }));
    return res.json({ data });
  } catch (err) {
    console.error('[/api/azure/incidents]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/azure/policies
app.get('/api/azure/policies', async (_req, res) => {
  try {
    const { policies } = await loadAzureDataset();
    const data = policies.slice(0, 600).map((p) => ({
      evaluationId: p.evaluation_id,
      accountId: p.account_id,
      evaluatedAt: p.evaluated_at,
      policyType: p.policy_type,
      status: p.status,
      riskScore: asNumber(p.risk_score),
      actionBlocked: asBoolean(p.action_blocked),
      owningTeam: p.owning_team,
    }));
    return res.json({ data });
  } catch (err) {
    console.error('[/api/azure/policies]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/azure/copilot/recommendations
app.get('/api/azure/copilot/recommendations', async (_req, res) => {
  try {
    const { accounts, tickets, incidents, policies } = await loadAzureDataset();

    const ticketByAccount = new Map();
    for (const t of tickets) {
      const key = t.account_id;
      if (!ticketByAccount.has(key)) {
        ticketByAccount.set(key, { total: 0, high: 0, open: 0 });
      }
      const cur = ticketByAccount.get(key);
      cur.total += 1;
      if (['HIGH', 'CRITICAL'].includes(String(t.severity || '').toUpperCase())) cur.high += 1;
      if (!['resolved', 'closed'].includes(String(t.status || '').toLowerCase())) cur.open += 1;
    }

    const policyByAccount = new Map();
    for (const p of policies) {
      const key = p.account_id;
      if (!policyByAccount.has(key)) {
        policyByAccount.set(key, { violations: 0, blocked: 0 });
      }
      const cur = policyByAccount.get(key);
      if (String(p.status || '').toUpperCase() === 'VIOLATION') cur.violations += 1;
      if (asBoolean(p.action_blocked)) cur.blocked += 1;
    }

    const recentCriticalIncidents = incidents
      .filter((i) => String(i.severity || '').toUpperCase() === 'CRITICAL')
      .slice(0, 150);

    const byRegionIncidentCount = recentCriticalIncidents.reduce((acc, i) => {
      const region = i.region || 'unknown';
      acc[region] = (acc[region] || 0) + 1;
      return acc;
    }, {});

    const ranked = accounts
      .map((a) => {
        const t = ticketByAccount.get(a.account_id) || { total: 0, high: 0, open: 0 };
        const p = policyByAccount.get(a.account_id) || { violations: 0, blocked: 0 };
        const churnRisk = asNumber(a.churn_risk_score, 0);
        const incidentPressure = byRegionIncidentCount[a.region] || 0;
        const score =
          churnRisk * 100 +
          t.high * 3 +
          t.open * 1.5 +
          p.violations * 4 +
          p.blocked * 6 +
          incidentPressure * 2;

        return {
          account: a,
          support: t,
          governance: p,
          incidentPressure,
          score,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const data = ranked.map((entry, idx) => {
      const priority = entry.score >= 100 ? 'HIGH' : 'MEDIUM';
      const churnPct = Math.round(asNumber(entry.account.churn_risk_score) * 100);

      return {
        id: `azure-copilot-${entry.account.account_id}-${idx}`,
        priority,
        title: `ESCALATE ACCOUNT RETENTION PLAN — ${entry.account.account_name}`,
        description: `${entry.account.account_name} has churn risk ${churnPct}%, ${entry.support.open} open tickets, and ${entry.governance.violations} policy violations.`,
        actions: [
          'Trigger 24-hour executive support squad for open high-severity tickets',
          'Prioritize policy remediation for blocked actions and compliance backlog',
          'Run account-level save playbook with region reliability watchlist',
        ],
        impact: priority === 'HIGH' ? 'High enterprise retention impact' : 'Moderate enterprise retention impact',
        module: 'Azure Decision Copilot',
        explainability: {
          summary: 'Score combines churn risk, support load, governance violations, and regional critical incidents.',
          signals: [
            `Churn risk: ${churnPct}%`,
            `Open tickets: ${entry.support.open}`,
            `High severity tickets: ${entry.support.high}`,
            `Policy violations: ${entry.governance.violations}`,
            `Blocked actions: ${entry.governance.blocked}`,
            `Regional critical incidents: ${entry.incidentPressure}`,
          ],
          logic: 'Accounts with simultaneous customer friction and governance pressure are prioritized to reduce churn and prevent SLA penalties.',
          risk: 'Escalation load may increase short-term operational cost.',
          fallback: 'If support queue saturates, shift to top-two accounts by score and defer remaining accounts to next cycle.',
        },
      };
    });

    return res.json({ data });
  } catch (err) {
    console.error('[/api/azure/copilot/recommendations]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════
// AWS ENDPOINTS  (consumed by awsService.js on frontend)
// We query BigQuery tables that map to "sales" domain
// ═══════════════════════════════════════════════════

// GET /api/aws/sales — AWS is NOT configured
app.get('/api/aws/sales', async (_req, res) => {
  res.json({ status: 'not_configured', data: [], message: 'AWS Lambda / DynamoDB is not configured.' });
});

// GET /api/aws/sales/summary — AWS is NOT configured
app.get('/api/aws/sales/summary', async (_req, res) => {
  res.json({ status: 'not_configured', data: null, message: 'AWS Lambda / DynamoDB is not configured.' });
});

// GET /api/aws/health — AWS Lambda is NOT configured, report honestly
app.get('/api/aws/health', async (_req, res) => {
  res.json({
    status: 'not_configured',
    latency: '—',
    lastSync: null,
    recordCount: 0,
    message: 'AWS Lambda / DynamoDB is not configured. Sales data is served from GCP BigQuery.',
  });
});

// GET /api/gcp/sales — monthly sales metrics from BigQuery
app.get('/api/gcp/sales', async (_req, res) => {
  try {
    const sql = `
      SELECT
        FORMAT_DATE('%b', DATE(o.order_date)) AS month,
        EXTRACT(MONTH FROM DATE(o.order_date)) AS month_num,
        ROUND(SUM(o.order_total), 2) AS revenue,
        COUNT(o.order_id) AS orders,
        ROUND(AVG(o.order_total), 2) AS avgOrderValue,
        ROUND(
          COUNT(o.order_id) * 100.0 /
          NULLIF((SELECT COUNT(DISTINCT customer_id) FROM \`${PROJECT_ID}.${DATASET}.customers\`), 0),
          1
        ) AS conversionRate
      FROM \`${PROJECT_ID}.${DATASET}.orders\` o
      GROUP BY month, month_num
      ORDER BY month_num
    `;
    const rows = await query(sql);
    const data = rows.map(r => ({
      month: r.month?.toUpperCase() || '',
      revenue: Number(r.revenue) || 0,
      orders: Number(r.orders) || 0,
      avgOrderValue: Number(r.avgOrderValue) || 0,
      conversionRate: Number(r.conversionRate) || 0,
    }));
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/sales]', err.message);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════
// MARKETING & FEEDBACK ENDPOINTS (bonus data)
// ═══════════════════════════════════════════════════

// GET /api/gcp/marketing — campaign performance
app.get('/api/gcp/marketing', async (_req, res) => {
  try {
    const sql = `
      SELECT
        channel,
        COUNT(campaign_id) AS campaigns,
        SUM(impressions) AS totalImpressions,
        SUM(clicks) AS totalClicks,
        SUM(conversions) AS totalConversions,
        ROUND(SUM(spend), 2) AS totalSpend,
        ROUND(SUM(revenue_generated), 2) AS totalRevenue,
        ROUND(AVG(roas), 2) AS avgROAS
      FROM \`${PROJECT_ID}.${DATASET}.marketing_performance\`
      GROUP BY channel
      ORDER BY totalRevenue DESC
    `;
    const data = await query(sql);
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/marketing]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/feedback — customer feedback summary
app.get('/api/gcp/feedback', async (_req, res) => {
  try {
    const sql = `
      SELECT
        sentiment,
        COUNT(*) AS count,
        ROUND(AVG(rating), 2) AS avgRating
      FROM \`${PROJECT_ID}.${DATASET}.customer_feedback\`
      GROUP BY sentiment
      ORDER BY count DESC
    `;
    const data = await query(sql);
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/feedback]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════
// BLINKIT DASHBOARD OVERVIEW (all-in-one)
// ═══════════════════════════════════════════════════

app.get('/api/gcp/overview', async (_req, res) => {
  try {
    const [orders, delivery, marketing, feedback, products] = await Promise.all([
      query(`
        SELECT
          COUNT(*) AS totalOrders,
          ROUND(SUM(order_total), 2) AS totalRevenue,
          ROUND(AVG(order_total), 2) AS avgOrderValue,
          COUNT(DISTINCT customer_id) AS uniqueCustomers,
          COUNTIF(delivery_status = 'On Time') AS onTimeOrders,
          COUNTIF(delivery_status = 'Delayed') AS delayedOrders
        FROM \`${PROJECT_ID}.${DATASET}.orders\`
      `),
      query(`
        SELECT
          ROUND(AVG(delivery_time_minutes), 1) AS avgDeliveryMins,
          ROUND(AVG(distance_km), 2) AS avgDistanceKm,
          COUNT(DISTINCT delivery_partner_id) AS totalPartners
        FROM \`${PROJECT_ID}.${DATASET}.delivery_performance\`
      `),
      query(`
        SELECT
          COUNT(*) AS totalCampaigns,
          ROUND(SUM(spend), 2) AS totalSpend,
          ROUND(SUM(revenue_generated), 2) AS totalMarketingRevenue,
          ROUND(AVG(roas), 2) AS avgROAS,
          SUM(impressions) AS totalImpressions,
          SUM(conversions) AS totalConversions
        FROM \`${PROJECT_ID}.${DATASET}.marketing_performance\`
      `),
      query(`
        SELECT
          COUNT(*) AS totalFeedback,
          ROUND(AVG(rating), 2) AS avgRating,
          COUNTIF(sentiment = 'Positive') AS positiveCount,
          COUNTIF(sentiment = 'Negative') AS negativeCount,
          COUNTIF(sentiment = 'Neutral') AS neutralCount
        FROM \`${PROJECT_ID}.${DATASET}.customer_feedback\`
      `),
      query(`
        SELECT
          COUNT(*) AS totalProducts,
          COUNT(DISTINCT category) AS totalCategories,
          ROUND(AVG(margin_percentage), 1) AS avgMargin
        FROM \`${PROJECT_ID}.${DATASET}.products\`
      `),
    ]);
    res.json({
      orders: orders[0],
      delivery: delivery[0],
      marketing: marketing[0],
      feedback: feedback[0],
      products: products[0],
    });
  } catch (err) {
    console.error('[/api/gcp/overview]', err.message);
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// GET /api/gcp/delivery — delivery performance by month
app.get('/api/gcp/delivery', async (_req, res) => {
  try {
    const sql = `
      SELECT
        FORMAT_DATE('%b', DATE(o.order_date)) AS month,
        EXTRACT(MONTH FROM DATE(o.order_date)) AS month_num,
        ROUND(AVG(dp.delivery_time_minutes), 1) AS avgDeliveryMins,
        ROUND(AVG(dp.distance_km), 2) AS avgDistanceKm,
        COUNTIF(dp.delivery_status = 'On Time') AS onTimeCount,
        COUNTIF(dp.delivery_status = 'Delayed') AS delayedCount,
        COUNT(*) AS totalDeliveries
      FROM \`${PROJECT_ID}.${DATASET}.delivery_performance\` dp
      JOIN \`${PROJECT_ID}.${DATASET}.orders\` o ON dp.order_id = o.order_id
      GROUP BY month, month_num
      ORDER BY month_num
    `;
    const data = await query(sql);
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/delivery]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/customers — customer segment breakdown
app.get('/api/gcp/customers', async (_req, res) => {
  try {
    const sql = `
      SELECT
        customer_segment AS segment,
        COUNT(*) AS count,
        ROUND(AVG(avg_order_value), 2) AS avgOrderValue,
        ROUND(AVG(total_orders), 1) AS avgTotalOrders
      FROM \`${PROJECT_ID}.${DATASET}.customers\`
      GROUP BY customer_segment
      ORDER BY count DESC
    `;
    const data = await query(sql);
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/customers]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/products — top categories
app.get('/api/gcp/products', async (_req, res) => {
  try {
    const sql = `
      SELECT
        p.category,
        COUNT(DISTINCT p.product_id) AS productCount,
        ROUND(AVG(p.margin_percentage), 1) AS avgMargin,
        ROUND(AVG(p.price), 2) AS avgPrice,
        SUM(oi.quantity) AS totalUnitsSold
      FROM \`${PROJECT_ID}.${DATASET}.products\` p
      LEFT JOIN \`${PROJECT_ID}.${DATASET}.order_items\` oi ON p.product_id = oi.product_id
      GROUP BY p.category
      ORDER BY totalUnitsSold DESC
    `;
    const data = await query(sql);
    res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/products]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/copilot/recommendations
// Generate dynamic Decision Copilot recommendations from demand and stock settings.
app.get('/api/gcp/copilot/recommendations', async (_req, res) => {
  try {
    const sql = `
      SELECT
        p.product_id,
        p.product_name,
        p.category,
        p.min_stock_level,
        p.max_stock_level,
        SUM(oi.quantity) AS unitsSold
      FROM \`${PROJECT_ID}.${DATASET}.products\` p
      JOIN \`${PROJECT_ID}.${DATASET}.order_items\` oi ON p.product_id = oi.product_id
      GROUP BY p.product_id, p.product_name, p.category, p.min_stock_level, p.max_stock_level
      HAVING p.min_stock_level > 0
      ORDER BY unitsSold DESC
      LIMIT 12
    `;

    const rows = await query(sql);

    const data = rows
      .filter((r) => Number(r.min_stock_level || 0) <= 50)
      .slice(0, 4)
      .map((r, idx) => {
        const fromLevel = Number(r.min_stock_level || 0);
        const toLevel = Math.max(100, fromLevel * 2);

        return {
          id: `copilot-${r.product_id}-${idx}`,
          priority: 'HIGH',
          title: `INCREASE REORDER THRESHOLD — ${r.product_name}`,
          description: `${r.product_name} is a high-demand SKU (${Number(r.unitsSold || 0).toLocaleString()} units sold) with low reorder threshold (${fromLevel}).`,
          actions: [
            `Increase minimum reorder threshold from ${fromLevel} to ${toLevel}`,
            `Maintain max threshold automatically to avoid invalid stock bands`,
          ],
          impact: 'High business impact',
          module: 'Cloud Decision Copilot',
          explainability: {
            summary: 'Recommendation is prioritized using demand intensity and stock threshold risk.',
            signals: [
              `Units sold: ${Number(r.unitsSold || 0).toLocaleString()}`,
              `Current min threshold: ${fromLevel}`,
              `Current max threshold: ${Number(r.max_stock_level || 0)}`,
              `Category: ${r.category}`,
            ],
            logic: 'High-demand products with low reorder thresholds are likely to miss replenishment windows.',
            risk: 'Higher holding cost if demand drops unexpectedly.',
            fallback: `Rollback to ${fromLevel} if post-change demand softens for two cycles.`,
          },
          experiment: {
            supported: true,
            defaultPercent: 10,
          },
          action: {
            type: 'inventory-threshold-update',
            label: `Increase order from ${fromLevel} to ${toLevel}`,
            payload: {
              productId: Number(r.product_id),
              fromLevel,
              toLevel,
            },
          },
        };
      });

    return res.json({ data });
  } catch (err) {
    console.error('[/api/gcp/copilot/recommendations]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/copilot/simulate
// Simulate impact for a proposed inventory threshold adjustment.
app.get('/api/gcp/copilot/simulate', async (req, res) => {
  try {
    const productId = Number(req.query.productId);
    const fromLevel = Number(req.query.fromLevel);
    const toLevel = Number(req.query.toLevel);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid productId' });
    }
    if (!Number.isFinite(fromLevel) || !Number.isFinite(toLevel) || toLevel <= fromLevel) {
      return res.status(400).json({ error: 'Invalid simulation levels' });
    }

    const sql = `
      SELECT
        p.product_id,
        p.product_name,
        p.price,
        p.min_stock_level,
        p.max_stock_level,
        COALESCE(SUM(oi.quantity), 0) AS unitsSold,
        COUNT(DISTINCT oi.order_id) AS orderCount
      FROM \`${PROJECT_ID}.${DATASET}.products\` p
      LEFT JOIN \`${PROJECT_ID}.${DATASET}.order_items\` oi ON p.product_id = oi.product_id
      WHERE p.product_id = @productId
      GROUP BY p.product_id, p.product_name, p.price, p.min_stock_level, p.max_stock_level
      LIMIT 1
    `;

    const [rows] = await bq.query({
      query: sql,
      location: 'US',
      params: { productId },
      useQueryCache: false,
    });

    const row = rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const unitsSold = Number(row.unitsSold || 0);
    const price = Number(row.price || 0);
    const dailyDemand = Math.max(1, unitsSold / 30);
    const daysCoverBefore = fromLevel / dailyDemand;
    const daysCoverAfter = toLevel / dailyDemand;
    const stockoutRiskBefore = Math.max(5, Math.min(95, Math.round(100 - daysCoverBefore * 8)));
    const stockoutRiskAfter = Math.max(3, Math.min(90, Math.round(100 - daysCoverAfter * 8)));
    const riskReduction = Math.max(0, stockoutRiskBefore - stockoutRiskAfter);
    const revenueUpsideMonthly = Math.round(unitsSold * price * (riskReduction / 100) * 0.35);
    const workingCapitalImpact = Math.round((toLevel - fromLevel) * price);

    const confidence = unitsSold >= 2000 ? 'HIGH' : unitsSold >= 800 ? 'MEDIUM' : 'LOW';

    return res.json({
      status: 'success',
      product: {
        productId: Number(row.product_id),
        productName: row.product_name,
      },
      simulation: {
        fromLevel,
        toLevel,
        stockoutRiskBefore,
        stockoutRiskAfter,
        riskReduction,
        revenueUpsideMonthly,
        workingCapitalImpact,
        confidence,
        rationale: [
          `Estimated daily demand: ${dailyDemand.toFixed(1)} units`,
          `Days of cover before change: ${daysCoverBefore.toFixed(1)}`,
          `Days of cover after change: ${daysCoverAfter.toFixed(1)}`,
        ],
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[/api/gcp/copilot/simulate]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/actions/logs
// Return recent action audit entries.
app.get('/api/gcp/actions/logs', (req, res) => {
  const limit = Math.max(1, Math.min(50, Number(req.query.limit || 10)));
  return res.json({ data: actionAuditLog.slice(0, limit) });
});

// GET /api/gcp/copilot/outcomes
// Aggregated impact of executed dashboard actions.
app.get('/api/gcp/copilot/outcomes', (_req, res) => {
  const executed = actionAuditLog.filter((r) => r.type === 'inventory-threshold-update' && !r.isRollback);
  const rollbackCount = actionAuditLog.filter((r) => r.type === 'inventory-threshold-rollback').length;
  const experimentCount = executed.filter((r) => r.mode === 'experiment').length;
  const directCount = executed.filter((r) => r.mode !== 'experiment').length;

  const estimatedRevenueProtected = executed.reduce((sum, r) => sum + Number(r?.simulation?.revenueUpsideMonthly || 0), 0);
  const estimatedRiskReduction = executed.reduce((sum, r) => sum + Number(r?.simulation?.riskReduction || 0), 0);

  return res.json({
    data: {
      totalActions: executed.length,
      experimentActions: experimentCount,
      directActions: directCount,
      rollbackCount,
      estimatedRevenueProtected,
      estimatedRiskReduction,
      lastActionAt: executed[0]?.createdAt || null,
    },
  });
});

// POST /api/gcp/actions/inventory-threshold
// Executes a controlled inventory threshold update directly from dashboard actions.
app.post('/api/gcp/actions/inventory-threshold', async (req, res) => {
  try {
    const {
      productId,
      fromLevel,
      toLevel,
      requestedBy = 'dashboard-user',
      reason = 'Decision Copilot recommendation accepted',
      mode = 'direct',
      experimentPercent = null,
      simulation = null,
    } = req.body || {};

    const pid = Number(productId);
    const from = Number(fromLevel);
    const to = Number(toLevel);

    if (!Number.isInteger(pid) || pid <= 0) {
      return res.status(400).json({ error: 'Invalid productId' });
    }
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0) {
      return res.status(400).json({ error: 'Invalid fromLevel/toLevel' });
    }
    if (to <= from) {
      return res.status(400).json({ error: 'toLevel must be greater than fromLevel' });
    }

    const [beforeRows] = await bq.query({
      query: `
        SELECT product_id, product_name, min_stock_level, max_stock_level
        FROM \`${PROJECT_ID}.${DATASET}.products\`
        WHERE product_id = @productId
        LIMIT 1
      `,
      location: 'US',
      params: { productId: pid },
      useQueryCache: false,
    });

    if (!beforeRows[0]) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Optimistic check: update only if current value matches the expected threshold.
    const updateSql = `
      UPDATE \`${PROJECT_ID}.${DATASET}.products\`
      SET
        min_stock_level = @toLevel,
        max_stock_level = GREATEST(max_stock_level, @toLevel)
      WHERE product_id = @productId
        AND min_stock_level = @fromLevel
    `;

    const [updateJob] = await bq.createQueryJob({
      query: updateSql,
      location: 'US',
      params: {
        productId: pid,
        fromLevel: from,
        toLevel: to,
      },
    });

    await updateJob.getQueryResults();
    const [meta] = await updateJob.getMetadata();
    const affectedRows = Number(meta?.statistics?.query?.numDmlAffectedRows || 0);

    if (affectedRows === 0) {
      return res.status(409).json({
        error: 'No rows updated. Product not found or current threshold no longer matches expected value.',
      });
    }

    const verifySql = `
      SELECT
        product_id,
        product_name,
        min_stock_level,
        max_stock_level
      FROM \`${PROJECT_ID}.${DATASET}.products\`
      WHERE product_id = @productId
      LIMIT 1
    `;

    const [rows] = await bq.query({
      query: verifySql,
      location: 'US',
      params: { productId: pid },
      useQueryCache: false,
    });

    appendAuditLog({
      type: 'inventory-threshold-update',
      isRollback: false,
      mode,
      experimentPercent: mode === 'experiment' ? Number(experimentPercent || 10) : null,
      requestedBy,
      reason,
      productId: pid,
      productName: rows[0]?.product_name || beforeRows[0]?.product_name || null,
      previousMinStockLevel: Number(beforeRows[0].min_stock_level || from),
      previousMaxStockLevel: Number(beforeRows[0].max_stock_level || 0),
      updatedMinStockLevel: Number(rows[0]?.min_stock_level || to),
      updatedMaxStockLevel: Number(rows[0]?.max_stock_level || 0),
      simulation: simulation || null,
    });

    return res.json({
      status: 'success',
      message: `Inventory threshold updated from ${from} to ${to}`,
      requestedBy,
      reason,
      mode,
      experimentPercent: mode === 'experiment' ? Number(experimentPercent || 10) : null,
      affectedRows,
      product: rows[0] || null,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[/api/gcp/actions/inventory-threshold]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/gcp/actions/rollback/:id
// Roll back a prior inventory threshold update using audit history.
app.post('/api/gcp/actions/rollback/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid rollback id' });
    }

    const log = actionAuditLog.find((r) => r.id === id);
    if (!log) {
      return res.status(404).json({ error: 'Audit record not found' });
    }
    if (log.isRollback) {
      return res.status(400).json({ error: 'Rollback cannot be applied to rollback records' });
    }
    if (log.rolledBackAt) {
      return res.status(409).json({ error: 'This action has already been rolled back' });
    }

    const [job] = await bq.createQueryJob({
      query: `
        UPDATE \`${PROJECT_ID}.${DATASET}.products\`
        SET
          min_stock_level = @previousMin,
          max_stock_level = @previousMax
        WHERE product_id = @productId
          AND min_stock_level = @currentMin
      `,
      location: 'US',
      params: {
        productId: Number(log.productId),
        previousMin: Number(log.previousMinStockLevel),
        previousMax: Number(log.previousMaxStockLevel),
        currentMin: Number(log.updatedMinStockLevel),
      },
    });

    await job.getQueryResults();
    const [meta] = await job.getMetadata();
    const affectedRows = Number(meta?.statistics?.query?.numDmlAffectedRows || 0);

    if (affectedRows === 0) {
      return res.status(409).json({ error: 'Rollback precondition failed; threshold changed since execution.' });
    }

    log.rolledBackAt = new Date().toISOString();

    appendAuditLog({
      type: 'inventory-threshold-rollback',
      isRollback: true,
      requestedBy: req.body?.requestedBy || 'dashboard-user',
      reason: req.body?.reason || `Rollback of action ${id}`,
      productId: Number(log.productId),
      productName: log.productName,
      previousMinStockLevel: Number(log.updatedMinStockLevel),
      previousMaxStockLevel: Number(log.updatedMaxStockLevel),
      updatedMinStockLevel: Number(log.previousMinStockLevel),
      updatedMaxStockLevel: Number(log.previousMaxStockLevel),
      sourceActionId: id,
    });

    return res.json({
      status: 'success',
      message: `Rollback applied for action ${id}`,
      affectedRows,
      rolledBackAt: log.rolledBackAt,
    });
  } catch (err) {
    console.error('[/api/gcp/actions/rollback/:id]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/gcp/copilot/forecast
// Returns a live forecast pane payload combining GCP Blinkit metrics and Azure enterprise signals.
app.get('/api/gcp/copilot/forecast', async (req, res) => {
  try {
    const [gcp, azure] = await Promise.all([
      loadGcpOverviewSnapshot(),
      loadAzureOverviewSnapshot(),
    ]);
    const opportunityFocus = {
      id: String(req.query.opportunityId || '').trim().slice(0, 40),
      title: String(req.query.opportunityTitle || '').trim().slice(0, 140),
      tag: String(req.query.opportunityTag || '').trim().slice(0, 80),
      summary: String(req.query.opportunitySummary || '').trim().slice(0, 280),
      action: String(req.query.opportunityAction || '').trim().slice(0, 180),
    };

    const hasFocus = Object.values(opportunityFocus).some(Boolean);
    const context = hasFocus ? { gcp, azure, opportunityFocus } : { gcp, azure };
    const forecast = await requestGeminiForecast(context);
    const payload = buildForecastResponse({ gcp, azure, forecast });
    await recordForecastRun({
      recommendationText: payload.recommendationText,
      commitPreview: payload.commitPreview,
      deltas: forecast.deltas,
      now: payload.now,
      then: payload.then,
      chartData: payload.chartData,
      opportunityFocus: hasFocus ? opportunityFocus : null,
    });
    return res.json({ status: 'success', ...payload, opportunityFocus: hasFocus ? opportunityFocus : null });
  } catch (err) {
    console.error('[/api/gcp/copilot/forecast]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/azure/telemetry
app.get('/api/azure/telemetry', async (_req, res) => {
  try {
    return res.json(await getTelemetrySnapshot());
  } catch (err) {
    console.error('[/api/azure/telemetry]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/azure/telemetry/commit
app.post('/api/azure/telemetry/commit', async (req, res) => {
  try {
    const event = await appendTelemetryEvent('commit', {
      ...req.body,
      effect: req.body?.effect || 'accepted forecast recommendation',
    });
    return res.json({ status: 'success', event, telemetry: await getTelemetrySnapshot() });
  } catch (err) {
    console.error('[/api/azure/telemetry/commit]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/azure/telemetry/rollback
app.post('/api/azure/telemetry/rollback', async (req, res) => {
  try {
    const event = await appendTelemetryEvent('rollback', {
      ...req.body,
      effect: req.body?.effect || 'rolled back forecast recommendation',
    });
    return res.json({ status: 'success', event, telemetry: await getTelemetrySnapshot() });
  } catch (err) {
    console.error('[/api/azure/telemetry/rollback]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/azure/telemetry/commits
app.delete('/api/azure/telemetry/commits', async (_req, res) => {
  try {
    const result = await clearCommittedTelemetryEvents();
    return res.json({ status: 'success', ...result, telemetry: await getTelemetrySnapshot() });
  } catch (err) {
    console.error('[/api/azure/telemetry/commits]', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── Serve built frontend (for production / ngrok) ─
const DIST = path.join(__dirname, '..', 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  // SPA fallback — serve index.html for any non-API route
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
  console.log('📦 Serving built frontend from /dist');
}

// ── Start ─────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Nexus API Server running on port ${PORT}`);
    console.log(`Cloud credentials: ${CREDENTIALS_PATH ? 'configured' : 'not configured'}`);
  });
}

export default app;
