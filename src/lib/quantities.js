// A stored quantity is "<amount><unit>" with a decimal comma and exactly one of three units, so amounts
// from several recipes can be added up: "112,5g", "30ml", "0,5st". The database enforces the format.
//
// Recipes are stored PER PERSON but written and shown "voor 6 personen".
export const REFERENCE_PERSONS = 6;

const STORED = /^(\d+(?:,\d+)?)(g|ml|st)$/;

export function parseQuantity(quantity) {
  const match = STORED.exec(quantity);
  return match && { amount: Number(match[1].replace(",", ".")), unit: match[2] };
}

function format(amount, decimals, unit) {
  const factor = 10 ** decimals;
  return String(Math.round(amount * factor) / factor).replace(".", ",") + unit;
}

// What people actually type, and the stored unit it stands for.
const TYPED_UNITS = {
  g: ["g", 1], gr: ["g", 1], gram: ["g", 1], kg: ["g", 1000], kilo: ["g", 1000],
  ml: ["ml", 1], cl: ["ml", 10], dl: ["ml", 100], l: ["ml", 1000], liter: ["ml", 1000],
  tl: ["ml", 5], theelepel: ["ml", 5], theelepels: ["ml", 5],
  el: ["ml", 15], eetlepel: ["ml", 15], eetlepels: ["ml", 15],
  st: ["st", 1], stuk: ["st", 1], stuks: ["st", 1],
};
const TYPED = /^(\d+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?)\s*([a-z]+)\.?$/;
const THOUSANDS = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/;

// Turns typed input ("1,5 kg", "2 el", "300 Gram") into the stored format, or null if it can't be read.
export function normalizeQuantity(typed) {
  const match = TYPED.exec(typed.trim().toLowerCase());
  const unit = match && TYPED_UNITS[match[2]];
  if (!unit) return null;
  // "1.500" is fifteen hundred in Dutch, not one and a half.
  const digits = THOUSANDS.test(match[1]) ? match[1].replaceAll(".", "") : match[1];
  const amount = Number(digits.replace(",", ".")) * unit[1];
  return amount > 0 ? format(amount, 4, unit[0]) : null;
}

// Four decimals stored and two shown: that way an amount that doesn't divide by six (340g, 2,25st) comes
// back exactly as it was typed.
export function toPerPerson(quantityForSix) {
  const { amount, unit } = parseQuantity(quantityForSix);
  return format(amount / REFERENCE_PERSONS, 4, unit);
}

export function toReferenceSix(quantityPerPerson) {
  const parsed = parseQuantity(quantityPerPerson);
  return parsed ? format(parsed.amount * REFERENCE_PERSONS, 2, parsed.unit) : quantityPerPerson;
}

// Two stored amounts together, or null if their units can't be added.
export function addQuantities(a, b) {
  const [first, second] = [parseQuantity(a), parseQuantity(b)];
  return first.unit === second.unit ? format(first.amount + second.amount, 4, first.unit) : null;
}

// Rounds to something you'd actually buy: whole items, steps of 25 from 100 g/ml up, steps of 5 below.
// Never rounds a real amount away to nothing.
function roundForShopping(amount, unit) {
  if (unit === "st") return Math.max(1, Math.round(amount));
  const step = amount >= 100 ? 25 : 5;
  return Math.max(step, Math.round(amount / step) * step);
}

// Adds up portions ({ quantity, persons }) of one ingredient into a single amount to buy. Rounding
// happens once, on the total. Units that can't be added stay side by side: "300g + 2st".
export function shoppingAmount(portions) {
  const totals = new Map();
  for (const { quantity, persons } of portions) {
    const parsed = parseQuantity(quantity);
    if (parsed) totals.set(parsed.unit, (totals.get(parsed.unit) ?? 0) + parsed.amount * persons);
  }
  return [...totals]
    // The per-person amounts carry a rounding error in the fourth decimal; drop it before it can tip a half.
    .map(([unit, total]) => `${roundForShopping(Math.round(total * 100) / 100, unit)}${unit}`)
    .join(" + ");
}
