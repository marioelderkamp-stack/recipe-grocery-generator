// Which shop an ingredient comes from. Per shop an ingredient is "bio", "non_bio_only" or
// "not_available"; nothing on record counts as not available.

// In order of preference when several shops sell something: the fewest trips first.
export const STORES = [
  { id: "lidl", name: "Lidl", short: "L" },
  { id: "ah", name: "Albert Heijn", short: "AH" },
  { id: "ekoplaza", name: "Ekoplaza", short: "E" },
];

export const STORE_STATUSES = { bio: "Bio", non_bio_only: "Niet-bio", not_available: "Niet verkrijgbaar" };

const STATUS_CYCLE = Object.keys(STORE_STATUSES);
export const nextStoreStatus = (status) => STATUS_CYCLE[(STATUS_CYCLE.indexOf(status) + 1) % STATUS_CYCLE.length];

// The order the sections appear in under Winkel, and what they're called there.
const SECTION_ORDER = ["ekoplaza", "ah", "lidl", "other"];
export const LIST_NAMES = {
  ...Object.fromEntries(STORES.map(({ id, name }) => [id, name])),
  other: "Onbekend",
  all: "Complete lijst",
};

// "bio" goes wherever it's organic and only settles for less if it's organic nowhere; "trips" takes the
// first shop that has it at all.
export function assignStore(availability, preference) {
  const sellers = STORES.map(({ id }) => id).filter((id) => ["bio", "non_bio_only"].includes(availability[id]));
  const organic = preference === "bio" && sellers.find((id) => availability[id] === "bio");
  const store = organic || sellers[0];
  return store ? { store, bio: availability[store] === "bio" } : { store: "other", bio: null };
}

export function splitByStore(items, preference) {
  const sections = new Map(SECTION_ORDER.map((id) => [id, []]));
  for (const item of items) {
    const { store, bio } = assignStore(item.ingredient.availability, preference);
    sections.get(store).push({ ...item, bio });
  }
  return [...sections].filter(([, found]) => found.length > 0).map(([store, found]) => ({ store, items: found }));
}
