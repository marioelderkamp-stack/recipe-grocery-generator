import { describe, expect, it } from "vitest";
import { dealText, offerToShow, offersForWeek, periodText, sellsAt, usualText } from "./offers.js";

const WEEK = "2026-12-20";
const offer = (changes) => ({
  ingredientId: "i", store: "ah", key: changes.name, name: "Boter", priceCents: 200, originalCents: 250,
  multiQuantity: null, multiCents: null, bio: false, isMain: true, validFrom: "2026-12-21", validUntil: "2026-12-27", ...changes,
});
const ingredients = { i: { id: "i", availability: {} } };
const names = (offers, when = { weekStart: WEEK, today: "2026-12-26" }) =>
  (offersForWeek(offers, ingredients, when).get("i") ?? []).map(({ name }) => name);

describe("sellsAt", () => {
  it("keeps to the shops it's bought at, and takes any shop when none is known", () => {
    const at = (availability, store) => sellsAt({ availability }, store);
    expect(at({ ekoplaza: "bio", ah: "not_available" }, "ekoplaza")).toBe(true);
    expect(at({ ekoplaza: "bio" }, "lidl")).toBe(false);
    expect(at({}, "lidl")).toBe(true);
    expect(at({ lidl: "not_available" }, "lidl")).toBe(false);
    expect(at({ lidl: "not_available" }, "ah")).toBe(true);
  });
});

describe("offersForWeek", () => {
  it("takes what runs in what's left of the week", () => {
    expect(names([
      offer({ name: "voorbij", validUntil: "2026-12-25" }),
      offer({ name: "loopt" }),
      offer({ name: "zonder einde", validUntil: null }),
      offer({ name: "te laat", validFrom: "2026-12-28", validUntil: "2027-01-03" }),
    ])).toEqual(["loopt", "zonder einde"]);
  });

  it("shows next week what starts then, and nothing for a week that's over", () => {
    const next = offer({ name: "volgende week", validFrom: "2026-12-28", validUntil: "2027-01-03" });
    expect(names([next], { weekStart: "2026-12-27", today: "2026-12-26" })).toEqual(["volgende week"]);
    expect(names([offer({ name: "toen" })], { weekStart: "2026-12-13", today: "2026-12-26" })).toEqual([]);
  });

  it("puts the thing itself before what only has it in", () => {
    expect(names([offer({ name: "Boter cake mix", isMain: false, bio: true }), offer({ name: "Ongezouten boter" })]))
      .toEqual(["Ongezouten boter", "Boter cake mix"]);
  });

  it("puts organic first, then what has started, then the plainest name", () => {
    expect(names([
      offer({ name: "Boter met zeezout" }), offer({ name: "Boter" }),
      offer({ name: "Biologische boter straks", bio: true, validFrom: "2026-12-25" }),
      offer({ name: "Biologische boter", bio: true }),
    ], { weekStart: WEEK, today: "2026-12-23" })).toEqual(["Biologische boter", "Biologische boter straks", "Boter", "Boter met zeezout"]);
  });
});

describe("offerToShow", () => {
  const offers = [offer({ name: "a" }), offer({ name: "b", store: "lidl" }), offer({ name: "c" })];

  it("only shows what somebody said yes to, preferably at the item's own shop", () => {
    expect(offerToShow(offers, {}, "ah")).toBeNull();
    expect(offerToShow(offers, { i: { a: false, b: true, c: true } }, "ah").name).toBe("c");
    expect(offerToShow(offers, { i: { b: true } }, "ah").name).toBe("b");
  });
});

describe("texts", () => {
  it("writes prices and dates the way they're read", () => {
    expect(dealText(offer({ priceCents: 379 }))).toBe("€3,79");
    expect(dealText(offer({ multiQuantity: 3, multiCents: 598 }))).toBe("3 voor €5,98");
    expect(usualText(offer({}))).toBe("€2,50");
    expect(usualText(offer({ originalCents: null }))).toBe("");
    expect(periodText(offer({}), "2026-12-26")).toBe("t/m zo 27 dec");
    expect(periodText(offer({ validFrom: "2026-12-28" }), "2026-12-26")).toBe("vanaf ma 28 dec");
  });
});
