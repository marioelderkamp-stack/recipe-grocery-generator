import { afterEach, beforeEach, expect, it, vi } from "vitest";

const HOME = "https://kookplan.test";
const PAGE = "<p>kept page</p>";
const APP = "/assets/app-2.js";

let handlers;
let kept; // file → contents

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  handlers = {};
  kept = new Map([["/assets/app-1.js", "old app"]]);
  const cache = {
    addAll: async (files) => { for (const file of files) kept.set(file, "new app"); },
    keys: async () => [...kept.keys()].map((file) => new Request(HOME + file)),
    delete: async ({ url }) => kept.delete(new URL(url).pathname),
  };
  vi.stubGlobal("PAGE", PAGE);
  vi.stubGlobal("FILES", [APP]);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("from the server")));
  vi.stubGlobal("caches", { open: async () => cache, match: async (file) => kept.has(file) ? new Response(kept.get(file)) : undefined });
  vi.stubGlobal("self", {
    location: { origin: HOME },
    clients: { claim() {} },
    skipWaiting() {},
    addEventListener: (type, handler) => { handlers[type] = handler; },
  });
  await import("./serviceWorker.js");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Resolves to what the worker answers with, or undefined if it leaves the request to the browser.
function request(url, mode = "cors") {
  let answer;
  handlers.fetch({ request: { url, mode }, respondWith: (response) => { answer = response; } });
  return answer?.then((response) => response.text());
}
async function send(type) {
  let work;
  handlers[type]({ waitUntil: (promise) => { work = promise; } });
  await work;
}

it("opens the newest version when there's a connection", async () => {
  expect(await request(`${HOME}/`, "navigate")).toBe("from the server");
});

it("opens the one it kept without a connection, or when the server has a problem", async () => {
  fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  expect(await request(`${HOME}/`, "navigate")).toBe(PAGE);
  fetch.mockResolvedValueOnce(new Response("down", { status: 503 }));
  expect(await request(`${HOME}/`, "navigate")).toBe(PAGE);
});

it("doesn't wait forever for a slow connection", async () => {
  fetch.mockReturnValueOnce(new Promise(() => {}));
  const page = request(`${HOME}/`, "navigate");
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await page).toBe(PAGE);
});

it("keeps the files that go with the page, and no others", async () => {
  await send("install");
  expect([...kept.keys()]).toEqual(["/assets/app-1.js", APP]); // the version before may still be open
  await send("activate");
  expect([...kept.keys()]).toEqual([APP]);
  expect(await request(HOME + APP)).toBe("new app");
  expect(fetch).not.toHaveBeenCalled();
});

it("fetches a file that went missing", async () => {
  expect(await request(HOME + APP)).toBe("from the server");
});

it("leaves everything else to the browser", () => {
  expect(request("https://database.test/rest/v1/recipes")).toBeUndefined();
  expect(request(`https://elsewhere.test${APP}`)).toBeUndefined();
  expect(request(`${HOME}/manifest.json`)).toBeUndefined();
});
