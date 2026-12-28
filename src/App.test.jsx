// @vitest-environment happy-dom

// The screens themselves, on data in memory: each thing people do with the app, once from start to finish.
// The rules behind it are tested in lib/, saving and loading in state/app.test.js.

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.jsx";
import { createApp } from "./state/app.js";
import { AppContext } from "./state/useApp.js";
import { NO_CONNECTION, createFakeApi, createStorage, makeIngredient, makeRecipe } from "./test/fakeApi.js";

const WEEK = "2026-12-20";
const [MON, WED, THU] = ["2026-12-21", "2026-12-23", "2026-12-24"];

const data = {
  ingredients: [
    makeIngredient({ id: "wortel", aisleCategory: "groente_fruit", availability: { lidl: "bio" } }),
    makeIngredient({ id: "kip", availability: { ah: "nonbio" } }),
    makeIngredient({ id: "boter", staple: "usual", availability: { lidl: "nonbio" } }),
    makeIngredient({ id: "wortels" }),
  ],
  recipes: [
    makeRecipe({ id: "Wortelsoep", ingredients: [{ ingredientId: "wortel", quantity: "50g", flexible: false }] }),
    makeRecipe({ id: "Kipcurry", tag: "vlees", ingredients: [{ ingredientId: "kip", quantity: "100g", flexible: false }] }),
    makeRecipe({ id: "Worteltaart", ingredients: [{ ingredientId: "wortels", quantity: "25g", flexible: false }] }),
    makeRecipe({ id: "Salade", course: "side" }),
  ],
  plan: { [WED]: { recipeId: "Wortelsoep", persons: 4 } },
};

let user;
let fake;
async function open(changes = {}) {
  fake = createFakeApi({ ...data, ...changes });
  const app = createApp({ api: fake.api, storage: createStorage(), now: () => new Date(2026, 11, 23, 18, 30) });
  render(<AppContext value={app}><App /></AppContext>);
  await app.start();
  await screen.findByRole("tablist", { name: "Weekplan" });
}

