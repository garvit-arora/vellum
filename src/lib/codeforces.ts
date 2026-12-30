import fs from "node:fs";
import path from "node:path";

const CF_DIR = path.join(process.cwd(), ".data");
const CF_ARCHIVE_PATH = path.join(CF_DIR, "codeforces-archive.json");

export interface CodeforcesProblem {
  id: string; // e.g. "1985D"
  contestId: number;
  index: string;
  name: string;
  rating: number;
  tags: string[];
  url: string;
}

const FALLBACK_CF_BANK: CodeforcesProblem[] = [
  { id: "1840D", contestId: 1840, index: "D", name: "Wooden Toy Festival", rating: 1400, tags: ["binary search", "greedy", "sortings"], url: "https://codeforces.com/problemset/problem/1840/D" },
  { id: "1791G2", contestId: 1791, index: "G2", name: "Teleporters (Hard Version)", rating: 1500, tags: ["binary search", "greedy", "sortings"], url: "https://codeforces.com/problemset/problem/1791/G2" },
  { id: "1927E", contestId: 1927, index: "E", name: "Klever Permutation", rating: 1400, tags: ["constructive algorithms", "two pointers"], url: "https://codeforces.com/problemset/problem/1927/E" },
  { id: "1872E", contestId: 1872, index: "E", name: "Data Structures Fan", rating: 1500, tags: ["bitmasks", "data structures"], url: "https://codeforces.com/problemset/problem/1872/E" },
  { id: "1626C", contestId: 1626, index: "C", name: "Monsters And Spells", rating: 1700, tags: ["binary search", "dp", "greedy"], url: "https://codeforces.com/problemset/problem/1626/C" },
  { id: "1742G", contestId: 1742, index: "G", name: "Orray", rating: 1500, tags: ["bitmasks", "brute force", "greedy"], url: "https://codeforces.com/problemset/problem/1742/G" },
  { id: "1914D", contestId: 1914, index: "D", name: "Three Activities", rating: 1200, tags: ["dp", "greedy", "sortings"], url: "https://codeforces.com/problemset/problem/1914/D" },
  { id: "1857D", contestId: 1857, index: "D", name: "Strong Vertices", rating: 1300, tags: ["math", "sortings", "trees"], url: "https://codeforces.com/problemset/problem/1857/D" },
  { id: "1833E", contestId: 1833, index: "E", name: "Round Dance", rating: 1600, tags: ["dfs and similar", "dsu", "graphs"], url: "https://codeforces.com/problemset/problem/1833/E" },
  { id: "1692H", contestId: 1692, index: "H", name: "Gambling", rating: 1700, tags: ["data structures", "dp", "greedy"], url: "https://codeforces.com/problemset/problem/1692/H" },
  { id: "1822E", contestId: 1822, index: "E", name: "Making Anti-Palindromes", rating: 1600, tags: ["greedy", "math", "strings"], url: "https://codeforces.com/problemset/problem/1822/E" },
  { id: "1907D", contestId: 1907, index: "D", name: "Jumping Through Segments", rating: 1400, tags: ["binary search", "two pointers"], url: "https://codeforces.com/problemset/problem/1907/D" },
  { id: "1795C", contestId: 1795, index: "C", name: "Tea Tasting", rating: 1500, tags: ["binary search", "data structures"], url: "https://codeforces.com/problemset/problem/1795/C" },
  { id: "1881D", contestId: 1881, index: "D", name: "Divide and Equalize", rating: 1300, tags: ["math", "number theory"], url: "https://codeforces.com/problemset/problem/1881/D" },
  { id: "1974D", contestId: 1974, index: "D", name: "Ingenuity-2", rating: 1400, tags: ["constructive algorithms", "greedy"], url: "https://codeforces.com/problemset/problem/1974/D" },
  { id: "1775C", contestId: 1775, index: "C", name: "Interesting Sequence", rating: 1600, tags: ["bitmasks", "math"], url: "https://codeforces.com/problemset/problem/1775/C" },
];

export function readCodeforcesArchive(): CodeforcesProblem[] {
  try {
    const raw = fs.readFileSync(CF_ARCHIVE_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as CodeforcesProblem[];
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_CF_BANK;
}

export async function refreshCodeforcesArchive(
  minRating = 1200,
  maxRating = 2100
): Promise<CodeforcesProblem[]> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch("https://codeforces.com/api/problemset.problems", {
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return readCodeforcesArchive();

    const data = await res.json();
    const rawList: Array<{
      contestId?: number;
      index?: string;
      name?: string;
      rating?: number;
      tags?: string[];
    }> = Array.isArray(data?.result?.problems) ? data.result.problems : [];

    const filtered: CodeforcesProblem[] = [];
    for (const p of rawList) {
      if (
        p.contestId &&
        p.index &&
        p.name &&
        typeof p.rating === "number" &&
        p.rating >= minRating &&
        p.rating <= maxRating &&
        Array.isArray(p.tags) &&
        p.tags.length > 0
      ) {
        filtered.push({
          id: `${p.contestId}${p.index}`,
          contestId: p.contestId,
          index: p.index,
          name: p.name,
          rating: p.rating,
          tags: p.tags,
          url: `https://codeforces.com/problemset/problem/${p.contestId}/${p.index}`,
        });
      }
      if (filtered.length >= 250) break;
    }

    if (filtered.length > 0) {
      fs.mkdirSync(CF_DIR, { recursive: true });
      fs.writeFileSync(
        CF_ARCHIVE_PATH,
        JSON.stringify(filtered, null, 2),
        "utf-8"
      );
      return filtered;
    }
  } catch {
    // Keep existing archive or fallback
  }
  return readCodeforcesArchive();
}

export async function pickCodeforcesPair(
  excludeIds: string[] = [],
  difficulty: "medium" | "hard" = "medium"
): Promise<CodeforcesProblem[]> {
  let archive = readCodeforcesArchive();
  if (archive.length < 30) {
    archive = await refreshCodeforcesArchive();
  }
  const minR = difficulty === "hard" ? 1600 : 1200;
  const maxR = difficulty === "hard" ? 2100 : 1650;
  const pool = archive.filter(
    (p) => p.rating >= minR && p.rating <= maxR && !excludeIds.includes(p.id)
  );
  const candidates = pool.length >= 2 ? pool : archive;
  const shuffled = [...candidates].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 2);
}
