import { describe, expect, it } from "vitest";
import { pageText, parseLink } from "./page.ts";

const jsonLd = (content) => `<script type="application/ld+json">${content}</script>`;
const soup = {
  "@type": "Recipe", name: "Soep", image: ["https://example.com/foto.jpg"], recipeYield: "4 personen",
  recipeIngredient: ["2 uien"],
  recipeInstructions: [{ "@type": "HowToSection", name: "Koken", itemListElement: [{ "@type": "HowToStep", text: "Kook het gaar.", url: "#stap-1" }] }],
};

describe("pageText", () => {
  it("puts the recipe the page describes itself first, without what isn't about cooking", () => {
    const [recipe, ...text] = pageText(`<h1>Lekker!</h1>${jsonLd(JSON.stringify({ "@graph": [{ "@type": "WebPage" }, soup] }))}`).split("\n\n");
    expect(JSON.parse(recipe)).toEqual({
      name: "Soep", recipeYield: "4 personen", recipeIngredient: ["2 uien"],
      recipeInstructions: [{ name: "Koken", itemListElement: [{ text: "Kook het gaar." }] }],
    });
    expect(text).toEqual(["Lekker!"]);
  });

  it("recognises a recipe that is something else as well", () => {
    expect(pageText(jsonLd(JSON.stringify([{ ...soup, "@type": ["Recipe", "NewsArticle"] }])))).toContain("2 uien");
  });

  it("reads JSON-LD with line breaks inside a text", () => {
    expect(pageText(jsonLd('{"@type":"Recipe","name":"Soep",\n"description":"Lekker\nwarm"}'))).toContain('"description":"Lekker warm"');
  });

  it("makes do with the text when the JSON-LD is broken or about something else", () => {
    expect(pageText(`${jsonLd('{"@type":"Recipe",')}<p>2 uien</p>`)).toBe("2 uien");
    expect(pageText(`${jsonLd('{"@type":"Organization","name":"Site"}')}<p>2 uien</p>`)).toBe("2 uien");
  });

  it("keeps the lines and leaves out menus, scripts and comments", () => {
    const html = `<nav><a>Recepten</a></nav><script>let a = "<p>nee</p>"</script><!-- <p>nee</p> --><style>p{}</style>
      <ul><li>2&nbsp;uien</li><li>zout &amp; peper</li></ul><p>Snijd.<br>Bak.<br />Klaar.</p><footer>Contact</footer>`;
    expect(pageText(html)).toBe("2 uien\nzout & peper\nSnijd.\nBak.\nKlaar.");
  });
});

describe("parseLink", () => {
  it("finds the link in what was shared or typed", () => {
    expect(parseLink("Kijk dit recept: https://example.com/soep?p=1 (lekker)").href).toBe("https://example.com/soep?p=1");
    expect(parseLink("example.com/soep").href).toBe("https://example.com/soep");
  });

  it("refuses what isn't one", () => {
    expect(() => parseLink("een lekkere soep")).toThrow("Dat is geen goede link.");
  });
});
