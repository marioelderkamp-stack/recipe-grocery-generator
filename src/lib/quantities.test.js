import { describe, expect, it } from "vitest";
import { addQuantities, normalizeQuantity, parseQuantity, shoppingAmount, toPerPerson, toReferenceSix } from "./quantities.js";

describe("parseQuantity", () => {
  it.each([
    ["900g", { amount: 900, unit: "g" }],
    ["67,5ml", { amount: 67.5, unit: "ml" }],
    ["3st", { amount: 3, unit: "st" }],
  ])("reads %s", (quantity, expected) => {
    expect(parseQuantity(quantity)).toEqual(expected);
  });

  it.each(["3 tenen", "2,5 blik", "900kg", "1.5g", "", "g"])("rejects %j", (quantity) => {
    expect(parseQuantity(quantity)).toBeNull();
  });
});

describe("normalizeQuantity", () => {
  it.each([
    ["300g", "300g"],
    [" 300 g ", "300g"],
    ["300 Gram", "300g"],
    ["1,5 kg", "1500g"],
    ["1.5kg", "1500g"],
    ["1.500g", "1500g"],
    ["1.500,5 g", "1500,5g"],
    ["2 el", "30ml"],
    ["1 tl.", "5ml"],
    ["2 dl", "200ml"],
    ["0,5 l", "500ml"],
    ["3 stuks", "3st"],
    ["0,5st", "0,5st"],
  ])("turns %j into %s", (typed, stored) => {
    expect(normalizeQuantity(typed)).toBe(stored);
  });

  it.each(["", "3", "een snufje", "2 blik", "0g", "300 g extra", "-5g"])("can't read %j", (typed) => {
    expect(normalizeQuantity(typed)).toBeNull();
  });
});

describe("per person versus voor 6 personen", () => {
  it("divides cleanly where it can", () => {
    expect(toPerPerson("675g")).toBe("112,5g");
    expect(toReferenceSix("112,5g")).toBe("675g");
  });

  it("gets back every amount it was given, down to a quarter", () => {
    for (let quarter = 1; quarter <= 8000; quarter++) {
      const quantity = `${String(quarter / 4).replace(".", ",")}st`;
      expect(toReferenceSix(toPerPerson(quantity))).toBe(quantity);
    }
  });
});

describe("addQuantities", () => {
  it("adds equal units and refuses the rest", () => {
    expect(addQuantities("0,1667st", "0,3333st")).toBe("0,5st");
    expect(addQuantities("100g", "12,5g")).toBe("112,5g");
    expect(addQuantities("100g", "1st")).toBeNull();
  });
});

describe("shoppingAmount", () => {
  const forOne = (quantity) => shoppingAmount([{ quantity, persons: 1 }]);

  it("scales each portion by its own headcount and names the unit once", () => {
    expect(shoppingAmount([{ quantity: "50g", persons: 3 }, { quantity: "75g", persons: 6 }])).toBe("600g");
  });

  it.each([
    ["114g", "125g"], ["161g", "150g"], ["280g", "275g"], ["355g", "350g"], ["100g", "100g"],
    ["73g", "75g"], ["38g", "40g"], ["67,5ml", "70ml"], ["2,25st", "2st"],
  ])("rounds %s to %s", (quantity, expected) => {
    expect(forOne(quantity)).toBe(expected);
  });

  it("never rounds a real amount down to nothing", () => {
    expect(forOne("1g")).toBe("5g");
    expect(forOne("0,1st")).toBe("1st");
  });

  it("rounds once, on the total", () => {
    // Three times 12 g is 36 g: 35 g, not three times 10 g.
    expect(shoppingAmount(Array(3).fill({ quantity: "12g", persons: 1 }))).toBe("35g");
  });

  it("gives a recipe back its own amount at the reference headcount", () => {
    expect(shoppingAmount([{ quantity: toPerPerson("900g"), persons: 6 }])).toBe("900g");
  });

  it("keeps units that can't be added apart", () => {
    expect(shoppingAmount([
      { quantity: "100g", persons: 3 }, { quantity: "1st", persons: 2 }, { quantity: "50g", persons: 1 },
    ])).toBe("350g + 2st");
  });

  it("is empty for an item without an amount", () => {
    expect(shoppingAmount([])).toBe("");
  });
});
