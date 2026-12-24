import { useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, Chip, Chips, IconButton } from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { ErrorText, Field, FieldGroup } from "../components/Field.jsx";
import Modal, { ModalButtons } from "../components/Modal.jsx";
import SuggestInput from "../components/SuggestInput.jsx";
import { classes } from "../components/classes.js";
import { failureText } from "../components/failureText.js";
import fields from "../components/fields.module.css";
import { REFERENCE_PERSONS, normalizeQuantity } from "../lib/quantities.js";
import { COURSES, RECIPE_NAME_MAX_LENGTH, TAGS, draftOf, emptyDraft, emptyRow, readDraft } from "../lib/recipes.js";
import { useApp, useAppState } from "../state/useApp.js";
import styles from "./RecipeForm.module.css";

// Edits a recipe, or makes a new one when there's none. The new one gets its id here rather than on saving,
// so trying again after a failed attempt can't leave it there twice.
export default function RecipeForm({ recipe, onClose }) {
  const { saveRecipe } = useApp();
  const { ingredients } = useAppState();
  const [initial] = useState(() => (recipe ? draftOf(recipe, ingredients) : { ...emptyDraft(), id: crypto.randomUUID() }));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState({}); // per field of the draft, and "saving"
  const [isBusy, setIsBusy] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const form = useRef(null);

  // `value` can be a function of the field's current value.
  const set = (field, value) => {
    setDraft((now) => ({ ...now, [field]: typeof value === "function" ? value(now[field]) : value }));
    setErrors((now) => ({ ...now, [field]: null, saving: null }));
  };
  const showErrors = (found) => {
    setErrors(found);
    // The button is at the bottom, and what's wrong may be far above it.
    requestAnimationFrame(() => form.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "center" }));
  };

  // A tap next to the form or on the back button is easily made by accident.
  const dismiss = () => {
    if (isBusy) return;
    if (JSON.stringify(draft) === JSON.stringify(initial)) onClose();
    else setIsLeaving(true);
  };
  const save = async () => {
    const { recipe: read, errors: found } = readDraft(draft, ingredients);
    if (found) {
      showErrors(found);
      return;
    }
    setIsBusy(true);
    try {
      await saveRecipe(read, { isNew: !recipe });
      onClose();
    } catch (failure) {
      showErrors({ saving: failureText(failure) });
      setIsBusy(false);
    }
  };

  const nameLabel = (
    <>
      Naam van het gerecht
      <span className={styles.count} data-full={draft.name.length >= RECIPE_NAME_MAX_LENGTH || undefined}>
        {draft.name.length}/{RECIPE_NAME_MAX_LENGTH}
      </span>
    </>
  );
  return (
    <>
      <Modal title={recipe ? "Recept bewerken" : "Nieuw recept"} onClose={dismiss}>
        <div ref={form}>
          <Field label={nameLabel} error={errors.name}>
            {(props) => (
              <input
                {...props}
                value={draft.name}
                maxLength={RECIPE_NAME_MAX_LENGTH}
                placeholder="bijv. Groentesoep"
                autoComplete="off"
                onChange={(event) => set("name", event.target.value)}
              />
            )}
          </Field>
          <Field label="Bereidingstijd (minuten)" error={errors.prepMinutes}>
            {(props) => (
              <input
                {...props}
                value={draft.prepMinutes}
                inputMode="numeric"
                placeholder="bijv. 30"
                autoComplete="off"
                onChange={(event) => set("prepMinutes", event.target.value)}
              />
            )}
          </Field>
          <FieldGroup label="Categorie">
            <Chips>
              {Object.entries(TAGS).map(([id, name]) => (
                <Chip key={id} data-tag={id} isActive={draft.tag === id} onClick={() => set("tag", id)}>{name}</Chip>
              ))}
            </Chips>
          </FieldGroup>
          <FieldGroup label="Soort gerecht">
            <Chips>
              {Object.entries(COURSES).map(([id, name]) => (
                <Chip key={id} isActive={draft.course === id} onClick={() => set("course", id)}>{name}</Chip>
              ))}
            </Chips>
            {draft.course === "main" && (
              <label className={styles.option}>
                <input
                  type="checkbox"
                  checked={draft.sideRecommended}
                  onChange={(event) => set("sideRecommended", event.target.checked)}
                />
                Bijgerecht aanbevolen — “Maak weekplan” voegt er dan automatisch een willekeurige bij
              </label>
            )}
            <label className={styles.option}>
              <input
                type="checkbox"
                checked={draft.suspended}
                onChange={(event) => set("suspended", event.target.checked)}
              />
              Gepauzeerd — verschijnt niet meer in “Maak weekplan”, maar blijft nog wel handmatig te plannen
            </label>
          </FieldGroup>
          <IngredientRows rows={draft.rows} error={errors.rows} onChange={(update) => set("rows", update)} />
          <Field label="Bereidingswijze">
            {(props) => (
              <textarea
                {...props}
                className={classes(props.className, styles.instructions)}
                value={draft.instructions}
                rows={7}
                placeholder="Beschrijf de bereiding stap voor stap…"
                onChange={(event) => set("instructions", event.target.value)}
              />
            )}
          </Field>

          <ErrorText>{errors.saving}</ErrorText>
          <ModalButtons>
            <Button tone="sage" disabled={isBusy} onClick={save}>{isBusy ? "Opslaan…" : "Recept opslaan"}</Button>
            <Button disabled={isBusy} onClick={onClose}>Annuleren</Button>
          </ModalButtons>
        </div>
      </Modal>
      {isLeaving && (
        <ConfirmDialog
          title="Wijzigingen weggooien?"
          action="Weggooien"
          cancel="Verder bewerken"
          onConfirm={onClose}
          onClose={() => setIsLeaving(false)}
        >
          Wat je hebt ingevuld is nog niet opgeslagen.
        </ConfirmDialog>
      )}
    </>
  );
}

