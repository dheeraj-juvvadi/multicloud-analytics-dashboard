import { ArrowRight, Flag } from 'lucide-react';
import { useMemo, useState } from 'react';

const priorityConfig = {
  HIGH: { color: 'bg-swiss-accent', text: 'text-swiss-accent' },
  MEDIUM: { color: 'bg-swiss-fg', text: 'text-swiss-fg' },
  LOW: { color: 'bg-black/30', text: 'text-black/50' },
};

export default function RecommendationCard({ rec, onAction, isActing = false, onSimulate, isSimulating = false, simulation = null }) {
  const config = priorityConfig[rec.priority];
  const [showExplainability, setShowExplainability] = useState(false);
  const [experimentEnabled, setExperimentEnabled] = useState(false);
  const [experimentPercent, setExperimentPercent] = useState(rec.experiment?.defaultPercent || 10);

  const hasExplainability = useMemo(
    () => Boolean(rec.explainability?.summary || rec.explainability?.signals?.length),
    [rec.explainability],
  );

  return (
    <div className="group border-2 border-swiss-fg bg-white hover:bg-swiss-fg hover:text-white transition-all duration-150 ease-out relative">
      {/* Priority bar */}
      <div className={`h-1 ${config.color}`} />

      <div className="p-6 lg:p-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <Flag size={14} strokeWidth={2.5} className={config.text + ' group-hover:text-white transition-colors'} />
            <span className={`text-[9px] font-black tracking-[0.2em] ${config.text} group-hover:text-white/60 uppercase transition-colors`}>
              {rec.priority} PRIORITY
            </span>
          </div>
        </div>

        <h4 className="text-sm font-black tracking-[0.05em] uppercase leading-tight mb-3">
          {rec.title}
        </h4>

        <p className="text-[13px] leading-relaxed text-black/50 group-hover:text-white/70 transition-colors">
          {rec.description}
        </p>

        {/* Actions */}
        <div className="mt-5 space-y-2">
          {rec.actions.map((action, i) => (
            <div
              key={i}
              className="flex items-start gap-3 text-[11px] text-black/40 group-hover:text-white/60 transition-colors"
            >
              <ArrowRight size={10} strokeWidth={3} className="mt-1 flex-shrink-0 text-swiss-accent group-hover:text-white" />
              <span>{action}</span>
            </div>
          ))}
        </div>

        {rec.action?.type && (
          <div className="mt-5 space-y-3">
            <button
              type="button"
              disabled={isSimulating}
              onClick={() => onSimulate?.(rec)}
              className="w-full border border-black/20 px-4 py-2 text-[10px] font-black tracking-[0.15em] uppercase hover:border-swiss-fg hover:bg-swiss-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSimulating ? 'SIMULATING...' : 'Simulate Impact'}
            </button>

            {rec.experiment?.supported && (
              <div className="border border-black/10 p-3 bg-swiss-muted/40">
                <label className="flex items-center gap-2 text-[10px] font-black tracking-[0.12em] uppercase text-black/60">
                  <input
                    type="checkbox"
                    checked={experimentEnabled}
                    onChange={(e) => setExperimentEnabled(e.target.checked)}
                  />
                  Run in Experiment Mode
                </label>
                {experimentEnabled && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[9px] font-bold tracking-[0.12em] uppercase text-black/40">Scope</span>
                    <select
                      value={experimentPercent}
                      onChange={(e) => setExperimentPercent(Number(e.target.value))}
                      className="border border-black/20 bg-white text-[10px] font-bold px-2 py-1"
                    >
                      <option value={10}>10%</option>
                      <option value={25}>25%</option>
                      <option value={50}>50%</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={isActing}
              onClick={() =>
                onAction?.(rec, {
                  mode: experimentEnabled ? 'experiment' : 'direct',
                  experimentPercent: experimentEnabled ? experimentPercent : null,
                })
              }
              className="w-full border-2 border-swiss-fg px-4 py-2 text-[10px] font-black tracking-[0.15em] uppercase hover:bg-swiss-fg hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isActing
                ? 'APPLYING...'
                : experimentEnabled
                  ? `Run Experiment (${experimentPercent}%)`
                  : rec.action.label}
            </button>
          </div>
        )}

        {simulation?.simulation && (
          <div className="mt-4 border border-black/10 p-3 bg-swiss-muted/40">
            <p className="text-[9px] font-black tracking-[0.15em] uppercase text-black/40 mb-2">Simulation Result</p>
            <div className="grid grid-cols-2 gap-2 text-[10px] font-bold text-black/65">
              <span>Risk ↓ {simulation.simulation.riskReduction}%</span>
              <span>Confidence {simulation.simulation.confidence}</span>
              <span>Upside ₹{Number(simulation.simulation.revenueUpsideMonthly || 0).toLocaleString('en-IN')}</span>
              <span>Capital ₹{Number(simulation.simulation.workingCapitalImpact || 0).toLocaleString('en-IN')}</span>
            </div>
          </div>
        )}

        {hasExplainability && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowExplainability((v) => !v)}
              className="text-[10px] font-black tracking-[0.12em] uppercase text-black/45 group-hover:text-white/70"
            >
              {showExplainability ? 'Hide Explainability' : 'Explain decision'}
            </button>

            {showExplainability && (
              <div className="mt-2 border border-black/10 p-3 bg-swiss-muted/30 text-[11px] text-black/60 group-hover:text-white/70">
                {rec.explainability?.summary && <p className="mb-2">{rec.explainability.summary}</p>}
                {rec.explainability?.logic && <p className="mb-2"><strong>Logic:</strong> {rec.explainability.logic}</p>}
                {Array.isArray(rec.explainability?.signals) && rec.explainability.signals.length > 0 && (
                  <div className="mb-2">
                    <p className="font-bold">Signals:</p>
                    <ul className="list-disc ml-5">
                      {rec.explainability.signals.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {rec.explainability?.risk && <p className="mb-1"><strong>Risk:</strong> {rec.explainability.risk}</p>}
                {rec.explainability?.fallback && <p><strong>Fallback:</strong> {rec.explainability.fallback}</p>}
              </div>
            )}
          </div>
        )}

        {/* Impact */}
        <div className="mt-5 pt-4 border-t border-black/10 group-hover:border-white/20 transition-colors flex items-center justify-between">
          <span className="text-[9px] font-bold tracking-[0.15em] text-black/25 group-hover:text-white/40 uppercase transition-colors">
            EST. IMPACT
          </span>
          <span className="text-xs font-black tracking-wider group-hover:text-swiss-accent transition-colors">
            {rec.impact}
          </span>
        </div>
      </div>
    </div>
  );
}
