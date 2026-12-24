import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { IconButton } from "../components/Button.jsx";
import { ErrorText } from "../components/Field.jsx";
import StoreBadge from "../components/StoreBadge.jsx";
import { classes } from "../components/classes.js";
import { failureText } from "../components/failureText.js";
import fields from "../components/fields.module.css";
import { AISLES, STAPLES, changesIn, findByName, ingredientDraft } from "../lib/ingredients.js";
import { STORES, nextStoreStatus } from "../lib/stores.js";
import { useApp } from "../state/useApp.js";
import styles from "./IngredientRow.module.css";

// One ingredient. It's locked until its pencil is tapped, and that unlocks everything about it, also what's
// behind the other tab. Changes stay in the row until the check mark: saving them one by one would make the
// row disappear as soon as it no longer matched a filter, halfway through.
export default function IngredientRow({ ingredient, usage, tab, onDelete, onMerge }) {
  const { getState, updateIngredient } = useApp();
  const [draft, setDraft] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const edit = (patch) => setDraft((now) => ({ ...now, ...patch }));
  const lock = () => {
    setDraft(null);
    setError(null);
  };
  const save = async () => {
    const { name, ...changes } = changesIn(draft, ingredient);
    const namesake = name && findByName(getState().ingredients, name);
    const isTaken = Boolean(namesake) && namesake.id !== ingredient.id;
    if (name && !isTaken) changes.name = name;
    setIsBusy(true);
    setError(null);
    try {
      if (Object.keys(changes).length > 0) await updateIngredient(ingredient.id, changes);
      if (isTaken) onMerge(namesake);
      else lock();
    } catch (failure) {
      setError(failureText(failure));
    }
    setIsBusy(false);
  };

  return (
    <li
      className={styles.ingredient}
      onKeyDown={(event) => {
        if (draft && event.key === "Enter" && event.target.matches("input")) save();
        if (draft && event.key === "Escape") lock();
      }}
    >
      <div className={styles.row}>
        <div className={styles.usage}>
          {draft && <IconButton label="Wijzigingen annuleren" icon={X} className={styles.cancel} disabled={isBusy} onClick={lock} />}
          {!draft && usage > 0 && (
            <span title={`Gebruikt in ${usage} recept${usage === 1 ? "" : "en"}`}>{usage}×</span>
          )}
          {!draft && usage === 0 && (
            <IconButton label={`${ingredient.name} verwijderen`} icon={Trash2} className={styles.delete} onClick={onDelete} />
          )}
        </div>
        {draft
          ? <IconButton label={`${ingredient.name} bevestigen`} icon={Check} size={17} className={styles.save} disabled={isBusy} onClick={save} />
          : <IconButton label={`${ingredient.name} bewerken`} icon={Pencil} className={styles.edit} onClick={() => setDraft(ingredientDraft(ingredient))} />}
        {draft
          ? (
            <input
              autoFocus
              className={classes(fields.input, styles.nameField)}
              value={draft.name}
              aria-label={`${ingredient.name} hernoemen`}
              autoComplete="off"
              autoCapitalize="none"
              onChange={(event) => edit({ name: event.target.value })}
            />
          )
          : <span className={styles.name}>{ingredient.name}</span>}
        <div className={styles.values}>
          {tab === "stores"
            ? <Stores availability={(draft ?? ingredient).availability} onChange={draft && ((availability) => edit({ availability }))} />
            : draft ? <InfoFields draft={draft} onChange={edit} /> : <Info ingredient={ingredient} />}
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

// `onChange` is only there while the row is unlocked.
const Stores = ({ availability, onChange }) => STORES.map((store) => (
  <StoreBadge
    key={store.id}
    store={store}
    status={availability[store.id]}
    onClick={onChange && (() => onChange({ ...availability, [store.id]: nextStoreStatus(availability[store.id]) }))}
  />
));

const Info = ({ ingredient: { aisleCategory, recipesPerUnit, staple } }) => (
  <>
    <span>{AISLES[aisleCategory] ?? "—"}</span>
    <span className={styles.number}>{recipesPerUnit}</span>
    <span>{STAPLES[staple] ?? "—"}</span>
  </>
);

const InfoFields = ({ draft, onChange }) => (
  <>
    <select
      className={styles.field}
      value={draft.aisleCategory ?? ""}
      aria-label={`${draft.name}: schap`}
      onChange={(event) => onChange({ aisleCategory: event.target.value || null })}
    >
      <option value="">—</option>
      {Object.entries(AISLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
    <input
      className={classes(styles.field, styles.number)}
      inputMode="numeric"
      value={draft.recipesPerUnit}
      aria-label={`${draft.name}: recepten per aankoop`}
      autoComplete="off"
      onChange={(event) => onChange({ recipesPerUnit: event.target.value })}
    />
    <select
      className={styles.field}
      value={draft.staple ?? ""}
      aria-label={`${draft.name}: vast op de lijst`}
      onChange={(event) => onChange({ staple: event.target.value || null })}
    >
      <option value="">—</option>
      {Object.entries(STAPLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  </>
);
