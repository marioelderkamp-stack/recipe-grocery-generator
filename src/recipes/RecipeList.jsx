import { useState } from "react";
import { ChevronDown, ChevronUp, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button, Chip, Chips, IconButton } from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import ScreenTitle from "../components/ScreenTitle.jsx";
import SearchInput from "../components/SearchInput.jsx";
import { TabPanel, Tabs } from "../components/Tabs.jsx";
import TagIcon from "../components/TagIcon.jsx";
import { isPlannedFrom } from "../lib/plan.js";
import { REFERENCE_PERSONS, toReferenceSix } from "../lib/quantities.js";
import { TAGS, isSide, searchRecipes } from "../lib/recipes.js";
import { useApp, useAppState } from "../state/useApp.js";
import ImportRecipe from "./ImportRecipe.jsx";
import styles from "./RecipeList.module.css";

const TABS = [["active", "Actief"], ["suspended", "Gepauzeerd"]];

// The Recepten screen. `onEdit` opens the form, with a recipe or without one for a new recipe.
export default function RecipeList({ onEdit, onBack }) {
  const { recipes, ingredients } = useAppState();
  const [tab, setTab] = useState("active");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  const inTab = Object.values(recipes).filter(({ suspended }) => suspended === (tab === "suspended"));
  const found = searchRecipes(inTab.filter((recipe) => !tag || recipe.tag === tag), query, ingredients);

  return (
    <>
      <ScreenTitle onBack={onBack}>Recepten beheren</ScreenTitle>
      <div className={styles.actions}>
        <Button tone="sage" icon={Plus} className={styles.add} onClick={() => onEdit(null)}>Nieuw recept toevoegen</Button>
        <Button
          tone="purple"
          icon={Sparkles}
          aria-label="Recept importeren met AI"
          title="Recept importeren met AI"
          onClick={() => setIsImporting(true)}
        />
      </div>

      <Tabs name="recipes" label="Welke recepten" tabs={TABS} active={tab} onChange={setTab} />
      <TabPanel name="recipes" active={tab}>
        <div className={styles.filters}>
          <SearchInput
            label="Zoek recepten"
            placeholder="Zoek op naam of ingrediënt…"
            value={query}
            onChange={setQuery}
          />
          <Chips role="group" aria-label="Categorie" className={styles.tags}>
            <Chip isActive={!tag} onClick={() => setTag(null)} className={styles.all}>Alle</Chip>
            {Object.entries(TAGS).map(([id, label]) => (
              <Chip key={id} data-tag={id} isActive={tag === id} onClick={() => setTag(tag === id ? null : id)}>{label}</Chip>
            ))}
          </Chips>
        </div>
        {found.length > 0 ? (
          <ul className={styles.recipes}>
            {found.map((recipe) => (
              <RecipeRow
                key={recipe.id}
                recipe={recipe}
                isOpen={openId === recipe.id}
                onToggle={() => setOpenId(openId === recipe.id ? null : recipe.id)}
                onEdit={() => onEdit(recipe)}
                onDelete={() => setDeleting(recipe)}
              />
            ))}
          </ul>
        ) : (
          <p className={styles.nothing}>
            {inTab.length > 0 && "Geen recepten gevonden voor deze zoekopdracht."}
            {inTab.length === 0 && tab === "suspended" && "Geen gepauzeerde recepten."}
            {inTab.length === 0 && tab === "active" && "Nog geen recepten. Voeg er hierboven een toe."}
          </p>
        )}
      </TabPanel>

      {isImporting && (
        <ImportRecipe
          onClose={() => setIsImporting(false)}
          onReview={(id) => { setIsImporting(false); onEdit(recipes[id]); }}
        />
      )}
      {deleting && <DeleteRecipe recipe={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

function RecipeRow({ recipe, isOpen, onToggle, onEdit, onDelete }) {
  const { ingredients } = useAppState();
  const amounts = recipe.ingredients.map(({ ingredientId, quantity }) =>
    `${ingredients[ingredientId]?.name ?? "?"}\u00a0${toReferenceSix(quantity)}`);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <li className={styles.recipe}>
      <div className={styles.row}>
        <IconButton label={`${recipe.name} verwijderen`} icon={Trash2} className={styles.delete} onClick={onDelete} />
        <button type="button" aria-expanded={isOpen} className={styles.name} onClick={onToggle}>
          <TagIcon tag={recipe.tag} />
          <span>
            {recipe.name}
            {isSide(recipe) && <small>Bijgerecht</small>}
          </span>
        </button>
        <span className={styles.minutes}>{recipe.prepMinutes} min</span>
        <IconButton label={`${recipe.name} bewerken`} icon={Pencil} className={styles.edit} onClick={onEdit} />
        {/* The name does the same thing, so one of the two is enough for a keyboard or a screen reader. */}
        <button type="button" aria-hidden="true" tabIndex={-1} className={styles.chevron} onClick={onToggle}>
          <Chevron size={20} />
        </button>
      </div>
      {isOpen && (
        <div className={styles.details}>
          <p className={styles.amounts}><b>Voor {REFERENCE_PERSONS} personen</b><br />{amounts.join(" · ")}</p>
          {recipe.instructions && <p className={styles.instructions}>{recipe.instructions}</p>}
        </div>
      )}
    </li>
  );
}

function DeleteRecipe({ recipe, onClose }) {
  const { deleteRecipe } = useApp();
  const { plan, today } = useAppState();
  return (
    <ConfirmDialog title="Recept verwijderen?" action="Verwijderen" onConfirm={() => deleteRecipe(recipe.id)} onClose={onClose}>
      Weet je zeker dat je <strong>{recipe.name}</strong> wilt verwijderen? Dit kan niet ongedaan worden gemaakt.
      {isPlannedFrom(plan, today, recipe.id) && " Het staat nog in je weekplan en verdwijnt daar dan ook uit."}
    </ConfirmDialog>
  );
}
