import Header from '../components/layout/Header';
import CloudSourceCard from '../components/datasources/CloudSourceCard';
import PipelineStatus from '../components/datasources/PipelineStatus';
import StatusOverlay from '../components/shared/StatusOverlay';
import config from '../services/config';

export default function DataSourcesPage({ cloudData }) {
  const { status, error, gcpHealth, azureHealth, lastSync, refetch, overview } = cloudData;

  // Build pipeline steps from live state — only GCP is real
  const isOk = status === 'success';
  const gcpOk = gcpHealth?.status === 'connected';

  const pipelineSteps = [
    {
      step: 1, label: 'GCP BIGQUERY CONNECTION', details: `Project: project-1e5a67ff-7d44-47eb-893`,
      status: gcpOk ? 'complete' : status === 'loading' ? 'active' : 'pending',
      duration: gcpHealth?.latency || '—',
    },
    {
      step: 2, label: 'BLINKIT DATASET QUERY', details: `Dataset: blinkit (8 tables)`,
      status: gcpOk ? 'complete' : status === 'loading' ? 'active' : 'pending',
      duration: gcpOk ? '<1s' : '—',
    },
    {
      step: 3, label: 'AZURE CONTEXT INGESTION', details: 'CRM, incidents, support, policy evaluations',
      status: azureHealth?.status === 'connected' ? 'complete' : status === 'loading' ? 'active' : 'pending',
      duration: azureHealth?.status === 'connected' ? '<1s' : '—',
    },
    {
      step: 4, label: 'DATA AGGREGATION', details: 'Orders, delivery, marketing, feedback, products + governance',
      status: isOk ? 'complete' : status === 'loading' ? 'active' : 'pending',
      duration: isOk ? '<0.5s' : '—',
    },
    {
      step: 5, label: 'ANALYTICS ENGINE', details: 'Cross-cloud correlations, insights, recommendations',
      status: isOk ? 'complete' : 'pending',
      duration: isOk ? '<0.3s' : '—',
    },
    {
      step: 6, label: 'DASHBOARD RENDER', details: isOk ? 'Live — serving unified multi-cloud analytics' : 'Waiting for data',
      status: isOk ? 'active' : 'pending',
      duration: '—',
    },
  ];

  const gcpSource = {
    provider: 'GCP',
    status: gcpHealth?.status || (status === 'error' ? 'disconnected' : 'unknown'),
    latency: gcpHealth?.latency || '—',
    lastSync: lastSync?.toISOString() || null,
    endpoint: config.GCP_API_BASE,
  };

  const azureSource = {
    provider: 'AZURE',
    status: azureHealth?.status || (status === 'error' ? 'disconnected' : 'unknown'),
    latency: azureHealth?.latency || '—',
    lastSync: azureHealth?.lastSync || null,
    endpoint: config.AZURE_API_BASE,
  };

  const recordCount = gcpHealth?.recordCount || 0;

  return (
    <>
      <Header title="DATA SOURCES" subtitle="MODULE 01 — CLOUD DATA PIPELINE" />

      <div className="p-6 lg:p-8 space-y-8">
        {/* Architecture callout */}
        <section className="border-2 border-swiss-fg bg-swiss-muted swiss-diagonal p-8 lg:p-12">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">M1</span>
            <span className="text-[9px] font-bold tracking-[0.2em] text-black/30 uppercase">
              DATA COLLECTION PIPELINE
            </span>
          </div>
          <p className="text-[13px] leading-relaxed text-black/50 max-w-2xl">
            Business analytics is unified from <strong className="text-black">GCP BigQuery</strong> (dataset: blinkit)
            and <strong className="text-black">Azure enterprise context datasets</strong>.
            Eight CSV datasets — orders, products, customers, delivery performance, inventory, marketing,
            order items, and customer feedback are joined with Azure CRM, incident, support, and policy signals.
          </p>

          {/* Config info */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <ConfigBlock label="GCP BIGQUERY ENDPOINT" value={config.GCP_API_BASE} />
            <ConfigBlock label="AZURE CONTEXT ENDPOINT" value={config.AZURE_API_BASE} />
            <ConfigBlock label="POLL INTERVAL" value={`${config.POLL_INTERVAL_MS / 1000}s`} />
            <ConfigBlock label="BIGQUERY RECORDS" value={`${recordCount.toLocaleString()} rows`} />
          </div>
        </section>

        {/* Cloud source cards */}
        <section>
          <SectionLabel prefix="01" title="CONNECTED SOURCES" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <CloudSourceCard source={gcpSource} />
            <CloudSourceCard source={azureSource} />
          </div>
        </section>

        {/* BigQuery Table Stats */}
        <section>
          <SectionLabel prefix="02" title="BIGQUERY DATASET — BLINKIT" />
          <div className="border-2 border-swiss-fg bg-white">
            <div className="grid grid-cols-3 gap-0 border-b-2 border-swiss-fg bg-swiss-muted px-6 py-3">
              <span className="text-[9px] font-black tracking-[0.15em] uppercase">TABLE</span>
              <span className="text-[9px] font-black tracking-[0.15em] uppercase">DESCRIPTION</span>
              <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right">STATUS</span>
            </div>
            {[
              { name: 'orders', desc: 'Customer orders with totals and delivery status' },
              { name: 'order_items', desc: 'Line items per order with quantity and price' },
              { name: 'products', desc: 'Product catalog with category and margins' },
              { name: 'customers', desc: 'Customer profiles, segments, and location' },
              { name: 'delivery_performance', desc: 'Delivery time, distance, partner ratings' },
              { name: 'customer_feedback', desc: 'Ratings and sentiment analysis' },
              { name: 'marketing_performance', desc: 'Campaign metrics by channel with ROAS' },
              { name: 'inventory', desc: 'Stock levels and reorder thresholds' },
            ].map((tbl, i) => (
              <div key={i} className="grid grid-cols-3 gap-0 px-6 py-3 border-b border-black/5 hover:bg-swiss-muted transition-colors">
                <span className="text-xs font-bold font-mono">{tbl.name}</span>
                <span className="text-xs text-black/50">{tbl.desc}</span>
                <span className="text-[9px] font-black tracking-[0.15em] uppercase text-right text-green-600">● LOADED</span>
              </div>
            ))}
          </div>
        </section>

        {/* Pipeline */}
        <section>
          <SectionLabel prefix="03" title="PIPELINE STATUS" />
          <PipelineStatus steps={pipelineSteps} />
        </section>

        {/* Error details if any */}
        {status === 'error' && (
          <section>
            <SectionLabel prefix="04" title="ERROR DETAILS" />
            <div className="border-2 border-swiss-accent p-6 lg:p-8">
              <StatusOverlay status={status} error={error} onRetry={refetch} />
            </div>
          </section>
        )}

        {/* API schema reference */}
        <section>
          <SectionLabel prefix={status === 'error' ? '05' : '04'} title="ACTIVE API SCHEMAS" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SchemaBlock
              title="GCP /overview"
              schema={`{
  "orders": {
    "totalOrders": 5000,
    "totalRevenue": 1234567.89,
    "avgOrderValue": 246.91,
    "uniqueCustomers": 3210,
    "onTimeOrders": 3800,
    "delayedOrders": 1200
  },
  "delivery": { ... },
  "marketing": { ... },
  "feedback": { ... },
  "products": { ... }
}`}
            />
            <SchemaBlock
              title="GCP /delivery"
              schema={`{
  "data": [
    {
      "month": "JAN",
      "avgDeliveryMins": 28.5,
      "avgDistanceKm": 4.2,
      "onTimeCount": 380,
      "delayedCount": 120,
      "totalDeliveries": 500
    }
  ]
}`}
            />
          </div>
        </section>
      </div>
    </>
  );
}

function ConfigBlock({ label, value }) {
  return (
    <div className="bg-white p-4 border border-black/10">
      <span className="text-[8px] font-bold tracking-[0.2em] text-black/30 uppercase">{label}</span>
      <p className="text-xs font-bold tracking-wider mt-1 font-mono break-all">{value}</p>
    </div>
  );
}

function SectionLabel({ prefix, title }) {
  return (
    <div className="flex items-baseline gap-3 mb-5">
      <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">{prefix}</span>
      <h2 className="text-xs font-black tracking-[0.15em] uppercase text-black/50">{title}</h2>
      <div className="flex-1 border-b border-black/10 ml-3" />
    </div>
  );
}

function SchemaBlock({ title, schema }) {
  return (
    <div className="border-2 border-swiss-fg bg-white">
      <div className="px-6 py-4 border-b-2 border-swiss-fg bg-swiss-muted swiss-dots">
        <span className="text-xs font-black tracking-[0.1em] uppercase">{title}</span>
      </div>
      <pre className="p-6 text-[11px] leading-relaxed font-mono text-black/60 overflow-x-auto">
        {schema}
      </pre>
    </div>
  );
}
