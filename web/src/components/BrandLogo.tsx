import { getLabMeta } from '../utils/labs';

interface BrandLogoProps {
  id: string;
  size?: number;
  variant?: 'lab' | 'provider';
}

/**
 * Crisp inline geometric SVG brand marks for major AI labs and API providers.
 * Zero external CDN dependencies, razor-sharp at any DPI in both Light and Dark modes.
 */
function renderGlyph(key: string): string | null {
  switch (key) {
    case 'anthropic':
      // Iconic angled prism A + slant slash
      return `<path d="M13.6 5h2.7L21 19h-2.7l-4.7-14ZM7.7 5h2.7l4.7 14h-2.7l-1-3.1H6.7L5.7 19H3L7.7 5Zm-.2 8.6h3.1L9.05 8.8 7.5 13.6Z" fill="currentColor"/>`;
    case 'openai':
      // Clean geometric 6-node hex blossom
      return `<path d="M12 3.2a4.3 4.3 0 0 1 3.7 2.1 4.3 4.3 0 0 1 4.1 6.1 4.3 4.3 0 0 1-1.9 5.5 4.3 4.3 0 0 1-5.9 3.9 4.3 4.3 0 0 1-5.9-3.9 4.3 4.3 0 0 1-1.9-5.5 4.3 4.3 0 0 1 4.1-6.1A4.3 4.3 0 0 1 12 3.2Z" fill="none" stroke="currentColor" stroke-width="1.65"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 5.2v4.2M17.9 8.6l-3.6 2.1M17.9 15.4l-3.6-2.1M12 18.8v-4.2M6.1 15.4l3.6-2.1M6.1 8.6l3.6 2.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
    case 'google':
    case 'google-vertex':
    case 'vertex':
      // Crisp 4-point Gemini sparkle star
      return `<path d="M12 2.5C12.7 8.1 15.9 11.3 21.5 12c-5.6.7-8.8 3.9-9.5 9.5-.7-5.6-3.9-8.8-9.5-9.5 5.6-.7 8.8-3.9 9.5-9.5Z" fill="currentColor"/>`;
    case 'meta':
      // Clean infinity loop
      return `<path d="M7.4 16.5c-2.5 0-4.1-2-4.1-4.5s1.6-4.5 4.1-4.5c2.2 0 3.7 2 4.6 3.7.9-1.7 2.4-3.7 4.6-3.7 2.5 0 4.1 2 4.1 4.5s-1.6 4.5-4.1 4.5c-2.2 0-3.7-2-4.6-3.7-.9 1.7-2.4 3.7-4.6 3.7Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'deepseek':
      // Sleek stylized whale / wave fin
      return `<path d="M4.2 14.2c1.2-4.3 4.8-7.4 9.3-7.4 2.8 0 5.1 1.2 6.5 3.1-1.9.1-3.3 1.2-3.9 2.7 1.3.4 2.5.1 3.5-.6-.9 3.4-4 5.7-7.9 5.7-3.6 0-6.4-1.3-7.5-3.5Zm7.6-2.8a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z" fill="currentColor"/>`;
    case 'xai':
      // Bold diagonal slash-X mark
      return `<path d="M4.5 5h3.3l4.2 5.9L16.3 5h3.2l-5.8 7.8L19.8 19h-3.3l-4.5-6.2L7.5 19H4.3l6.1-8.1L4.5 5Z" fill="currentColor"/>`;
    case 'mistral':
      // Iconic pixel-stepped M mark
      return `<path d="M4 6h3v3H4V6Zm13 0h3v3h-3V6ZM4 9h6v3H4V9Zm10 0h6v3h-6V9ZM4 12h16v3H4v-3Zm0 3h3v3H4v-3Zm6.5 0h3v3h-3v-3Zm6.5 0h3v3h-3v-3Z" fill="currentColor"/>`;
    case 'alibaba':
    case 'qwen':
      // Geometric Q / hexagonal star
      return `<path d="M12 3.5 19.2 7.7v8.6L12 20.5l-7.2-4.2V7.7L12 3.5Zm0 3.2L7.6 9.3v5.4l4.4 2.6 4.4-2.6V9.3L12 6.7Z" fill="currentColor"/><path d="M14 14l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'zhipuai':
    case 'zai':
      // Sharp geometric Z prism
      return `<path d="M5 6h14v2.6L9.4 16H19v2.6H5V16l9.6-7.4H5V6Z" fill="currentColor"/>`;
    case 'moonshotai':
    case 'kimi':
      // Crescent moon + star dot
      return `<path d="M15.4 16.9A6.8 6.8 0 0 1 8.8 5.2a7.5 7.5 0 1 0 10.1 10.1c-1.1 1-2.3 1.5-3.5 1.6Z" fill="currentColor"/><circle cx="17.3" cy="7.2" r="1.7" fill="currentColor"/>`;
    case 'minimax':
      // Twin-crest wave M
      return `<path d="M3.8 17V8.5c0-1.4 1.7-2.1 2.7-1.1L12 12.8l5.5-5.4c1-1 2.7-.3 2.7 1.1V17h-2.6v-5.7L12 16.6l-5.6-5.3V17H3.8Z" fill="currentColor"/>`;
    case 'amazon':
    case 'amazon-bedrock':
    case 'bedrock':
      // Clean isometric cube + smile arc
      return `<path d="M12 3.5 19 7.3v7.4L12 18.5 5 14.7V7.3L12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 7.3 12 11l7-3.7M12 11v7.5" stroke="currentColor" stroke-width="1.6"/><path d="M6.5 19.6c3.2 1.6 7.8 1.6 11 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`;
    case 'nvidia':
      // Geometric eye / spiral lens
      return `<path d="M3.5 12c2.1-3.8 5.2-5.7 8.5-5.7s6.4 1.9 8.5 5.7c-2.1 3.8-5.2 5.7-8.5 5.7s-6.4-1.9-8.5-5.7Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>`;
    case 'cohere':
      // Iconic dual-pill capsule mark
      return `<rect x="4" y="6.5" width="11" height="5" rx="2.5" fill="currentColor"/><rect x="9" y="12.5" width="11" height="5" rx="2.5" fill="currentColor" opacity="0.82"/>`;
    case 'microsoft':
    case 'azure':
    case 'azure-cognitive-services':
      // Crisp 4-pane window
      return `<rect x="4.5" y="4.5" width="6.7" height="6.7" rx="1" fill="currentColor"/><rect x="12.8" y="4.5" width="6.7" height="6.7" rx="1" fill="currentColor" opacity="0.85"/><rect x="4.5" y="12.8" width="6.7" height="6.7" rx="1" fill="currentColor" opacity="0.85"/><rect x="12.8" y="12.8" width="6.7" height="6.7" rx="1" fill="currentColor" opacity="0.7"/>`;
    case 'stepfun':
      // Ascending geometric steps
      return `<path d="M4.5 17.5h4.5v-4h4v-4h6.5v2.6h-3.9v4h-4v4H4.5v-2.6Z" fill="currentColor"/>`;
    case 'thinkingmachines':
      // Connected neural lattice
      return `<circle cx="7" cy="7.5" r="2" fill="currentColor"/><circle cx="17" cy="7.5" r="2" fill="currentColor"/><circle cx="12" cy="16.5" r="2.2" fill="currentColor"/><path d="M8.6 8.8 11 14.5M15.4 8.8 13 14.5M9 7.5h6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`;
    case 'openrouter':
      // Branching router paths
      return `<path d="M4.5 12h5.2l4.8-4.5h4.2M9.7 12l4.8 4.5h4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 5.3 19.2 7.5l-2.7 2.2M16.5 14.3l2.7 2.2-2.7 2.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'vercel':
      // Iconic crisp equilateral triangle
      return `<path d="M12 4.5 20.2 18.5H3.8L12 4.5Z" fill="currentColor"/>`;
    case 'cloudflare-ai-gateway':
    case 'cloudflare-workers-ai':
      // Sleek cloud wing
      return `<path d="M7.2 16.8h10.2a3.3 3.3 0 0 0 .4-6.6 4.7 4.7 0 0 0-9-1.2 3.8 3.8 0 0 0-1.6 7.8Z" fill="currentColor"/>`;
    case 'groq':
      // High-speed lightning hex
      return `<path d="M13.2 3.5 5.5 13h5.6l-.8 7.5L18.5 11h-5.6l.3-7.5Z" fill="currentColor"/>`;
    case 'togetherai':
      // Twin interlocking circles
      return `<circle cx="9.2" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14.8" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/>`;
    case 'fireworks-ai':
      // Radiant 8-spoke burst
      return `<path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
    case 'deepinfra':
      // Stacked infra chevrons
      return `<path d="M5 8.5 12 4.8l7 3.7-7 3.7L5 8.5Zm0 4.5 7 3.7 7-3.7M5 16.5l7 3.7 7-3.7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'databricks':
      // Stacked diamond planes
      return `<path d="M12 4 19.5 8 12 12 4.5 8 12 4Zm-7.5 8L12 16l7.5-4M4.5 16 12 20l7.5-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'baidu':
      // Clean paw/orbit emblem
      return `<circle cx="8" cy="8.5" r="1.7" fill="currentColor"/><circle cx="12" cy="6.8" r="1.7" fill="currentColor"/><circle cx="16" cy="8.5" r="1.7" fill="currentColor"/><path d="M7.5 14.5c0-2.1 2-3.5 4.5-3.5s4.5 1.4 4.5 3.5c0 1.8-1.5 3-4.5 3s-4.5-1.2-4.5-3Z" fill="currentColor"/>`;
    case 'xiaomi':
      // Clean geometric MI bars
      return `<path d="M5 17V7h7.5a3 3 0 0 1 3 3v7h-2.5v-6.5a1 1 0 0 0-1-1H7.5V17H5Zm4.5-4.5H12V17H9.5v-4.5ZM17 7h2.5v10H17V7Z" fill="currentColor"/>`;
    case 'inclusionai':
      // Balanced orbital ring
      return `<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>`;
    default:
      return null;
  }
}

const PROVIDER_COLORS: Record<string, string> = {
  openrouter: '#4F46E5',
  vercel: '#0F172A',
  'amazon-bedrock': '#C26D00',
  azure: '#0078D4',
  'google-vertex': '#2563EB',
  'cloudflare-ai-gateway': '#D97706',
  databricks: '#DC2626',
  groq: '#EA580C',
  togetherai: '#0284C7',
  'fireworks-ai': '#BE123C',
  deepinfra: '#0F766E',
  venice: '#0D9488',
  'nano-gpt': '#1D4ED8',
  kilo: '#334155',
};

export function BrandLogo({ id, size = 22, variant = 'lab' }: BrandLogoProps) {
  const key = (id || 'unknown').toLowerCase().trim();
  const meta = getLabMeta(key);
  const bg = variant === 'provider' ? PROVIDER_COLORS[key] || meta.color : meta.color;
  const glyph = renderGlyph(key);
  const radius = Math.max(5, Math.round(size * 0.27));
  const svgSize = Math.round(size * 0.68);

  return (
    <span
      className="brand-logo-tile"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: bg,
      }}
      aria-hidden="true"
    >
      {glyph ? (
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          dangerouslySetInnerHTML={{ __html: glyph }}
        />
      ) : (
        <span style={{ fontSize: Math.max(9, Math.round(size * 0.42)) }}>{meta.abbr}</span>
      )}
    </span>
  );
}
