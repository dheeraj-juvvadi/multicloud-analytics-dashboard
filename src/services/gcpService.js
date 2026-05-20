// ═══════════════════════════════════════════════════
// GCP SERVICE — Fetch user-activity data from Cloud Functions / BigQuery
// ═══════════════════════════════════════════════════

import config from './config';
import { request } from './httpClient';

const BASE = config.GCP_API_BASE;

const gcpService = {
  /** Monthly sales metrics from BigQuery (orders, revenue, AOV) */
  async getSalesData() {
    return request(`${BASE}/sales`);
  },

  /** Monthly user activity metrics from BigQuery */
  async getUserActivity() {
    return request(`${BASE}/activity`);
  },

  /** Aggregated user KPI snapshot */
  async getActivitySummary() {
    return request(`${BASE}/activity/summary`);
  },

  /** Full dashboard overview (orders, delivery, marketing, feedback, products) */
  async getOverview() {
    return request(`${BASE}/overview`);
  },

  /** Monthly delivery performance */
  async getDeliveryData() {
    return request(`${BASE}/delivery`);
  },

  /** Marketing campaign performance by channel */
  async getMarketingData() {
    return request(`${BASE}/marketing`);
  },

  /** Customer feedback sentiment breakdown */
  async getFeedbackData() {
    return request(`${BASE}/feedback`);
  },

  /** Customer segments */
  async getCustomerSegments() {
    return request(`${BASE}/customers`);
  },

  /** Product category breakdown */
  async getProductData() {
    return request(`${BASE}/products`);
  },

  /** Decision Copilot generated recommendations */
  async getCopilotRecommendations() {
    return request(`${BASE}/copilot/recommendations`);
  },

  /** Live forecast pane payload (now vs then + concise recommendation) */
  async getForecastPreview(context = null) {
    const qs = context
      ? `?${new URLSearchParams(
        Object.entries(context)
          .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
          .map(([key, value]) => [key, String(value)]),
      ).toString()}`
      : '';
    return request(`${BASE}/copilot/forecast${qs}`, {
      timeout: 30_000,
    });
  },

  /** Decision Simulator for recommendation impact */
  async simulateCopilotRecommendation({ productId, fromLevel, toLevel }) {
    const qs = new URLSearchParams({
      productId: String(productId),
      fromLevel: String(fromLevel),
      toLevel: String(toLevel),
    }).toString();
    return request(`${BASE}/copilot/simulate?${qs}`);
  },

  /** Outcome scorecard for executed actions */
  async getCopilotOutcomes() {
    return request(`${BASE}/copilot/outcomes`);
  },

  /** Recent action audit trail */
  async getActionLogs(limit = 10) {
    return request(`${BASE}/actions/logs?limit=${Number(limit)}`);
  },

  /** Execute inventory threshold update from dashboard action */
  async updateInventoryThreshold({ productId, fromLevel, toLevel, requestedBy, reason, mode, experimentPercent, simulation }) {
    return request(`${BASE}/actions/inventory-threshold`, {
      method: 'POST',
      body: JSON.stringify({ productId, fromLevel, toLevel, requestedBy, reason, mode, experimentPercent, simulation }),
    });
  },

  /** Roll back an executed action by audit id */
  async rollbackAction(actionId, requestedBy = 'dashboard', reason = 'Manual rollback from dashboard') {
    return request(`${BASE}/actions/rollback/${Number(actionId)}`, {
      method: 'POST',
      body: JSON.stringify({ requestedBy, reason }),
    });
  },

  /** Connection health check */
  async healthCheck() {
    return request(`${BASE}/health`);
  },

  /** Forecast runtime health (AI response + fallback activation + correlation state) */
  async forecastHealthCheck() {
    return request(`${BASE}/forecast/health`);
  },
};

export default gcpService;
