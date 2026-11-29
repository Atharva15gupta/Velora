const CRAWL_TIMEOUT_MS = 60_000;
const CRAWL_CONCURRENCY = 3;

/**
 * Fetch a page as markdown through Jina Reader. Returns null when the page
 * couldn't be read, so error pages never end up in the knowledge base.
 */
export const crawlPage = async (url: string) => {
  try {
    const headers: Record<string, string> = {
      "X-Engine": "cf-browser-rendering",
      "X-Return-Format": "markdown",
    };

    if (process.env.JINA_API_KEY) {
      headers.Authorization = `Bearer ${process.env.JINA_API_KEY}`;
    }

    const encodedUrl = encodeURIComponent(url);
    const response = await fetch(`https://r.jina.ai/${encodedUrl}`, {
      headers,
      signal: AbortSignal.timeout(CRAWL_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(`Crawl failed for ${url}: HTTP ${response.status}`);
      return null;
    }

    const markdown = (await response.text()).trim();
    return markdown || null;
  } catch (error) {
    console.error(`Error crawling page ${url}:`, error);
    return null;
  }
};

type CrawlResultItem = {
  page: string;
  content: string;
};

type CrawlResult = CrawlResultItem[];

export const crawlWebsitePages = async (
  domain: string,
  paths?: string[]
): Promise<CrawlResult> => {
  const hasProtocol =
    domain.startsWith("http://") || domain.startsWith("https://");
  const baseUrl = hasProtocol ? domain : `https://${domain}`;
  const trimmedBaseUrl = baseUrl.replace(/\/+$/, "");

  const allPaths = (paths && paths.length > 0 ? paths : []).concat("/");
  const uniquePaths = Array.from(
    new Set(
      allPaths.map((path) =>
        path === "/" ? "/" : path.startsWith("/") ? path : `/${path}`,
      ),
    ),
  );

  const results: CrawlResult = [];

  // Crawl a few pages at a time instead of strictly one after another.
  for (let i = 0; i < uniquePaths.length; i += CRAWL_CONCURRENCY) {
    const batch = uniquePaths.slice(i, i + CRAWL_CONCURRENCY);
    const contents = await Promise.all(
      batch.map((path) =>
        crawlPage(path === "/" ? trimmedBaseUrl : `${trimmedBaseUrl}${path}`),
      ),
    );

    batch.forEach((page, index) => {
      const content = contents[index];
      if (content) results.push({ page, content });
    });
  }

  return results;
};
