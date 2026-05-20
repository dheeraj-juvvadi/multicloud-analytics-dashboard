import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-swiss-fg text-white p-4 border-0 text-xs tracking-wider">
      <p className="font-black text-[10px] tracking-[0.2em] mb-2">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 mt-1">
          <div className="w-2 h-2" style={{ backgroundColor: entry.color }} />
          <span className="uppercase text-white/50">{entry.name}:</span>
          <span className="font-bold ml-auto">{entry.value?.toFixed?.(2) ?? entry.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function CorrelationPanel({ correlations }) {
  const chartData = correlations.map((c) => ({
    name: c.pair.split(' ↔ ')[0].slice(0, 12),
    coefficient: Math.abs(c.coefficient),
    direction: c.direction === 'positive' ? 1 : -1,
  }));

  return (
    <div className="border-2 border-swiss-fg bg-white">
      {/* Header */}
      <div className="flex items-baseline justify-between p-6 lg:p-8 border-b-2 border-swiss-fg">
        <div className="flex items-baseline gap-3">
          <span className="text-swiss-accent text-[10px] font-black tracking-[0.2em]">C</span>
          <h3 className="text-sm font-black tracking-[0.1em] uppercase">
            CORRELATION MATRIX
          </h3>
        </div>
        <span className="text-[9px] font-bold tracking-[0.2em] text-black/25 uppercase">
          ANALYTICS ENGINE
        </span>
      </div>

      {/* Chart */}
      <div className="p-4 lg:p-6 swiss-dots">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
            <CartesianGrid strokeDasharray="none" stroke="#000" strokeOpacity={0.04} horizontal={false} />
            <XAxis type="number" domain={[0, 1]}
              tick={{ fontSize: 10, fontWeight: 600, fill: '#00000030' }}
              axisLine={{ stroke: '#000', strokeWidth: 2 }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', fill: '#00000050' }}
              axisLine={false}
              tickLine={false}
              width={90}
            />
            <Tooltip content={<CustomTooltip />} />
            <Bar
              dataKey="coefficient"
              fill="#000000"
              activeBar={{ fill: '#FF3000' }}
              barSize={12}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Table */}
      <div className="border-t-2 border-swiss-fg">
        {correlations.map((c, i) => (
          <div
            key={i}
            className="flex items-center justify-between px-6 py-3 border-b border-black/5 hover:bg-swiss-muted transition-colors duration-100 last:border-b-0"
          >
            <span className="text-[11px] font-bold tracking-wider">{c.pair}</span>
            <div className="flex items-center gap-4">
              <span className={`text-[10px] font-black tracking-wider ${c.direction === 'positive' ? 'text-green-600' : 'text-swiss-accent'}`}>
                {c.direction === 'positive' ? '+' : '−'}{Math.abs(c.coefficient).toFixed(2)}
              </span>
              <span className="text-[8px] font-bold tracking-[0.2em] text-black/25 uppercase w-20 text-right">
                {c.strength}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
