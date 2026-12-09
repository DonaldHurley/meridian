export interface LabMeta {
  name: string;
  abbr: string;
  color: string;
}

const LAB_MAP: Record<string, LabMeta> = {
  anthropic: { name: 'Anthropic', abbr: 'AN', color: '#C25934' },
  openai: { name: 'OpenAI', abbr: 'OA', color: '#0F766E' },
  google: { name: 'Google', abbr: 'GG', color: '#2563EB' },
  deepseek: { name: 'DeepSeek', abbr: 'DS', color: '#1D4ED8' },
  meta: { name: 'Meta', abbr: 'MT', color: '#0284C7' },
  xai: { name: 'xAI', abbr: 'xA', color: '#334155' },
  alibaba: { name: 'Alibaba / Qwen', abbr: 'QW', color: '#0D9488' },
  zhipuai: { name: 'Z AI / GLM', abbr: 'ZA', color: '#1E40AF' },
  moonshotai: { name: 'Moonshot / Kimi', abbr: 'KM', color: '#BE123C' },
  minimax: { name: 'MiniMax', abbr: 'MM', color: '#C0265B' },
  mistral: { name: 'Mistral AI', abbr: 'MS', color: '#D97706' },
  amazon: { name: 'Amazon', abbr: 'AM', color: '#B45309' },
  nvidia: { name: 'NVIDIA', abbr: 'NV', color: '#4D7C0F' },
  cohere: { name: 'Cohere', abbr: 'CO', color: '#047857' },
  microsoft: { name: 'Microsoft', abbr: 'MC', color: '#0369A1' },
  stepfun: { name: 'StepFun', abbr: 'SF', color: '#475569' },
  tencent: { name: 'Tencent', abbr: 'TC', color: '#0284C7' },
  baidu: { name: 'Baidu', abbr: 'BD', color: '#1D4ED8' },
  bytedance: { name: 'ByteDance', abbr: 'BY', color: '#0891B2' },
  xiaomi: { name: 'Xiaomi', abbr: 'XM', color: '#EA580C' },
  perplexity: { name: 'Perplexity', abbr: 'PX', color: '#0F766E' },
  inclusionai: { name: 'InclusionAI', abbr: 'IN', color: '#059669' },
  allenai: { name: 'AllenAI', abbr: 'AI', color: '#B91C1C' },
  ibm: { name: 'IBM', abbr: 'IB', color: '#1E3A8A' },
  ai21: { name: 'AI21 Labs', abbr: '21', color: '#4338CA' },
  upstage: { name: 'Upstage', abbr: 'UP', color: '#0E7490' },
  liquid: { name: 'Liquid AI', abbr: 'LQ', color: '#334155' },
  meituan: { name: 'Meituan', abbr: 'MT', color: '#CA8A04' },
  thinkingmachines: { name: 'Thinking Machines', abbr: 'TM', color: '#0E7490' },
  reflection: { name: 'Reflection', abbr: 'RF', color: '#0369A1' },
};

const FALLBACK_COLORS = [
  '#2563EB',
  '#0F766E',
  '#B45309',
  '#BE123C',
  '#0369A1',
  '#4D7C0F',
  '#475569',
  '#C25934',
];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getLabMeta(lab: string): LabMeta {
  const key = (lab || 'unknown').toLowerCase().trim();
  if (LAB_MAP[key]) return LAB_MAP[key];
  const displayName = key
    .split(/[-_]+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
  const abbr = displayName
    .split(' ')
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'AI';
  return {
    name: displayName || 'Independent',
    abbr,
    color: FALLBACK_COLORS[hashString(key) % FALLBACK_COLORS.length],
  };
}
