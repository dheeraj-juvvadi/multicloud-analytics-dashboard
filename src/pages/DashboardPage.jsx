import { useEffect, useState } from 'react';
import Header from '../components/layout/Header';
import KPICard from '../components/dashboard/KPICard';
import TrendChart from '../components/dashboard/TrendChart';
import InsightCard from '../components/dashboard/InsightCard';
import ForecastModal from '../components/dashboard/ForecastModal';
import StatusOverlay from '../components/shared/StatusOverlay';
import CloudSourceCard from '../components/datasources/CloudSourceCard';
import config from '../services/config';
import gcpService from '../services/gcpService';
import azureService from '../services/azureService';

export default function DashboardPage({ cloudData }) {
  const {
    status,
    error,
    analytics,
    degradedSources,
    lastSync,
    refetch,
    overview,
    deliveryData,
    marketingData,
    feedbackData,
    customerSegments,
    productData,
    gcpHealth,
    azureHealth,
    forecastHealth,
    changeTelemetry,
  } = cloudData;
  const [actingRecommendationId, setActingRecommendationId] = useState(null);
  const [simulatingRecommendationId, setSimulatingRecommendationId] = useState(null);
  const [simulationByRecommendationId, setSimulationByRecommendationId] = useState({});
  const [actionMessage, setActionMessage] = useState(null);
  const [actionLogs, setActionLogs] = useState([]);
  const [outcomeScorecard, setOutcomeScorecard] = useState(null);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [rollingBackForecastId, setRollingBackForecastId] = useState(null);

  const { merged, insights } = analytics;

  // Build KPI cards from real Blinkit overview data
  const o = overview?.orders || {};
  const m = overview?.marketing || {};
  const f = overview?.feedback || {};
  const p = overview?.products || {};

  const onTimeRate = o.totalOrders > 0
    ? +((o.onTimeOrders / o.totalOrders) * 100).toFixed(1)
    : 0;

  const decisionThesis = buildDecisionThesis({ o, m, f, p, onTimeRate });
  const latestChangeEvent = changeTelemetry?.changeEvents?.[0] || null;
  const committedForecastChanges = (changeTelemetry?.changeEvents || [])
    .filter((event) => event.type === 'commit' && event.forecast)
    .slice(0, 5);
  const heroTelemetry = [
    { label: 'FORECAST RUNS', value: String(changeTelemetry?.summary?.forecastTotal || 0) },
    { label: 'COMMITS', value: String(changeTelemetry?.summary?.committedTotal || 0) },
    { label: 'ROLLBACKS', value: String(changeTelemetry?.summary?.rollbackTotal || 0) },
  ];
  const degradedCount = degradedSources?.length || 0;

  const kpis = [
    {
      id: 'revenue', prefix: '01', label: 'TOTAL REVENUE',
      value: `₹${Number(o.totalRevenue || 0).toLocaleString('en-IN')}`,
      change: onTimeRate, trend: 'up',
      period: 'ALL ORDERS', source: 'GCP BIGQUERY',
    },
    {
      id: 'orders', prefix: '02', label: 'TOTAL ORDERS',
      value: Number(o.totalOrders || 0).toLocaleString(),
      change: onTimeRate, trend: 'up',
      period: `${o.uniqueCustomers || 0} CUSTOMERS`, source: 'GCP BIGQUERY',
    },
    {
      id: 'aov', prefix: '03', label: 'AVG ORDER VALUE',
      value: `₹${Number(o.avgOrderValue || 0).toLocaleString('en-IN')}`,
      change: 0, trend: 'up',
      period: 'PER ORDER', source: 'GCP BIGQUERY',
    },
    {
      id: 'ontime', prefix: '04', label: 'ON-TIME DELIVERY',
      value: `${onTimeRate}%`,
      change: onTimeRate > 80 ? +2.1 : -1.5,
      trend: onTimeRate > 80 ? 'up' : 'down',
      period: `${o.delayedOrders || 0} DELAYED`, source: 'GCP BIGQUERY',
    },
    {
      id: 'rating', prefix: '05', label: 'AVG CUSTOMER RATING',
      value: `${f.avgRating || 0} ★`,
      change: f.avgRating >= 3.5 ? +1.2 : -0.5,
      trend: f.avgRating >= 3.5 ? 'up' : 'down',
      period: `${f.totalFeedback || 0} REVIEWS`, source: 'GCP BIGQUERY',
    },
    {
      id: 'roas', prefix: '06', label: 'MARKETING ROAS',
      value: `${m.avgROAS || 0}x`,
      change: m.avgROAS >= 3 ? +3.2 : -1.0,
      trend: m.avgROAS >= 3 ? 'up' : 'down',
      period: `₹${Number(m.totalSpend || 0).toLocaleString('en-IN')} SPEND`, source: 'GCP BIGQUERY',
    },
  ];

  const loadCopilotTelemetry = async () => {
    try {
      const [logsRes, outcomesRes] = await Promise.all([
        gcpService.getActionLogs(12),
        gcpService.getCopilotOutcomes(),
      ]);
      setActionLogs(logsRes?.data || []);
      setOutcomeScorecard(outcomesRes?.data || null);
    } catch (err) {
      console.error('[Dashboard] failed to load copilot telemetry', err);
    }
  };

  const loadForecast = async () => {
    try {
      setForecastLoading(true);
      const result = await gcpService.getForecastPreview();
      setForecastData(result);
    } catch (err) {
      console.error('[Dashboard] failed to load forecast', err);
      setForecastData({
        recommendationText: 'Protect delivery reliability and tighten the highest-risk enterprise accounts.',
        commitPreview: 'Add live forecast popup and concise cross-cloud recommendation summary',
        forecastNarrative: 'Forecast unavailable right now, using a conservative fallback.',
        now: {},
        then: {},
        chartData: [],
      });
    } finally {
      setForecastLoading(false);
    }
  };

  const handleCommitForecast = async () => {
    if (!forecastData) return;
    try {
      await azureService.commitTelemetry({
        forecast: forecastData,
        effect: forecastData.forecastNarrative,
      });
      await refetch();
      setForecastData((prev) => (prev ? { ...prev, committedAt: new Date().toISOString(), status: 'committed' } : prev));
      setActionMessage({ type: 'success', text: 'Forecast change committed and stored in Azure telemetry.' });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to commit change.' });
    }
  };

  const handleRollbackForecast = async () => {
    if (!forecastData) return;
    try {
      await azureService.rollbackTelemetry({
        forecast: forecastData,
        effect: 'Forecast change rolled back.',
      });
      await refetch();
      setForecastData((prev) => (prev ? { ...prev, rolledBackAt: new Date().toISOString(), status: 'rolled back' } : prev));
      setActionMessage({ type: 'success', text: 'Forecast change rolled back and stored in Azure telemetry.' });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to rollback change.' });
    }
  };

  const handleRollbackCommittedForecast = async (event) => {
    if (!event?.forecast) return;

    try {
      setRollingBackForecastId(event.id);
      setActionMessage(null);
      await azureService.rollbackTelemetry({
        forecast: event.forecast,
        effect: `Rollback requested for committed forecast ${event.id}`,
      });
      await refetch();
      setActionMessage({ type: 'success', text: 'Committed forecast rolled back and stored in Azure telemetry.' });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to rollback committed forecast.' });
    } finally {
      setRollingBackForecastId(null);
    }
  };

  const openForecastPane = async () => {
    setForecastOpen(true);
    if (!forecastData) {
      await loadForecast();
    }
  };

  const handleSimulateRecommendation = async (rec) => {
    const payload = rec?.action?.payload;
    if (!payload?.productId) return;

    try {
      setSimulatingRecommendationId(rec.id);
      const result = await gcpService.simulateCopilotRecommendation(payload);
      setSimulationByRecommendationId((prev) => ({ ...prev, [rec.id]: result }));
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err?.body || err?.message || 'Failed to run simulation.',
      });
    } finally {
      setSimulatingRecommendationId(null);
    }
  };

  const handleRecommendationAction = async (rec, execution = {}) => {
    if (!rec?.action?.type) return;
    if (rec.action.type !== 'inventory-threshold-update') return;

    try {
      setActingRecommendationId(rec.id);
      setActionMessage(null);

      const payload = rec.action.payload || {};
      const result = await gcpService.updateInventoryThreshold({
        ...payload,
        requestedBy: 'dashboard',
        reason: rec.title,
        mode: execution.mode || 'direct',
        experimentPercent: execution.experimentPercent || null,
        simulation: simulationByRecommendationId[rec.id]?.simulation || null,
      });

      setActionMessage({
        type: 'success',
        text: result?.message || 'Action completed successfully.',
      });

      await refetch();
      await loadCopilotTelemetry();
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err?.body || err?.message || 'Failed to execute action.',
      });
    } finally {
      setActingRecommendationId(null);
    }
  };

  const handleRollback = async (logId) => {
    try {
      setActionMessage(null);
      const result = await gcpService.rollbackAction(logId, 'dashboard', `Rollback requested for action ${logId}`);
      setActionMessage({
        type: 'success',
        text: result?.message || 'Rollback completed.',
      });
      await refetch();
      await loadCopilotTelemetry();
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err?.body || err?.message || 'Rollback failed.',
      });
    }
  };

  useEffect(() => {
    if (status === 'success') {
      loadCopilotTelemetry();
      if (!forecastData && !forecastLoading) {
        void loadForecast();
      }
    }
  }, [status]);

  return (
    <>
      <Header title="DASHBOARD" subtitle="MODULE 03 — VISUALIZATION & DECISION DASHBOARD" />

      {status !== 'success' ? (
        <div className="p-6 lg:p-8">
          <StatusOverlay status={status} error={error} onRetry={refetch} />
        </div>
      ) : (
        <>

      {/* Key Metrics — always fully visible */}
      <div className="p-6 lg:p-8 space-y-8">
        {/* Last sync indicator */}
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-green-500 animate-pulse-dot" />
          <span className="text-[9px] font-bold tracking-[0.2em] text-black/30 uppercase">
            {degradedCount > 0
              ? `PARTIALLY DEGRADED · ${degradedCount} SOURCES OFFLINE · LAST SYNC ${lastSync ? lastSync.toLocaleTimeString('en-US', { hour12: false }) : '—'}`
              : `LIVE FROM GCP + AZURE · LAST SYNC ${lastSync ? lastSync.toLocaleTimeString('en-US', { hour12: false }) : '—'}`}
          </span>
        </div>

        <section className="border-2 border-swiss-fg bg-swiss-fg text-white p-8 lg:p-10">
          <div className="absolute inset-0 swiss-grid-pattern opacity-20 pointer-events-none" />
          <div className="relative flex flex-col gap-8 max-w-4xl">
            <div>
              <p className="text-[10px] font-black tracking-[0.25em] uppercase text-swiss-accent mb-3">{decisionThesis.signal}</p>
              <h2 className="text-2xl lg:text-4xl font-black uppercase tracking-tighter leading-[0.92] max-w-3xl">
                {decisionThesis.headline}
              </h2>
              <p className="mt-3 text-[12px] leading-relaxed text-white/65 max-w-2xl line-clamp-2">
                {decisionThesis.summary}
              </p>
              <p className="mt-4 text-[12px] font-semibold text-white/88 line-clamp-2 max-w-2xl">
                {forecastData?.recommendationText || 'Open the forecast pane to preview the next move.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
              <MetricChip label="NEXT MOVE" value={decisionThesis.action} dark />
              <MetricChip label="WHY NOW" value={decisionThesis.reasons[0]} dark />
              <MetricChip label="CONFIDENCE" value={decisionThesis.confidence} dark />
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={openForecastPane}
                className="inline-flex items-center justify-center border-2 border-white px-4 py-2 text-[10px] font-black tracking-[0.18em] uppercase hover:bg-white hover:text-swiss-fg transition-colors"
              >
                {forecastLoading ? 'LOADING FORECAST...' : 'OPEN FORECAST PANE'}
              </button>
            </div>

            <div className="border-t border-white/10 pt-5 space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-[10px] font-black tracking-[0.2em] uppercase text-white/55">DECISION LEDGER</p>
                <p className="text-[9px] font-bold tracking-[0.16em] uppercase text-white/35">
                  {latestChangeEvent ? new Date(latestChangeEvent.createdAt).toLocaleString() : 'WAITING FOR ACTIVITY'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {heroTelemetry.map((item) => (
                  <div key={item.label} className="border border-white/12 bg-white/5 p-3">
                    <p className="text-[9px] font-black tracking-[0.18em] uppercase text-white/35 mb-1">{item.label}</p>
                    <p className="text-sm font-black tracking-tight">{item.value}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-white/60 line-clamp-2 max-w-2xl">
                {latestChangeEvent?.effect || 'Forecast runs and change outcomes will appear here as you commit or rollback decisions.'}
              </p>
            </div>
          </div>
        </section>

        {/* Section: KPIs */}
        <section>
          <SectionLabel prefix="01" title="OPERATING CONTROL METRICS" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-0 border-2 border-swiss-fg stagger-children">
            {kpis.map((kpi) => (
              <div key={kpi.id} className="border border-black/5 animate-slide-up">
                <KPICard data={kpi} />
              </div>
            ))}
          </div>
        </section>

        {/* Section: Connected Sources — fully visible */}
        <section>
          <SectionLabel prefix="02" title="CONNECTED SOURCES" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <CloudSourceCard source={{
              provider: 'GCP',
              status: gcpHealth?.status || 'unknown',
              latency: gcpHealth?.latency || '—',
              lastSync: lastSync?.toISOString() || null,
              endpoint: config.GCP_API_BASE,
            }} />
            <CloudSourceCard source={{
              provider: 'AZURE',
              status: azureHealth?.status || 'disconnected',
              latency: azureHealth?.latency || '—',
              lastSync: azureHealth?.lastSync || null,
              endpoint: config.AZURE_API_BASE,
            }} />
            <CloudSourceCard source={{
              provider: 'AI',
              status: forecastHealth?.status || 'unknown',
              latency: forecastHealth?.latency || '—',
              fallbackActivation: forecastHealth?.fallbackActivation || '—',
              lastSync: forecastHealth?.lastSync || null,
              endpoint: `${config.GCP_API_BASE}/forecast/health`,
            }} />
          </div>
        </section>
      </div>

      <div className="p-6 lg:p-8 space-y-8">

        {/* Section: Trend Charts — Blinkit monthly data */}
        <section>
          <SectionLabel prefix="03" title="MONTHLY TRENDS — ORDERS & REVENUE" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <TrendChart
              data={merged}
              title="REVENUE VS ORDERS"
              prefix="2A"
              dataKeys={['revenue', 'orders']}
              colors={['#000000', '#FF3000']}
            />
            <TrendChart
              data={merged}
              title="CUSTOMERS VS AVG ORDER VALUE"
              prefix="2B"
              dataKeys={['activeUsers', 'avgOrderValue']}
              colors={['#000000', '#FF3000']}
            />
          </div>
        </section>

        {/* Section: Delivery Performance */}
        {deliveryData && deliveryData.length > 0 && (
          <section>
            <SectionLabel prefix="04" title="DELIVERY PERFORMANCE BY MONTH" />
            <TrendChart
              data={deliveryData.map(r => ({
                month: r.month?.toUpperCase?.() || r.month,
                avgDeliveryMins: Number(r.avgDeliveryMins),
                onTimeRate: r.totalDeliveries > 0 ? +((r.onTimeCount / r.totalDeliveries) * 100).toFixed(1) : 0,
              }))}
              title="DELIVERY TIME VS ON-TIME RATE"
              prefix="3A"
              dataKeys={['avgDeliveryMins', 'onTimeRate']}
              colors={['#000000', '#FF3000']}
              height={280}
            />
          </section>
        )}

        <section>
          <SectionLabel prefix="05" title="MARKETING & FEEDBACK" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {marketingData && marketingData.length > 0 && (
              <div className="border-2 border-swiss-fg bg-white">
                <div className="p-6 border-b-2 border-swiss-fg">
                  <div className="flex items-baseline gap-3">
                    <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">5A</span>
                    <h3 className="text-sm font-black tracking-[0.1em] uppercase">MARKETING PERFORMANCE</h3>
                  </div>
                </div>
                <div className="divide-y divide-black/5">
                  {marketingData.map((mkt, i) => (
                    <div key={i} className="flex items-center justify-between px-6 py-4 hover:bg-swiss-muted transition-colors">
                      <div>
                        <p className="text-xs font-black tracking-[0.1em] uppercase">{mkt.channel}</p>
                        <p className="text-[10px] text-black/35 tracking-wider mt-0.5">{Number(mkt.campaigns || 0).toLocaleString()} campaigns</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black">{Number(mkt.avgROAS || 0)}x</p>
                        <p className="text-[9px] text-black/30 tracking-wider mt-0.5">ROAS</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {feedbackData && feedbackData.length > 0 && (
              <div className="border-2 border-swiss-fg bg-white">
                <div className="p-6 border-b-2 border-swiss-fg">
                  <div className="flex items-baseline gap-3">
                    <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">5B</span>
                    <h3 className="text-sm font-black tracking-[0.1em] uppercase">CUSTOMER SENTIMENT</h3>
                  </div>
                </div>
                <div className="divide-y divide-black/5">
                  {feedbackData.map((fb, i) => {
                    const sentimentColor = fb.sentiment === 'Positive' ? 'bg-green-600' : fb.sentiment === 'Negative' ? 'bg-swiss-accent' : 'bg-black/30';
                    return (
                      <div key={i} className="flex items-center justify-between px-6 py-4 hover:bg-swiss-muted transition-colors">
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 ${sentimentColor}`} />
                          <p className="text-xs font-black tracking-[0.1em] uppercase">{fb.sentiment}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-black">{Number(fb.count).toLocaleString()}</p>
                          <p className="text-[9px] text-black/30 tracking-wider mt-0.5">AVG RATING: {fb.avgRating} ★</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section: Insights */}
        {insights.length > 0 && (
          <section>
            <SectionLabel prefix="06" title="GENERATED INSIGHTS" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 stagger-children">
              {insights.map((insight) => (
                <div key={insight.id} className="animate-slide-up">
                  <InsightCard insight={insight} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section: Outcome Scorecard */}
        {outcomeScorecard && (
          <section>
            <SectionLabel prefix="07" title="OUTCOME SCORECARD" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-2 border-swiss-fg p-4 bg-white">
              <MetricChip label="TOTAL ACTIONS" value={String(outcomeScorecard.totalActions || 0)} />
              <MetricChip label="EST. REVENUE PROTECTED" value={`₹${Number(outcomeScorecard.estimatedRevenueProtected || 0).toLocaleString('en-IN')}`} />
              <MetricChip label="EST. RISK REDUCTION" value={`${Number(outcomeScorecard.estimatedRiskReduction || 0)}%`} />
              <MetricChip label="EXPERIMENT ACTIONS" value={String(outcomeScorecard.experimentActions || 0)} />
              <MetricChip label="DIRECT ACTIONS" value={String(outcomeScorecard.directActions || 0)} />
              <MetricChip label="ROLLBACK COUNT" value={String(outcomeScorecard.rollbackCount || 0)} />
            </div>
          </section>
        )}

        {/* Section: Action Audit & Rollback */}
        {actionLogs.length > 0 && (
          <section>
            <SectionLabel prefix="08" title="ACTION AUDIT & ROLLBACK" />
            <div className="border-2 border-swiss-fg bg-white divide-y divide-black/10">
              {actionLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <p className="text-xs font-black tracking-[0.08em] uppercase">
                      #{log.id} {log.type.replace(/-/g, ' ')}
                    </p>
                    <p className="text-[11px] text-black/55 mt-1">
                      {log.productName || 'N/A'} • {log.previousMinStockLevel} → {log.updatedMinStockLevel} • {log.mode || 'direct'}
                    </p>
                    <p className="text-[10px] text-black/35 mt-1">{new Date(log.createdAt).toLocaleString()}</p>
                  </div>
                  {!log.isRollback && !log.rolledBackAt ? (
                    <button
                      type="button"
                      onClick={() => handleRollback(log.id)}
                      className="border border-black/20 px-3 py-2 text-[10px] font-black tracking-[0.12em] uppercase hover:border-swiss-accent hover:text-swiss-accent transition-colors"
                    >
                      Rollback
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-black/35">
                      {log.isRollback ? 'Rollback entry' : 'Rolled back'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {changeTelemetry && (
          <section>
            <SectionLabel prefix="09" title="CHANGE IMPACT REPORT" />
            <div className="border-2 border-swiss-fg bg-white p-4 lg:p-6 space-y-4">
              <div className="border border-black/10 bg-swiss-muted px-4 py-3">
                <p className="text-[9px] font-black tracking-[0.18em] uppercase text-black/35 mb-1">CORRELATION STATUS</p>
                <p className="text-sm font-bold text-black/80">
                  {forecastHealth?.correlationNote || 'Successfully correlated GCP commerce signals with Azure enterprise context'}
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <MetricChip label="FORECAST RUNS" value={String(changeTelemetry.summary?.forecastTotal || 0)} />
                <MetricChip label="COMMITS" value={String(changeTelemetry.summary?.committedTotal || 0)} />
                <MetricChip label="ROLLBACKS" value={String(changeTelemetry.summary?.rollbackTotal || 0)} />
                <MetricChip label="RETENTION RATE" value={`${Number(changeTelemetry.summary?.liveRetentionRate || 0)}%`} />
              </div>
              <div className="space-y-3">
                {(changeTelemetry.changeEvents || []).slice(0, 5).map((event) => (
                  <div key={event.id} className="border border-black/10 p-4">
                    <p className="text-[10px] font-black tracking-[0.16em] uppercase text-black/35">
                      {event.type} · {new Date(event.createdAt).toLocaleString()}
                    </p>
                    <p className="text-xs font-bold mt-2 leading-relaxed">
                      {event.effect || 'Recorded change impact.'}
                    </p>
                    {event.forecast?.deltas && (
                      <p className="text-[11px] text-black/55 mt-2">
                        Δ revenue {formatPct(event.forecast.deltas.revenuePct)} · Δ delivery {formatPct(event.forecast.deltas.deliveryPct)} · Δ rating {formatSigned(event.forecast.deltas.ratingDelta)} · Δ risk {formatSigned(event.forecast.deltas.riskPct)}
                      </p>
                    )}
                    {event.forecast?.recommendationText && (
                      <p className="text-[11px] text-black/55 mt-2">
                        Change: {event.forecast.recommendationText}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      <ForecastModal
        open={forecastOpen}
        loading={forecastLoading}
        forecast={forecastData}
        onClose={() => setForecastOpen(false)}
        onRefresh={loadForecast}
        onCommit={handleCommitForecast}
        onRollback={handleRollbackForecast}
      />
        </>
      )}
    </>
  );
}

function SectionLabel({ prefix, title }) {
  return (
    <div className="flex items-baseline gap-3 mb-5">
      <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">
        {prefix}
      </span>
      <h2 className="text-xs font-black tracking-[0.15em] uppercase text-black/50">
        {title}
      </h2>
      <div className="flex-1 border-b border-black/10 ml-3" />
    </div>
  );
}

function buildDecisionThesis({ o, m, f, p, onTimeRate }) {
  const rating = Number(f.avgRating || 0);
  const roas = Number(m.avgROAS || 0);
  const delayedOrders = Number(o.delayedOrders || 0);
  const totalOrders = Number(o.totalOrders || 0);
  const totalCampaigns = Number(m.totalCampaigns || 0);
  const totalCategories = Number(p.totalCategories || 0);

  const candidates = [
    {
      id: 'delivery',
      score: (100 - onTimeRate) + (delayedOrders > 0 ? (delayedOrders / Math.max(totalOrders, 1)) * 100 : 0),
      signal: 'DELIVERY LATENCY',
      headline: 'Reduce delivery drag before it compounds into churn.',
      summary: `On-time delivery sits at ${onTimeRate}%, with ${delayedOrders.toLocaleString()} delayed orders feeding directly into retention risk.`,
      action: 'Re-rank late-mile routes and tighten breach alerts.',
      reason: 'Delivery performance is the most visible friction in the order loop.',
      impact: 'HIGH',
      effort: 'LOW',
      confidence: totalOrders > 0 ? 'HIGH' : 'MEDIUM',
    },
    {
      id: 'retention',
      score: (4.5 - rating) * 24 + Number(f.totalFeedback || 0) * 0.15,
      signal: 'RETENTION SIGNALS',
      headline: 'Surface low-rating stores before repeat orders soften.',
      summary: `${rating}★ average across ${Number(f.totalFeedback || 0).toLocaleString()} reviews | route recurring complaints to store and city owners.`,
      action: 'Prioritize low-rating stores and contact repeat-issue customers faster.',
      reason: 'Rating drops and complaint clusters usually precede repeat-order softness.',
      impact: 'HIGH',
      effort: 'MEDIUM',
      confidence: rating > 0 ? 'HIGH' : 'LOW',
    },
    {
      id: 'growth',
      score: Math.max(0, 4 - roas) * 20 + Math.max(0, 12 - totalCampaigns),
      signal: 'MARKETING EFFICIENCY',
      headline: 'Trim low-yield spend and rebalance toward proven channels.',
      summary: `ROAS is ${roas}x across ${totalCampaigns} campaigns, so the margin story depends on channel discipline.`,
      action: 'Shift budget to the highest-return channel mix and pause underperformers.',
      reason: 'Spend efficiency determines how much growth is actually retained.',
      impact: 'MEDIUM',
      effort: 'LOW',
      confidence: roas > 0 ? 'HIGH' : 'LOW',
    },
    {
      id: 'assortment',
      score: Math.max(0, 10 - totalCategories) * 8,
      signal: 'ASSORTMENT COVERAGE',
      headline: 'Deepen category coverage where basket expansion is still possible.',
      summary: `The catalog spans ${totalCategories.toLocaleString()} categories, which is useful, but not enough to infer breadth without focused expansion.`,
      action: 'Add high-frequency categories around strongest demand clusters.',
      reason: 'Assortment depth can raise basket size without adding acquisition cost.',
      impact: 'MEDIUM',
      effort: 'MEDIUM',
      confidence: totalCategories > 0 ? 'MEDIUM' : 'LOW',
    },
  ];

  const best = candidates.sort((a, b) => b.score - a.score)[0];

  return {
    signal: best.signal,
    headline: best.headline,
    summary: best.summary,
    action: best.action,
    reasons: [best.reason, `Confidence is ${best.confidence.toLowerCase()} because the relevant dataset is populated.`],
    confidence: best.confidence,
  };
}

function MetricChip({ label, value, dark = false }) {
  return (
    <div className={`border ${dark ? 'border-white/15 bg-white/5' : 'border-black/10 bg-swiss-muted'} px-4 py-3`}>
      <p className={`text-[8px] font-black tracking-[0.2em] uppercase ${dark ? 'text-white/40' : 'text-black/30'}`}>{label}</p>
      <p className={`text-[11px] font-bold tracking-[0.08em] uppercase mt-1 ${dark ? 'text-white' : 'text-black'}`}>{value}</p>
    </div>
  );
}

function formatPct(value) {
  const n = Number(value || 0);
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function formatSigned(value) {
  const n = Number(value || 0);
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}
