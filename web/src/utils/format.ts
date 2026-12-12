export function fmtPrice(val: number | null | undefined, digits = 2): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val === 0) return '$0.00';
  if (val < 0.01) return `$${val.toFixed(4)}`;
  if (val < 0.1) return `$${val.toFixed(3)}`;
  return `$${val.toFixed(digits)}`;
}

export function fmtTaskCost(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val < 0.01) return `$${val.toFixed(3)}`;
  return `$${val.toFixed(2)}`;
}

export function fmtScore(val: number | null | undefined, digits = 0): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return digits > 0 ? val.toFixed(digits) : String(Math.round(val));
}

export function fmtSpeed(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${Math.round(val)} t/s`;
}

export function fmtLatency(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  return `${(sec / 60).toFixed(1)}m`;
}

export function fmtContext(tokens: number | null | undefined): string {
  if (tokens == null || !Number.isFinite(tokens) || tokens <= 0) return '—';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number(m.toFixed(2))}M`;
  }
  if (tokens >= 1_000) {
    const k = Math.round(tokens / 1_000);
    return `${k}K`;
  }
  return String(tokens);
}

export function fmtPercent(val: number | null | undefined, digits = 1): string {
  if (val == null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits)}%`;
}

export function fmtEvalValue(key: string, val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (key === 'omniscience' || key === 'aa-progress') return val.toFixed(1);
  if (val > 2) return String(Math.round(val));
  return `${(val * 100).toFixed(1)}%`;
}

export function fmtRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return iso.slice(0, 10);
}

export function fmtShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
}

export function fmtCompactTokens(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1e12) return `${(val / 1e12).toFixed(1)}T`;
  if (val >= 1e9) return `${(val / 1e9).toFixed(1)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(1)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(0)}K`;
  return String(val);
}

export const EVAL_LABELS: Record<string, string> = {
  'aa-progress': 'AA Progress Index',
  'gpqa-diamond': 'GPQA Diamond',
  'humanitys-last-exam': "Humanity's Last Exam",
  'hle-diamond': 'HLE-Diamond',
  'frontiercode-2-0': 'FrontierCode 2.0',
  'frontiercode': 'FrontierCode 1.1',
  'terminalbench-4-1': 'Terminal-Bench 4.1',
  'terminalbench-4-0': 'Terminal-Bench 4.0',
  'terminalbench-2-1': 'Terminal-Bench 2.1',
  'terminal-bench-science': 'Terminal-Bench Science',
  'automationbench-aa': 'AutomationBench-AA',
  'critpt-v2-hard': 'CritPt v2 Hard',
  'critpt': 'CritPt',
  'scicode': 'SciCode',
  'livecodebench': 'LiveCodeBench',
  'mmmu-pro': 'MMMU-Pro',
  'aime-2025': 'AIME 2025',
  'tau3-banking': 'τ³-Bench Banking',
  'tau2-bench': 'τ²-Bench Telecom',
  'aa-briefcase': 'AA-Briefcase Elo',
  'gdpval-aa-normalized': 'GDPval-AA Elo',
  'gdp-pdf': 'GDP.pdf',
  'artificial-analysis-long-context-reasoning': 'AA-LCR',
  'mlcr-aa': 'MLCR-AA',
  'omniscience': 'AA-Omniscience Index',
  'omniscience-accuracy': 'Omniscience Accuracy',
  'omniscience-non-hallucination': 'Non-Hallucination',
  'aa-analyst-agent': 'AA-AnalystAgent',
  'enterprise-ops-gym-aa': 'EnterpriseOps-Gym',
  'itbench-aa': 'ITBench-AA',
  'harvey-lab-aa': 'Harvey LAB-AA',
  'healthbench': 'HealthBench',
  'healthbench-professional': 'HealthBench Pro',
  'aa-3d': 'AA-3D Elo',
  'code2video-aa': 'Code2Video-AA Elo',
};
