import { Check, RotateCcw, X } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';

function DarkTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="bg-slate-950 text-white p-4 border border-white/10 text-xs shadow-2xl">
      <p className="font-black text-[10px] tracking-[0.2em] uppercase mb-2 text-white/60">{label}</p>
      {payload.map((entry, index) => (
        <div key={index} className="flex items-center gap-2 mt-1">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="uppercase text-white/45">{entry.name}:</span>
          <span className="font-bold ml-auto">{Number(entry.value || 0).toLocaleString('en-IN')}</span>
        </div>
      ))}
    </div>
  );
}

export default function ForecastModal({ open, loading, forecast, onClose, onRefresh, onCommit, onRollback }) {
  if (!open) return null;

  const chartData = forecast?.chartData || [];
  const impactData = buildImpactData(chartData);
  const now = forecast?.now || {};
  const then = forecast?.then || {};
  const impactMetrics = buildImpactMetrics(chartData, forecast?.deltas || {});
  const forecastStateLabel = forecast?.rolledBackAt
    ? 'Rolled back'
    : forecast?.committedAt
      ? 'Committed'
      : 'Preview';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md px-4 py-6">
      <div className="w-full max-w-5xl xl:max-w-6xl max-h-[90vh] overflow-hidden border border-white/10 bg-[#0b0f14] text-white shadow-[0_30px_120px_rgba(0,0,0,0.7)] relative">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.04),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.03),transparent_28%)]" />

        <div className="relative border-b border-white/10 px-5 py-4 flex items-start justify-between gap-4 bg-white/[0.02]">
          <div>
            <p className="text-[9px] font-black tracking-[0.25em] uppercase text-white/32 mb-1">FORECAST</p>
            <h3 className="text-xl font-black tracking-tight uppercase text-white/96">Now, then, next move</h3>
            <p className="mt-2 text-[11px] text-white/55 max-w-2xl line-clamp-2">
              {forecast?.forecastNarrative || 'Loading the next move...'}
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="border border-white/12 bg-white/5 px-3 py-2 text-right">
              <p className="text-[8px] font-black tracking-[0.22em] uppercase text-white/32">State</p>
              <p className="text-[10px] font-black tracking-[0.16em] uppercase text-white/90">{forecastStateLabel}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 border border-white/12 bg-white/5 hover:bg-white/8 px-3 py-2 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_1.08fr] gap-0 max-h-[calc(90vh-72px)] overflow-y-auto">
          <div className="p-5 lg:p-6 border-b lg:border-b-0 lg:border-r border-white/10 bg-white/[0.015]">
            <div className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <p className="text-[9px] font-black tracking-[0.22em] uppercase text-white/32 mb-2">Suggested move</p>
                <p className="text-sm lg:text-base font-semibold leading-relaxed text-white/90 line-clamp-3">
                  {loading ? 'Loading forecast...' : (forecast?.recommendationText || 'Open forecast to preview the next move.')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                <MetricPanel
                  title="NOW"
                  items={[
                    ['Revenue', formatCurrencyCompact(now.revenue)],
                    ['Orders', formatNumber(now.orders)],
                    ['On-time', `${now.onTimeRate ?? 0}%`],
                    ['Rating', `${now.avgRating ?? 0}`],
                    ['Risk', `${now.churnRisk ?? 0}%`],
                  ]}
                />
                <MetricPanel
                  title="THEN"
                  accent
                  items={[
                    ['Revenue', formatCurrencyCompact(then.revenue)],
                    ['Orders', formatNumber(then.orders)],
                    ['On-time', `${then.onTimeRate ?? 0}%`],
                    ['Rating', `${then.avgRating ?? 0}`],
                    ['Risk', `${then.churnRisk ?? 0}%`],
                  ]}
                />
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
                <p className="text-[9px] font-black tracking-[0.22em] uppercase text-white/32 mb-2">Commit preview</p>
                <p className="text-[11px] leading-relaxed text-white/76 line-clamp-2">
                  {loading ? 'Preparing commit preview...' : (forecast?.commitPreview || 'Add live forecast pane and concise cross-cloud recommendation summary')}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="border border-white/12 bg-white/5 px-3.5 py-2 text-[9px] font-black tracking-[0.16em] uppercase hover:bg-white/8 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Refreshing...' : 'Refresh Forecast'}
                </button>
                <div className="border border-white/12 bg-white/5 px-3.5 py-2 text-[9px] font-black tracking-[0.16em] uppercase text-white/50">
                  Live from GCP + Azure
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCommit}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 border border-[#c17d5a]/35 bg-[#c17d5a]/10 px-3.5 py-2.5 text-[9px] font-black tracking-[0.16em] uppercase hover:bg-[#c17d5a]/18 transition-colors disabled:opacity-50"
                >
                  <Check size={14} />
                  {forecast?.committedAt ? 'Committed' : 'Commit Change'}
                </button>
                <button
                  type="button"
                  onClick={onRollback}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 border border-white/12 bg-white/5 px-3.5 py-2.5 text-[9px] font-black tracking-[0.16em] uppercase hover:bg-white/8 transition-colors disabled:opacity-50"
                >
                  <RotateCcw size={14} />
                  Rollback Change
                </button>
              </div>
            </div>
          </div>

          <div className="p-5 lg:p-6 bg-white/[0.01]">
            <div className="h-full min-h-[560px] border border-white/10 bg-white/[0.03] p-5 lg:p-6 flex flex-col">
              <div className="flex items-baseline justify-between gap-3 mb-3">
                <div>
                  <p className="text-[9px] font-black tracking-[0.22em] uppercase text-white/32">Shadow graph</p>
                  <h4 className="text-[12px] font-black tracking-[0.1em] uppercase text-white/90">Impact by metric</h4>
                </div>
                <span className="text-[8px] font-bold tracking-[0.18em] uppercase text-white/28">Signed change</span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
                {impactMetrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-white/10 bg-black/20 px-3 py-3">
                    <p className="text-[9px] font-black tracking-[0.18em] uppercase text-white/32 mb-1">{metric.label}</p>
                    <p className={`text-sm font-black tracking-tight ${metric.delta >= 0 ? 'text-[#d7d2c7]' : 'text-[#c17d5a]'}`}>
                      {formatSignedPercent(metric.delta)}
                    </p>
                    <p className="text-[10px] text-white/44 mt-1 line-clamp-1">{metric.narrative}</p>
                  </div>
                ))}
              </div>

              <div className="flex-1 min-h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={impactData} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="impactPositive" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#d7d2c7" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#d7d2c7" stopOpacity={0.5} />
                      </linearGradient>
                      <linearGradient id="impactNegative" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#8b5e46" stopOpacity={0.9} />
                        <stop offset="100%" stopColor="#8b5e46" stopOpacity={0.45} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="none" stroke="#fff" strokeOpacity={0.06} vertical={false} />
                    <ReferenceLine y={0} stroke="#ffffff33" strokeWidth={1} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#ffffff4d' }}
                      axisLine={{ stroke: '#ffffff1c', strokeWidth: 1 }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tickFormatter={(value) => `${value}%`}
                      tick={{ fontSize: 10, fontWeight: 600, fill: '#ffffff2e' }}
                      axisLine={false}
                      tickLine={false}
                      width={54}
                    />
                    <Tooltip content={<DarkTooltip />} />
                    <Bar dataKey="delta" radius={[8, 8, 0, 0]}>
                      {impactData.map((entry) => (
                        <Cell key={entry.label} fill={entry.delta >= 0 ? 'url(#impactPositive)' : 'url(#impactNegative)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricPanel({ title, items, accent = false }) {
  return (
    <div className={`min-w-0 rounded-2xl border p-5 ${accent ? 'border-[#c17d5a]/30 bg-[#c17d5a]/7' : 'border-white/10 bg-white/[0.03]'}`}>
      <p className="text-[10px] font-black tracking-[0.22em] uppercase text-white/32 mb-4">{title}</p>
      <div className="space-y-2.5">
        {items.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3 border-b border-white/10 pb-2 last:border-b-0 last:pb-0">
            <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-white/42">{label}</span>
            <span className="min-w-0 justify-self-end whitespace-nowrap text-sm font-black tracking-tight text-white/92">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatCurrencyCompact(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return '₹0';
  if (Math.abs(amount) >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)}Cr`;
  }
  if (Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

function buildImpactData(chartData) {
  return chartData.map((item) => {
    const nowValue = Number(item.now || 0);
    const thenValue = Number(item.then || 0);
    const base = Math.max(Math.abs(nowValue), 1);
    const delta = ((thenValue - nowValue) / base) * 100;

    return {
      label: item.metric,
      now: nowValue,
      then: thenValue,
      delta: Number(delta.toFixed(1)),
    };
  });
}

function buildImpactMetrics(chartData, deltas) {
  const revenue = chartData.find((item) => item.metric === 'Revenue');
  const orders = chartData.find((item) => item.metric === 'Orders');
  const onTime = chartData.find((item) => item.metric === 'On-time %');
  const risk = chartData.find((item) => item.metric === 'Churn risk %');

  return [
    {
      label: 'Revenue',
      delta: Number(deltas.revenuePct ?? 0),
      narrative: revenue ? `Revenue moves ${formatSignedPercent(((Number(revenue.then) - Number(revenue.now || 1)) / Math.max(Math.abs(Number(revenue.now || 1)), 1)) * 100)}` : 'Revenue movement',
    },
    {
      label: 'Orders',
      delta: Number(((Number(orders?.then || 0) - Number(orders?.now || 0)) / Math.max(Math.abs(Number(orders?.now || 1)), 1)) * 100 || 0),
      narrative: orders ? `Order throughput ${formatSignedPercent(((Number(orders.then) - Number(orders.now || 1)) / Math.max(Math.abs(Number(orders.now || 1)), 1)) * 100)}` : 'Order movement',
    },
    {
      label: 'On-time',
      delta: Number(deltas.deliveryPct ?? 0),
      narrative: onTime ? `Delivery reliability ${formatSignedPercent(Number(onTime.then || 0) - Number(onTime.now || 0))} pts` : 'Delivery lift',
    },
    {
      label: 'Risk',
      delta: Number(deltas.riskPct ?? 0),
      narrative: risk ? `Risk pressure ${formatSignedPercent(Number(risk.then || 0) - Number(risk.now || 0))} pts` : 'Risk reduction',
    },
  ];
}

function formatSignedPercent(value) {
  const number = Number(value || 0);
  const sign = number > 0 ? '+' : '';
  return `${sign}${number.toFixed(1)}%`;
}
