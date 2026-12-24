import { describe, expect, it } from "vitest";
import { assignStore, nextStoreStatus, splitByStore } from "./stores.js";

describe("assignStore", () => {
  it("prefers organic over fewer trips when asked for the most organic", () => {
    const availability = { lidl: "non_bio_only", ah: "bio", ekoplaza: "bio" };
    expect(assignStore(availability, "bio")).toEqual({ store: "ah", bio: true });
    expect(assignStore(availability, "trips")).toEqual({ store: "lidl", bio: false });
  });

  it("falls back to the nearest shop when it's organic nowhere", () => {
    expect(assignStore({ lidl: "not_available", ah: "non_bio_only", ekoplaza: "non_bio_only" }, "bio"))
      .toEqual({ store: "ah", bio: false });
  });

  it("says so when no shop has it, or nothing is known", () => {
    expect(assignStore({}, "bio")).toEqual({ store: "other", bio: null });
    expect(assignStore({ lidl: "not_available" }, "trips")).toEqual({ store: "other", bio: null });
  });
});

describe("splitByStore", () => {
  const item = (name, availability) => ({ name, ingredient: { availability } });

  it("puts every item in exactly one section and leaves out empty sections", () => {
    const sections = splitByStore([
      item("melk", { lidl: "bio" }),
      item("tahin", { ekoplaza: "bio" }),
      item("iets nieuws", {}),
      item("brood", { lidl: "non_bio_only" }),
    ], "bio");
    expect(sections.map(({ store, items }) => [store, items.map((i) => i.name)])).toEqual([
      ["ekoplaza", ["tahin"]], ["lidl", ["melk", "brood"]], ["other", ["iets nieuws"]],
    ]);
    expect(sections[1].items.map((i) => i.bio)).toEqual([true, false]);
  });
});

describe("nextStoreStatus", () => {
  it("cycles, starting at bio when nothing is known", () => {
    expect(nextStoreStatus(undefined)).toBe("bio");
    expect(nextStoreStatus("bio")).toBe("non_bio_only");
    expect(nextStoreStatus("non_bio_only")).toBe("not_available");
    expect(nextStoreStatus("not_available")).toBe("bio");
  });
});
