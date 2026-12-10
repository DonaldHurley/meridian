import crypto from 'node:crypto';
import type { NewsItemRecord } from '../../types.js';

interface FeedDef {
  source_id: string;
  source_name: string;
  url: string;
  type: 'rss' | 'hn' | 'lobsters';
  defaultCategory: 'official' | 'news' | 'rumour';
  requireAiKeyword?: boolean;
  maxItems: number;
}

const FEEDS: FeedDef[] = [
  {
    source_id: 'openai',
    source_name: 'OpenAI News',
    url: 'https://openai.com/news/rss.xml',
    type: 'rss',
    defaultCategory: 'official',
    maxItems: 6,
  },
  {
    source_id: 'deepmind',
    source_name: 'Google DeepMind',
    url: 'https://deepmind.google/blog/rss.xml',
    type: 'rss',
    defaultCategory: 'official',
    maxItems: 6,
  },
  {
    source_id: 'google-ai',
    source_name: 'Google AI Blog',
    url: 'https://blog.google/technology/ai/rss/',
    type: 'rss',
    defaultCategory: 'official',
    maxItems: 6,
  },
  {
    source_id: 'huggingface',
    source_name: 'Hugging Face',
    url: 'https://huggingface.co/blog/feed.xml',
    type: 'rss',
    defaultCategory: 'official',
    maxItems: 5,
  },
  {
    source_id: 'the-decoder',
    source_name: 'The Decoder',
    url: 'https://the-decoder.com/feed/',
    type: 'rss',
    defaultCategory: 'news',
    maxItems: 8,
  },
  {
    source_id: 'the-verge',
    source_name: 'The Verge AI',
    url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml',
    type: 'rss',
    defaultCategory: 'news',
    requireAiKeyword: true,
    maxItems: 7,
  },
  {
    source_id: 'techcrunch',
    source_name: 'TechCrunch AI',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    type: 'rss',
    defaultCategory: 'news',
    maxItems: 7,
  },
  {
    source_id: 'mit-tech-review',
    source_name: 'MIT Tech Review',
    url: 'https://www.technologyreview.com/feed/',
    type: 'rss',
    defaultCategory: 'news',
    requireAiKeyword: true,
    maxItems: 5,
  },
  {
    source_id: 'ars-technica',
    source_name: 'Ars Technica',
    url: 'https://feeds.arstechnica.com/arstechnica/technology-lab',
    type: 'rss',
    defaultCategory: 'news',
    requireAiKeyword: true,
    maxItems: 5,
  },
  {
    source_id: 'simon-willison',
    source_name: 'Simon Willison',
    url: 'https://simonwillison.net/atom/everything/',
    type: 'rss',
    defaultCategory: 'news',
    requireAiKeyword: true,
    maxItems: 5,
  },
  {
    source_id: 'hacker-news',
    source_name: 'Hacker News',
    url: 'https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>45&hitsPerPage=35&query=LLM',
    type: 'hn',
    defaultCategory: 'rumour',
    requireAiKeyword: true,
    maxItems: 7,
  },
  {
    source_id: 'hacker-news-ai',
    source_name: 'Hacker News',
    url: 'https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>60&hitsPerPage=35&query=OpenAI%20Anthropic%20Gemini%20Claude',
    type: 'hn',
    defaultCategory: 'rumour',
    requireAiKeyword: true,
    maxItems: 7,
  },
  {
    source_id: 'lobsters',
    source_name: 'Lobsters AI',
    url: 'https://lobste.rs/t/ai.json',
    type: 'lobsters',
    defaultCategory: 'rumour',
    requireAiKeyword: true,
    maxItems: 6,
  },
];

const AI_KEYWORD_RE =
  /\b(ai|artificial intelligence|llm|llms|gpt(?:-\d|\s)|claude|gemini|deepseek|qwen|llama|mistral|openai|anthropic|deepmind|nvidia|xai|grok|kimi|moonshot|glm|minimax|open weights|weights|reasoning model|inference|benchmark|coding agent|ai agent|transformer|diffusion|chatgpt|copilot|cursor|perplexity|hugging face|token|neural|foundation model|frontier model|vllm|ollama|gemma|muse)\b/i;

