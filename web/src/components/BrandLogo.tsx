import { useId } from 'react';
import { getLabMeta } from '../utils/labs';

interface BrandLogoProps {
  id: string;
  size?: number;
  variant?: 'lab' | 'provider';
}

interface SourceLogoProps {
  sourceId: string;
  size?: number;
}

/**
 * Authentic multi-color vector brand logos rendered on crisp neutral elevated tiles.
 * Zero external image/CDN dependencies, razor-sharp at any DPI in both Light and Dark modes.
 */
function renderBrandSvg(key: string, uid: string): string | null {
  switch (key) {
    case 'anthropic':
      // Iconic warm terracotta slanted A + diagonal slash
      return `
        <path d="M13.9 4.8h2.95L21.5 19.2h-2.95L13.9 4.8Z" fill="#D97757"/>
        <path d="M7.45 4.8h2.95l4.65 14.4h-2.95l-.95-3.15H6.65l-.95 3.15H2.75L7.45 4.8Zm-.05 8.75h2.95L8.9 8.85 7.4 13.55Z" fill="#D97757"/>
      `;

    case 'openai':
      // Signature emerald-teal intertwined 6-petal hex blossom
      return `
        <g fill="none" stroke="#10A37F" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3.2c2.1 0 3.8 1.45 4.25 3.4A4.4 4.4 0 0 1 20 12.9a4.4 4.4 0 0 1-2.25 5.4A4.4 4.4 0 0 1 12 20.8a4.4 4.4 0 0 1-5.75-2.5A4.4 4.4 0 0 1 4 12.9a4.4 4.4 0 0 1 3.75-6.3C8.2 4.65 9.9 3.2 12 3.2Z"/>
          <polygon points="12,8.4 15.1,10.2 15.1,13.8 12,15.6 8.9,13.8 8.9,10.2" stroke-width="1.5"/>
          <path d="M12 8.4V4.5M15.1 10.2l3.3-1.9M15.1 13.8l3.3 1.9M12 15.6v3.9M8.9 13.8l-3.3 1.9M8.9 10.2 5.6 8.3" stroke-width="1.55"/>
        </g>
      `;

    case 'google':
    case 'google-vertex':
    case 'vertex':
    case 'deepmind':
    case 'google-ai':
      // Authentic multi-stop Gemini 4-point sparkle star
      return `
        <defs>
          <linearGradient id="g-${uid}" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1C69FF"/>
            <stop offset="52%" stop-color="#4285F4"/>
            <stop offset="100%" stop-color="#06B6D4"/>
          </linearGradient>
        </defs>
        <path d="M12 2.2C12.8 8 16 11.2 21.8 12c-5.8.8-9 4-9.8 9.8-.8-5.8-4-9-9.8-9.8 5.8-.8 9-4 9.8-9.8Z" fill="url(#g-${uid})"/>
      `;

    case 'meta':
      // Authentic Meta vibrant blue gradient Möbius infinity loop
      return `
        <defs>
          <linearGradient id="m-${uid}" x1="3" y1="7" x2="21" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#0081FB"/>
            <stop offset="55%" stop-color="#0064E0"/>
            <stop offset="100%" stop-color="#1877F2"/>
          </linearGradient>
        </defs>
        <path d="M7.2 16.8c-2.55 0-4.2-2.05-4.2-4.8s1.65-4.8 4.2-4.8c2.25 0 3.75 2.05 4.8 3.95 1.05-1.9 2.55-3.95 4.8-3.95 2.55 0 4.2 2.05 4.2 4.8s-1.65 4.8-4.2 4.8c-2.25 0-3.75-2.05-4.8-3.95-1.05 1.9-2.55 3.95-4.8 3.95Z" fill="none" stroke="url(#m-${uid})" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'mistral':
      // Authentic 5-stripe warm sunrise pixel-M (Mistral's iconic palette)
      return `
        <rect x="3.5" y="4.5" width="3.4" height="3" fill="#FFD800"/>
        <rect x="17.1" y="4.5" width="3.4" height="3" fill="#FFD800"/>
        <rect x="3.5" y="7.5" width="6.8" height="3" fill="#FFAF00"/>
        <rect x="13.7" y="7.5" width="6.8" height="3" fill="#FFAF00"/>
        <rect x="3.5" y="10.5" width="17" height="3" fill="#FF8205"/>
        <rect x="3.5" y="13.5" width="3.4" height="3" fill="#FA500F"/>
        <rect x="10.3" y="13.5" width="3.4" height="3" fill="#FA500F"/>
        <rect x="17.1" y="13.5" width="3.4" height="3" fill="#FA500F"/>
        <rect x="3.5" y="16.5" width="3.4" height="3" fill="#E10500"/>
        <rect x="17.1" y="16.5" width="3.4" height="3" fill="#E10500"/>
      `;

    case 'deepseek':
      // DeepSeek royal blue stylized leaping whale
      return `
        <path d="M3.8 14.3c1.3-4.6 5.1-7.8 9.8-7.8 2.9 0 5.4 1.3 6.9 3.3-2 .1-3.5 1.2-4.2 2.9 1.4.4 2.7.1 3.7-.6-1 3.6-4.2 6.1-8.3 6.1-3.8 0-6.7-1.4-7.9-3.9Z" fill="#4D6BFE"/>
        <circle cx="11.8" cy="10.5" r="1.2" fill="#FFFFFF"/>
      `;

    case 'microsoft':
    case 'azure':
    case 'azure-cognitive-services':
      // Authentic 4-color Microsoft window
      return `
        <rect x="4" y="4" width="7.2" height="7.2" rx="0.8" fill="#F25022"/>
        <rect x="12.8" y="4" width="7.2" height="7.2" rx="0.8" fill="#7FBA00"/>
        <rect x="4" y="12.8" width="7.2" height="7.2" rx="0.8" fill="#00A4EF"/>
        <rect x="12.8" y="12.8" width="7.2" height="7.2" rx="0.8" fill="#FFB900"/>
      `;

    case 'xai':
      // Crisp high-contrast diagonal slash-X mark
      return `
        <path d="M4.2 4.8h3.5l4.35 6.15L16.5 4.8h3.35L13.8 12.9l6.3 6.3h-3.5l-4.65-6.45L7.3 19.2H3.9l6.3-8.4L4.2 4.8Z" fill="var(--logo-ink)"/>
      `;

    case 'alibaba':
    case 'qwen':
      // Vibrant teal-to-cobalt hexagonal Q emblem
      return `
        <defs>
          <linearGradient id="q-${uid}" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#0EA5A4"/>
            <stop offset="100%" stop-color="#2563EB"/>
          </linearGradient>
        </defs>
        <path d="M12 3.2 19.4 7.5v9L12 20.8l-7.4-4.3v-9L12 3.2Zm0 3.3L7.5 9.1v5.8l4.5 2.6 4.5-2.6V9.1L12 6.5Z" fill="url(#q-${uid})"/>
        <path d="M14 14.1 19.2 19.3" stroke="url(#q-${uid})" stroke-width="2.4" stroke-linecap="round"/>
      `;

    case 'zhipuai':
    case 'zai':
      // Sharp cobalt Z-prism
      return `
        <path d="M4.5 5.2h15v2.8L9.6 16h9.9v2.8h-15V16l9.9-8H4.5V5.2Z" fill="#2563EB"/>
      `;

    case 'moonshotai':
    case 'kimi':
      // Deep crimson crescent moon + golden star
      return `
        <path d="M15.6 17.2A7 7 0 0 1 8.8 5.1a7.8 7.8 0 1 0 10.4 10.4c-1.1 1-2.3 1.6-3.6 1.7Z" fill="#E11D48"/>
        <path d="M17.3 4.8l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z" fill="#F59E0B"/>
      `;

    case 'minimax':
      // Vibrant coral-rose twin-crest wave M
      return `
        <defs>
          <linearGradient id="mm-${uid}" x1="3" y1="6" x2="21" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#E11D48"/>
            <stop offset="100%" stop-color="#FB7185"/>
          </linearGradient>
        </defs>
        <path d="M3.5 17.5V8.2c0-1.5 1.8-2.2 2.9-1.1L12 12.7l5.6-5.6c1.1-1.1 2.9-.4 2.9 1.1v9.3h-2.8v-5.9L12 17.1l-5.7-5.5v5.9H3.5Z" fill="url(#mm-${uid})"/>
      `;

    case 'amazon':
    case 'amazon-bedrock':
    case 'bedrock':
      // Isometric slate cube + authentic AWS #FF9900 smile arc
      return `
        <path d="M12 3.2 18.8 6.9v7.2L12 17.8 5.2 14.1V6.9L12 3.2Z" fill="none" stroke="var(--logo-ink)" stroke-width="1.75" stroke-linejoin="round"/>
        <path d="M5.2 6.9 12 10.6l6.8-3.7M12 10.6v7.2" stroke="var(--logo-ink)" stroke-width="1.55"/>
        <path d="M5.8 19.3c3.5 1.9 8.9 1.9 12.4 0" fill="none" stroke="#FF9900" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M16.8 18.3l1.9.7-.9 1.8" fill="none" stroke="#FF9900" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'nvidia':
      // Iconic NVIDIA #76B900 geometric eye spiral
      return `
        <path d="M3 12c2.2-4 5.5-6 9-6s6.8 2 9 6c-2.2 4-5.5 6-9 6s-6.8-2-9-6Z" fill="none" stroke="#76B900" stroke-width="2"/>
        <circle cx="12" cy="12" r="3.2" fill="#76B900"/>
      `;

    case 'cohere':
      // Cohere dual-tone forest & warm coral capsules
      return `
        <rect x="3.8" y="6.2" width="11.8" height="5.2" rx="2.6" fill="#39594D"/>
        <rect x="8.4" y="12.6" width="11.8" height="5.2" rx="2.6" fill="#D97757"/>
      `;

    case 'huggingface':
      // Cheerful Hugging Face golden emblem
      return `
        <circle cx="12" cy="12" r="8.4" fill="#FFD21E"/>
        <circle cx="9.1" cy="10.2" r="1.25" fill="#1E293B"/>
        <circle cx="14.9" cy="10.2" r="1.25" fill="#1E293B"/>
        <path d="M8.5 13.8c.9 1.6 2.1 2.4 3.5 2.4s2.6-.8 3.5-2.4" fill="none" stroke="#1E293B" stroke-width="1.7" stroke-linecap="round"/>
      `;

    case 'openrouter':
      // Dual-branch routing arrows
      return `
        <path d="M4 12h5.2l5-4.8h4.8M9.2 12l5 4.8h4.8" fill="none" stroke="#4F46E5" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16.5 4.9 19.6 7.2l-3.1 2.3" fill="none" stroke="#0EA5E9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16.5 14.5 19.6 16.8l-3.1 2.3" fill="none" stroke="#4F46E5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'vercel':
      // Iconic razor equilateral triangle
      return `<path d="M12 4.2 20.5 18.8H3.5L12 4.2Z" fill="var(--logo-ink)"/>`;

    case 'cloudflare-ai-gateway':
    case 'cloudflare-workers-ai':
    case 'cloudflare':
      // Authentic Cloudflare #F38020 cloud wing
      return `
        <path d="M6.8 17h10.8a3.4 3.4 0 0 0 .4-6.8 4.9 4.9 0 0 0-9.4-1.2A3.9 3.9 0 0 0 6.8 17Z" fill="#F38020"/>
      `;

    case 'groq':
      // High-speed orange-vermilion bolt
      return `<path d="M13.4 3.2 5.2 13.2h5.8l-.9 7.6 8.7-10.2h-5.8l.4-7.4Z" fill="#F55036"/>`;

    case 'togetherai':
      // Twin interlocking sky-blue rings
      return `
        <circle cx="9" cy="12" r="4.8" fill="none" stroke="#0284C7" stroke-width="2.2"/>
        <circle cx="15" cy="12" r="4.8" fill="none" stroke="#38BDF8" stroke-width="2.2"/>
      `;

    case 'fireworks-ai':
      // Radiant crimson-orange burst
      return `
        <path d="M12 3.2v17.6M3.2 12h17.6" stroke="#E11D48" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M5.8 5.8 18.2 18.2M18.2 5.8 5.8 18.2" stroke="#F97316" stroke-width="2" stroke-linecap="round"/>
      `;

    case 'deepinfra':
      // Layered teal chevrons
      return `
        <path d="M4.5 8.2 12 4.3l7.5 3.9-7.5 3.9-7.5-3.9Z" fill="#0D9488"/>
        <path d="M4.5 12.8 12 16.7l7.5-3.9M4.5 16.5 12 20.4l7.5-3.9" fill="none" stroke="#14B8A6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'databricks':
      // Authentic #FF3621 stacked diamond planes
      return `
        <path d="M12 3.6 19.8 7.8 12 12 4.2 7.8 12 3.6Z" fill="#FF3621"/>
        <path d="M4.2 12.1 12 16.3l7.8-4.2M4.2 16.1 12 20.3l7.8-4.2" fill="none" stroke="#FF3621" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'stepfun':
      return `<path d="M4 17.8h4.6v-4.1h4.1V9.6h7.3v2.7h-4.5v4.1h-4.1v4.1H4v-2.7Z" fill="#2563EB"/>`;

    case 'thinkingmachines':
      return `
        <path d="M8.5 8.8 11 14.8M15.5 8.8 13 14.8M8.8 7.4h6.4" stroke="#0891B2" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="6.8" cy="7.4" r="2.2" fill="#0891B2"/>
        <circle cx="17.2" cy="7.4" r="2.2" fill="#06B6D4"/>
        <circle cx="12" cy="16.8" r="2.4" fill="#0E7490"/>
      `;

    case 'baidu':
      return `
        <circle cx="7.6" cy="8.5" r="1.8" fill="#2932E1"/>
        <circle cx="12" cy="6.6" r="1.8" fill="#2932E1"/>
        <circle cx="16.4" cy="8.5" r="1.8" fill="#E10600"/>
        <path d="M7.2 14.7c0-2.2 2.1-3.7 4.8-3.7s4.8 1.5 4.8 3.7c0 1.9-1.6 3.1-4.8 3.1s-4.8-1.2-4.8-3.1Z" fill="#2932E1"/>
      `;

    case 'xiaomi':
      return `<path d="M4.5 17.4V6.6h8a3.2 3.2 0 0 1 3.2 3.2v7.6H13v-6.8a1.1 1.1 0 0 0-1.1-1.1H7.2v7.9H4.5Zm4.8-4.8h2.6v4.8H9.3v-4.8Zm7.9-6h2.6v10.8h-2.6V6.6Z" fill="#FF6900"/>`;

    case 'bytedance':
      return `
        <rect x="4.5" y="9.2" width="2.8" height="8.6" rx="1.4" fill="#3C8CFF"/>
        <rect x="8.8" y="6.2" width="2.8" height="11.6" rx="1.4" fill="#00C2B8"/>
        <rect x="13.1" y="10.2" width="2.8" height="7.6" rx="1.4" fill="#3C8CFF"/>
        <rect x="17.4" y="4.8" width="2.8" height="13" rx="1.4" fill="#0052D9"/>
      `;

    case 'tencent':
      return `<path d="M4.2 8.2 19.8 5.2l-5.6 13.6-2.9-6.2-7.1-4.4Z" fill="#0052D9"/>`;

    case 'perplexity':
      return `
        <path d="M12 3.5v17M5.5 7.5l6.5 4.5 6.5-4.5M5.5 16.5l6.5-4.5 6.5 4.5M7 5.5v13M17 5.5v13" stroke="#20808D" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      `;

    case 'allenai':
      return `<path d="M12 4.2 19.6 19h-3.2l-1.6-3.3H9.2L7.6 19H4.4L12 4.2Zm0 5.4-1.7 3.6h3.4L12 9.6Z" fill="#C81E1E"/>`;

    case 'ibm':
      return `
        <path d="M4.5 6.5h15M4.5 9.8h15M4.5 13.1h15M4.5 16.4h15" stroke="#0F62FE" stroke-width="2.1" stroke-linecap="round"/>
      `;

    case 'inclusionai':
      return `
        <circle cx="12" cy="12" r="6.8" fill="none" stroke="#059669" stroke-width="2.2"/>
        <circle cx="12" cy="12" r="2.6" fill="#10B981"/>
      `;

    default:
      return null;
  }
}

const PROVIDER_ACCENTS: Record<string, string> = {
  openrouter: '#4F46E5',
  vercel: '#0F172A',
  'amazon-bedrock': '#FF9900',
  azure: '#0078D4',
  'google-vertex': '#2563EB',
  'cloudflare-ai-gateway': '#F38020',
  databricks: '#FF3621',
  groq: '#F55036',
  togetherai: '#0284C7',
  'fireworks-ai': '#E11D48',
  deepinfra: '#0D9488',
  venice: '#0D9488',
  'nano-gpt': '#1D4ED8',
  kilo: '#334155',
};

export function BrandLogo({ id, size = 22, variant = 'lab' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const key = (id || 'unknown').toLowerCase().trim();
  const meta = getLabMeta(key);
  const accent = variant === 'provider' ? PROVIDER_ACCENTS[key] || meta.color : meta.color;
  const glyph = renderBrandSvg(key, uid);
  const radius = Math.max(5, Math.round(size * 0.28));
  const svgSize = Math.round(size * 0.72);

  return (
    <span
      className={`brand-logo-tile${glyph ? ' has-mark' : ' is-fallback'}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        ...(glyph ? {} : { backgroundColor: accent, color: '#ffffff', borderColor: 'transparent' }),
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
        <span style={{ fontSize: Math.max(8, Math.round(size * 0.4)) }}>{meta.abbr}</span>
      )}
    </span>
  );
}

