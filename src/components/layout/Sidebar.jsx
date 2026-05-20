import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Target,
  BarChart3,
  Database,
  ChevronLeft,
  ChevronRight,
  Hexagon,
  Clock,
  Cloud,
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'DASHBOARD', icon: LayoutDashboard, prefix: '01', disabled: false },
  { path: '/opportunities', label: 'OPPORTUNITIES', icon: Target, prefix: '02', disabled: false },
  { path: '/analytics', label: 'ANALYTICS', icon: BarChart3, prefix: '03', disabled: false },
  { path: '/sources', label: 'DATA SOURCES', icon: Database, prefix: '04', disabled: false },
];

export default function Sidebar({ collapsed, onToggle }) {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <aside
      className={`fixed top-0 left-0 h-screen bg-swiss-fg text-white z-50 border-r-4 border-swiss-accent flex flex-col transition-all duration-200 ease-out ${
        collapsed ? 'w-[72px]' : 'w-[260px]'
      }`}
    >
      {/* Logo */}
      <div className="border-b border-white/10 p-5 flex items-center gap-3">
        <div className="w-9 h-9 bg-swiss-accent flex items-center justify-center flex-shrink-0">
          <Hexagon size={20} strokeWidth={2.5} className="text-white" />
        </div>
        {!collapsed && (
          <div className="animate-fade-in">
            <span className="text-[11px] font-black tracking-[0.2em] uppercase leading-tight">
              MULTI-CLOUD
            </span>
            <p className="text-[11px] font-black tracking-[0.2em] uppercase leading-tight">
              ANALYTICS
            </p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-6">
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.disabled ? '#' : item.path}
                onClick={(e) => item.disabled && e.preventDefault()}
                className={({ isActive }) =>
                  `group flex items-center gap-4 px-5 py-4 transition-all duration-150 ease-out relative overflow-hidden ${
                    item.disabled
                      ? 'opacity-30 cursor-not-allowed blur-[1.5px] grayscale pointer-events-none select-none'
                      : isActive
                        ? 'bg-swiss-accent text-white'
                        : 'text-white/50 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && !item.disabled && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-white" />
                    )}
                    <item.icon
                      size={18}
                      strokeWidth={2}
                      className="flex-shrink-0"
                    />
                    {!collapsed && (
                      <div className="flex items-center gap-3 animate-fade-in">
                        <span className="text-[10px] font-bold tracking-widest text-white/30">
                          {item.prefix}
                        </span>
                        <span className="text-xs font-bold tracking-[0.15em]">
                          {item.label}
                        </span>
                        {item.disabled && (
                          <span className="text-[7px] font-black tracking-[0.15em] bg-white/10 px-1.5 py-0.5 text-white/40">
                            SOON
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* System Status */}
      {!collapsed && (
        <div className="border-t border-white/10 p-5 animate-fade-in">
          {/* Live Clock */}
          <div className="flex items-center gap-2 mb-4">
            <Clock size={12} className="text-swiss-accent" />
            <span className="text-[11px] font-mono font-bold tracking-widest text-white/70">
              {currentTime.toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' })}
            </span>
            <span className="text-[8px] font-bold tracking-[0.15em] text-white/30 uppercase">IST</span>
          </div>

          {/* Cloud Services */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.6)] animate-pulse-dot" />
              <Cloud size={11} className="text-green-400/70" />
              <span className="text-[9px] font-bold tracking-[0.15em] text-green-400/70 uppercase">GCP</span>
              <span className="text-[7px] tracking-wider text-green-400/40 ml-auto">LIVE</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.5)]" />
              <Cloud size={11} className="text-red-400/70" />
              <span className="text-[9px] font-bold tracking-[0.15em] text-red-400/70 uppercase">AZURE</span>
              <span className="text-[7px] tracking-wider text-red-400/40 ml-auto">LIVE</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
              <Cloud size={11} className="text-white/25" />
              <span className="text-[9px] font-bold tracking-[0.15em] text-white/25 uppercase">OPEN SLOT</span>
              <span className="text-[7px] tracking-wider text-white/15 ml-auto">N/A</span>
            </div>
          </div>

          <p className="text-[8px] text-white/20 tracking-wider uppercase mt-3">
            LAST SYNC — {currentTime.toLocaleTimeString('en-US', { hour12: false, timeZone: 'Asia/Kolkata' })} IST
          </p>
        </div>
      )}

      {/* Collapse Toggle */}
      <button
        onClick={onToggle}
        className="border-t border-white/10 p-4 flex items-center justify-center hover:bg-white/5 transition-colors duration-150 group"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <ChevronRight size={16} className="text-white/30 group-hover:text-white transition-colors" />
        ) : (
          <ChevronLeft size={16} className="text-white/30 group-hover:text-white transition-colors" />
        )}
      </button>
    </aside>
  );
}