const click = async (name, area = screen) => user.click(area.getByRole("button", { name }));
const openTab = (name) => user.click(screen.getByRole("tab", { name }));
async function openScreen(name) {
  await click("Menu");
  await click(name);
}
const row = (day) => within(screen.getByRole("heading", { name: day }).closest("li"));
const dialog = (name) => within(screen.getByRole("dialog", { name }));
const noDialog = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  user = userEvent.setup();
  history.replaceState(null, ""); // the screen that's open is kept there
  // What this stand-in for a browser doesn't have.
  vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { offsetTop: 0, height: 700 }));
  HTMLCanvasElement.prototype.getContext = () => ({ measureText: (text) => ({ width: text.length * 50 }) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("opening", () => {
  it("offers to try again when there's nothing to show", async () => {
    fake = createFakeApi(data);
    fake.failWith(NO_CONNECTION);
    const app = createApp({ api: fake.api, storage: createStorage() });
    render(<AppContext value={app}><App /></AppContext>);
    await app.start();
    await screen.findByText("Geen verbinding");
    fake.failWith(null);
    await click("Opnieuw proberen");
    await screen.findByRole("tablist", { name: "Weekplan" });
  });

  it("goes to another screen and back", async () => {
    await open();
    await openScreen("Ingrediënten");
    screen.getByRole("heading", { name: "Ingrediënten beheren" });
    await openScreen("Recepten");
    screen.getByRole("heading", { name: "Recepten beheren" });
  });
});

describe("planning", () => {
  it("finds a dish for a day", async () => {
    await open();
    await click("Maaltijd toevoegen", row("donderdag 24 dec"));
    await user.type(screen.getByRole("searchbox", { name: "Zoek een maaltijd" }), "curry{Enter}");
    await noDialog();
    row("donderdag 24 dec").getByRole("button", { name: "Kipcurry — andere maaltijd zoeken" });
    expect(fake.db.plan[THU].recipeId).toBe("Kipcurry");
  });

  it("makes a plan for the whole week, and takes it back", async () => {
    await open();
    await click("Maak weekplan");
    expect(screen.queryByRole("button", { name: "Maaltijd toevoegen" })).toBeNull();
    await click("Ongedaan maken");
    expect(screen.getAllByRole("button", { name: "Maaltijd toevoegen" })).toHaveLength(6);
    await waitFor(() => expect(fake.db.plan[MON].recipeId).toBeNull());
    expect(fake.db.plan[WED].recipeId).toBe("Wortelsoep");
  });

  it("changes the amounts along with the number of people", async () => {
    await open();
    await click("Ingrediënten en bereidingswijze tonen", row("woensdag 23 dec"));
    screen.getByText("wortel 200g");
    await click("Meer personen");
    screen.getByText("wortel 250g");
    expect(fake.db.plan[WED].persons).toBe(5);
  });

  it("leaves a locked week alone", async () => {
    await open();
    await click("Weekplan vergrendelen");
    expect(screen.getByRole("button", { name: "Maak weekplan" }).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Maaltijd toevoegen" })).toBeNull();
    expect(fake.db.locked[WEEK]).toBe(true);
  });

  it("pauses a dish that was a disappointment", async () => {
    await open();
    await click("Beoordeel weekplan");
    await click("Niet alles was raak");
    await user.click(screen.getByRole("checkbox", { name: "Wortelsoep" }));
    await click("Volgende");
    await click("Wortelsoep pauzeren");
    await screen.findByText("Gepauzeerd");
    expect(fake.db.recipes.Wortelsoep.suspended).toBe(true);
  });
});

describe("shopping", () => {
  it("leaves out what's in the house already", async () => {
    await open();
    await openTab("Lijst");
    await user.click(screen.getByRole("checkbox", { name: /^wortel/ }));
    await openTab("Winkel");
    screen.getByRole("checkbox", { name: /boter/ });
    expect(screen.queryByRole("checkbox", { name: /wortel/ })).toBeNull();
    expect(fake.db.checked[WEEK]).toEqual({ wortel: true });
  });

  it("adds something it doesn't know yet once that's confirmed", async () => {
    await open();
    await openTab("Lijst");
    await user.type(screen.getByRole("combobox", { name: /^Item toevoegen/ }), "Hondenvoer{Enter}");
    await click("Albert Heijn: onbekend — wijzigen");
    await click("Hondenvoer toevoegen");
    await screen.findByText("Hondenvoer");
    await openTab("Winkel");
    within(screen.getByRole("heading", { name: "Albert Heijn" }).closest("section")).getByText("Hondenvoer");
  });

  it("ticks off one shop's list full screen", async () => {
    await open();
    await openTab("Winkel");
    await click(/^Afstreeplijstje/);
    const list = dialog("Afstreeplijstje Lidl");
    await user.click(list.getByRole("checkbox", { name: /wortel/ }));
    expect(list.getByRole("checkbox", { name: /wortel/ }).checked).toBe(true);
    await click("Terug naar boodschappenlijst", list);
    expect(screen.queryByRole("checkbox", { name: /wortel/ })).toBeNull();
  });
});

describe("recipes", () => {
  it("saves a new one, with an ingredient that didn't exist yet", async () => {
    await open();
    await openScreen("Recepten");
    await click("Nieuw recept toevoegen");
    await click("Recept opslaan");
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);

    await user.type(screen.getByRole("textbox", { name: /^Naam van het gerecht/ }), "Pannenkoeken");
    await user.type(screen.getByRole("textbox", { name: /^Bereidingstijd/ }), "25");
    await user.type(screen.getByRole("combobox", { name: "Ingrediënt 1" }), "bloem{Enter}1,2 kg");
    await click("Recept opslaan");
    await noDialog();
    screen.getByRole("button", { name: "Vegetarisch Pannenkoeken" });
    expect(Object.values(fake.db.recipes).find(({ name }) => name === "Pannenkoeken")).toMatchObject({
      prepMinutes: 25, ingredients: [{ ingredientId: "id-bloem", quantity: "200g" }],
    });
  });

  it("asks before throwing away what was typed", async () => {
    await open();
    await openScreen("Recepten");
    await click("Kipcurry bewerken");
    await user.type(screen.getByRole("textbox", { name: "Bereidingswijze" }), "Roer goed.");
    await user.click(screen.getByRole("dialog", { name: "Recept bewerken" })); // next to the form, that is
    await click("Verder bewerken");
    expect(screen.getByRole("textbox", { name: "Bereidingswijze" }).value).toBe("Roer goed.");
  });

  it("deletes one, from the week as well", async () => {
    await open();
    await openScreen("Recepten");
    await click("Wortelsoep verwijderen");
    dialog("Recept verwijderen?").getByText(/staat nog in je weekplan/);
    await click("Verwijderen", dialog("Recept verwijderen?"));
    await noDialog();
    expect(screen.queryByText("Wortelsoep")).toBeNull();
    expect(fake.db.plan[WED].recipeId).toBeNull();
  });

  it("opens an imported one to check it", async () => {
    await open();
    await openScreen("Recepten");
    await click("Recept importeren met AI");
    await user.type(screen.getByRole("textbox", { name: "Link naar het recept" }), "https://example.com/soep");
    await click("Importeren");
    await user.click(await screen.findByRole("button", { name: "Nakijken" }));
    expect(screen.getByRole("textbox", { name: /^Naam van het gerecht/ }).value).toBe("imported");
    expect(fake.calls("importRecipe")).toEqual([[{ url: "https://example.com/soep" }]]);
  });
});

describe("ingredients", () => {
  it("saves a row when it's confirmed, and keeps it open when that fails", async () => {
    await open();
    await openScreen("Ingrediënten");
    await click("wortel bewerken");
    await click("Albert Heijn: onbekend — wijzigen");
    fake.failWith(NO_CONNECTION);
    await click("wortel bevestigen");
    await screen.findByText(/Controleer je internetverbinding/);
    fake.failWith(null);
    await click("wortel bevestigen");
    await screen.findByRole("button", { name: "wortel bewerken" });
    expect(fake.db.ingredients.wortel.availability).toEqual({ lidl: "bio", ah: "bio" });
  });

  it("merges two when one gets the other's name", async () => {
    await open();
    await openScreen("Ingrediënten");
    await click("wortels bewerken");
    await user.type(screen.getByRole("textbox", { name: "wortels hernoemen" }), "{Backspace}{Enter}");
    await click("Samenvoegen");
    await noDialog();
    expect(screen.queryByText("wortels")).toBeNull();
    expect(fake.db.recipes.Worteltaart.ingredients).toMatchObject([{ ingredientId: "wortel", quantity: "25g" }]);
  });
});

describe("offers", () => {
  const offer = {
    ingredientId: "boter", store: "lidl", key: "lidl:1", name: "Roomboter", quantity: "250 g", priceCents: 199,
    originalCents: 249, multiQuantity: null, multiCents: null, bio: false, isMain: true, url: null,
    validFrom: "2026-12-21", validUntil: "2026-12-27",
  };
  const cookies = { ...offer, key: "lidl:2", name: "Roomboter koekjes" };

  it("shows an offer on the list once somebody says it's the thing they buy", async () => {
    await open({ offers: [offer, cookies] });
    await openTab("Winkel");
    expect(screen.queryByRole("button", { name: "Aanbieding boter" })).toBeNull();

    await click("Mogelijke aanbiedingen (1)");
    const review = dialog("Aanbiedingen nakijken");
    await click("Dit is het: Roomboter", review);
    await click("Niet dit: Roomboter koekjes", review);
    await click("Klaar", review);
    await noDialog();

    // The test data has no shop for butter, so the offer says whose it is.
    expect(screen.getByRole("button", { name: "Aanbieding boter" }).textContent).toBe("L: €1,99");
    expect(screen.queryByRole("button", { name: /Mogelijke aanbiedingen/ })).toBeNull();
    screen.getByRole("link", { name: "PrijsProfeet" });
    await waitFor(() => expect(fake.db.offerChoices.boter).toEqual({ "lidl:1": true, "lidl:2": false }));

    await openTab("Lijst");
    screen.getByRole("img", { name: "aanbieding" });
  });

  it("turns everything down in one go", async () => {
    await open({ offers: [offer, cookies] });
    await openTab("Winkel");
    await click("Mogelijke aanbiedingen (1)");
    await click("Niets hiervan", dialog("Aanbiedingen nakijken"));
    await click("Klaar", dialog("Aanbiedingen nakijken"));
    await noDialog();
    expect(screen.queryByRole("button", { name: /aanbieding/i })).toBeNull();
    await waitFor(() => expect(fake.db.offerChoices.boter).toEqual({ "lidl:1": false, "lidl:2": false }));
  });

  it("takes an answer back with a second tap", async () => {
    await open({ offers: [offer], offerChoices: { boter: { "lidl:1": true } } });
    await openTab("Winkel");
    await click("Aanbieding boter");
    await click("Dit is het: Roomboter", dialog("boter"));
    await click("Klaar", dialog("boter"));
    expect(screen.queryByRole("button", { name: "Aanbieding boter" })).toBeNull();
    await waitFor(() => expect(fake.db.offerChoices.boter).toEqual({ "lidl:1": null }));
  });
});
