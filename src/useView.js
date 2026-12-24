import { useEffect, useState } from "react";

// Which screen is open: "planner", "recipes" or "ingredients". The other two sit on top of the planner in
// the browser's history, so the phone's back button returns to it instead of closing the app.
export function useView() {
  const [view, setView] = useState(() => history.state?.view ?? "planner");

  useEffect(() => {
    const follow = () => setView(history.state?.view ?? "planner");
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  const show = (next) => {
    if (next === view) return;
    if (next === "planner") {
      history.back(); // which ends up in `follow`
      return;
    }
    if (view === "planner") history.pushState({ view: next }, "");
    else history.replaceState({ view: next }, "");
    setView(next);
  };
  return [view, show];
}
