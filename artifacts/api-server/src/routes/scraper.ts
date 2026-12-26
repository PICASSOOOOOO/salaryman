import { Router, type Request, type Response } from "express";
import { attrOf, findAll, findFirst, parseHtml, removeAll, tagOf, textOf, type HtmlNode } from "../lib/html-query";
import { safeFetch } from "../lib/site-proxy";

const router = Router();

function requireAuth(req: Request, res: Response): req is Request & { user: Express.User } {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return false;
  }
  return true;
}

const OEMBED_ENDPOINTS: Record<string, string> = {
  "tiktok.com": "https://www.tiktok.com/oembed",
  "youtube.com": "https://www.youtube.com/oembed",
  "youtu.be": "https://www.youtube.com/oembed",
  "twitter.com": "https://publish.twitter.com/oembed",
  "x.com": "https://publish.twitter.com/oembed",
  "instagram.com": "https://api.instagram.com/oembed",
  "vimeo.com": "https://vimeo.com/api/oembed.json",
  "spotify.com": "https://open.spotify.com/oembed",
  "soundcloud.com": "https://soundcloud.com/oembed",
  "reddit.com": "https://www.reddit.com/oembed",
};

function getOembedEndpoint(url: string): string | null {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    for (const [domain, endpoint] of Object.entries(OEMBED_ENDPOINTS)) {
      if (hostname === domain || hostname.endsWith("." + domain)) {
        return endpoint;
      }
    }
  } catch {}
  return null;
}

function isSocialMediaUrl(url: string): boolean {
  return getOembedEndpoint(url) !== null;
}

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeScraperUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
    for (const key of [...url.searchParams.keys()]) {
      if (/token|key|secret|auth|session|password|code|email/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchOembed(url: string): Promise<any> {
  const endpoint = getOembedEndpoint(url);
  if (!endpoint) return null;

  const oembedUrl = `${endpoint}?url=${encodeURIComponent(url)}&format=json`;
  const resp = await safeFetch(oembedUrl, {
    headers: { "User-Agent": "Salaryman/1.0 (Content Extractor)", Accept: "application/json" },
    timeoutMs: 10_000,
    maxResponseBytes: 200_000,
  });

  if (resp.status < 200 || resp.status >= 300) return null;
  return JSON.parse(resp.body.toString("utf8"));
}

async function fetchAndParsePage(url: string): Promise<{
  title: string;
  description: string;
  content: string;
  author: string;
  image: string;
  siteName: string;
  publishedDate: string;
  links: { text: string; href: string }[];
  headings: string[];
}> {
  const resp = await safeFetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; Salaryman/1.0; +https://salaryman.app)",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
    timeoutMs: 15_000,
    maxResponseBytes: 2_000_000,
  });

  if (resp.status < 200 || resp.status >= 300) {
    throw new Error("fetch_failed");
  }

  const contentType = resp.headers.get("content-type") || "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
    const text = resp.body.toString("utf8");
    return {
      title: new URL(url).hostname,
      description: "",
      content: text.slice(0, 50000),
      author: "",
      image: "",
      siteName: "",
      publishedDate: "",
      links: [],
      headings: [],
    };
  }

  const html = resp.body.toString("utf8");
  const page = parseHtml(html);
  const attr = (selector: string, name: string) => attrOf(findFirst(page, selector), name);
  const text1 = (selector: string) => textOf(findFirst(page, selector));

  removeAll(page, "script, style, noscript, iframe, svg, nav, footer, header, [role='navigation'], [role='banner']");
  removeAll(page, ".sidebar, .nav, .menu, .footer, .header, .ad, .ads, .advertisement, .cookie, .popup, .modal");

  const title =
    attr('meta[property="og:title"]', "content") ||
    text1("title") ||
    text1("h1") ||
    "";

  const description =
    attr('meta[property="og:description"]', "content") ||
    attr('meta[name="description"]', "content") ||
    "";

  const author =
    attr('meta[name="author"]', "content") ||
    attr('meta[property="article:author"]', "content") ||
    text1('[rel="author"]') ||
    "";

  const image =
    attr('meta[property="og:image"]', "content") ||
    attr('meta[name="twitter:image"]', "content") ||
    "";

  const siteName =
    attr('meta[property="og:site_name"]', "content") ||
    "";

  const publishedDate =
    attr('meta[property="article:published_time"]', "content") ||
    attr("time", "datetime") ||
    "";

  const headings: string[] = [];
  findAll(page, "h1, h2, h3").forEach((el) => {
    const text = textOf(el);
    if (text && text.length < 200) headings.push(text);
  });

  const links: { text: string; href: string }[] = [];
  findAll(page, "article a, main a, .content a, .post a, .entry a").forEach((el) => {
    const href = attrOf(el, "href");
    const text = textOf(el);
    if (href && text && text.length > 2 && text.length < 200) {
      try {
        const fullUrl = new URL(href, url).href;
        if (fullUrl.startsWith("http")) {
          links.push({ text, href: fullUrl });
        }
      } catch {}
    }
  });

  const contentSelectors = [
    "article",
    '[role="main"]',
    "main",
    ".post-content",
    ".entry-content",
    ".article-content",
    ".content",
    ".post-body",
    "#content",
    ".prose",
  ];

  let contentEl: HtmlNode | null = null;
  for (const sel of contentSelectors) {
    const el = findFirst(page, sel);
    if (el && textOf(el).length > 100) {
      contentEl = el;
      break;
    }
  }

  if (!contentEl) {
    contentEl = findFirst(page, "body") ?? page;
  }

  const blocks: string[] = [];
  findAll(contentEl, "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th, figcaption, dt, dd").forEach((el) => {
    const tag = tagOf(el);
    let text = textOf(el);
    if (!text || text.length < 3) return;

    text = text.replace(/\s+/g, " ");

    if (tag.startsWith("h")) {
      const level = parseInt(tag[1]) || 1;
      blocks.push("#".repeat(level) + " " + text);
    } else if (tag === "blockquote") {
      blocks.push("> " + text);
    } else if (tag === "li") {
      blocks.push("- " + text);
    } else if (tag === "pre") {
      blocks.push("```\n" + text + "\n```");
    } else {
      blocks.push(text);
    }
  });

  const content = blocks
    .filter((b, i, arr) => arr.indexOf(b) === i)
    .join("\n\n")
    .slice(0, 50000);

  return {
    title: title.slice(0, 500),
    description: description.slice(0, 1000),
    content,
    author,
    image,
    siteName,
    publishedDate,
    links: links.slice(0, 50),
    headings: headings.slice(0, 30),
  };
}

