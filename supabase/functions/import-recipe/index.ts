// Edge Function: import-recipe
//
// Takes a recipe URL or pasted recipe text, asks Claude to extract it into
// Kookplan's own shape (quantities scaled per person, Dutch names, no "met"
// in the title, reusing existing ingredients instead of duplicating them —
// the same conventions this household's recipes already follow), validates
// the result against the database's own constraints, and writes it.
//
// Three independent guards against a troll running up the API bill, since
// this app has no login and the button is reachable by anyone with the link:
//   1. x-household-secret header must match (same secret the app already
//      requires for every Supabase write).
//   2. A rolling 24h call cap, tracked in ai_import_log (service-role only,
//      no anon access at all — see its migration).
//   3. Input is capped before it ever reaches Claude, and the Claude call
//      itself has a fixed max_tokens, so a single call's cost is bounded
//      regardless of what the input/output tries to be.
//
// Deploy: supabase functions deploy import-recipe
// Secrets this function needs (supabase secrets set ...):
//   HOUSEHOLD_SECRET     - same value as VITE_HOUSEHOLD_SECRET
//   ANTHROPIC_API_KEY    - from console.anthropic.com
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are already provided by the
// Supabase platform at runtime; no need to set those manually.

import { createClient } from "jsr:@supabase/supabase-js@2";

const MAX_CALLS_PER_DAY = 15;
const MAX_INPUT_CHARS = 20_000;
const CLAUDE_MODEL = "claude-sonnet-5";
const CLAUDE_MAX_TOKENS = 3000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  // x-client-info is sent by supabase-js on every functions.invoke() call
  // (client telemetry) — omitting it here makes the browser's CORS
  // preflight block the real request before it ever reaches this function,
  // which surfaces client-side as the opaque "Failed to send a request to
  // the Edge Function" rather than any error this function itself returns.
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-household-secret, x-client-info",
};

