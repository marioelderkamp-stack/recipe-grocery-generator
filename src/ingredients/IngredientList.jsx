import { useState } from "react";
import { Filter, Plus } from "lucide-react";
import { Button, IconButton } from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import ScreenTitle from "../components/ScreenTitle.jsx";
import SearchInput from "../components/SearchInput.jsx";
import { TabPanel, Tabs } from "../components/Tabs.jsx";
import {
  NO_FILTERS, REGULAR_THRESHOLD, cleanName, countFilters, countUsage, filterIngredients, findByName,
} from "../lib/ingredients.js";
import { STORES } from "../lib/stores.js";
import { useApp, useAppState } from "../state/useApp.js";
import Filters from "./Filters.jsx";
import IngredientRow from "./IngredientRow.jsx";
import MergeDialog from "./MergeDialog.jsx";
import NewIngredient from "./NewIngredient.jsx";
import styles from "./IngredientList.module.css";

const TABS = [["stores", "Beschikbaarheid"], ["info", "Aanvullende info"]];
const CAPTIONS = { stores: STORES.map(({ name }) => name), info: ["Schap", "Per aankoop", "Vast"] };
const COLUMNS = { stores: "repeat(3, minmax(0, 1fr))", info: "minmax(0, 4fr) minmax(0, 3fr) minmax(0, 4fr)" };

// The Ingrediënten screen: everything the app knows about an ingredient, one half of it at a time.
export default function IngredientList({ onBack }) {
  const { deleteIngredient } = useApp();
  const { ingredients, recipes } = useAppState();
  const [tab, setTab] = useState("stores");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  // The dialog that's open, if any: { filters: true }, { adding: name }, { deleting } or { merging: { from, into } }.
  const [dialog, setDialog] = useState({});
  const close = () => setDialog({});

  const columns = { "--columns": COLUMNS[tab] }; // the captions and the rows have to agree on these
  const usage = countUsage(recipes);
  const found = filterIngredients(ingredients, { query, filters, usage });
  const activeFilters = countFilters(filters);

  // The search field doubles as the way to add something: what can't be found is one tap away from existing.
  const typedName = cleanName(query);
  const exists = Boolean(findByName(ingredients, typedName));
  const canAdd = typedName !== "" && !exists;
  const add = () => { if (canAdd) setDialog({ adding: typedName }); };

  return (
    <>
      <ScreenTitle onBack={onBack}>Ingrediënten beheren</ScreenTitle>
      <Help />

      <div className={styles.top}>
        <div className={styles.search}>
          <SearchInput
            label="Zoek of nieuw ingrediënt"
            placeholder="Zoek/nieuw ingrediënt…"
            autoCapitalize="none"
            value={query}
            onChange={setQuery}
            onKeyDown={(event) => { if (event.key === "Enter") add(); }}
          />
          <IconButton
            label={canAdd ? `${typedName} toevoegen` : "Ingrediënt toevoegen"}
            icon={Plus}
            size={16}
            className={styles.add}
            disabled={!canAdd}
            onClick={add}
          />
          <Button
            icon={Filter}
            aria-label={activeFilters > 0 ? `Filteren (${activeFilters} actief)` : "Filteren"}
            className={styles.filter}
            onClick={() => setDialog({ filters: true })}
          >
            {activeFilters > 0 && <span className={styles.badge}>{activeFilters}</span>}
          </Button>
        </div>
        <div className={styles.header}>
          <span className={styles.usage}>Gebr.</span>
          <span>Naam</span>
          <Tabs
            name="ingredients"
            label="Welke gegevens"
            className={styles.toggle}
            tabs={TABS}
            active={tab}
            onChange={setTab}
          />
        </div>
        <div className={styles.captions} style={columns}>
          {CAPTIONS[tab].map((caption) => <span key={caption}>{caption}</span>)}
        </div>
      </div>

      <TabPanel name="ingredients" active={tab}>
        <ul style={columns}>
          {found.map((ingredient) => (
            <IngredientRow
              key={ingredient.id}
              ingredient={ingredient}
              usage={usage.get(ingredient.id) ?? 0}
              tab={tab}
              onDelete={() => setDialog({ deleting: ingredient })}
              onMerge={(into) => setDialog({ merging: { from: ingredient, into } })}
            />
          ))}
        </ul>
        {found.length === 0 && (
          <p className={styles.nothing}>
            Geen ingrediënten gevonden{activeFilters > 0 && " — pas de filters aan"}
            {activeFilters === 0 && canAdd && " — tik op + om het toe te voegen"}.
          </p>
        )}
      </TabPanel>

      {dialog.filters && <Filters filters={filters} onChange={setFilters} onClose={close} />}
      {dialog.adding && <NewIngredient name={dialog.adding} onClose={close} onAdded={() => { close(); setQuery(""); }} />}
      {dialog.merging && <MergeDialog {...dialog.merging} onClose={close} />}
      {dialog.deleting && (
        <ConfirmDialog
          title="Ingrediënt verwijderen?"
          action="Verwijderen"
          onConfirm={() => deleteIngredient(dialog.deleting.id)}
          onClose={close}
        >
          Weet je zeker dat je <strong>{dialog.deleting.name}</strong> wilt verwijderen? Dit kan niet ongedaan
          worden gemaakt.
        </ConfirmDialog>
      )}
    </>
  );
}

const Help = () => (
  <details className={styles.help}>
    <summary>Hoe werkt dit?</summary>
    <ul>
      <li>
        Tik op het <b>potlood</b> om een rij te ontgrendelen, en op het <b>vinkje</b> om hem op te slaan en weer
        te vergrendelen. Een naam die al bestaat voegt de twee samen.
      </li>
      <li><b>Winkels</b>: tik op een ontgrendelde winkel voor bio, niet-bio of niet verkrijgbaar.</li>
      <li>
        <b>Per aankoop</b>: hoeveel recepten één aankoop meegaat. Boven de {REGULAR_THRESHOLD}, zoals bij zout of
        olijfolie, begint het doorgestreept op de lijst.
      </li>
      <li>
        <b>Vast</b>: staat elke week op de lijst. Gebruikelijk (zoals boter) haal je altijd in huis, een Suggestie
        begint doorgestreept.
      </li>
    </ul>
  </details>
);
