import { z } from "zod";

/**
 * Products come from one env var so adding a fourth product is a config change, not a code change:
 * PRODUCTS='[{"id":"notemaker","name":"Notemaker","url":"https://notemaker.autobot360.com","db":"postgres://…"}]'
 */
const productSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/),
  name: z.string().min(1).max(60),
  url: z.string().url().optional(),
  db: z.string().min(10),
  /** Optional hex colour for the sidebar dot. */
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  /** Set true to block every write for this product (view only). */
  readOnly: z.boolean().optional(),
});
export type Product = z.infer<typeof productSchema>;

let cache: Product[] | null = null;
export function products(): Product[] {
  if (cache) return cache;
  const raw = process.env.PRODUCTS;
  if (!raw) return (cache = []);
  try {
    cache = z.array(productSchema).parse(JSON.parse(raw));
  } catch (e) {
    console.error("[control] PRODUCTS is not valid:", (e as Error).message);
    cache = [];
  }
  return cache;
}
export const productById = (id: string) => products().find((p) => p.id === id);
export const DEFAULT_COLORS = ["#38bdf8", "#f97316", "#a78bfa", "#34d399", "#f472b6"];
export const colorOf = (p: Product, i: number) => p.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length];
/** Public view of a product: never send the connection string to the browser. */
export const publicProduct = ({ db: _db, ...p }: Product) => p;
