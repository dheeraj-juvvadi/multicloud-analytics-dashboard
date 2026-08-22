import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-swiss-fg text-white p-4 border-0 text-xs tracking-wider">
      <p className="font-black text-[10px] tracking-[0.2em] mb-2">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 mt-1">
          <div
            className="w-2 h-2"
            style={{ backgroundColor: entry.color }}
          />
          <span className="uppercase text-white/50">{entry.name}:</span>
          <span className="font-bold ml-auto">
            {typeof entry.value === 'number'
              ? entry.value.toLocaleString()
              : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function TrendChart({
  data,
  title,
  prefix,
  dataKeys,
  colors,
  height = 320,
}) {
  return (
    <div className="border-2 border-swiss-fg bg-white relative">
      {/* Header */}
      <div className="flex items-baseline justify-between p-6 lg:p-8 border-b-2 border-swiss-fg">
        <div className="flex items-baseline gap-3">
          <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">
            {prefix}
          </span>
          <h3 className="text-sm font-black tracking-[0.1em] uppercase">
            {title}
          </h3>
        </div>
        <span className="text-[9px] font-bold tracking-[0.2em] text-black/25 uppercase">
          12 MONTHS
        </span>
      </div>

      {/* Chart */}
      <div className="p-4 lg:p-6 swiss-grid-pattern">
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid
              strokeDasharray="none"
              stroke="#000"
              strokeOpacity={0.04}
              vertical={false}
            />
            <XAxis
              dataKey="month"
              minTickGap={18}
              tick={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', fill: '#00000040' }}
              axisLine={{ stroke: '#000', strokeWidth: 2 }}
              tickLine={false}
              dy={10}
            />
            <YAxis
              tick={{ fontSize: 10, fontWeight: 600, fill: '#00000030' }}
              axisLine={false}
              tickLine={false}
              dx={-5}
            />
            <Tooltip content={<CustomTooltip />} />
            {dataKeys.map((key, i) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                stroke={colors[i]}
                strokeWidth={2.5}
                fill={colors[i]}
                fillOpacity={0.06}
                dot={false}
                activeDot={{
                  r: 5,
                  strokeWidth: 2,
                  stroke: colors[i],
                  fill: '#FFFFFF',
                }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
