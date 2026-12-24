import { useState } from "react";
import { Button } from "../components/Button.jsx";
import { Field, FieldGroup } from "../components/Field.jsx";
import Modal, { ModalButtons } from "../components/Modal.jsx";
import StoreBadge from "../components/StoreBadge.jsx";
import { failureText } from "../components/failureText.js";
import { AISLES, STAPLES, changesIn, cleanName, emptyIngredient, findByName, ingredientDraft } from "../lib/ingredients.js";
import { STORES, nextStoreStatus } from "../lib/stores.js";
import { useApp } from "../state/useApp.js";
import styles from "./NewIngredient.module.css";

export default function NewIngredient({ name, onAdded, onClose }) {
  const { getState, createIngredient } = useApp();
  // It has its id from the start, so trying again after a failed attempt can't create it twice.
  const [blank] = useState(() => ({ id: crypto.randomUUID(), ...emptyIngredient(name) }));
  const [draft, setDraft] = useState(ingredientDraft(blank));
  const [error, setError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const canAdd = cleanName(draft.name) !== "" && !isBusy;

  const edit = (patch) => {
    setDraft({ ...draft, ...patch });
    setError(null);
  };
  const add = async () => {
    if (findByName(getState().ingredients, draft.name)) {
      setError("Dit ingrediënt bestaat al.");
      return;
    }
    setIsBusy(true);
    try {
      await createIngredient({ ...blank, ...changesIn(draft, blank) });
      onAdded();
    } catch (failure) {
      setError(failureText(failure));
      setIsBusy(false);
    }
  };

  return (
    <Modal title="Nieuw ingrediënt" onClose={onClose}>
      <Field label="Naam" error={error}>
        {(props) => (
          <input
            {...props}
            value={draft.name}
            autoComplete="off"
            autoCapitalize="none"
            onChange={(event) => edit({ name: event.target.value })}
            onKeyDown={(event) => { if (event.key === "Enter" && canAdd) add(); }}
          />
        )}
      </Field>
      <FieldGroup label="Winkels" hint="(optioneel) — tik voor bio, niet-bio of niet verkrijgbaar">
        <div className={styles.stores}>
          {STORES.map((store) => (
            <span key={store.id}>
              {store.name}
              <StoreBadge
                store={store}
                status={draft.availability[store.id]}
                onClick={() => edit({
                  availability: { ...draft.availability, [store.id]: nextStoreStatus(draft.availability[store.id]) },
                })}
              />
            </span>
          ))}
        </div>
      </FieldGroup>
      <Field label="Schap (optioneel)">
        {(props) => (
          <select {...props} value={draft.aisleCategory ?? ""} onChange={(event) => edit({ aisleCategory: event.target.value || null })}>
            <option value="">— (maakt niet uit)</option>
            {Object.entries(AISLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </Field>
      <Field label="Per aankoop — hoeveel recepten één aankoop meegaat">
        {(props) => (
          <input
            {...props}
            inputMode="numeric"
            value={draft.recipesPerUnit}
            autoComplete="off"
            onChange={(event) => edit({ recipesPerUnit: event.target.value })}
          />
        )}
      </Field>
      <Field label="Vast op de lijst">
        {(props) => (
          <select {...props} value={draft.staple ?? ""} onChange={(event) => edit({ staple: event.target.value || null })}>
            <option value="">—</option>
            {Object.entries(STAPLES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </Field>
      <ModalButtons>
        <Button tone="ink" disabled={!canAdd} onClick={add}>Toevoegen</Button>
        <Button disabled={isBusy} onClick={onClose}>Annuleren</Button>
      </ModalButtons>
    </Modal>
  );
}
