// ═══════════════════════════════════════════════════
// ANALYTICS ENGINE — Client-side merge, correlation & insight generation
// Runs in the browser when no dedicated analytics API is configured.
// If VITE_ANALYTICS_API_BASE is set, delegates to the remote service.
// ═══════════════════════════════════════════════════

import config from './config';
import { request } from './httpClient';

// ── Remote mode (if analytics API exists) ──────────
async function fetchRemoteAnalytics() {
  const BASE = config.ANALYTICS_API_BASE;
  const [merged, insights, correlations, recommendations] = await Promise.all([
    request(`${BASE}/merged`),
    request(`${BASE}/insights`),
    request(`${BASE}/correlations`),
    request(`${BASE}/recommendations`),
  ]);
  return { merged, insights, correlations, recommendations };
}

// ── Local compute helpers ──────────────────────────

/** Merge sales rows with activity rows on `month` key */
function mergeDatasets(salesRows = [], activityRows = []) {
  const activityMap = Object.fromEntries(activityRows.map((r) => [r.month, r]));

  return salesRows.map((sale) => {
    const act = activityMap[sale.month] || {};
    return {
      month: sale.month,
      revenue: sale.revenue ?? 0,
      orders: sale.orders ?? 0,
      avgOrderValue: sale.avgOrderValue ?? 0,
      conversionRate: sale.conversionRate ?? 0,
      activeUsers: act.activeUsers ?? 0,
      sessions: act.sessions ?? 0,
      avgSessionDuration: act.avgSessionDuration ?? 0,
      bounceRate: act.bounceRate ?? 0,
      apiCalls: act.apiCalls ?? 0,
      revenuePerUser:
        act.activeUsers > 0
          ? +(sale.revenue / act.activeUsers).toFixed(2)
          : 0,
      sessionToOrderRate:
        act.sessions > 0
          ? +((sale.orders / act.sessions) * 100).toFixed(2)
          : 0,
    };
  });
}

/** Pearson correlation coefficient between two numeric arrays */
function pearson(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, denX = 0, denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den === 0 ? 0 : +(num / den).toFixed(4);
}

function strengthLabel(r) {
  const abs = Math.abs(r);
  if (abs >= 0.8) return 'STRONG';
  if (abs >= 0.5) return 'MODERATE';
  return 'WEAK';
}

/** Compute correlations across key metric pairs */
function computeCorrelations(merged) {
  const get = (key) => merged.map((r) => r[key]);
  const pairs = [
    ['Revenue', 'Active Users', 'revenue', 'activeUsers'],
    ['Sessions', 'Orders', 'sessions', 'orders'],
    ['API Calls', 'Revenue', 'apiCalls', 'revenue'],
    ['Bounce Rate', 'Conversion', 'bounceRate', 'conversionRate'],
    ['Session Duration', 'AOV', 'avgSessionDuration', 'avgOrderValue'],
  ];
  return pairs.map(([a, b, keyA, keyB]) => {
    const r = pearson(get(keyA), get(keyB));
    return {
      pair: `${a} ↔ ${b}`,
      coefficient: r,
      strength: strengthLabel(r),
      direction: r >= 0 ? 'positive' : 'negative',
    };
  });
}

