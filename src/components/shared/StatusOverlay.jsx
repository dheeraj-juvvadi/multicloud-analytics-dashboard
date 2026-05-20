import { AlertTriangle, Loader2, WifiOff } from 'lucide-react';

/**
 * Full-page status overlay for loading, error, and disconnected states.
 */
export default function StatusOverlay({ status, error, onRetry }) {
  if (status === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <Loader2 size={32} strokeWidth={2} className="text-swiss-accent animate-spin mb-6" />
        <p className="text-xs font-black tracking-[0.2em] uppercase text-black/40">
          FETCHING FROM CLOUD SOURCES...
        </p>
        <p className="text-[10px] tracking-widest text-black/20 uppercase mt-2">
          AZURE BLOB · GCP BIGQUERY
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="border-2 border-swiss-accent bg-white p-12 text-center max-w-xl mx-auto mt-12">
        <AlertTriangle size={28} strokeWidth={2.5} className="text-swiss-accent mx-auto mb-4" />
        <h3 className="text-sm font-black tracking-[0.1em] uppercase mb-3">
          CONNECTION FAILED
        </h3>
        <p className="text-[13px] leading-relaxed text-black/50 mb-6">
          {error || 'Unable to reach cloud API endpoints. Check your configuration.'}
        </p>

        <div className="bg-swiss-muted swiss-grid-pattern p-6 text-left mb-6 space-y-2">
          <p className="text-[10px] font-bold tracking-[0.15em] text-black/40 uppercase mb-3">
            TROUBLESHOOTING
          </p>
          <Step n="01" text="Verify VITE_GCP_API_BASE and VITE_AZURE_API_BASE in your .env" />
          <Step n="02" text="Ensure your BigQuery and Azure Blob endpoints are running" />
          <Step n="03" text="Check CORS headers allow this origin" />
        </div>

        {onRetry && (
          <button
            onClick={onRetry}
            className="bg-swiss-fg text-white px-8 py-3 text-[10px] font-black tracking-[0.2em] uppercase hover:bg-swiss-accent transition-colors duration-150"
          >
            RETRY CONNECTION
          </button>
        )}
      </div>
    );
  }

  if (status === 'idle') {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <WifiOff size={28} strokeWidth={2} className="text-black/20 mb-4" />
        <p className="text-xs font-black tracking-[0.2em] uppercase text-black/30">
          WAITING FOR DATA
        </p>
      </div>
    );
  }

  return null;
}

function Step({ n, text }) {
  return (
    <div className="flex items-start gap-3 text-[11px] text-black/50">
      <span className="text-swiss-accent font-black text-[10px]">{n}</span>
      <span>{text}</span>
    </div>
  );
}
