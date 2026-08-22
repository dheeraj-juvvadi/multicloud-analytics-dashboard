import { useEffect, useRef } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function DarkTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="border border-white/15 bg-[#0d0a07]/98 p-4 font-sans text-xs text-[#f7f1e5] shadow-2xl">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#f4b860]">{label}</p>
      {payload.map((entry, index) => (
        <div key={index} className="mt-1 flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="uppercase tracking-[0.12em] text-white/45">{entry.name}</span>
          <span className="ml-auto font-bold tabular-nums">{Number(entry.value || 0).toLocaleString('en-IN')}</span>
        </div>
      ))}
    </div>
  );
}

export default function ForecastModal({
  open,
  loading,
  forecast,
  onClose,
  onRefresh,
  onCommit,
  onRollback,
}) {
  const dialogRef = useRef(null);
  const previouslyFocusedElement = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previouslyFocusedElement.current = document.activeElement;
    const dialog = dialogRef.current;
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const firstControl = dialog?.querySelector(focusableSelector);

    window.setTimeout(() => (firstControl || dialog)?.focus(), 20);

    function trapFocus(event) {
      if (!dialog.contains(event.target)) {
        event.preventDefault();
        (firstControl || dialog).focus();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusableControls = Array.from(dialog.querySelectorAll(focusableSelector));
      if (!focusableControls.length) return;

      const activeIndex = focusableControls.indexOf(document.activeElement);
      const nextIndex = event.shiftKey
        ? (activeIndex - 1 + focusableControls.length) % focusableControls.length
        : (activeIndex + 1) % focusableControls.length;

      event.preventDefault();
      focusableControls[nextIndex].focus();
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
      trapFocus(event);
    }

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      previouslyFocusedElement.current?.focus?.();
    };
  }, [onClose, open]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 px-3 py-4 backdrop-blur-md sm:px-6 sm:py-6">
      <div
        aria-modal="true"
        aria-labelledby="forecast-title"
        className="relative max-h-[94vh] w-full max-w-6xl overflow-hidden border border-[#f4b860]/22 bg-[#100c08] text-[#f7f1e5] shadow-[0_40px_130px_rgba(0,0,0,.75)]"
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(244,184,96,.13),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(255,107,74,.09),transparent_30%)]" />
        <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_1.06fr]">
          <div className="max-h-[94vh] overflow-y-auto border-b border-white/8 p-5 lg:border-b-0 lg:border-r lg:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.25em] text-[#f4b860]">Decision forecast</p>
                <h3 className="mt-2 font-serif text-3xl leading-[.95]" id="forecast-title">Now, then, next</h3>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/62 line-clamp-3">
                  {loading ? 'Loading forecast...' : forecast?.forecastNarrative || 'The next operational move will appear here.'}
                </p>
              </div>
              <button aria-label="Close forecast" className="min-h-11 min-w-11 shrink-0 border border-white/14 bg-white/5 transition-colors hover:border-[#f4b860] hover:bg-white/10" onClick={onClose} type="button">
                <X size={17} />
              </button>
            </div>

            <div className="mt-5 border border-white/10 bg-white/[.03] p-5">
              <p className="font-mono text-[9px] uppercase tracking-[.22em] text-white/38">State · {forecastStateLabel}</p>
              <p className="mt-3 font-serif text-xl leading-snug text-white/92">
                {loading ? 'Calculating...' : forecast?.recommendationText || 'Awaiting model response.'}
              </p>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <MetricPanel title="Now" items={[
                ['Revenue', formatCurrencyCompact(now.revenue)],
                ['Orders', formatNumber(now.orders)],
                ['On-time', `${now.onTimeRate ?? 0}%`],
                ['Rating', `${now.avgRating ?? 0}`],
                ['Risk', `${now.churnRisk ?? 0}%`],
              ]} />
              <MetricPanel accent title="Then" items={[
                ['Revenue', formatCurrencyCompact(then.revenue)],
                ['Orders', formatNumber(then.orders)],
                ['On-time', `${then.onTimeRate ?? 0}%`],
                ['Rating', `${then.avgRating ?? 0}`],
                ['Risk', `${then.churnRisk ?? 0}%`],
              ]} />
            </div>

            <div className="mt-4 border border-white/10 bg-black/25 p-5">
              <p className="font-mono text-[9px] uppercase tracking-[.22em] text-white/35">Commit preview</p>
              <p className="mt-2 text-xs leading-relaxed text-white/65 line-clamp-3">
                {loading ? 'Preparing commit preview...' : forecast?.commitPreview || 'Review the signed metric deltas before recording a change.'}
              </p>
            </div>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              <button className="flex min-h-11 items-center justify-center border border-[#f4b860] bg-[#f4b860] px-4 text-[10px] font-bold uppercase tracking-[.18em] text-[#100c08] transition-colors hover:bg-transparent hover:text-[#f4b860] disabled:cursor-not-allowed disabled:opacity-50" disabled={loading} onClick={onRefresh} type="button">
                {loading ? 'Refreshing' : 'Refresh'}
              </button>
              <button className="flex min-h-11 items-center justify-center gap-2 border border-white/14 bg-white/5 px-4 text-[10px] font-bold uppercase tracking-[.18em] transition-colors hover:border-[#ff6b4a] hover:text-[#ff6b4a] disabled:cursor-not-allowed disabled:opacity-50" disabled={loading} onClick={onCommit} type="button">
                <Check size={14} /> Commit
              </button>
              <button className="flex min-h-11 items-center justify-center gap-2 border border-white/14 bg-white/5 px-4 text-[10px] font-bold uppercase tracking-[.18em] transition-colors hover:border-white hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2" disabled={loading} onClick={onRollback} type="button">
                <RotateCcw size={14} /> Rollback change
              </button>
            </div>
          </div>

          <div className="max-h-[94vh] overflow-y-auto p-5 lg:p-6">
            <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
              {impactMetrics.map((metric) => (
                <div key={metric.label} className="border border-white/10 bg-white/[.03] p-4">
                  <p className="font-mono text-[9px] uppercase tracking-[.18em] text-white/35">{metric.label}</p>
                  <p className={`mt-1 font-serif text-2xl ${metric.delta >= 0 ? 'text-[#f4b860]' : 'text-[#ff6b4a]'}`}>
                    {formatSignedPercent(metric.delta)}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/45 line-clamp-2">{metric.narrative}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex min-h-[380px] flex-col border border-white/10 bg-black/20 p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h4 className="font-serif text-xl">Impact by metric</h4>
                <span className="font-mono text-[9px] uppercase tracking-[.16em] text-white/30">Signed change</span>
              </div>
              <ResponsiveContainer height="100%" width="100%">
                <BarChart data={impactData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="impactPositive" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#f4b860" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#f4b860" stopOpacity={0.42} />
                    </linearGradient>
                    <linearGradient id="impactNegative" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#ff6b4a" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#ff6b4a" stopOpacity={0.42} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#fff" strokeOpacity={0.05} strokeDasharray="none" vertical={false} />
                  <ReferenceLine stroke="rgba(255,255,255,.22)" strokeWidth={1} y={0} />
                  <XAxis axisLine={{ stroke: '#ffffff1e' }} dataKey="label" interval={0} tick={{ fill: '#ffffff55', fontSize: 9 }} tickLine={false} />
                  <YAxis axisLine={false} tick={{ fill: '#ffffff3a', fontSize: 9 }} tickFormatter={(value) => `${value}%`} tickLine={false} width={48} />
                  <Tooltip content={<DarkTooltip />} />
                  <Bar dataKey="delta" radius={[2, 2, 0, 0]}>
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
  );
}

function MetricPanel({ title, items, accent = false }) {
  return (
    <div className={`border p-5 ${accent ? 'border-[#f4b860]/30 bg-[#f4b860]/8' : 'border-white/10 bg-white/[.03]'}`}>
      <p className="font-mono text-[9px] uppercase tracking-[.22em] text-white/38">{title}</p>
      <dl className="mt-3 space-y-2">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[9px] uppercase tracking-[.14em] text-white/40">{label}</dt>
            <dd className="font-serif text-lg text-white/90">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function formatCurrencyCompact(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return '₹0';
  if (Math.abs(amount) >= 10000000) return `₹${(amount / 10000000).toFixed(2)}Cr`;
  if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(2)}L`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatNumber(value) {
  return Number(Number.isFinite(Number(value)) ? value : 0).toLocaleString('en-IN');
}

function buildImpactData(chartData) {
  return chartData.map((item) => {
    const nowValue = Number(item.now || 0);
    const thenValue = Number(item.then || 0);
    const base = Math.max(Math.abs(nowValue), 1);

    return {
      label: item.metric,
      now: nowValue,
      then: thenValue,
      delta: Number((((thenValue - nowValue) / base) * 100).toFixed(1)),
    };
  });
}

function buildImpactMetrics(chartData, deltas) {
  const findMetric = (name) => chartData.find((item) => item.metric === name);
  const revenue = findMetric('Revenue');
  const orders = findMetric('Orders');
  const onTime = findMetric('On-time %');
  const risk = findMetric('Churn risk %');

  return [
    { label: 'Revenue', delta: Number(deltas.revenuePct ?? 0), narrative: revenue ? `Projected revenue ${formatSignedPercent(((Number(revenue.then) - Number(revenue.now || 1)) / Math.max(Math.abs(Number(revenue.now || 1)), 1)) * 100)}` : 'Revenue movement' },
    { label: 'Orders', delta: Number(((Number(orders?.then || 0) - Number(orders?.now || 0)) / Math.max(Math.abs(Number(orders?.now || 1)), 1)) * 100 || 0), narrative: orders ? `Order throughput ${formatSignedPercent(((Number(orders.then) - Number(orders.now || 1)) / Math.max(Math.abs(Number(orders.now || 1)), 1)) * 100)}` : 'Order movement' },
    { label: 'On-time', delta: Number(deltas.deliveryPct ?? 0), narrative: onTime ? `Delivery reliability ${formatSignedPercent(Number(onTime.then || 0) - Number(onTime.now || 0))} pts` : 'Delivery lift' },
    { label: 'Risk', delta: Number(deltas.riskPct ?? 0), narrative: risk ? `Risk pressure ${formatSignedPercent(Number(risk.then || 0) - Number(risk.now || 0))} pts` : 'Risk reduction' },
  ];
}

function formatSignedPercent(value) {
  const number = Number(Number.isFinite(value) ? value : 0);
  return `${number > 0 ? '+' : ''}${number.toFixed(1)}%`;
}
