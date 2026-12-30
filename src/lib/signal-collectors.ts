import crypto from "node:crypto";
import {
  computeSignalFingerprint,
  type RealWorldSignal,
  type SignalCategory,
} from "./signal-store";

const CATEGORY_KEYWORDS: Record<SignalCategory, RegExp> = {
  "Outage & Scaling":
    /\b(outage|incident|postmortem|downtime|latency|scale|scaling|rate limit|ddos|database|postgres|redis|kafka|queue|distributed|cluster|failover|memory leak|bug|crash)\b/i,
  "AI & Models":
    /\b(ai|llm|gpt|claude|gemini|model|inference|agent|rag|vector|embedding|eval|hallucination|token|transformer|gpu|cuda|openai|anthropic|deepmind|sarvam)\b/i,
  "Leadership & Updates":
    /\b(ceo|founder|cto|announces|announced|statement|release|update|launch|roadmap|open[- ]source|acquires|acquired|partnership|policy|says|explains)\b/i,
  "Product & Infra":
    /\b(api|sdk|cloud|cloudflare|aws|azure|gcp|github|stripe|vercel|docker|kubernetes|browser|security|compiler|rust|go|typescript|edge|cdn)\b/i,
};

function classifySignal(text: string): { category: SignalCategory; tags: string[] } {
  const tags: string[] = [];
  let category: SignalCategory = "Product & Infra";

  for (const [cat, regex] of Object.entries(CATEGORY_KEYWORDS) as [
    SignalCategory,
    RegExp,
  ][]) {
    const matches = text.match(new RegExp(regex.source, "gi"));
    if (matches && matches.length > 0) {
      if (category === "Product & Infra") category = cat;
      for (const m of matches) {
        const clean = m.toLowerCase();
        if (!tags.includes(clean)) tags.push(clean);
      }
    }
  }

  return { category, tags: tags.slice(0, 5) };
}

function stripHtml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(
  xml: string,
  sourceName: string,
  limit = 10
): RealWorldSignal[] {
  const items: RealWorldSignal[] = [];
  const itemMatches = xml.match(/<(item|entry)[\s\S]*?<\/(item|entry)>/gi) ?? [];

  for (const raw of itemMatches.slice(0, limit)) {
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkHrefMatch = raw.match(/<link[^>]*href=["']([^"']+)["']/i);
    const linkBodyMatch = raw.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch =
      raw.match(/<description[^>]*>([\s\S]*?)<\/description>/i) ||
      raw.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i) ||
      raw.match(/<content[^>]*>([\s\S]*?)<\/content>/i);
    const dateMatch =
      raw.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) ||
      raw.match(/<published[^>]*>([\s\S]*?)<\/published>/i) ||
      raw.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i);
    const authorMatch = raw.match(/<author[^>]*>([\s\S]*?)<\/author>/i);

    const title = titleMatch ? stripHtml(titleMatch[1]) : "";
    const url = (linkHrefMatch?.[1] || (linkBodyMatch ? stripHtml(linkBodyMatch[1]) : "")).trim();
    if (!title || !url || !url.startsWith("http")) continue;

    const summary = descMatch ? stripHtml(descMatch[1]).slice(0, 260) : title;
    const { category, tags } = classifySignal(`${title} ${summary}`);
    const parsedDate = dateMatch ? new Date(stripHtml(dateMatch[1])) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    items.push({
      id: `sig-${crypto.randomBytes(4).toString("hex")}`,
      fingerprint: computeSignalFingerprint(title, url),
      title,
      url,
      source: sourceName,
      author: authorMatch ? stripHtml(authorMatch[1]).slice(0, 60) : undefined,
      summary,
      category,
      tags,
      publishedAt,
      collectedAt: new Date().toISOString(),
      usedForKitIds: [],
    });
  }

  return items;
}

/** Tool 1: Live Hacker News Engineering & Tech Stories (Algolia API, no key required) */
async function collectHackerNews(): Promise<RealWorldSignal[]> {
  try {
    const query = encodeURIComponent(
      "outage OR architecture OR scaling OR AI OR LLM OR database OR distributed OR launch OR API"
    );
    const url = `https://hn.algolia.com/api/v1/search?query=${query}&tags=story&hitsPerPage=16`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": "Vellum-Signal-Radar/1.0" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];

    return hits
      .filter((h: { title?: string; url?: string }) => h?.title && h?.url)
      .map((h: {
        title: string;
        url: string;
        author?: string;
        points?: number;
        created_at?: string;
        story_text?: string;
      }) => {
        const title = h.title.trim();
        const summary = h.story_text
          ? stripHtml(h.story_text).slice(0, 260)
          : `Trending engineering story on Hacker News (${h.points ?? 0} points) by ${h.author ?? "community"}.`;
        const { category, tags } = classifySignal(`${title} ${summary}`);
        return {
          id: `sig-${crypto.randomBytes(4).toString("hex")}`,
          fingerprint: computeSignalFingerprint(title, h.url),
          title,
          url: h.url,
          source: "Hacker News",
          author: h.author,
          summary,
          category,
          tags,
          publishedAt: h.created_at || new Date().toISOString(),
          collectedAt: new Date().toISOString(),
          points: h.points,
          usedForKitIds: [],
        } satisfies RealWorldSignal;
      });
  } catch {
    return [];
  }
}

/** Tool 2: Live RSS Feeds (Engineering Blogs, Incidents & Product News — zero keys required) */
const RSS_FEEDS: { name: string; url: string }[] = [
  { name: "Cloudflare Blog", url: "https://blog.cloudflare.com/rss/" },
  { name: "GitHub Blog", url: "https://github.blog/feed/" },
  { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/technology-lab" },
  { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
];

async function collectRssFeed(source: { name: string; url: string }): Promise<RealWorldSignal[]> {
  try {
    const res = await fetch(source.url, {
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": "Vellum-Signal-Radar/1.0" },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, source.name, 8);
  } catch {
    return [];
  }
}

export async function collectAllLiveSignals(): Promise<{
  collected: RealWorldSignal[];
  sources: { name: string; count: number }[];
}> {
  const [hn, ...rssResults] = await Promise.all([
    collectHackerNews(),
    ...RSS_FEEDS.map((feed) => collectRssFeed(feed)),
  ]);

  const sources: { name: string; count: number }[] = [
    { name: "Hacker News", count: hn.length },
    ...RSS_FEEDS.map((f, i) => ({ name: f.name, count: rssResults[i].length })),
  ];

  const collected = [...hn, ...rssResults.flat()];
  return { collected, sources };
}