const RUMOUR_SIGNAL_RE =
  /\b(reportedly|rumor|rumour|leak|leaked|internal model|sources say|unreleased|stealth|spotted|testing|allegedly|speculation|mystery model|insider|secret|planning to|preparing to|preview|upcoming|next-gen|early access|benchmark leak|checkpoint)\b/i;

const LAB_DETECTORS: Array<[string, RegExp]> = [
  ['openai', /\b(openai|chatgpt|gpt-\d|sora|astra|codex)\b/i],
  ['anthropic', /\b(anthropic|claude|fable|opus|sonnet|haiku)\b/i],
  ['google', /\b(google|deepmind|gemini|gemma|nano banana|vertex)\b/i],
  ['meta', /\b(meta ai|llama(?!\.cpp|-server)|muse ember|muse wonder|muse spark)\b/i],
  ['nvidia', /\b(nvidia|cuda|blackwell|rubin|nemotron)\b/i],
  ['deepseek', /\b(deepseek)\b/i],
  ['xai', /\b(xai|grok)\b/i],
  ['alibaba', /\b(qwen|alibaba)\b/i],
  ['mistral', /\b(mistral|mixtral|codestral)\b/i],
  ['moonshotai', /\b(moonshot ai|kimi)\b/i],
  ['zhipuai', /\b(zhipu|glm-|z\.ai)\b/i],
  ['minimax', /\b(minimax)\b/i],
  ['amazon', /\b(amazon|aws|bedrock|nova)\b/i],
  ['microsoft', /\b(microsoft|azure|copilot|phi-\d)\b/i],
];

function decodeEntities(raw: string): string {
  return raw
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…');
}

function decodeHtml(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Decode entities first (handles Atom escaped &lt;img&gt; / &lt;p&gt;), then strip HTML tags, then decode any residual entities
  const decodedOnce = decodeEntities(unwrapped);
  const stripped = decodedOnce
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped)
    .replace(/\s+/g, ' ')
    .trim();
}

function detectLabs(text: string): string[] {
  const found: string[] = [];
  for (const [lab, re] of LAB_DETECTORS) {
    if (re.test(text)) found.push(lab);
  }
  return found.slice(0, 3);
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeHtml(m[1]) : '';
}

function extractLink(block: string): string {
  // Atom <link href="..." rel="alternate" /> or <link href="..." />
  const atomAlt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i);
  if (atomAlt) return atomAlt[1].trim();
  const atomHref = block.match(/<link[^>]*href=["']([^"']+)["']/i);
  if (atomHref) return atomHref[1].trim();
  // RSS <link>...</link>
  const rssLink = extractTag(block, 'link');
  if (rssLink) return rssLink;
  const guid = extractTag(block, 'guid');
  return guid.startsWith('http') ? guid : '';
}

function parseDateIso(raw: string): string {
  if (!raw) return new Date().toISOString();
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return new Date().toISOString();
  return new Date(ms).toISOString();
}

function parseRssOrAtom(xml: string, feed: FeedDef, syncedAt: string): NewsItemRecord[] {
  const isAtom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml);
  const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) || [];
  const items: NewsItemRecord[] = [];

  for (const block of blocks) {
    if (items.length >= feed.maxItems) break;
    const title = extractTag(block, 'title');
    const url = extractLink(block);
    if (!title || !url || !url.startsWith('http')) continue;
    // Skip automated package version-bump notices (e.g. "datasette-llama-server 0.1a0")
    if (/^[a-z0-9][a-z0-9._-]+\s+v?\d+\.\d+(?:\.\d+)?[a-z0-9.-]*$/i.test(title)) continue;

    let rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content');
    rawDesc = rawDesc
      .replace(/The post .*? appeared first on .*?\.?$/i, '')
      .replace(/Continue reading.*$/i, '')
      .trim();
    if (rawDesc.toLowerCase().startsWith(title.toLowerCase())) {
      rawDesc = rawDesc.slice(title.length).replace(/^[\s:—–-]+/, '').trim();
    }
    const summary =
      rawDesc.length > 215
        ? `${rawDesc.slice(0, 215).replace(/\s+\S*$/, '')}…`
        : rawDesc;

    const combined = `${title} ${summary}`;
    if (feed.requireAiKeyword && !AI_KEYWORD_RE.test(combined)) continue;

    const dateStr =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');

    let category: NewsItemRecord['category'] = feed.defaultCategory;
    if (category === 'news' && RUMOUR_SIGNAL_RE.test(combined)) {
      category = 'rumour';
    }

    const id = crypto.createHash('sha1').update(url.split('?')[0]).digest('hex').slice(0, 16);
    items.push({
      id,
      title: title.slice(0, 180),
      url,
      discussion_url: null,
      source_id: feed.source_id,
      source_name: feed.source_name,
      category,
      summary: summary || null,
      published_at: parseDateIso(dateStr),
      points: null,
      comments: null,
      mentioned_labs: detectLabs(combined),
      synced_at: syncedAt,
    });
  }

  return items;
}

