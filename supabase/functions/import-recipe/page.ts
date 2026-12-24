import { ImportError } from "./importError.ts";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5_000_000;

// Fetches the page behind a link and returns what's worth reading on it.
export async function readPage(link: string): Promise<string> {
  const url = parseLink(link);
  let response: Response;
  let html = "";
  try {
    response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Kookplan)", "Accept": "text/html", "Accept-Language": "nl" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) html = await readText(response);
  } catch {
    throw new ImportError(400, "De pagina is niet te openen — plak de tekst van het recept.");
  }
  if (!response.ok) {
    throw new ImportError(400, `De site geeft de pagina niet (fout ${response.status}) — plak de tekst van het recept.`);
  }
  if (!/html|text\/plain/.test(response.headers.get("content-type") ?? "html")) {
    throw new ImportError(400, "Die link is geen webpagina — plak de tekst van het recept.");
  }
  return pageText(html);
}

// Sharing from another app often gives "Kijk dit recept: https://…", and typing a link rarely includes the https.
export function parseLink(link: string): URL {
  try {
    return new URL(/https?:\/\/\S+/i.exec(link)?.[0] ?? `https://${link}`);
  } catch {
    throw new ImportError(400, "Dat is geen goede link.");
  }
}

async function readText(response: Response): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of response.body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    size += chunk.length;
    if (size > MAX_BYTES) break;
  }
  return text;
}

// The recipe the way the page describes it to search engines, if it does, and then the text of the page.
// That often says more, such as how many people it's for.
export function pageText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|svg|nav|footer|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6])>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
  return [...structuredRecipes(html), text].join("\n\n");
}

const RECIPE_KEYS = [
  "name", "description", "recipeYield", "prepTime", "cookTime", "totalTime", "recipeIngredient",
  "recipeInstructions", "itemListElement", "text",
];

// Most recipe sites carry the recipe as JSON-LD, see https://schema.org/Recipe.
function structuredRecipes(html: string): string[] {
  const found: string[] = [];
  const search = (value: unknown) => {
    if (typeof value !== "object" || value === null) return;
    const isRecipe = "@type" in value && [value["@type"]].flat().includes("Recipe");
    if (isRecipe) found.push(JSON.stringify(value, RECIPE_KEYS));
    else Object.values(value).forEach(search);
  };
  for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      // Line breaks inside a text aren't allowed in JSON, but do occur.
      search(JSON.parse(json.replace(/[\n\r\t]+/g, " ")));
    } catch {
      // Then the text of the page will have to do.
    }
  }
  return found;
}
