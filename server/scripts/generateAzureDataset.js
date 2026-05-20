import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.join(__dirname, '..', 'data', 'azure');

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(items) {
  return items[randomInt(0, items.length - 1)];
}

function randomFloat(min, max, decimals = 2) {
  const n = Math.random() * (max - min) + min;
  return Number(n.toFixed(decimals));
}

function randomDateInLastDays(days) {
  const now = Date.now();
  const offset = randomInt(0, days * 24 * 60 * 60 * 1000);
  return new Date(now - offset).toISOString();
}

function toCsv(rows, headers) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (s.includes('"') || s.includes(',') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => esc(row[h])).join(','));
  }
  return lines.join('\n');
}

const regions = ['eastus', 'westus2', 'northeurope', 'centralindia'];
const segments = ['Enterprise', 'SMB', 'Mid-Market'];
const severity = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const channels = ['Portal', 'Email', 'Phone', 'Chat'];
const categories = ['Integration', 'Billing', 'Performance', 'Data Quality', 'Security'];
const statuses = ['Open', 'In Progress', 'Escalated', 'Resolved', 'Closed'];

const crmAccounts = [];
for (let i = 1; i <= 300; i += 1) {
  const accountId = `ACC-${String(i).padStart(5, '0')}`;
  const region = randomChoice(regions);
  const seg = randomChoice(segments);
  const mrr = randomInt(2000, 50000);
  const churnRisk = randomFloat(0.01, 0.9, 3);
  crmAccounts.push({
    account_id: accountId,
    account_name: `Company ${i}`,
    region,
    segment: seg,
    plan_tier: seg === 'Enterprise' ? 'Platinum' : seg === 'Mid-Market' ? 'Gold' : 'Standard',
    monthly_recurring_revenue: mrr,
    churn_risk_score: churnRisk,
    open_opportunities: randomInt(0, 5),
    renewal_date: randomDateInLastDays(-180),
    created_at: randomDateInLastDays(730),
  });
}

const supportTickets = [];
for (let i = 1; i <= 2500; i += 1) {
  const account = randomChoice(crmAccounts);
  const sev = randomChoice(severity);
  const status = randomChoice(statuses);
  const hoursToResolve = status === 'Resolved' || status === 'Closed' ? randomInt(1, 120) : null;

  supportTickets.push({
    ticket_id: `TKT-${String(i).padStart(6, '0')}`,
    account_id: account.account_id,
    created_at: randomDateInLastDays(120),
    channel: randomChoice(channels),
    category: randomChoice(categories),
    severity: sev,
    status,
    first_response_minutes: randomInt(2, 240),
    resolution_hours: hoursToResolve,
    csat_rating: status === 'Resolved' || status === 'Closed' ? randomInt(1, 5) : null,
  });
}

const cloudIncidents = [];
for (let i = 1; i <= 1200; i += 1) {
  const reg = randomChoice(regions);
  const sev = randomChoice(severity);
  const impactBase = sev === 'CRITICAL' ? randomInt(40, 100) : sev === 'HIGH' ? randomInt(20, 70) : sev === 'MEDIUM' ? randomInt(5, 40) : randomInt(1, 15);

  cloudIncidents.push({
    incident_id: `INC-${String(i).padStart(6, '0')}`,
    event_time: randomDateInLastDays(90),
    region: reg,
    service_name: randomChoice(['Azure SQL', 'App Service', 'AKS', 'Event Hub', 'Cosmos DB']),
    severity: sev,
    outage_minutes: randomInt(2, 180),
    impacted_accounts: impactBase,
    estimated_revenue_at_risk: randomInt(1000, 300000),
    recovered: Math.random() > 0.08,
  });
}

const policyEvaluations = [];
for (let i = 1; i <= 1600; i += 1) {
  const account = randomChoice(crmAccounts);
  const violated = Math.random() > 0.72;

  policyEvaluations.push({
    evaluation_id: `POL-${String(i).padStart(6, '0')}`,
    account_id: account.account_id,
    evaluated_at: randomDateInLastDays(60),
    policy_type: randomChoice(['Data Residency', 'PII Access', 'Cost Guardrail', 'SLA Breach', 'Retention Rule']),
    status: violated ? 'VIOLATION' : 'PASS',
    risk_score: violated ? randomFloat(0.6, 0.99, 3) : randomFloat(0.01, 0.59, 3),
    action_blocked: violated && Math.random() > 0.5,
    owning_team: randomChoice(['Security', 'Data Platform', 'FinOps', 'Operations']),
  });
}

const datasets = [
  {
    name: 'crm_accounts',
    headers: [
      'account_id',
      'account_name',
      'region',
      'segment',
      'plan_tier',
      'monthly_recurring_revenue',
      'churn_risk_score',
      'open_opportunities',
      'renewal_date',
      'created_at',
    ],
    rows: crmAccounts,
  },
  {
    name: 'support_tickets',
    headers: [
      'ticket_id',
      'account_id',
      'created_at',
      'channel',
      'category',
      'severity',
      'status',
      'first_response_minutes',
      'resolution_hours',
      'csat_rating',
    ],
    rows: supportTickets,
  },
  {
    name: 'cloud_incidents',
    headers: [
      'incident_id',
      'event_time',
      'region',
      'service_name',
      'severity',
      'outage_minutes',
      'impacted_accounts',
      'estimated_revenue_at_risk',
      'recovered',
    ],
    rows: cloudIncidents,
  },
  {
    name: 'policy_evaluations',
    headers: [
      'evaluation_id',
      'account_id',
      'evaluated_at',
      'policy_type',
      'status',
      'risk_score',
      'action_blocked',
      'owning_team',
    ],
    rows: policyEvaluations,
  },
];

fs.mkdirSync(outDir, { recursive: true });

for (const ds of datasets) {
  const csv = toCsv(ds.rows, ds.headers);
  fs.writeFileSync(path.join(outDir, `${ds.name}.csv`), csv, 'utf8');
}

const manifest = {
  generatedAt: new Date().toISOString(),
  dataset: 'azure_multicloud_analytics_demo',
  files: datasets.map((ds) => ({ name: `${ds.name}.csv`, rows: ds.rows.length })),
};

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

console.log('Generated Azure demo datasets:');
for (const item of manifest.files) {
  console.log(`- ${item.name}: ${item.rows} rows`);
}