/**
 * Credible publication & lab source marks for the Daily AI Briefing feed.
 */
export function SourceLogo({ sourceId, size = 20 }: SourceLogoProps) {
  const key = (sourceId || '').toLowerCase();
  if (
    key === 'openai' ||
    key === 'deepmind' ||
    key === 'google-ai' ||
    key === 'huggingface'
  ) {
    return <BrandLogo id={key} size={size} />;
  }

  const radius = Math.max(4, Math.round(size * 0.28));
  const svgSize = Math.round(size * 0.7);

  let mark: { bg?: string; svg: string } | null = null;
  switch (key) {
    case 'hacker-news':
    case 'hacker-news-ai':
      mark = {
        bg: '#FF6600',
        svg: `<path d="M6.8 5.5h2.7l2.5 5.6 2.5-5.6h2.7l-3.9 8.1v5h-2.6v-5L6.8 5.5Z" fill="#FFFFFF"/>`,
      };
      break;
    case 'techcrunch':
      mark = {
        bg: '#0A9E01',
        svg: `<path d="M3.5 7.5h8v2.7h-2.7v6.3H6.1v-6.3H3.5V7.5Zm10.7 0h6.3v2.7h-6.3V7.5Zm0 6.3h6.3v2.7h-6.3v-2.7Zm-2.7-3.1h2.7v5.8h-2.7v-5.8Z" fill="#FFFFFF"/>`,
      };
      break;
    case 'the-verge':
      mark = {
        bg: '#E5127D',
        svg: `<path d="M5 6h3.2l3.8 9.2L15.8 6H19l-5.4 12.5h-3.2L5 6Z" fill="#FFFFFF"/>`,
      };
      break;
    case 'the-decoder':
      mark = {
        bg: '#111827',
        svg: `<path d="M6 5.5h5.8c3.6 0 6.2 2.6 6.2 6.5s-2.6 6.5-6.2 6.5H6v-13Zm2.8 2.6v7.8h2.9c2 0 3.4-1.4 3.4-3.9s-1.4-3.9-3.4-3.9H8.8Z" fill="#F59E0B"/>`,
      };
      break;
    case 'mit-tech-review':
      mark = {
        bg: '#0F172A',
        svg: `<path d="M4.5 7h7.5v2.4H9.4v7.6H7V9.4H4.5V7Z" fill="#FFFFFF"/><path d="M14.2 17 17.8 7h2.4l-3.6 10h-2.4Z" fill="#E11D48"/>`,
      };
      break;
    case 'ars-technica':
      mark = {
        bg: '#FF4E00',
        svg: `<path d="M5.5 16.5 12 6l6.5 10.5h-3.1L12 10.8l-3.4 5.7H5.5Z" fill="#FFFFFF"/>`,
      };
      break;
    case 'simon-willison':
      mark = {
        bg: '#0D9488',
        svg: `<path d="M5.5 8.5 9.8 12l-4.3 3.5M11.8 15.5h6.7" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
      };
      break;
    case 'lobsters':
      mark = {
        bg: '#AC130D',
        svg: `<path d="M7.5 5.5h2.9v10.2h6.4v2.8H7.5v-13Z" fill="#FFFFFF"/>`,
      };
      break;
    default:
      mark = {
        bg: '#334155',
        svg: `<circle cx="12" cy="12" r="5" fill="#FFFFFF"/>`,
      };
  }

  return (
    <span
      className="brand-logo-tile is-source"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: mark.bg,
        borderColor: 'transparent',
      }}
      aria-hidden="true"
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        dangerouslySetInnerHTML={{ __html: mark.svg }}
      />
    </span>
  );
}
