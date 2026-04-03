export type MedicineRecord = {
  id: string;
  name: string;
  generic_name: string;
  category: string;
  dosage_instruction: string;
  avg_price_inr: number;
  alternatives: string[];
};

type MedicineDbShape =
  | MedicineRecord[]
  | {
      medicines: MedicineRecord[];
    };

function loadMedicineDb(): MedicineRecord[] {
  // Using require() to avoid needing TS JSON module resolution.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const raw = require("../data/medicine_db.json") as MedicineDbShape;
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.medicines)) return raw.medicines;
  return [];
}

function normalize(input: string): string {
  return input.trim().toLowerCase();
}

function uniqBy<T>(items: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = keyFn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Finds medicine matches in the local JSON DB.
 * Ranking is heuristic and based on substring matches in name/generic/category/alternatives.
 */
export function searchMedicine(query: string, limit = 5): MedicineRecord[] {
  const q = normalize(query);
  if (!q) return [];

  // Fuzzy search: treat the query as a match when it appears in brand/generic/alternatives.
  // Tokenize the query and ignore very short tokens (e.g. "d") to reduce random matches.
  const terms = q
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .filter((t) => t.length >= 3 || /\d/.test(t));

  const db = loadMedicineDb();
  if (!db.length) return [];

  const scored = db
    .map((m) => {
      // Pre-normalize once per medicine for speed and readability.
      const nameNorm = normalize(m.name);
      const genericNorm = normalize(m.generic_name);
      const categoryNorm = m.category.toLowerCase();
      const dosageNorm = m.dosage_instruction.toLowerCase();
      const alternativesNorm = m.alternatives.join(" ").toLowerCase();
      const fullNorm = `${nameNorm} ${genericNorm} ${categoryNorm} ${dosageNorm} ${alternativesNorm}`;

      let score = 0;

      // Fuzzy match: user query contained in brand/generic/alternatives.
      if (nameNorm.includes(q)) score += 30;
      if (genericNorm.includes(q)) score += 28;
      if (alternativesNorm.includes(q)) score += 22;

      // Strong exact/starts-with signals.
      if (nameNorm === q) score += 60;
      if (genericNorm === q) score += 55;
      if (nameNorm.startsWith(q)) score += 22;
      if (genericNorm.startsWith(q)) score += 20;

      if (fullNorm.includes(q)) score += 8;

      // Term-level scoring.
      for (const t of terms) {
        if (!t) continue;
        if (nameNorm.includes(t)) score += 6;
        if (genericNorm.includes(t)) score += 5;
        if (categoryNorm.includes(t)) score += 2;
        if (fullNorm.includes(t)) score += 2;
      }

      return { m, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  // Ensure uniqueness by `id` after scoring.
  return uniqBy(scored.map((x) => x.m), (m) => m.id).slice(0, limit);
}