const QUANTITY_RE = /^[0-9]+(,[0-9]+)?(g|ml|st)$/;
const VALID_TAGS = new Set(["veg", "vlees", "vis"]);
const VALID_COURSES = new Set(["main", "side"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function validateRecipe(r: any): string | null {
  if (!r || typeof r !== "object") return "geen recept-object ontvangen";
  if (typeof r.name !== "string" || !r.name.trim() || r.name.length > 30) {
    return "naam ontbreekt of is langer dan 30 tekens";
  }
  if (/(^|\s)met(\s|$)/i.test(r.name)) return 'naam mag het woord "met" niet bevatten';
  if (!VALID_TAGS.has(r.tag)) return `tag moet veg/vlees/vis zijn, kreeg "${r.tag}"`;
  if (!VALID_COURSES.has(r.course)) return `course moet main/side zijn, kreeg "${r.course}"`;
  if (!Number.isInteger(r.prepMinutes) || r.prepMinutes <= 0) return "prepMinutes moet een positief geheel getal zijn";
  if (typeof r.instructions !== "string" || !r.instructions.trim()) return "instructions ontbreekt";
  if (!Array.isArray(r.ingredients) || r.ingredients.length === 0) return "ingredients mag niet leeg zijn";
  for (const ing of r.ingredients) {
    if (!ing || typeof ing.name !== "string" || !ing.name.trim()) return "een ingrediënt mist een naam";
    if (typeof ing.quantity !== "string" || !QUANTITY_RE.test(ing.quantity)) {
      return `ongeldige hoeveelheid "${ing?.quantity}" bij "${ing?.name}" (verwacht bv. "150g", "0,5st", "30ml")`;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const householdSecret = Deno.env.get("HOUSEHOLD_SECRET");
  if (!householdSecret || req.headers.get("x-household-secret") !== householdSecret) {
    return json({ error: "unauthorized" }, 401);
  }

  let body: { url?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "ongeldige request body" }, 400);
  }
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const pastedText = typeof body.text === "string" ? body.text.trim() : "";
  if (!url && !pastedText) return json({ error: "geef een url of geplakte recepttekst mee" }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Guard 2: rolling 24h cap, checked before spending any Anthropic tokens.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countErr } = await supabase
    .from("ai_import_log")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since);
  if (countErr) return json({ error: `kon ratelimiet niet controleren: ${countErr.message}` }, 500);
  if ((count ?? 0) >= MAX_CALLS_PER_DAY) {
    return json({ error: `dagelijkse limiet van ${MAX_CALLS_PER_DAY} AI-imports is bereikt, probeer morgen weer` }, 429);
  }
  // Log the attempt now, not just on success — a flood of failing calls
  // should count against the cap too, not get a free retry loop.
  await supabase.from("ai_import_log").insert({});

  // Guard 3a: bound the input before it reaches Claude.
  let sourceText: string;
  if (url) {
    let pageRes: Response;
    try {
      pageRes = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    } catch {
      return json({ error: "kon de url niet ophalen" }, 400);
    }
    if (!pageRes.ok) return json({ error: `url gaf status ${pageRes.status}` }, 400);
    const html = await pageRes.text();
    sourceText = stripHtml(html).slice(0, MAX_INPUT_CHARS);
  } else {
    sourceText = pastedText.slice(0, MAX_INPUT_CHARS);
  }

  const { data: existingIngredients, error: ingErr } = await supabase.from("ingredients").select("name");
  if (ingErr) return json({ error: `kon ingrediëntenlijst niet laden: ${ingErr.message}` }, 500);
  const knownNames = (existingIngredients ?? []).map((i: { name: string }) => i.name).join(", ");

  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!anthropicKey) return json({ error: "ANTHROPIC_API_KEY is niet geconfigureerd" }, 500);

  const recipeTool = {
    name: "propose_recipe",
    description: "Lever het geëxtraheerde recept in Kookplan's eigen schema aan.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Max 30 tekens, geen 'met', bv. 'Kip-ovenschotel' of 'Hartige taart spinazie'." },
        tag: { type: "string", enum: ["veg", "vlees", "vis"] },
        course: { type: "string", enum: ["main", "side"] },
        sideRecommended: { type: "boolean", description: "True als een hoofdgerecht echt een bijgerecht nodig heeft om compleet te zijn." },
        prepMinutes: { type: "integer", description: "Totale bereidingstijd in minuten." },
        instructions: { type: "string", description: "Bereidingswijze in het Nederlands, doorlopende tekst." },
        ingredients: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Hergebruik een bestaande naam uit de meegegeven lijst waar mogelijk, in plaats van een bijna-duplicaat te maken." },
              quantity: { type: "string", description: "PER PERSOON (niet voor het hele recept), exact formaat: een getal (komma als decimaalteken) direct gevolgd door g, ml of st. Bv. '150g', '0,5st', '30ml'. Geen andere eenheden." },
            },
            required: ["name", "quantity"],
          },
        },
      },
      required: ["name", "tag", "course", "sideRecommended", "prepMinutes", "instructions", "ingredients"],
    },
  };

  const systemPrompt = `Je helpt een Nederlands gezin (Kookplan, een maaltijdplanner) een recept van internet of geplakte tekst overzetten naar hun eigen database. Houd je strikt aan deze conventies, want de server valideert hierop:
- Hoeveelheden zijn ALTIJD per 1 persoon, nooit voor het hele recept. Schat zelf hoeveel personen het originele recept maakt en deel alle hoeveelheden daardoor.
- Hoeveelheidformaat is exact: een getal (komma als decimaal) direct gevolgd door g, ml of st — geen andere eenheden (dus cm, el, tl, stuks-tekst etc. moet je omrekenen naar g/ml, of naar st als het om een telbaar object gaat zoals een ui of teentje knoflook).
- Zout en peper "naar smaak" worden nooit als ingrediënt opgenomen.
- Gebruik voor ingrediëntnamen bij voorkeur een naam die al in deze lijst bestaande ingrediënten staat, om duplicaten te voorkomen: ${knownNames}
- De naam van het recept is maximaal 30 tekens en bevat nooit het woord "met" (gebruik een koppelteken of een samenstelling in plaats daarvan).
- tag is veg, vlees of vis. course is main (volledig hoofdgerecht) of side (bijgerecht/salade/soep die niet op zichzelf een maaltijd is).
Roep altijd de tool propose_recipe aan met je resultaat.`;

  let claudeRes: Response;
  try {
    claudeRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: CLAUDE_MAX_TOKENS,
        system: systemPrompt,
        tools: [recipeTool],
        tool_choice: { type: "tool", name: "propose_recipe" },
        messages: [{ role: "user", content: `Hier is de recepttekst:\n\n${sourceText}` }],
      }),
    });
  } catch {
    return json({ error: "kon Claude niet bereiken" }, 502);
  }
  if (!claudeRes.ok) {
    const errText = await claudeRes.text();
    return json({ error: `Claude gaf een fout: ${errText.slice(0, 500)}` }, 502);
  }
  const claudeBody = await claudeRes.json();
  const toolUse = claudeBody.content?.find((b: any) => b.type === "tool_use");
  if (!toolUse) return json({ error: "Claude leverde geen recept op" }, 502);

  const proposal = toolUse.input;
  const validationError = validateRecipe(proposal);
  if (validationError) return json({ error: `ongeldig recept: ${validationError}`, proposal }, 422);

  // Resolve each ingredient name to an id, reusing an exact case-insensitive
  // match if one exists, otherwise creating it — same rule the app itself
  // uses (see resolveIngredientIds in src/api.js).
  const byLowerName = new Map((existingIngredients ?? []).map((i: any) => [i.name.toLowerCase(), i.name]));
  const ingredientIds = new Map<string, string>();
  for (const ing of proposal.ingredients) {
    const existingName = byLowerName.get(ing.name.trim().toLowerCase());
    const canonicalName = existingName ?? ing.name.trim();
    if (!ingredientIds.has(canonicalName)) {
      const { data: found } = await supabase.from("ingredients").select("id").eq("name", canonicalName).maybeSingle();
      if (found) {
        ingredientIds.set(canonicalName, found.id);
      } else {
        const { data: created, error: createErr } = await supabase
          .from("ingredients").insert({ name: canonicalName }).select("id").single();
        if (createErr) return json({ error: `kon ingrediënt "${canonicalName}" niet aanmaken: ${createErr.message}` }, 500);
        ingredientIds.set(canonicalName, created.id);
      }
    }
    ing._resolvedName = canonicalName;
  }

  const { data: newRecipe, error: recipeErr } = await supabase
    .from("recipes")
    .insert({
      name: proposal.name,
      tag: proposal.tag,
      course: proposal.course,
      side_recommended: proposal.sideRecommended,
      instructions: proposal.instructions,
      prep_minutes: proposal.prepMinutes,
    })
    .select("id")
    .single();
  if (recipeErr) return json({ error: `kon recept niet opslaan: ${recipeErr.message}` }, 500);

  const rows = proposal.ingredients.map((ing: any, i: number) => ({
    recipe_id: newRecipe.id,
    ingredient_id: ingredientIds.get(ing._resolvedName),
    quantity: ing.quantity,
    sort_order: i,
  }));
  const { error: riErr } = await supabase.from("recipe_ingredients").insert(rows);
  if (riErr) {
    // Best-effort cleanup so a failed import doesn't leave an empty recipe behind.
    await supabase.from("recipes").delete().eq("id", newRecipe.id);
    return json({ error: `kon ingrediënten niet opslaan: ${riErr.message}` }, 500);
  }

  return json({ success: true, recipe: { id: newRecipe.id, name: proposal.name } });
});
