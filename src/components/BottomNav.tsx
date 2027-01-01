import { BarChart3, BookOpen, CalendarClock, Home, Layers } from 'lucide-react';

export type TabId = 'home' | 'quiz' | 'planner' | 'library' | 'stats';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  dueCount: number;
  darkMode: boolean;
}

const ITEMS: Array<{ id: TabId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'quiz', label: 'Bank Soal', icon: Layers },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'library', label: 'Materi', icon: BookOpen },
  { id: 'stats', label: 'Statistik', icon: BarChart3 },
];

export function BottomNav({ activeTab, onSelect, dueCount, darkMode }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigasi Utama"
      className={`fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-lg safe-bottom ${
        darkMode
          ? 'bg-slate-900/95 border-slate-800 text-slate-400'
          : 'bg-white/95 border-slate-200 text-slate-600'
      }`}
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-1 pt-1.5 pb-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const flexClass = item.id === 'planner' ? 'flex-[1.35]' : 'flex-1';
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(item.id)}
              className={`relative flex ${flexClass} min-w-0 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[10px] leading-tight tracking-tight font-medium transition-colors ${
                active
                  ? darkMode
                    ? 'text-emerald-400 font-bold'
                    : 'text-emerald-700 font-bold'
                  : darkMode
                  ? 'hover:text-slate-200'
                  : 'hover:text-slate-900'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                {item.id === 'quiz' && dueCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {dueCount > 99 ? '99+' : dueCount}
                  </span>
                )}
              </div>
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
