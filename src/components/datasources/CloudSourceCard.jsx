import { Cloud, CheckCircle, XCircle, Clock, Activity } from 'lucide-react';

const providerTheme = {
  GCP: { color: 'bg-[#4285F4]', label: 'GOOGLE CLOUD PLATFORM — DATA STORE' },
  AZURE: { color: 'bg-[#0078D4]', label: 'MICROSOFT AZURE — DATA + CONTEXT STORE' },
  AI: { color: 'bg-[#111111]', label: 'FORECAST ENGINE — AI RUNTIME' },
};

export default function CloudSourceCard({ source }) {
  const theme = providerTheme[source?.provider] || providerTheme.GCP;
  const st = source?.status;
  const isConnected = st === 'connected';
  const isNotConfigured = st === 'not_configured';

  const badgeColor = isConnected ? 'bg-green-600' : isNotConfigured ? 'bg-black/30' : 'bg-swiss-accent';
  const badgeLabel = isConnected ? 'CONNECTED' : isNotConfigured ? 'NOT CONFIGURED' : 'DISCONNECTED';
  const BadgeIcon = isConnected ? CheckCircle : XCircle;

  // Connected cards get bold vivid styling; not-configured cards stay muted
  const cardBorder = isConnected ? 'border-2 border-black' : 'border-2 border-swiss-fg';
  const cardOpacity = isNotConfigured ? 'opacity-50' : '';
  const barHeight = isConnected ? 'h-2' : 'h-1.5';
  const subtitleColor = isConnected ? 'text-black/60' : 'text-black/30';
  const labelColor = isConnected ? 'text-black/60' : 'text-black/30';
  const endpointLabelColor = isConnected ? 'text-black/50' : 'text-black/25';
  const endpointColor = isConnected ? 'text-black/70' : 'text-black/40';

  return (
    <div className={`group ${cardBorder} bg-white hover:bg-swiss-fg hover:text-white transition-all duration-150 ease-out relative ${cardOpacity}`}>
      {/* Provider color bar */}
      <div className={`${barHeight} ${isNotConfigured ? 'bg-black/20' : theme.color}`} />

      {/* Active pulse indicator for connected */}
      {isConnected && (
        <div className="absolute top-4 right-4 w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />
      )}

      <div className="p-6 lg:p-8">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Cloud size={18} strokeWidth={2.5} />
              <h3 className="text-sm font-black tracking-[0.1em] uppercase">
                {source?.provider || '—'}
              </h3>
            </div>
            <p className={`text-[9px] tracking-[0.2em] ${subtitleColor} group-hover:text-white/40 uppercase font-bold transition-colors`}>
              {theme.label}
            </p>
          </div>

          {/* Status badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 ${badgeColor} text-white`}>
            <BadgeIcon size={12} strokeWidth={3} />
            <span className="text-[8px] font-black tracking-[0.2em] uppercase">
              {badgeLabel}
            </span>
          </div>
        </div>

        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <MetricBlock
            label="LATENCY"
            value={source?.latency ?? '—'}
            icon={<Activity size={12} strokeWidth={2.5} />}
            bold={isConnected}
          />
          <MetricBlock
            label="LAST SYNC"
            value={source?.lastSync ? new Date(source.lastSync).toLocaleTimeString('en-US', { hour12: false }) : '—'}
            icon={<Clock size={12} strokeWidth={2.5} />}
            bold={isConnected}
          />
        </div>

        {source?.fallbackActivation && source.fallbackActivation !== '—' && (
          <div className="mb-4 px-3 py-2 border border-black/10 bg-swiss-muted group-hover:bg-white/10 transition-colors">
            <p className="text-[8px] font-bold tracking-[0.2em] text-black/35 group-hover:text-white/40 uppercase">FALLBACK ACTIVATES IN</p>
            <p className="text-[11px] font-black tracking-wide text-black/80 group-hover:text-white/80 mt-1">{source.fallbackActivation}</p>
          </div>
        )}

        {/* Endpoint */}
        <div className="pt-4 border-t border-black/10 group-hover:border-white/20 transition-colors">
          <span className={`text-[8px] font-bold tracking-[0.2em] ${endpointLabelColor} group-hover:text-white/35 uppercase transition-colors`}>
            ENDPOINT
          </span>
          <p className={`text-[11px] font-mono tracking-wider mt-1 ${endpointColor} group-hover:text-white/60 transition-colors break-all`}>
            {source?.endpoint || 'Not configured'}
          </p>
        </div>
      </div>
    </div>
  );
}

function MetricBlock({ label, value, icon, bold }) {
  return (
    <div className={`${bold ? 'bg-black/5 border border-black/10' : 'bg-swiss-muted'} group-hover:bg-white/10 p-4 transition-colors`}>
      <div className="flex items-center gap-1.5 mb-1">
        <span className={`${bold ? 'text-black/60' : 'text-black/30'} group-hover:text-white/40 transition-colors`}>{icon}</span>
        <span className={`text-[8px] font-bold tracking-[0.2em] ${bold ? 'text-black/60' : 'text-black/30'} group-hover:text-white/40 uppercase transition-colors`}>
          {label}
        </span>
      </div>
      <p className={`${bold ? 'text-xl' : 'text-lg'} font-black tracking-tight`}>{value}</p>
    </div>
  );
}
