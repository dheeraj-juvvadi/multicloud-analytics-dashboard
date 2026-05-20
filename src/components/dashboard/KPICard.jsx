import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function KPICard({ data }) {
  const { label, value, change, trend, period, source, prefix, isInverse } = data;

  const isPositive = isInverse ? trend === 'down' : trend === 'up';
  const changeColor = isPositive ? 'text-green-600' : 'text-swiss-accent';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;

  return (
    <div className="group border-2 border-swiss-fg bg-white p-6 lg:p-8 hover:bg-swiss-fg hover:text-white transition-all duration-150 ease-out cursor-default relative overflow-hidden">
      {/* Pattern overlay */}
      <div className="absolute inset-0 swiss-grid-pattern opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none" />

      {/* Prefix number */}
      <div className="flex items-start justify-between mb-6 relative">
        <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em] group-hover:text-white/60 transition-colors">
          {prefix}
        </span>
        <span className="text-[8px] font-bold tracking-[0.2em] text-black/20 group-hover:text-white/30 uppercase transition-colors">
          {source}
        </span>
      </div>

      {/* Value */}
      <div className="relative">
        <p className="text-4xl lg:text-5xl font-black tracking-tighter leading-none animate-count-up">
          {value}
        </p>
      </div>

      {/* Label */}
      <p className="text-[10px] font-bold tracking-[0.15em] text-black/40 group-hover:text-white/50 uppercase mt-3 transition-colors">
        {label}
      </p>

      {/* Change indicator */}
      <div className="flex items-center gap-2 mt-4 pt-4 border-t border-black/10 group-hover:border-white/20 transition-colors">
        <TrendIcon size={14} strokeWidth={2.5} className={`${changeColor} group-hover:text-white`} />
        <span className={`text-xs font-bold tracking-wider ${changeColor} group-hover:text-white`}>
          {change > 0 ? '+' : ''}{change}%
        </span>
        <span className="text-[9px] tracking-wider text-black/25 group-hover:text-white/35 uppercase ml-auto">
          {period}
        </span>
      </div>
    </div>
  );
}