/** Rule-based insight generator */
function generateInsights(merged) {
  if (merged.length < 2) return [];
  const latest = merged[merged.length - 1];
  const prev = merged[merged.length - 2];
  const first = merged[0];
  const pctChange = (a, b) => (b === 0 ? 0 : +(((a - b) / b) * 100).toFixed(1));
  const insights = [];

  // Revenue vs User divergence
  const revChange = pctChange(latest.revenue, prev.revenue);
  const userChange = pctChange(latest.activeUsers, prev.activeUsers);
  if (Math.abs(revChange - userChange) > 1) {
    insights.push({
      id: 'rev-user-divergence',
      severity: revChange < userChange ? 'critical' : 'warning',
      title: 'REVENUE–USER DIVERGENCE DETECTED',
      body: `Revenue changed ${revChange}% while active users changed ${userChange}%. Revenue per user is ${revChange < userChange ? 'declining' : 'improving'}.`,
      metric: 'Revenue/User',
      recommendation: 'Audit product mix and pricing strategy. Consider upsell opportunities for high-activity segments.',
      source: 'GCP BIGQUERY',
    });
  }

  // API spike without proportional revenue
  const apiChange = pctChange(latest.apiCalls, prev.apiCalls);
  if (apiChange > revChange + 2) {
    insights.push({
      id: 'api-spike',
      severity: 'warning',
      title: 'API USAGE SPIKE WITHOUT PROPORTIONAL REVENUE',
      body: `API calls increased ${apiChange}% while revenue grew only ${revChange}%. Infrastructure costs may be scaling faster than revenue.`,
      metric: 'API/Revenue Ratio',
      recommendation: 'Review API usage patterns. Identify if non-converting bots or integrations are driving call volume.',
      source: 'GCP BIGQUERY',
    });
  }

  // Conversion rate trending
  if (latest.conversionRate > prev.conversionRate) {
    insights.push({
      id: 'conversion-up',
      severity: 'positive',
      title: 'CONVERSION RATE IMPROVING',
      body: `Conversion rate reached ${latest.conversionRate}%, up from ${prev.conversionRate}% last period.`,
      metric: 'Conversion %',
      recommendation: 'Document and replicate the changes that drove this improvement.',
      source: 'GCP BIGQUERY',
    });
  }

  // AOV decline over full range
  if (first.avgOrderValue && latest.avgOrderValue < first.avgOrderValue) {
    insights.push({
      id: 'aov-decline',
      severity: 'warning',
      title: 'AVERAGE ORDER VALUE DECLINING',
      body: `AOV dropped from ₹${first.avgOrderValue} to ₹${latest.avgOrderValue} over the reporting period.`,
      metric: 'AOV Trend',
      recommendation: 'Implement minimum order incentives, bundle pricing, or tiered discounts.',
      source: 'GCP BIGQUERY',
    });
  }

  // Bounce rate improving
  if (first.bounceRate && latest.bounceRate < first.bounceRate * 0.8) {
    insights.push({
      id: 'bounce-improving',
      severity: 'positive',
      title: 'BOUNCE RATE CONSISTENTLY DECLINING',
      body: `Bounce rate decreased from ${first.bounceRate}% to ${latest.bounceRate}% — a ${pctChange(first.bounceRate - latest.bounceRate, first.bounceRate)}% improvement.`,
      metric: 'Bounce %',
      recommendation: 'Continue investing in landing page optimization and content personalization.',
      source: 'GCP BIGQUERY',
    });
  }

  return insights;
}

/** Rule-based recommendation generator */
function generateRecommendations(insights) {
  return insights.map((ins, i) => ({
    id: i + 1,
    priority: ins.severity === 'critical' ? 'HIGH' : ins.severity === 'warning' ? 'MEDIUM' : 'LOW',
    title: ins.title,
    description: ins.body,
    actions: [ins.recommendation],
    impact: ins.severity === 'critical' ? 'High business impact' : 'Moderate business impact',
    module: 'Analytics Engine',
  }));
}

// ── Public API ──────────────────────────────────────

const analyticsEngine = {
  /**
   * Run the full analytics pipeline.
   * @param {{ salesData: Array, activityData: Array }} raw
   * @returns {{ merged, correlations, insights, recommendations }}
   */
  process(salesData, activityData) {
    const merged = mergeDatasets(salesData, activityData);
    const correlations = computeCorrelations(merged);
    const insights = generateInsights(merged);
    const recommendations = generateRecommendations(insights);
    return { merged, correlations, insights, recommendations };
  },

  /** If a remote analytics API is configured, use that instead */
  async fetchRemote() {
    if (!config.ANALYTICS_API_BASE) {
      throw new Error('No remote analytics API configured. Use process() for local compute.');
    }
    return fetchRemoteAnalytics();
  },
};

export default analyticsEngine;
