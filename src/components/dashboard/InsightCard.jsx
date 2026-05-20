import { AlertTriangle, CheckCircle, AlertCircle, ArrowRight } from 'lucide-react';

const severityConfig = {
  critical: {
    icon: AlertTriangle,
    border: 'border-swiss-accent',
    badge: 'bg-swiss-accent text-white',
    hoverBg: 'hover:bg-swiss-accent',
  },
  warning: {
    icon: AlertCircle,
    border: 'border-swiss-fg',
    badge: 'bg-swiss-fg text-white',
    hoverBg: 'hover:bg-swiss-fg',
  },
  positive: {
    icon: CheckCircle,
    border: 'border-green-600',
    badge: 'bg-green-600 text-white',
    hoverBg: 'hover:bg-green-600',
  },
};

export default function InsightCard({ insight }) {
  const config = severityConfig[insight.severity];
  const Icon = config.icon;

  return (
    <div
      className={`group border-2 ${config.border} bg-white p-6 lg:p-8 ${config.hoverBg} hover:text-white transition-all duration-150 ease-out cursor-default relative`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-start gap-3">
          <Icon
            size={18}
            strokeWidth={2.5}
            className="mt-0.5 flex-shrink-0 group-hover:text-white transition-colors"
          />
          <h4 className="text-xs font-black tracking-[0.08em] uppercase leading-tight">
            {insight.title}
          </h4>
        </div>
        <span className={`${config.badge} text-[8px] font-black tracking-[0.15em] px-2 py-1 flex-shrink-0 uppercase`}>
          {insight.severity}
        </span>
      </div>

      {/* Body */}
      <p className="text-[13px] leading-relaxed text-black/60 group-hover:text-white/80 transition-colors">
        {insight.body}
      </p>

      {/* Recommendation */}
      <div className="mt-5 pt-4 border-t border-black/10 group-hover:border-white/20 transition-colors">
        <div className="flex items-start gap-2">
          <ArrowRight
            size={12}
            strokeWidth={3}
            className="mt-1 flex-shrink-0 text-swiss-accent group-hover:text-white transition-colors"
          />
          <p className="text-[11px] leading-relaxed text-black/50 group-hover:text-white/70 transition-colors">
            <span className="font-bold uppercase tracking-wider text-[10px]">Action: </span>
            {insight.recommendation}
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-4 text-[8px] tracking-[0.2em] text-black/20 group-hover:text-white/30 uppercase font-bold transition-colors">
        <span>SOURCE: {insight.source}</span>
        <span>METRIC: {insight.metric}</span>
      </div>
    </div>
  );
}
