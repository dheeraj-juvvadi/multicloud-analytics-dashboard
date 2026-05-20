import { CheckCircle, Loader2, Circle } from 'lucide-react';

const statusIcon = {
  complete: <CheckCircle size={14} strokeWidth={2.5} className="text-green-600" />,
  active: <Loader2 size={14} strokeWidth={2.5} className="text-swiss-accent animate-spin" />,
  pending: <Circle size={14} strokeWidth={2} className="text-black/15" />,
};

export default function PipelineStatus({ steps }) {
  return (
    <div className="border-2 border-swiss-fg bg-white">
      {/* Header */}
      <div className="flex items-baseline justify-between p-6 lg:p-8 border-b-2 border-swiss-fg">
        <div className="flex items-baseline gap-3">
          <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">P</span>
          <h3 className="text-sm font-black tracking-[0.1em] uppercase">
            DATA PIPELINE STATUS
          </h3>
        </div>
        <span className="text-[9px] font-bold tracking-[0.2em] text-black/25 uppercase">
          SYSTEM FLOW
        </span>
      </div>

      {/* Steps */}
      <div className="divide-y divide-black/5">
        {steps.map((step, i) => (
          <div
            key={i}
            className={`flex items-center gap-5 px-6 lg:px-8 py-4 transition-colors duration-100 ${
              step.status === 'active'
                ? 'bg-swiss-accent/5'
                : 'hover:bg-swiss-muted'
            }`}
          >
            {/* Step number */}
            <span className="text-[10px] font-black tracking-widest text-black/20 w-5 text-right">
              {String(step.step).padStart(2, '0')}
            </span>

            {/* Status icon */}
            {statusIcon[step.status] || statusIcon.pending}

            {/* Label & details */}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black tracking-[0.1em] uppercase truncate">
                {step.label}
              </p>
              <p className="text-[10px] text-black/30 tracking-wider mt-0.5 truncate">
                {step.details}
              </p>
            </div>

            {/* Duration */}
            <span className="text-[10px] font-bold tracking-wider text-black/25 tabular-nums flex-shrink-0">
              {step.duration}
            </span>

            {/* Progress line connector */}
            {i < steps.length - 1 && (
              <div className="absolute left-[52px] mt-10 w-px h-4 bg-black/10 hidden lg:block" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
