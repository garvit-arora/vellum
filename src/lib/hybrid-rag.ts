import { readPeopleStore } from "./candidate-store";
import { readStore } from "./store";

export interface RagDocument {
  id: string;
  title: string;
  source: "kit" | "failure_mode" | "omega_memory" | "rubric" | "resume";
  category: string;
  text: string;
}

export interface HybridRagHit {
  doc: RagDocument;
  bm25Score: number;
  vectorScore: number;
  rrfScore: number;
  bm25Rank: number | null;
  vectorRank: number | null;
  matchedTerms: string[];
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

/** Sub-word char n-grams (3..4) to capture morphological similarity in the dense/TF-IDF vector */
function buildCharNgrams(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const words = tokenizeWords(text);
  for (const w of words) {
    // Full word carries strong weight
    counts.set(`w:${w}`, (counts.get(`w:${w}`) ?? 0) + 1.8);
    if (w.length >= 3) {
      for (let i = 0; i <= w.length - 3; i++) {
        const tri = w.slice(i, i + 3);
        counts.set(`c3:${tri}`, (counts.get(`c3:${tri}`) ?? 0) + 0.35);
      }
    }
    if (w.length >= 4) {
      for (let i = 0; i <= w.length - 4; i++) {
        const quad = w.slice(i, i + 4);
        counts.set(`c4:${quad}`, (counts.get(`c4:${quad}`) ?? 0) + 0.45);
      }
    }
  }
  return counts;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a) {
    normA += v * v;
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  for (const v of b.values()) {
    normB += v * v;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function buildCorpus(): Promise<RagDocument[]> {
  const store = await readStore();
  const docs: RagDocument[] = [];

  for (const kit of store.kits) {
    docs.push({
      id: `kit:${kit.id}`,
      title: kit.title,
      source: "kit",
      category: kit.category,
      text: [
        kit.title,
        kit.role,
        kit.category,
        kit.description,
        kit.question?.promptMarkdown ?? "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    if (kit.failureModeSeeds?.length) {
      docs.push({
        id: `fm:${kit.id}`,
        title: `${kit.title} — Failure Modes`,
        source: "failure_mode",
        category: kit.category,
        text: `${kit.title} ${kit.role}\n${kit.failureModeSeeds.join("\n")}`,
      });
    }

    if (kit.question?.rubric?.length) {
      docs.push({
        id: `rubric:${kit.id}`,
        title: `${kit.title} — Rubric`,
        source: "rubric",
        category: kit.category,
        text: kit.question.rubric
          .map((r) => `${r.criterion} (${r.weight}%): ${r.evidenceSource}`)
          .join("\n"),
      });
    }
  }

  for (const mem of store.omegaMemory) {
    docs.push({
      id: `omega:${mem.memoryId}`,
      title: `Omega: ${mem.title}`,
      source: "omega_memory",
      category: mem.category,
      text: `${mem.title} ${mem.role}\n${mem.promptSnippet}`,
    });
  }

  // Index parsed candidate resume chunks so Hybrid RAG grounds interview questions directly in their PDF
  try {
    const people = await readPeopleStore();
    for (const cand of people.candidates.slice(0, 20)) {
      const chunks =
        cand.resumeChunks && cand.resumeChunks.length > 0
          ? cand.resumeChunks
          : cand.resumeText
            ? [cand.resumeText.slice(0, 400)]
            : [];
      chunks.forEach((chunk, idx) => {
        docs.push({
          id: `resume:${cand.candidateId}:${idx}`,
          title: `Resume (${cand.name}) #${idx + 1}`,
          source: "resume",
          category: "Candidate Resume",
          text: chunk,
        });
      });
    }
  } catch {
    // Continue if people store unavailable
  }

  return docs;
}

/**
 * Real Hybrid RAG retrieval:
 *   1. Okapi BM25 lexical scoring (k1=1.5, b=0.75)
 *   2. Word + character n-gram TF-IDF vector cosine similarity
 *   3. Reciprocal Rank Fusion (RRF, k=60)
 */
export async function runHybridRagSearch({
  query,
  topK = 4,
  rrfK = 60,
}: {
  query: string;
  topK?: number;
  rrfK?: number;
}): Promise<{
  query: string;
  corpusSize: number;
  hits: HybridRagHit[];
  latencyMs: number;
}> {
  const started = performance.now();
  const docs = await buildCorpus();
  const queryTerms = Array.from(new Set(tokenizeWords(query)));
  const qVec = buildCharNgrams(query);

  if (docs.length === 0 || queryTerms.length === 0) {
    return {
      query,
      corpusSize: docs.length,
      hits: [],
      latencyMs: Math.round((performance.now() - started) * 100) / 100,
    };
  }

  const tokenizedDocs = docs.map((d) => tokenizeWords(d.text));
  const avgDocLen =
    tokenizedDocs.reduce((sum, t) => sum + t.length, 0) / docs.length || 1;

  // Document frequencies for BM25 IDF
  const df = new Map<string, number>();
  for (const tokens of tokenizedDocs) {
    const uniq = new Set(tokens);
    for (const qt of queryTerms) {
      if (uniq.has(qt)) df.set(qt, (df.get(qt) ?? 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  const scored = docs.map((doc, idx) => {
    const tokens = tokenizedDocs[idx];
    const dl = tokens.length || 1;
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);

    let bm25 = 0;
    const matchedTerms: string[] = [];
    for (const qt of queryTerms) {
      const f = tf.get(qt) ?? 0;
      if (f > 0) matchedTerms.push(qt);
      const nq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (docs.length - nq + 0.5) / (nq + 0.5));
      bm25 += (idf * (f * (k1 + 1))) / (f + k1 * (1 - b + b * (dl / avgDocLen)));
    }

    const dVec = buildCharNgrams(doc.text);
    const vecSim = cosineSimilarity(qVec, dVec);

    return {
      doc,
      bm25Score: Math.round(bm25 * 1000) / 1000,
      vectorScore: Math.round(vecSim * 1000) / 1000,
      matchedTerms,
    };
  });

  const bm25Order = [...scored]
    .filter((s) => s.bm25Score > 0)
    .sort((a, b) => b.bm25Score - a.bm25Score);
  const vecOrder = [...scored]
    .filter((s) => s.vectorScore > 0)
    .sort((a, b) => b.vectorScore - a.vectorScore);

  const bm25RankMap = new Map<string, number>();
  bm25Order.forEach((s, i) => bm25RankMap.set(s.doc.id, i + 1));

  const vecRankMap = new Map<string, number>();
  vecOrder.forEach((s, i) => vecRankMap.set(s.doc.id, i + 1));

  const fused: HybridRagHit[] = scored
    .map((s) => {
      const bm25Rank = bm25RankMap.get(s.doc.id) ?? null;
      const vectorRank = vecRankMap.get(s.doc.id) ?? null;
      const rrf =
        (bm25Rank ? 1 / (rrfK + bm25Rank) : 0) +
        (vectorRank ? 1 / (rrfK + vectorRank) : 0);
      return {
        ...s,
        bm25Rank,
        vectorRank,
        rrfScore: Math.round(rrf * 10000) / 10000,
      };
    })
    .filter((h) => h.rrfScore > 0)
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, topK);

  return {
    query,
    corpusSize: docs.length,
    hits: fused,
    latencyMs: Math.round((performance.now() - started) * 100) / 100,
  };
}
