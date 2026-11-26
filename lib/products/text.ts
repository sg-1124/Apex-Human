/** Product fields, CSV aliases and the text that gets embedded. Pure. */
import { readTable } from "@/lib/csv";
import { sanitizeText } from "@/lib/ai/untrusted";

export const PRODUCT_CSV_MAX = 200;

export const PRODUCT_ALIASES = {
  name: ["name", "title", "product", "product name"],
  description: ["description", "short description", "desc", "summary"],
  price: ["price", "cost"],
  category: ["category", "type"],
};

export type ProductInput = {
  name: string;
  description: string;
  price: string;
  category: string;
  attributes: Record<string, string>;
};

const clip = (v: unknown, max: number) => sanitizeText(v).trim().slice(0, max);

export function cleanProduct(raw: Partial<ProductInput>): ProductInput | null {
  const name = clip(raw.name, 160).replace(/\s+/g, " ");
  if (!name) return null;
  const attributes: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.attributes ?? {}).slice(0, 30)) {
    const key = clip(k, 60);
    const val = clip(v, 500);
    if (key && val) attributes[key] = val;
  }
  return {
    name,
    description: clip(raw.description, 2000),
    price: clip(raw.price, 60),
    category: clip(raw.category, 80),
    attributes,
  };
}

/** Reads a product CSV. Rows with no name are skipped. At most 200 rows. */
export function readProductCSV(text: string): { products: ProductInput[]; skipped: number; tooMany: boolean } {
  const { rows } = readTable(text, PRODUCT_ALIASES);
  const products: ProductInput[] = [];
  let skipped = 0;
  for (const r of rows.slice(0, PRODUCT_CSV_MAX)) {
    const p = cleanProduct({ ...r.fields, attributes: r.extra });
    if (p) products.push(p);
    else skipped++;
  }
  return { products, skipped, tooMany: rows.length > PRODUCT_CSV_MAX };
}

/** `name \n category \n description \n k: v …` */
export function embeddingText(p: { name: string; category: string; description: string; attributes: Record<string, string> }) {
  const attrs = Object.entries(p.attributes ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  return [p.name, p.category, p.description, attrs].filter((s) => s && s.trim()).join("\n");
}

/** Best semantic hits first, then keyword hits not already in the list, up to k. */
export function mergeHits<T extends { id: string }>(semantic: T[], keyword: T[], k: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of [...semantic, ...keyword]) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
    if (out.length >= k) break;
  }
  return out;
}
