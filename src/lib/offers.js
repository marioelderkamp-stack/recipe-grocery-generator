// Shop offers next to the grocery list. The server collects whatever could be about an ingredient (see
// supabase/functions/refresh-offers); somebody here says per product whether it really is what they buy.
//
// An offer:  { ingredientId, store, key, name, quantity, priceCents, originalCents, multiQuantity, multiCents,
//              bio, isMain, url, validFrom, validUntil }
// A choice:  choices[ingredientId][key] is true (that's the one), false (it isn't) or absent (not said yet).

import { DAY_NAMES, addDays, formatDay, weekdayOf } from "./dates.js";

// Shops the ingredient isn't bought at don't count. With nothing on record every shop might do.
export function sellsAt({ availability }, store) {
  const sells = (status) => status === "bio" || status === "non_bio_only";
  return Object.values(availability).some(sells) ? sells(availability[store]) : availability[store] !== "not_available";
}

// What runs during the week that's on screen, or what's left of it: ingredient id → offers. First what is the
// thing itself rather than something with it in, then organic, what has started already and the plainest name.
export function offersForWeek(offers, ingredients, { weekStart, today }) {
  const from = today > weekStart ? today : weekStart;
  const until = addDays(weekStart, 6);
  const found = new Map();
  if (from > until) return found;
  for (const offer of offers) {
    const ingredient = ingredients[offer.ingredientId];
    const runs = (!offer.validUntil || offer.validUntil >= from) && (!offer.validFrom || offer.validFrom <= until);
    if (!ingredient || !runs || !sellsAt(ingredient, offer.store)) continue;
    if (!found.has(ingredient.id)) found.set(ingredient.id, []);
    found.get(ingredient.id).push(offer);
  }
  const later = (offer) => Number(offer.validFrom > today);
  for (const list of found.values()) {
    list.sort((a, b) => b.isMain - a.isMain || b.bio - a.bio || later(a) - later(b) || a.name.length - b.name.length
      || a.name.localeCompare(b.name, "nl") || a.priceCents - b.priceCents);
  }
  return found;
}

export const choiceFor = (choices, offer) => choices[offer.ingredientId]?.[offer.key] ?? null;

// The offer to show on the list: one somebody said yes to, at the shop the item is listed under if possible.
export function offerToShow(offers, choices, store) {
  const approved = offers.filter((offer) => choiceFor(choices, offer) === true);
  return approved.find((offer) => offer.store === store) ?? approved[0] ?? null;
}

const euro = (cents) => `€${(cents / 100).toFixed(2).replace(".", ",")}`;

// "€3,79" or "3 voor €5,98".
export const dealText = ({ priceCents, multiQuantity, multiCents }) =>
  (multiQuantity && multiCents ? `${multiQuantity} voor ${euro(multiCents)}` : euro(priceCents));

// What it costs otherwise, if that says something.
export const usualText = ({ priceCents, originalCents, multiQuantity }) =>
  (originalCents > priceCents ? `${multiQuantity ? "per stuk " : ""}${euro(originalCents)}` : "");

export function periodText({ validFrom, validUntil }, today) {
  const day = (date) => `${DAY_NAMES[weekdayOf(date)]} ${formatDay(date)}`;
  if (validFrom > today) return `vanaf ${day(validFrom)}`;
  return validUntil ? `t/m ${day(validUntil)}` : "";
}
