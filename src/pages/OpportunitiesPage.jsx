import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import Header from '../components/layout/Header';
import StatusOverlay from '../components/shared/StatusOverlay';
import ForecastModal from '../components/dashboard/ForecastModal';
import azureService from '../services/azureService';
import gcpService from '../services/gcpService';

export default function OpportunitiesPage({ cloudData }) {
  const { status, error, overview, refetch, changeTelemetry } = cloudData;
  const [selectedOpportunityId, setSelectedOpportunityId] = useState(null);
  const [committingOpportunityId, setCommittingOpportunityId] = useState(null);
  const [rollingBackEventId, setRollingBackEventId] = useState(null);
  const [forecastLoadingOpportunityId, setForecastLoadingOpportunityId] = useState(null);
  const [forecastByOpportunityId, setForecastByOpportunityId] = useState({});
  const [forecastStatusByOpportunityId, setForecastStatusByOpportunityId] = useState({});
  const [forecastPaneOpen, setForecastPaneOpen] = useState(false);
  const [forecastPaneActionLoading, setForecastPaneActionLoading] = useState(false);
  const [clearingCommitted, setClearingCommitted] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);
  const forecastVersionRef = useRef({});
  const [forecastRevisionByOpportunityId, setForecastRevisionByOpportunityId] = useState({});

  const o = overview?.orders || {};
  const m = overview?.marketing || {};
  const f = overview?.feedback || {};
  const p = overview?.products || {};

  const onTimeRate = o.totalOrders > 0
    ? +((o.onTimeOrders / o.totalOrders) * 100).toFixed(1)
    : 0;

  const opportunities = useMemo(() => buildOpportunityRadar({ o, m, f, p, onTimeRate }), [o, m, f, p, onTimeRate]);
  const selectedOpportunity = opportunities.find((item) => item.id === selectedOpportunityId) || opportunities[0] || null;
  const selectedOpportunityForecast = selectedOpportunity
    ? (forecastByOpportunityId[selectedOpportunity.id]
      || buildOpportunityForecast(selectedOpportunity, { o, m, f, p, onTimeRate }))
    : null;
  const committedOpportunities = (changeTelemetry?.changeEvents || []).filter((event) => event.type === 'commit' && event.forecast);

  useEffect(() => {
    if (!selectedOpportunityId && opportunities.length > 0) {
      setSelectedOpportunityId(opportunities[0].id);
    }
  }, [opportunities, selectedOpportunityId]);

  const generateOpportunityForecast = async (opportunity, options = {}) => {
    const { openPane = false, announce = false, forceRefresh = false } = options;

    if (openPane) {
      setSelectedOpportunityId(opportunity.id);
      setForecastPaneOpen(true);
    }
    if (announce) {
      setActionMessage(null);
    }

    if (!forceRefresh && forecastByOpportunityId[opportunity.id]) {
      setForecastStatusByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: {
          state: 'ready',
          message: 'Forecast ready (cached)',
          updatedAt: forecastByOpportunityId[opportunity.id]?.generatedAt || new Date().toISOString(),
          source: forecastByOpportunityId[opportunity.id]?.source || 'cached',
        },
      }));
      return;
    }

    // Always show immediate local analytics so the click has visible effect.
    const localForecast = {
      ...buildOpportunityForecast(opportunity, { o, m, f, p, onTimeRate }),
      source: 'local',
      generatedAt: new Date().toISOString(),
    };
    setForecastByOpportunityId((prev) => ({
      ...prev,
      [opportunity.id]: localForecast,
    }));

    try {
      setForecastLoadingOpportunityId(opportunity.id);
      setForecastStatusByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: { state: 'loading', message: 'Calculating local baseline, then requesting Gemini...' },
      }));
      const remote = await gcpService.getForecastPreview({
        opportunityId: opportunity.id,
        opportunityTitle: opportunity.title,
        opportunityTag: opportunity.tag,
        opportunitySummary: opportunity.summary,
        opportunityAction: opportunity.action,
      });

      const enrichedForecast = enrichOpportunityForecast(
        remote,
        opportunity,
        { o, m, f, p, onTimeRate },
      );

      setForecastByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: enrichedForecast,
      }));
      setForecastStatusByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: {
          state: 'ready',
          message: 'Forecast ready (Gemini + local baseline)',
          updatedAt: enrichedForecast.generatedAt || new Date().toISOString(),
          source: 'gemini',
        },
      }));
      if (announce) {
        setActionMessage({ type: 'success', text: `AI forecast loaded for ${opportunity.title}.` });
      }
    } catch (err) {
      const fallbackForecast = buildOpportunityForecast(opportunity, { o, m, f, p, onTimeRate });
      setForecastByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: {
          ...fallbackForecast,
          source: 'fallback',
          generatedAt: new Date().toISOString(),
        },
      }));
      setForecastStatusByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: {
          state: 'fallback',
          message: 'Baseline forecast loaded',
          updatedAt: new Date().toISOString(),
          source: 'fallback',
        },
      }));
      if (announce) {
        setActionMessage({
          type: 'error',
          text: (err?.body || err?.message)
            ? `AI forecast timed out or failed. Baseline forecast loaded instead. (${err?.message || 'request failed'})`
            : 'AI forecast timed out or failed. Baseline forecast loaded instead.',
        });
      }
    } finally {
      setForecastLoadingOpportunityId(null);
    }
  };

  const handleForecastOpportunity = async (opportunity) => {
    await generateOpportunityForecast(opportunity, {
      openPane: true,
      announce: true,
      forceRefresh: false,
    });
  };

  useEffect(() => {
    if (status !== 'success' || opportunities.length === 0) return;

    let cancelled = false;
    const run = async () => {
      for (const opportunity of opportunities) {
        if (cancelled) return;
        const revision = forecastRevisionByOpportunityId[opportunity.id] || 0;
        const version = `${opportunity.id}:${opportunity.score}:${opportunity.summary}:${revision}`;
        if (forecastVersionRef.current[opportunity.id] === version) {
          continue;
        }
        forecastVersionRef.current[opportunity.id] = version;
        await generateOpportunityForecast(opportunity, {
          openPane: false,
          announce: false,
          forceRefresh: false,
        });
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [status, opportunities, forecastRevisionByOpportunityId]);

  const handleCommitSelectedForecast = async () => {
    if (!selectedOpportunity) return;
    await handleCommitOpportunity(selectedOpportunity);
  };

  const handleRollbackSelectedForecast = async () => {
    if (!selectedOpportunity || !selectedOpportunityForecast) return;
    try {
      setForecastPaneActionLoading(true);
      setActionMessage(null);
      await azureService.rollbackTelemetry({
        forecast: selectedOpportunityForecast,
        effect: `Rollback requested for ${selectedOpportunity.title}`,
        opportunityId: selectedOpportunity.id,
        opportunityTitle: selectedOpportunity.title,
      });
      await refetch();
      setActionMessage({ type: 'success', text: `${selectedOpportunity.title} rollback recorded.` });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to rollback selected forecast.' });
    } finally {
      setForecastPaneActionLoading(false);
    }
  };

  const handleCommitOpportunity = async (opportunity) => {
    if (!opportunity) return;
    try {
      setCommittingOpportunityId(opportunity.id);
      setActionMessage(null);
      const forecastPayload = forecastByOpportunityId[opportunity.id]
        || buildOpportunityForecast(opportunity, { o, m, f, p, onTimeRate });
      await azureService.commitTelemetry({
        forecast: forecastPayload,
        effect: forecastPayload.forecastNarrative || opportunity.action,
        opportunityId: opportunity.id,
        opportunityTitle: opportunity.title,
        source: 'opportunities-page',
      });
      setForecastRevisionByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: (prev[opportunity.id] || 0) + 1,
      }));
      setForecastByOpportunityId((prev) => {
        const next = { ...prev };
        delete next[opportunity.id];
        return next;
      });
      setForecastStatusByOpportunityId((prev) => ({
        ...prev,
        [opportunity.id]: {
          state: 'pending',
          message: 'Committed. Regenerating forecast for updated state...',
          updatedAt: new Date().toISOString(),
          source: 'pending',
        },
      }));
      await refetch();
      setActionMessage({ type: 'success', text: `${opportunity.title} committed and added to the committed opportunities list.` });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to commit opportunity.' });
    } finally {
      setCommittingOpportunityId(null);
    }
  };

  const handleRollbackCommittedOpportunity = async (event) => {
    if (!event?.forecast) return;
    try {
      setRollingBackEventId(event.id);
      setActionMessage(null);
      await azureService.rollbackTelemetry({
        forecast: event.forecast,
        effect: `Rollback requested for committed opportunity ${event.opportunityTitle || event.id}`,
        opportunityId: event.opportunityId,
        opportunityTitle: event.opportunityTitle,
      });
      await refetch();
      setActionMessage({ type: 'success', text: 'Committed opportunity rolled back and removed from active history.' });
    } catch (err) {
      setActionMessage({ type: 'error', text: err?.body || err?.message || 'Failed to rollback committed opportunity.' });
    } finally {
      setRollingBackEventId(null);
    }
  };

  const handleClearAllCommittedOpportunities = async () => {
    try {
      setClearingCommitted(true);
      setActionMessage(null);
      const result = await azureService.clearCommittedTelemetry();
      await refetch();
      setActionMessage({
        type: 'success',
        text: `Removed ${Number(result?.removedCount || 0)} committed opportunities.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err?.body || err?.message || 'Failed to clear committed opportunities.',
      });
    } finally {
      setClearingCommitted(false);
    }
  };

  return (
    <>
      <Header title="OPPORTUNITIES" subtitle="MODULE 02B — ACTION RADAR" />

      <div className="p-6 lg:p-8 space-y-8">
        <section className="border-2 border-swiss-fg bg-swiss-muted swiss-diagonal p-8 lg:p-12">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">M2B</span>
            <span className="text-[9px] font-bold tracking-[0.2em] text-black/30 uppercase">ACTION RADAR</span>
          </div>
          <p className="text-[13px] leading-relaxed text-black/55 max-w-3xl">
            This page turns live Blinkit operational signals into ranked opportunities. Forecast any card, commit the change,
            and track committed opportunities below with one-click rollback.
          </p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="ON-TIME DELIVERY" value={`${onTimeRate}%`} />
            <StatCard label="AVG RATING" value={`${f.avgRating || 0} ★`} />
            <StatCard label="ROAS" value={`${m.avgROAS || 0}x`} />
          </div>
        </section>

        {status === 'error' && (
          <section className="border-2 border-swiss-accent p-6 lg:p-8 bg-white">
            <StatusOverlay status={status} error={error} onRetry={refetch} />
          </section>
        )}

        {actionMessage && (
          <section className={`border-2 p-4 lg:p-5 ${actionMessage.type === 'error' ? 'border-swiss-accent bg-white' : 'border-swiss-fg bg-white'}`}>
            <p className="text-[10px] font-black tracking-[0.18em] uppercase text-black/35 mb-1">ACTION STATUS</p>
            <p className="text-sm font-bold text-black">{actionMessage.text}</p>
          </section>
        )}

        {selectedOpportunity && (
          <section className="border-2 border-swiss-fg bg-white p-6 lg:p-8">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <p className="text-[10px] font-black tracking-[0.2em] uppercase text-swiss-accent">FORECAST PREVIEW</p>
                <h2 className="text-xl lg:text-2xl font-black tracking-tight uppercase mt-2">{selectedOpportunity.title}</h2>
                <p className="mt-1 text-[10px] font-bold tracking-[0.12em] uppercase text-black/35">
                  {forecastStatusByOpportunityId[selectedOpportunity.id]?.message || 'Select Forecast on a card to refresh this preview'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCommitOpportunity(selectedOpportunity)}
                disabled={committingOpportunityId === selectedOpportunity.id}
                className="inline-flex items-center gap-2 border-2 border-swiss-fg px-4 py-2 text-[10px] font-black tracking-[0.16em] uppercase hover:bg-swiss-fg hover:text-white transition-colors disabled:opacity-50"
              >
                <CheckCircle2 size={14} />
                {committingOpportunityId === selectedOpportunity.id ? 'Committing...' : 'Commit Change'}
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-6">
              <div className="border border-black/10 bg-swiss-muted p-5">
                <p className="text-[9px] font-black tracking-[0.2em] uppercase text-black/35 mb-2">Suggested move</p>
                <p className="text-sm font-semibold leading-relaxed text-black/80">
                  {selectedOpportunityForecast?.forecastNarrative || selectedOpportunity.summary}
                </p>
                <p className="mt-4 text-[11px] font-bold text-black/55 leading-relaxed">
                  Next action: {selectedOpportunityForecast?.recommendationText || selectedOpportunity.action}
                </p>
                <p className="mt-2 text-[10px] font-black tracking-[0.12em] uppercase text-black/35">
                  {selectedOpportunityForecast?.source === 'fallback' ? 'Source: Baseline forecast' : 'Source: Gemini forecast'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <MetricChip label="IMPACT" value={selectedOpportunity.impact} />
                <MetricChip label="EFFORT" value={selectedOpportunity.effort} />
                <MetricChip label="SCORE" value={String(selectedOpportunity.score)} />
                <MetricChip label="SOURCE" value="BLINKIT" />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {selectedOpportunityForecast?.chartData?.slice(0, 4).map((point) => (
                <div key={point.metric} className="border border-black/10 p-3">
                  <p className="text-[9px] font-black tracking-[0.18em] uppercase text-black/35 mb-1">{point.metric}</p>
                  <p className="text-sm font-black text-black">{formatForecastValue(point.metric, point.then)}</p>
                  <p className="text-[10px] text-black/45 mt-1">Projected change: {formatSigned(point.delta)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:grid-cols-4">
            {opportunities.map((item) => (
              <article key={item.id} className="border-2 border-swiss-fg bg-white p-6 lg:p-8 flex flex-col gap-5 min-h-[340px]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-black tracking-[0.2em] uppercase text-black/30">{item.tag}</p>
                    <h3 className="mt-2 text-xl lg:text-2xl font-black tracking-tight uppercase leading-tight">{item.title}</h3>
                  </div>
                  <span className="text-[10px] font-black tracking-[0.18em] uppercase text-swiss-accent">{item.score}</span>
                </div>
                <p className="text-sm leading-relaxed text-black/60 flex-1">{item.summary}</p>
                {forecastByOpportunityId[item.id] && (
                  <div className="border border-black/10 bg-swiss-muted p-3">
                    <p className="text-[9px] font-black tracking-[0.15em] uppercase text-black/35 mb-2">
                      {forecastByOpportunityId[item.id]?.source === 'gemini'
                        ? 'Live forecast'
                        : 'Local forecast baseline'}
                    </p>
                    <p className="text-[11px] leading-relaxed text-black/70">
                      {forecastByOpportunityId[item.id]?.forecastNarrative || item.summary}
                    </p>
                    {forecastByOpportunityId[item.id]?.deltas && (
                      <p className="mt-2 text-[10px] text-black/55">
                        Δ revenue {formatPct(forecastByOpportunityId[item.id].deltas.revenuePct)} · Δ delivery {formatPct(forecastByOpportunityId[item.id].deltas.deliveryPct)} · Δ rating {formatSigned(forecastByOpportunityId[item.id].deltas.ratingDelta)} · Δ risk {formatSigned(forecastByOpportunityId[item.id].deltas.riskPct)}
                      </p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <MetricChip label="IMPACT" value={item.impact} />
                  <MetricChip label="EFFORT" value={item.effort} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleForecastOpportunity(item)}
                    disabled={forecastLoadingOpportunityId === item.id}
                    className="inline-flex items-center justify-center gap-2 border border-black/20 px-3 py-2 text-[10px] font-black tracking-[0.14em] uppercase hover:border-swiss-fg hover:text-swiss-fg transition-colors"
                  >
                    <Sparkles size={12} />
                    {forecastLoadingOpportunityId === item.id
                      ? 'Forecasting...'
                      : 'Open Forecast'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCommitOpportunity(item)}
                    disabled={committingOpportunityId === item.id}
                    className="inline-flex items-center justify-center gap-2 border border-black/20 px-3 py-2 text-[10px] font-black tracking-[0.14em] uppercase hover:border-swiss-accent hover:text-swiss-accent transition-colors disabled:opacity-50"
                  >
                    <ArrowRight size={12} />
                    {committingOpportunityId === item.id ? 'Saving...' : 'Commit Change'}
                  </button>
                </div>
                <p className="text-[10px] font-bold tracking-[0.12em] uppercase text-black/35">
                  {forecastStatusByOpportunityId[item.id]?.message || 'No forecast generated yet'}
                </p>
                {forecastByOpportunityId[item.id]?.forecastNarrative && (
                  <p className="text-[11px] leading-relaxed text-black/62">
                    {forecastByOpportunityId[item.id].forecastNarrative}
                  </p>
                )}
                <p className="text-[11px] text-black/50 leading-relaxed">
                  Next action: {item.action}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-baseline gap-3 mb-5">
            <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">02C</span>
            <h2 className="text-xs font-black tracking-[0.15em] uppercase text-black/50">COMMITTED OPPORTUNITIES</h2>
            <div className="flex-1 border-b border-black/10 ml-3" />
            <button
              type="button"
              onClick={handleClearAllCommittedOpportunities}
              disabled={clearingCommitted || committedOpportunities.length === 0}
              className="border border-black/20 px-3 py-2 text-[10px] font-black tracking-[0.12em] uppercase hover:border-swiss-accent hover:text-swiss-accent transition-colors disabled:opacity-50"
            >
              {clearingCommitted ? 'Clearing...' : 'Clear All Committed'}
            </button>
          </div>
          <div className="border-2 border-swiss-fg bg-white divide-y divide-black/10">
            {committedOpportunities.length > 0 ? (
              committedOpportunities.map((event) => (
                <div key={event.id} className="p-4 lg:p-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2 max-w-4xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black tracking-[0.16em] uppercase text-swiss-accent">
                        COMMITTED OPPORTUNITY
                      </span>
                      <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-black/35">
                        {new Date(event.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm font-black leading-relaxed uppercase text-black">
                      {event.opportunityTitle || event.forecast?.recommendationText || 'Forecast commitment'}
                    </p>
                    <p className="text-[11px] text-black/60 leading-relaxed">
                      {event.effect || 'Recorded opportunity commit.'}
                    </p>
                    {event.forecast?.deltas && (
                      <p className="text-[11px] text-black/55">
                        Δ revenue {formatPct(event.forecast.deltas.revenuePct)} · Δ delivery {formatPct(event.forecast.deltas.deliveryPct)} · Δ rating {formatSigned(event.forecast.deltas.ratingDelta)} · Δ risk {formatSigned(event.forecast.deltas.riskPct)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 lg:items-end shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRollbackCommittedOpportunity(event)}
                      disabled={rollingBackEventId === event.id}
                      className="border border-black/20 px-3.5 py-2 text-[10px] font-black tracking-[0.12em] uppercase hover:border-swiss-accent hover:text-swiss-accent transition-colors disabled:opacity-50"
                    >
                      {rollingBackEventId === event.id ? 'Rolling back...' : 'Rollback from here'}
                    </button>
                    <span className="text-[10px] font-bold tracking-[0.12em] uppercase text-black/35">
                      Azure telemetry
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-sm text-black/55">
                No committed opportunities yet. Commit any forecast or opportunity card to populate this list.
              </div>
            )}
          </div>
        </section>
      </div>

      <ForecastModal
        open={forecastPaneOpen && Boolean(selectedOpportunity)}
        loading={Boolean((selectedOpportunity && forecastLoadingOpportunityId === selectedOpportunity.id) || forecastPaneActionLoading)}
        forecast={selectedOpportunityForecast}
        onClose={() => setForecastPaneOpen(false)}
        onRefresh={() => selectedOpportunity && generateOpportunityForecast(selectedOpportunity, {
          openPane: true,
          announce: true,
          forceRefresh: false,
        })}
        onCommit={handleCommitSelectedForecast}
        onRollback={handleRollbackSelectedForecast}
      />
    </>
  );
}

function buildOpportunityRadar({ o, m, f, p, onTimeRate }) {
  const opportunities = [
    {
      id: 'delivery',
      tag: 'RETENTION PROTECTION',
      title: 'Delivery lag reduction',
      summary: `On-time delivery is ${onTimeRate}%, so even a small route improvement should show up quickly in rating and repeat purchase behavior.`,
      action: 'Re-rank late-mile routes and tighten breach alerts.',
      impact: onTimeRate >= 85 ? 'MEDIUM' : 'HIGH',
      effort: 'LOW',
      score: Math.round((100 - onTimeRate) * 0.9),
    },
    {
      id: 'sentiment',
      tag: 'CUSTOMER EXPERIENCE',
      title: 'Sentiment recovery loop',
      summary: 'Feedback volume and rating data can be used to isolate the exact issues that are suppressing loyalty.',
      action: 'Route low-rating complaints to store and city owners faster.',
      impact: Number(f.avgRating || 0) >= 4 ? 'MEDIUM' : 'HIGH',
      effort: 'MEDIUM',
      score: Math.round((4.5 - Number(f.avgRating || 0)) * 22 + Number(f.totalFeedback || 0) * 0.1),
    },
    {
      id: 'marketing',
      tag: 'MARGIN DEFENSE',
      title: 'Spend reallocation',
      summary: 'ROAS and campaign volume suggest whether growth is being bought efficiently or diluted by weak channels.',
      action: 'Shift budget to the highest-return channel mix and pause underperformers.',
      impact: Number(m.avgROAS || 0) >= 3 ? 'MEDIUM' : 'HIGH',
      effort: 'LOW',
      score: Math.round(Math.max(0, 4 - Number(m.avgROAS || 0)) * 24 + Math.max(0, 15 - Number(m.totalCampaigns || 0))),
    },
    {
      id: 'assortment',
      tag: 'BASKET EXPANSION',
      title: 'Assortment coverage',
      summary: `The catalog spans ${Number(p.totalCategories || 0).toLocaleString()} categories, so expansion should focus on high-frequency demand clusters and fill missing baskets.`,
      action: 'Add high-frequency categories around strongest demand clusters.',
      impact: Number(p.totalCategories || 0) > 0 ? 'MEDIUM' : 'LOW',
      effort: 'MEDIUM',
      score: Math.round(Math.max(0, 10 - Number(p.totalCategories || 0)) * 8),
    },
  ];

  return opportunities.sort((a, b) => b.score - a.score).slice(0, 4);
}

function buildOpportunityForecast(opportunity, metrics) {
  const { o, f, onTimeRate } = metrics;

  const currentRevenue = Number(o.totalRevenue || 0);
  const currentOrders = Number(o.totalOrders || 0);
  const currentRating = Number(f.avgRating || 0);
  const currentRisk = Math.max(0, 100 - Number(onTimeRate || 0));

  const templates = {
    delivery: {
      revenuePct: 2.9,
      deliveryPct: 4.8,
      ratingDelta: 0.16,
      riskPct: -3.4,
    },
    sentiment: {
      revenuePct: 2.1,
      deliveryPct: 1.2,
      ratingDelta: 0.22,
      riskPct: -2.8,
    },
    marketing: {
      revenuePct: 3.1,
      deliveryPct: 0.8,
      ratingDelta: 0.08,
      riskPct: -1.4,
    },
    assortment: {
      revenuePct: 1.8,
      deliveryPct: 0.7,
      ratingDelta: 0.1,
      riskPct: -1.1,
    },
  };

  const deltas = templates[opportunity.id] || templates.delivery;
  const nextRevenue = currentRevenue * (1 + deltas.revenuePct / 100);
  const nextOrders = currentOrders * (1 + deltas.revenuePct / 200);
  const nextRating = Math.min(5, currentRating + deltas.ratingDelta);
  const nextRisk = Math.max(0, currentRisk + deltas.riskPct);

  return {
    recommendationText: opportunity.action,
    commitPreview: opportunity.action,
    forecastNarrative: `${opportunity.title} should improve business signal by lifting revenue, rating, and risk posture.`,
    deltas,
    now: {
      revenue: currentRevenue,
      orders: currentOrders,
      onTimeRate,
      avgRating: currentRating,
      churnRisk: Number((100 - onTimeRate).toFixed(1)),
    },
    then: {
      revenue: nextRevenue,
      orders: nextOrders,
      onTimeRate: Math.min(100, onTimeRate + deltas.deliveryPct),
      avgRating: nextRating,
      churnRisk: nextRisk,
    },
    chartData: [
      { metric: 'Revenue', now: currentRevenue, then: nextRevenue, delta: deltas.revenuePct },
      { metric: 'Orders', now: currentOrders, then: nextOrders, delta: deltas.revenuePct / 2 },
      { metric: 'On-time %', now: onTimeRate, then: Math.min(100, onTimeRate + deltas.deliveryPct), delta: deltas.deliveryPct },
      { metric: 'Rating', now: currentRating, then: nextRating, delta: deltas.ratingDelta },
      { metric: 'Risk %', now: currentRisk, then: nextRisk, delta: deltas.riskPct },
    ],
  };
}

function enrichOpportunityForecast(remoteForecast, opportunity, metrics) {
  const localForecast = buildOpportunityForecast(opportunity, metrics);

  if (!remoteForecast || typeof remoteForecast !== 'object') {
    return localForecast;
  }

  const fallbackChart = localForecast.chartData;
  const remoteChart = Array.isArray(remoteForecast.chartData) && remoteForecast.chartData.length > 0
    ? remoteForecast.chartData.map((item) => ({
      metric: item.metric,
      now: Number(item.now || 0),
      then: Number(item.then || 0),
      delta: Number(item.delta || item.change || 0),
    }))
    : fallbackChart;

  const normalizedChart = remoteChart.map((item) => {
    const base = Math.max(Math.abs(Number(item.now || 0)), 1);
    const inferredDelta = ((Number(item.then || 0) - Number(item.now || 0)) / base) * 100;
    return {
      ...item,
      delta: Number.isFinite(item.delta) && item.delta !== 0 ? item.delta : Number(inferredDelta.toFixed(1)),
    };
  });

  return {
    ...localForecast,
    ...remoteForecast,
    recommendationText: remoteForecast.recommendationText || localForecast.recommendationText,
    commitPreview: remoteForecast.commitPreview || localForecast.commitPreview,
    forecastNarrative: remoteForecast.forecastNarrative || localForecast.forecastNarrative,
    chartData: normalizedChart,
    source: 'gemini',
  };
}

function formatForecastValue(metric, value) {
  if (metric === 'Revenue') return `₹${Number(value || 0).toLocaleString('en-IN')}`;
  if (metric === 'Orders') return Number(value || 0).toLocaleString('en-IN');
  if (metric === 'Rating') return `${Number(value || 0).toFixed(2)} ★`;
  return `${Number(value || 0).toFixed(1)}%`;
}

function formatSigned(value) {
  const n = Number(value || 0);
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function formatPct(value) {
  const n = Number(value || 0);
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function StatCard({ label, value }) {
  return (
    <div className="border border-black/10 bg-white p-4">
      <p className="text-[9px] font-black tracking-[0.2em] uppercase text-black/35">{label}</p>
      <p className="text-xl font-black tracking-tight mt-2">{value}</p>
    </div>
  );
}

function MetricChip({ label, value }) {
  return (
    <div className="border border-black/10 bg-swiss-muted px-4 py-3">
      <p className="text-[8px] font-black tracking-[0.2em] uppercase text-black/30">{label}</p>
      <p className="text-[11px] font-bold tracking-[0.08em] uppercase mt-1 text-black">{value}</p>
    </div>
  );
}