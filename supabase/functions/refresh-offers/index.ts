// Fetches the current offers of one shop from PrijsProfeet (https://www.prijsprofeet.nl) and keeps the ones
// that could be about something this household buys, see match.ts. Takes { store: "ah" | "lidl" | "ekoplaza" }
// and answers at once; the fetching goes on in the background, because it takes a while.
//
// The database calls this every morning, see supabase/schema.sql. One shop per call: PrijsProfeet allows 30
// requests a minute without an account, and Albert Heijn alone takes some 50.
//
// Deploy with: supabase functions deploy refresh-offers --no-verify-jwt
// There's nothing to set up: the caller sends household_write_secret from the Vault, and the database says
// whether it's right. That keeps others out, together with the refusal to fetch a shop again within six hours.

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2.121.0";
import { offerRows, type Product } from "./match.ts";

const API = "https://www.prijsprofeet.nl/api/v1/products/promotional/all";
const RETAILERS: Record<string, string> = { ah: "albert_heijn", lidl: "lidl", ekoplaza: "ekoplaza" };
const PAGE_SIZE = 100;
const BETWEEN_REQUESTS_MS = 2_050;
const FRESH_FOR_MS = 6 * 60 * 60 * 1000;

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPage(retailer: string, page: number): Promise<{ total: number; products: Product[] }> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(`${API}?retailer=${retailer}&page=${page}&page_size=${PAGE_SIZE}`, {
      headers: { "User-Agent": "kookplan/1.0" },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return response.json();
    if (response.status !== 429 || attempt === 3) throw new Error(`PrijsProfeet: ${response.status}`);
    await sleep(Number(response.headers.get("Retry-After") ?? 30) * 1000);
  }
}

async function fetchAll(retailer: string) {
  const products: Product[] = [];
  for (let page = 1; ; page += 1) {
    const [answer] = await Promise.all([fetchPage(retailer, page), sleep(BETWEEN_REQUESTS_MS)]);
    products.push(...answer.products);
    if (answer.products.length === 0 || page * PAGE_SIZE >= answer.total) return products;
  }
}

async function refresh(db: SupabaseClient, store: string) {
  const products = await fetchAll(RETAILERS[store]);
  // Nothing at all means something is wrong over there; better to keep what we had.
  if (products.length === 0) throw new Error(`no offers for ${store}`);
  const { data: ingredients, error } = await db.from("ingredients").select("id,name").order("id");
  if (error) throw error;

  const fetchedAt = new Date().toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
  const rows = offerRows(products, ingredients, store, today).map((row) => ({ ...row, fetched_at: fetchedAt }));
  // New ones in before old ones out, so the app never sees an empty shop.
  for (let from = 0; from < rows.length; from += 500) {
    const { error } = await db.from("offers").upsert(rows.slice(from, from + 500));
    if (error) throw error;
  }
  const { error: deleteError } = await db.from("offers").delete().eq("store_id", store).lt("fetched_at", fetchedAt);
  if (deleteError) throw deleteError;
  console.log(`${store}: ${products.length} offers, ${rows.length} kept`);
}

Deno.serve(async (request) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const candidate = request.headers.get("x-household-secret") ?? "";
  const { data: isHousehold, error: checkError } = await db.rpc("household_secret_matches", { candidate });
  if (checkError) {
    console.error(checkError);
    return Response.json({ error: checkError.message }, { status: 500 });
  }
  if (isHousehold !== true) return Response.json({ error: "unauthorized" }, { status: 401 });

  const { store } = await request.json().catch(() => null) ?? {};
  if (!Object.hasOwn(RETAILERS, store)) return Response.json({ error: "unknown store" }, { status: 400 });

  const since = new Date(Date.now() - FRESH_FOR_MS).toISOString();
  const { count, error } = await db.from("offers")
    .select("store_id", { count: "exact", head: true }).eq("store_id", store).gte("fetched_at", since);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (count) return Response.json({ skipped: "fetched recently" });

  EdgeRuntime.waitUntil(refresh(db, store).catch((error) => console.error(error)));
  return Response.json({ started: store }, { status: 202 });
});
