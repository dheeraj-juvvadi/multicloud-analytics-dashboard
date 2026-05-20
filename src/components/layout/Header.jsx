import { RefreshCw, Clock, Bell } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function Header({ title, subtitle }) {
  const [time, setTime] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1200);
  };

  return (
    <header className="border-b-4 border-swiss-fg bg-white sticky top-0 z-40">
      <div className="flex items-stretch">
        {/* Title Section */}
        <div className="flex-1 p-6 lg:p-8">
          <div className="flex items-baseline gap-4">
            <h1 className="text-title font-black uppercase tracking-tighter">
              {title}
            </h1>
          </div>
          {subtitle && (
            <p className="text-[10px] tracking-[0.2em] text-black/40 uppercase mt-1 font-medium">
              {subtitle}
            </p>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-stretch border-l-2 border-swiss-fg">
          {/* Time */}
          <div className="hidden md:flex flex-col justify-center px-6 border-r border-black/10 swiss-dots">
            <span className="text-[9px] tracking-[0.2em] text-black/30 uppercase font-bold">
              SYSTEM TIME
            </span>
            <div className="flex items-center gap-2 mt-1">
              <Clock size={12} strokeWidth={2.5} className="text-black/40" />
              <span className="text-sm font-bold tracking-wider tabular-nums">
                {time.toLocaleTimeString('en-US', { hour12: false })}
              </span>
            </div>
          </div>

          {/* Notifications */}
          <button
            className="hidden md:flex items-center justify-center px-5 border-r border-black/10 hover:bg-swiss-fg hover:text-white transition-colors duration-150 relative group"
            aria-label="Notifications"
          >
            <Bell size={18} strokeWidth={2} />
            <div className="absolute top-3 right-3 w-2 h-2 bg-swiss-accent" />
          </button>

          {/* Refresh */}
          <button
            onClick={handleRefresh}
            className="flex items-center gap-3 px-6 bg-swiss-fg text-white hover:bg-swiss-accent transition-colors duration-150 group"
            aria-label="Refresh data"
          >
            <RefreshCw
              size={16}
              strokeWidth={2.5}
              className={`transition-transform duration-300 ${refreshing ? 'animate-spin' : 'group-hover:rotate-90'}`}
            />
            <span className="hidden lg:inline text-[10px] font-bold tracking-[0.15em] uppercase">
              {refreshing ? 'SYNCING...' : 'REFRESH'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