// Enter goes through the rows field by field, and adds one at the end. `onChange` gets a function that makes
// the new rows out of the current ones.
function IngredientRows({ rows, error, onChange }) {
  const [addedKey, setAddedKey] = useState(null); // that row gets the focus as soon as it's there
  const id = useId();
  const focus = (field, key) => document.getElementById(`${id}-${field}-${key}`).focus();
  const update = (key, patch) => onChange((now) => now.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const add = () => {
    const row = emptyRow();
    setAddedKey(row.key);
    onChange((now) => [...now, row]);
  };

  return (
    <FieldGroup
      label="Ingrediënten"
      hint={`(voor ${REFERENCE_PERSONS} personen) — hoeveelheid als getal + g, ml of st`}
      error={error}
    >
      <ul>
        {rows.map(({ key, name, quantity }, index) => (
          <li key={key} className={styles.row}>
            <SuggestInput
              id={`${id}-name-${key}`}
              className={styles.name}
              autoFocus={key === addedKey}
              value={name}
              placeholder="ingrediënt"
              aria-label={`Ingrediënt ${index + 1}`}
              enterKeyHint="next"
              onChange={(typed) => update(key, { name: typed })}
              onPick={(known) => { update(key, { name: known }); focus("quantity", key); }}
              onEnter={() => focus("quantity", key)}
            />
            <input
              id={`${id}-quantity-${key}`}
              className={classes(fields.input, styles.quantity)}
              value={quantity}
              placeholder="bijv. 300g"
              aria-label={`Hoeveelheid ${name || index + 1}`}
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="next"
              onChange={(event) => update(key, { quantity: event.target.value })}
              onBlur={() => {
                const normalized = normalizeQuantity(quantity); // "1,5 kg" becomes "1500g"
                if (normalized && normalized !== quantity) update(key, { quantity: normalized });
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                if (rows[index + 1]) focus("name", rows[index + 1].key);
                else add();
              }}
            />
            <IconButton
              label={`${name || `Ingrediënt ${index + 1}`} verwijderen`}
              icon={X}
              size={16}
              className={styles.remove}
              onClick={() => onChange((now) => now.filter((row) => row.key !== key))}
            />
          </li>
        ))}
      </ul>
      <button type="button" className={styles.add} onClick={add}><Plus size={14} /> Ingrediënt toevoegen</button>
    </FieldGroup>
  );
}
