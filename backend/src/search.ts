export interface OfficialWebResult {
  title: string;
  link: string;
  snippet: string;
  domain: string;
}

const OFFICIAL_PK_DOMAINS = [
  'pakistancode.gov.pk',
  'pitb.gov.pk',
  'punjablaws.gov.pk',
  'sindhlaws.gov.pk',
  'kpcode.kp.gov.pk',
  'balochistanlaws.gov.pk',
  'fja.gov.pk',
  'laja.gov.pk',
  'na.gov.pk',
  'fbr.gov.pk',
  'nadra.gov.pk',
  'secp.gov.pk',
  'mohtasib.gov.pk',
  'fia.gov.pk',
  'dgip.gov.pk',
  'pakistan.gov.pk',
];

const SITE_FILTER = OFFICIAL_PK_DOMAINS.map((d) => `site:${d}`).join(' OR ');

interface CacheEntry {
  expiresAt: number;
  results: OfficialWebResult[];
}
const searchCache = new Map<string, CacheEntry>();

function extractAllowedDomain(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const matched = OFFICIAL_PK_DOMAINS.find((d) => host === d || host.endsWith(`.${d}`));
    return matched ? host : null;
  } catch {
    return null;
  }
}

export function isOfficialSearchConfigured(): boolean {
  const key = process.env.SERPAPI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_SERPAPI_API_KEY');
}

export async function searchOfficialPakistanSources(query: string, jurisdiction?: string): Promise<{
  available: boolean;
  results: OfficialWebResult[];
  note: string;
}> {
  const apiKey = process.env.SERPAPI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_SERPAPI_API_KEY') {
    return {
      available: false,
      results: [],
      note: 'Live official portal search (SERPAPI_API_KEY) is not configured; using curated local legal corpus.',
    };
  }

  const cleanQ = query.trim().slice(0, 180);
  if (!cleanQ) {
    return { available: true, results: [], note: 'Empty query.' };
  }

  const jurHint = jurisdiction && jurisdiction !== 'All' ? ` ${jurisdiction}` : '';
  const cacheKey = `${cleanQ.toLowerCase()}::${jurHint.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      available: true,
      results: cached.results,
      note: 'Official Pakistan portal results (cached).',
    };
  }

  const fullQuery = `${cleanQ}${jurHint} (${SITE_FILTER})`;
  const endpoint = new URL('https://serpapi.com/search.json');
  endpoint.searchParams.set('engine', 'google');
  endpoint.searchParams.set('q', fullQuery);
  endpoint.searchParams.set('num', '5');
  endpoint.searchParams.set('gl', 'pk');
  endpoint.searchParams.set('hl', 'en');
  endpoint.searchParams.set('api_key', apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(endpoint.toString(), {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        available: false,
        results: [],
        note: `Official portal web lookup temporarily unavailable (HTTP ${res.status}); local legal corpus remains active.`,
      };
    }
    const data = (await res.json()) as {
      organic_results?: Array<{ title?: string; link?: string; snippet?: string }>;
      error?: string;
    };
    if (data.error) {
      return {
        available: false,
        results: [],
        note: 'Official portal lookup returned a service notice; using local curated legal corpus.',
      };
    }

    const filtered: OfficialWebResult[] = [];
    for (const item of data.organic_results || []) {
      if (!item.link || !item.title) continue;
      const domain = extractAllowedDomain(item.link);
      if (!domain) continue;
      filtered.push({
        title: String(item.title),
        link: String(item.link),
        snippet: String(item.snippet || ''),
        domain,
      });
      if (filtered.length >= 5) break;
    }

    if (searchCache.size > 100) {
      searchCache.clear();
    }
    searchCache.set(cacheKey, {
      expiresAt: Date.now() + 10 * 60 * 1000,
      results: filtered,
    });

    return {
      available: true,
      results: filtered,
      note:
        filtered.length > 0
          ? `Found ${filtered.length} official Pakistan gov.pk reference(s).`
          : 'No additional gov.pk web pages matched; verify against the curated local sources.',
    };
  } catch {
    return {
      available: false,
      results: [],
      note: 'Official portal web search timed out or offline; falling back cleanly to curated local corpus.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
