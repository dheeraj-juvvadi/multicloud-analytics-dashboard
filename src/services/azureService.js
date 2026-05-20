// ═══════════════════════════════════════════════════
// AZURE SERVICE — Fetch enterprise context data from Azure endpoints
// ═══════════════════════════════════════════════════

import config from './config';
import { request } from './httpClient';

const BASE = config.AZURE_API_BASE;

const azureService = {
  async healthCheck() {
    return request(`${BASE}/health`);
  },

  async getOverview() {
    return request(`${BASE}/overview`);
  },

  async getTickets() {
    return request(`${BASE}/tickets`);
  },

  async getIncidents() {
    return request(`${BASE}/incidents`);
  },

  async getPolicies() {
    return request(`${BASE}/policies`);
  },

  async getCopilotRecommendations() {
    return request(`${BASE}/copilot/recommendations`);
  },

  async getTelemetry() {
    return request(`${BASE}/telemetry`);
  },

  async commitTelemetry(payload) {
    return request(`${BASE}/telemetry/commit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async rollbackTelemetry(payload) {
    return request(`${BASE}/telemetry/rollback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async clearCommittedTelemetry() {
    return request(`${BASE}/telemetry/commits`, {
      method: 'DELETE',
    });
  },
};

export default azureService;