async function fetchOneFeed(feed: FeedDef, syncedAt: string): Promise<NewsItemRecord[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Meridian-AI-Index/1.0 (+https://github.com/DonaldHurley/meridian)',
        Accept: 'application/rss+xml, application/atom+xml, application/json, text/xml, */*',
      },
    });
    if (!res.ok) return [];

    if (feed.type === 'hn') {
      const json = (await res.json()) as {
        hits?: Array<{
          objectID: string;
          title?: string;
          url?: string;
          points?: number;
          num_comments?: number;
          created_at?: string;
        }>;
      };
      const out: NewsItemRecord[] = [];
      for (const h of json.hits || []) {
        if (out.length >= feed.maxItems) break;
        const title = (h.title || '').trim();
        if (!title || !AI_KEYWORD_RE.test(title)) continue;
        const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
        const discussionUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
        const id = crypto.createHash('sha1').update(url.split('?')[0]).digest('hex').slice(0, 16);
        out.push({
          id,
          title: title.slice(0, 180),
          url,
          discussion_url: discussionUrl,
          source_id: 'hacker-news',
          source_name: 'Hacker News',
          category: 'rumour',
          summary: null,
          published_at: parseDateIso(h.created_at || ''),
          points: h.points ?? null,
          comments: h.num_comments ?? null,
          mentioned_labs: detectLabs(title),
          synced_at: syncedAt,
        });
      }
      return out;
    }

    if (feed.type === 'lobsters') {
      const arr = (await res.json()) as Array<{
        short_id: string;
        title?: string;
        url?: string;
        comments_url?: string;
        score?: number;
        comment_count?: number;
        created_at?: string;
      }>;
      const out: NewsItemRecord[] = [];
      for (const h of Array.isArray(arr) ? arr : []) {
        if (out.length >= feed.maxItems) break;
        const title = (h.title || '').trim();
        if (!title || !AI_KEYWORD_RE.test(title)) continue;
        const url = h.url || h.comments_url || '';
        if (!url) continue;
        const id = crypto.createHash('sha1').update(url.split('?')[0]).digest('hex').slice(0, 16);
        out.push({
          id,
          title: title.slice(0, 180),
          url,
          discussion_url: h.comments_url || null,
          source_id: 'lobsters',
          source_name: 'Lobsters AI',
          category: 'rumour',
          summary: null,
          published_at: parseDateIso(h.created_at || ''),
          points: h.score ?? null,
          comments: h.comment_count ?? null,
          mentioned_labs: detectLabs(title),
          synced_at: syncedAt,
        });
      }
      return out;
    }

    const xml = await res.text();
    return parseRssOrAtom(xml, feed, syncedAt);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDailyAiNews(syncedAt: string): Promise<{
  items: NewsItemRecord[];
  sourcesOk: number;
}> {
  const settled = await Promise.all(FEEDS.map((f) => fetchOneFeed(f, syncedAt)));
  let sourcesOk = 0;
  const dedup = new Map<string, NewsItemRecord>();
  const seenTitles = new Set<string>();

  for (const batch of settled) {
    if (batch.length > 0) sourcesOk++;
    for (const item of batch) {
      const titleKey = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48);
      if (dedup.has(item.id) || seenTitles.has(titleKey)) continue;
      dedup.set(item.id, item);
      seenTitles.add(titleKey);
    }
  }

  const items = Array.from(dedup.values())
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, 65);

  return { items, sourcesOk };
}
