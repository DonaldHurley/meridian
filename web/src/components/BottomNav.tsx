import {
  Activity,
  BarChart3,
  GitCompareArrows,
  LayoutGrid,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import type { PageId } from '../types';

interface BottomNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  compareCount: number;
}

const ITEMS: Array<{
  id: PageId;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'overview', label: 'Home', icon: LayoutGrid },
  { id: 'models', label: 'Models', icon: BarChart3 },
  { id: 'providers', label: 'Providers', icon: Server },
  { id: 'tools', label: 'Tools', icon: SlidersHorizontal },
  { id: 'compare', label: 'Compare', icon: GitCompareArrows },
  { id: 'pipeline', label: 'Sync', icon: Activity },
];

export function BottomNav({ activePage, onNavigate, compareCount }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            id={`bottom-nav-${item.id}`}
            className={`bottom-nav-item${active ? ' active' : ''}`}
            onClick={() => onNavigate(item.id)}
            aria-current={active ? 'page' : undefined}
          >
            <span className="bottom-nav-icon-wrap">
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              {item.id === 'compare' && compareCount > 0 && (
                <span className="bottom-nav-badge">{compareCount}</span>
              )}
            </span>
            <span className="bottom-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