router.post("/scraper/extract", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const { url } = req.body;

  if (!url || typeof url !== "string") {
    return res.status(400).json({ error: "url required" });
  }

  if (!isValidUrl(url)) {
    return res.status(400).json({ error: "Invalid URL — must start with http:// or https://" });
  }

  const normalizedUrl = normalizeScraperUrl(url);
  if (!normalizedUrl) return res.status(400).json({ error: "Invalid URL" });

  try {
    if (isSocialMediaUrl(normalizedUrl)) {
      const oembed = await fetchOembed(normalizedUrl);
      if (oembed) {
        return res.json({
          source: "oembed",
          url: normalizedUrl,
          title: oembed.title || "",
          author: oembed.author_name || "",
          authorUrl: oembed.author_url || "",
          description: oembed.title || "",
          content: oembed.title || "",
          thumbnail: oembed.thumbnail_url || "",
          html: oembed.html || "",
          provider: oembed.provider_name || "",
          providerUrl: oembed.provider_url || "",
          type: oembed.type || "rich",
        });
      }
    }

    const data = await fetchAndParsePage(normalizedUrl);
    return res.json({
      source: "scrape",
      url: normalizedUrl,
      ...data,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message === "timeout" || message.toLowerCase().includes("timeout") || message.toLowerCase().includes("abort")) {
      return res.status(408).json({ error: "Request timed out — site may be blocking automated access" });
    }
    return res.status(502).json({ error: "Could not safely retrieve that page" });
  }
});

router.post("/scraper/batch", async (req: Request, res: Response) => {
  if (!requireAuth(req, res)) return;
  const { urls } = req.body;

  if (!Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ error: "urls array required" });
  }

  if (urls.length > 10) {
    return res.status(400).json({ error: "Maximum 10 URLs per batch" });
  }

  const results = await Promise.allSettled(
    urls.filter((u: string) => typeof u === "string" && isValidUrl(u)).map(async (inputUrl: string) => {
      try {
        const url = normalizeScraperUrl(inputUrl);
        if (!url) return { source: "error" as const, url: "", error: "Invalid URL" };
        if (isSocialMediaUrl(url)) {
          const oembed = await fetchOembed(url);
          if (oembed) {
            return {
              source: "oembed" as const,
              url,
              title: oembed.title || "",
              author: oembed.author_name || "",
              content: oembed.title || "",
              thumbnail: oembed.thumbnail_url || "",
              provider: oembed.provider_name || "",
            };
          }
        }
        const data = await fetchAndParsePage(url);
        return { source: "scrape" as const, url, ...data };
      } catch {
        return { source: "error" as const, url: inputUrl, error: "Could not safely retrieve that page" };
      }
    })
  );

  const items = results.map(r => r.status === "fulfilled" ? r.value : { source: "error", error: "failed" });
  return res.json({ results: items });
});

export default router;
