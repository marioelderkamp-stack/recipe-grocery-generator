// Reads a recipe from a web page or a pasted text with Claude, and saves it the way this household writes
// its recipes down. Takes { url } or { text }; answers { success: true, recipe: { id, name } } or { error },
// a message in Dutch for the app to show.
//
// The app has no login, so this can be reached by anyone who has the link. What keeps the bill in check:
//   1. The x-household-secret header, the same secret the database asks for with every write.
//   2. A maximum number of calls in 24 hours, kept in ai_import_log, which only this function can get at.
//   3. A limit to what goes into Claude and to what may come out, whatever the page says.
//
// Deploy with: supabase functions deploy import-recipe
// Secrets (supabase secrets set …):
//   HOUSEHOLD_SECRET    the same value as VITE_HOUSEHOLD_SECRET
//   ANTHROPIC_API_KEY   from the Claude Console
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY by itself.

import Anthropic from "npm:@anthropic-ai/sdk@1.25.0";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2.121.0";
import { ImportError } from "./importError.ts";
import { readPage } from "./page.ts";
import { ANSWER_SCHEMA, instructionsFor, type Proposal, toRecipe } from "./proposal.ts";

const MAX_CALLS_PER_DAY = 15;
const MAX_INPUT_CHARS = 20_000;
const CLAUDE_MODEL = "claude-sonnet-5";
// Includes what Claude thinks before it answers; a recipe itself is about 1,000.
const CLAUDE_MAX_TOKENS = 8000;
// Together with fetching the page this has to stay under the two minutes the app waits.
const CLAUDE_TIMEOUT_MS = 90_000;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  // Everything the app sends has to be in here, or the browser won't even make the request.
  // x-client-info comes from supabase-js, which older versions of the app use.
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-household-secret, x-client-info",
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS_HEADERS });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  try {
    return json({ success: true, recipe: await importRecipe(request) });
  } catch (error) {
    if (error instanceof ImportError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: "Importeren lukte niet — probeer het zo nog eens." }, 500);
  }
});

async function importRecipe(request: Request) {
  const secret = Deno.env.get("HOUSEHOLD_SECRET");
  if (!secret || request.headers.get("x-household-secret") !== secret) {
    throw new ImportError(401, "Deze app heeft geen toegang tot het importeren.");
  }
  const { url, text } = await request.json().catch(() => null) ?? {};
  const given = [url, text].map((value) => (typeof value === "string" ? value.trim() : ""));
  if (!given.some(Boolean)) throw new ImportError(400, "Geef een link of de tekst van een recept.");

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  await countCall(db);

  const [link, pasted] = given;
  const source = (link ? await readPage(link) : pasted).slice(0, MAX_INPUT_CHARS);
  const known = unwrap(await db.from("ingredients").select("name,recipe_ingredients(quantity)").order("name"));
  const proposal = await askClaude(source, instructionsFor(known));
  const recipe = proposal && toRecipe(proposal, known.map(({ name }) => name));
  if (!recipe?.ingredients.length) {
    throw new ImportError(422, link
      ? "Op deze pagina is geen recept te vinden — plak de tekst van het recept."
      : "In deze tekst is geen recept te vinden.");
  }
  return save(db, recipe);
}

// Counts before anything is spent, and also what fails afterwards: otherwise failing would be free.
async function countCall(db: SupabaseClient) {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await db.from("ai_import_log")
    .select("id", { count: "exact", head: true }).gte("created_at", yesterday);
  if (error || count === null) throw error ?? new Error("ai_import_log can't be counted");
  if (count >= MAX_CALLS_PER_DAY) {
    throw new ImportError(429, `Het maximum van ${MAX_CALLS_PER_DAY} imports per dag is bereikt — probeer het morgen weer.`);
  }
  unwrap(await db.from("ai_import_log").insert({}));
}

async function askClaude(source: string, instructions: string): Promise<Proposal | null> {
  let answer: Anthropic.Message;
  try {
    answer = await new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") }).messages.create({
      model: CLAUDE_MODEL,
      max_tokens: CLAUDE_MAX_TOKENS,
      system: instructions,
      messages: [{ role: "user", content: `<bron>\n${source}\n</bron>` }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: ANSWER_SCHEMA } },
    }, { signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS) });
  } catch (error) {
    if (!(error instanceof Anthropic.APIError)) throw error;
    console.error(error);
    throw new ImportError(502, claudeMessage(error.status));
  }
  if (answer.stop_reason === "max_tokens") {
    throw new ImportError(422, "Dit is te lang om over te nemen — plak alleen de tekst van het recept zelf.");
  }
  const text = answer.content.find((block) => block.type === "text")?.text;
  if (answer.stop_reason !== "end_turn" || !text) {
    console.error("no usable answer", answer.stop_reason);
    throw new ImportError(502, "Claude kon er geen recept van maken — probeer het zo nog eens.");
  }
  return JSON.parse(text).recipe;
}

// No status means that Claude didn't answer at all, or not in time.
function claudeMessage(status?: number): string {
  if (status === 402) return "Het tegoed voor Claude is op.";
  if (!status || status === 429 || status >= 500) return "Claude is nu niet bereikbaar — probeer het zo nog eens.";
  return `Claude weigert de aanvraag (fout ${status}).`;
}

async function save(db: SupabaseClient, { ingredients, ...recipe }: ReturnType<typeof toRecipe>) {
  // Creates the ones that are new and leaves the others as they are; either way it returns their ids.
  const saved = unwrap(await db.from("ingredients")
    .upsert(ingredients.map(({ name }) => ({ name })), { onConflict: "name" }).select("id,name"));
  const { id } = unwrap(await db.from("recipes").insert(recipe).select("id").single());
  const { error } = await db.from("recipe_ingredients").insert(ingredients.map(({ name, quantity }, index) => ({
    recipe_id: id, ingredient_id: saved.find((row) => row.name === name)!.id, quantity, sort_order: index,
  })));
  if (error) {
    await db.from("recipes").delete().eq("id", id);
    throw error;
  }
  return { id, name: recipe.name };
}

function unwrap<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error) throw error;
  return data!;
}
