// Which offers could be about which ingredient. Only a first selection by name: somebody at home says in the
// app whether it really is the thing they buy, so this may be generous but shouldn't be silly.

export interface Product {
  base_product_id: string;
  name: string;
  quantity?: string | null;
  price?: number | null;
  original_price?: number | null;
  loyalty_price?: number | null;
  multi_buy_quantity?: number | null;
  multi_buy_price?: number | null;
  dietary_tags?: string[] | null;
  product_url?: string | null;
  valid_from?: string | null;
  valid_until?: string | null;
}

export interface Ingredient {
  id: string;
  name: string;
}

// Other names the shops use.
const SYNONYMS: Record<string, string[]> = {
  "chokopasta": ["chocopasta", "chocoladepasta", "hazelnootpasta"],
  "eieren": ["scharreleieren", "uitloopeieren"],
  "frischkäse": ["roomkaas"],
  "parmezaan": ["parmigiano", "parmezaanse"],
  "quichedeeg": ["hartige taartdeeg"],
  "wc papier": ["toiletpapier"],
};

// Say how something is packed or kept rather than what it is.
const IGNORED = new Set(["diepvries", "uit", "blik", "vers", "verse"]);

// Food that something is only an ingredient of: nobody means apple purée for babies by "appel".
const MADE_WITH = new RegExp(
  "^(knijpfruit|smoothie|drink|siroop|fruitwater|bruisend|groenteshot|shot|quiche|pizza|pinsa|pie|taart|cake|pesto"
  + "|kroketjes|broodjes|spritsen|kletsmajoors|krakelingen|chocoladeletter|americain|ossenworst|chutney|aioli|ketchup"
  + "|friteslijn|tandpasta|douchegel|shampoo|handzeep|etherische|doekjes|schoonmaakdoekjes|afwasmiddel|wasmiddel"
  + "|allesreiniger)$|(sap|saus|soep|chips|koek|koeken|koekje|koekjes)$",
);

// Words after the thing itself: "Mozzarella geraspt", "Kwark naturel voordeelpak".
const DESCRIBES = new Set([
  "biologisch", "bio", "naturel", "ongezouten", "gezouten", "geraspt", "gesneden", "voordeelpak", "grootverpakking",
  "mini", "maxi", "xl", "m", "l", "zacht", "laags", "rollen", "stuks", "gram", "g", "kg", "ml",
]);

// A sweet potato is not a kind of potato here, so it counts as one word.
const words = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/zoete aardappel/g, "zoeteaardappel")
    .split(/[^a-z0-9]+/).filter(Boolean);

// The singular and plural spellings of a Dutch word: banaan and bananen, sjalot and sjalotten.
export function forms(word: string): string[] {
  const all = [word, `${word}s`, `${word}en`, `${word}n`];
  const long = /^(.*)(aa|ee|oo|uu)([^aeiou])$/.exec(word);
  if (long) all.push(`${long[1]}${long[2][0]}${long[3]}en`);
  if (/[^aeiou][aeiou][^aeiouwx]$/.test(word)) all.push(`${word}${word.at(-1)}en`);
  if (word.length > 4 && word.endsWith("en")) {
    const stem = word.slice(0, -2);
    all.push(stem, stem.replace(/([^aeiou])([aeou])([^aeiou])$/, "$1$2$2$3"), stem.replace(/([^aeiou])\1$/, "$1"));
  }
  if (word.length > 4 && word.endsWith("s")) all.push(word.slice(0, -1));
  return all;
}

// Per name an ingredient goes by, the spellings of each of its words.
function termsFor({ name }: Ingredient): string[][][] {
  return [name, ...SYNONYMS[name.toLowerCase()] ?? []]
    .map((term) => words(term).filter((word) => !IGNORED.has(word) && !/\d/.test(word)).map(forms))
    .filter((term) => term.length > 0);
}

// Is the product the thing itself, rather than something with it in? Then its name ends with it.
function isMain(name: string, terms: string[][][]) {
  const all = words(name.replaceAll("&", " en "));
  while (all.length > 1 && (DESCRIBES.has(all.at(-1)!) || /\d/.test(all.at(-1)!))) all.pop();
  return terms.some((term) => term.at(-1)!.includes(all.at(-1)!)) && !["met", "en"].includes(all.at(-2)!);
}

const cents = (euros?: number | null) => (euros == null ? null : Math.round(euros * 100));

// A folder without a "was" price counts too; a price that isn't lower than usual and has no deal doesn't.
function isDeal(product: Product) {
  return Boolean(product.multi_buy_price) || Boolean(product.loyalty_price)
    || product.original_price == null || product.original_price > (product.price ?? Infinity);
}

// The rows of the offers table for one shop. `today` is "YYYY-MM-DD".
export function offerRows(products: Product[], ingredients: Ingredient[], store: string, today: string) {
  // Something can be listed twice, for this week and for the next. The one that comes first wins.
  const current = new Map<string, Product>();
  for (const product of products) {
    if (product.price == null || !isDeal(product) || (product.valid_until && product.valid_until < today)) continue;
    const key = product.base_product_id.replaceAll("/", "-");
    const known = current.get(key);
    if (!known || (product.valid_from ?? "") < (known.valid_from ?? "")) current.set(key, product);
  }

  const wanted = ingredients.map((ingredient) => ({ ingredient, terms: termsFor(ingredient) }));
  return [...current].flatMap(([key, product]) => {
    const found = new Set(words(product.name));
    const isAbout = (term: string[][]) => term.every((spellings) => spellings.some((word) => found.has(word)));
    const madeWith = [...found].filter((word) => MADE_WITH.test(word));
    // Unless that is what's asked for: "appelsap" is, and so is "afwasmiddel".
    const isAskedFor = (terms: string[][][]) => madeWith.every((word) => terms.some((term) => term.flat().includes(word)));
    return wanted.filter(({ terms }) => terms.some(isAbout) && isAskedFor(terms)).map(({ ingredient, terms }) => ({
      ingredient_id: ingredient.id,
      store_id: store,
      product_key: key,
      name: product.name,
      quantity: product.quantity ?? null,
      price_cents: cents(product.loyalty_price ?? product.price),
      original_price_cents: cents(product.original_price),
      multi_quantity: product.multi_buy_quantity ?? null,
      multi_price_cents: cents(product.multi_buy_price),
      bio: Boolean(product.dietary_tags?.includes("bio")) || found.has("biologisch"),
      is_main: isMain(product.name, terms),
      url: product.product_url ?? null,
      valid_from: product.valid_from ?? null,
      valid_until: product.valid_until ?? null,
    }));
  });
}
