import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import { createApi } from "./api/api.js";
import { createApp } from "./state/app.js";
import { AppContext } from "./state/useApp.js";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";

const KEEP_UP_EVERY_MS = 20_000;

const api = createApi({
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_ANON_KEY,
  householdSecret: import.meta.env.VITE_HOUSEHOLD_SECRET,
});
const app = createApp({ api, storage: localStorage });

document.addEventListener("visibilitychange", () => (document.hidden ? app.saveCache() : app.resume()));
window.addEventListener("pagehide", app.saveCache);
window.addEventListener("online", app.resume);
setInterval(() => { if (!document.hidden) app.keepUp(); }, KEEP_UP_EVERY_MS);
app.start();

// An iPhone zooms in on a field with small text and stays that way. This stops it, and leaves pinching alone.
if (/iPhone|iPad/.test(navigator.userAgent)) {
  document.querySelector("meta[name=viewport]").content += ", maximum-scale=1";
}

// For opening the app without a connection, see serviceWorker.js. A browser only looks for a new version
// now and then; asking for it keeps the copy as new as what's on screen.
if (import.meta.env.PROD) {
  navigator.serviceWorker?.register("/sw.js").then((registration) => registration.update()).catch(() => {});
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <AppContext value={app}>
        <App />
      </AppContext>
    </ErrorBoundary>
  </StrictMode>,
);
