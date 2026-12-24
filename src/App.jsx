import { useState } from "react";
import Header from "./Header.jsx";
import { Button } from "./components/Button.jsx";
import Snackbar from "./components/Snackbar.jsx";
import Spinner from "./components/Spinner.jsx";
import SyncStatus from "./components/SyncStatus.jsx";
import IngredientList from "./ingredients/IngredientList.jsx";
import Planner from "./planner/Planner.jsx";
import RecipeForm from "./recipes/RecipeForm.jsx";
import RecipeList from "./recipes/RecipeList.jsx";
import { useApp, useAppState } from "./state/useApp.js";
import { useView } from "./useView.js";
import styles from "./App.module.css";

export default function App() {
  const { status } = useAppState();
  const [view, show] = useView();
  const [tab, setTab] = useState("gerechten");
  const [form, setForm] = useState(null); // the recipe form: { recipe }, with null for a new one
  const editRecipe = (recipe) => setForm({ recipe });
  const goBack = () => show("planner");

  if (status !== "ready") return <Opening hasFailed={status === "failed"} />;
  return (
    <>
      <Header view={view} onShow={show} />
      <main className={styles.main}>
        <SyncStatus />
        {view === "planner" && <Planner tab={tab} onTabChange={setTab} onEditRecipe={editRecipe} />}
        {view === "recipes" && <RecipeList onEdit={editRecipe} onBack={goBack} />}
        {view === "ingredients" && <IngredientList onBack={goBack} />}
      </main>
      {form && <RecipeForm recipe={form.recipe} onClose={() => setForm(null)} />}
      <Snackbar />
    </>
  );
}

// Only for a phone that hasn't opened the app before; after that there's always something to show.
function Opening({ hasFailed }) {
  const { refresh } = useApp();
  const [isBusy, setIsBusy] = useState(false);
  const retry = async () => {
    setIsBusy(true);
    await refresh();
    setIsBusy(false);
  };
  if (!hasFailed || isBusy) {
    return (
      <main className={styles.opening}>
        <Spinner size={28} role="img" aria-label="Laden" />
      </main>
    );
  }
  return (
    <main className={styles.opening}>
      <h1>Geen verbinding</h1>
      <p>Het weekplan kon niet worden opgehaald. Controleer je internetverbinding.</p>
      <Button tone="ink" onClick={retry}>Opnieuw proberen</Button>
    </main>
  );
}
