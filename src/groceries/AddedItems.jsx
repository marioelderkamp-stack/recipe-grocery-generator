import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button, IconButton } from "../components/Button.jsx";
import { ErrorText } from "../components/Field.jsx";
import StoreBadge from "../components/StoreBadge.jsx";
import { classes } from "../components/classes.js";
import fields from "../components/fields.module.css";
import { AISLES } from "../lib/ingredients.js";
import { STORES, nextStoreStatus } from "../lib/stores.js";
import { useApp, useAppState } from "../state/useApp.js";
import styles from "./AddedItems.module.css";

// What was added to this week by hand. Something the app doesn't know yet first gets a row of its own to
// check, because once it's confirmed it's also there among the ingredients.
export default function AddedItems({ items }) {
  const { setExtra } = useApp();
  const { newItems } = useAppState();
  if (items.length + newItems.length === 0) return null;
  return (
    <section className={styles.added}>
      <h3>Zelf toegevoegd</h3>
      <ul>
        {newItems.map((item) => <NewItem key={item.id} item={item} />)}
        {items.map(({ id, name, ingredient }) => (
          <li key={id} className={styles.item}>
            <span className={styles.name}>
              {name}
              {ingredient.aisleCategory && <small>{AISLES[ingredient.aisleCategory]}</small>}
            </span>
            {STORES.map((store) => <StoreBadge key={store.id} store={store} status={ingredient.availability[store.id]} />)}
            <IconButton
              label={`${name} verwijderen`}
              icon={X}
              className={styles.remove}
              onClick={() => setExtra(id, false, { undoText: `${name} van de lijst gehaald` })}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function NewItem({ item }) {
  const { updateNewItem, removeNewItem, confirmNewItem } = useApp();
  const [isBusy, setIsBusy] = useState(false);
  const { id, name, aisleCategory, availability, failed } = item;
  const canConfirm = name.trim() !== "" && !isBusy;

  const confirm = async () => {
    setIsBusy(true);
    await confirmNewItem(id);
    setIsBusy(false);
  };

  return (
    <li className={styles.newItem}>
      <div className={styles.line}>
        <div className={styles.field}>
          <input
            className={fields.input}
            value={name}
            aria-label="Naam van nieuw item"
            autoComplete="off"
            autoCapitalize="none"
            onChange={(event) => updateNewItem(id, { name: event.target.value })}
            onKeyDown={(event) => { if (event.key === "Enter" && canConfirm) confirm(); }}
          />
          <span aria-hidden="true" className={styles.chip}>nieuw</span>
        </div>
        <IconButton label={`${name || "Nieuw item"} annuleren`} icon={X} className={styles.remove} onClick={() => removeNewItem(id)} />
        <Button
          tone="sage"
          icon={Check}
          aria-label={`${name || "Nieuw item"} toevoegen`}
          className={styles.confirm}
          disabled={!canConfirm}
          onClick={confirm}
        />
      </div>
      <div className={styles.line}>
        {STORES.map((store) => (
          <StoreBadge
            key={store.id}
            store={store}
            status={availability[store.id]}
            onClick={() => updateNewItem(id, {
              availability: { ...availability, [store.id]: nextStoreStatus(availability[store.id]) },
            })}
          />
        ))}
        <select
          className={classes(fields.input, styles.aisle)}
          value={aisleCategory ?? ""}
          aria-label="Schap"
          onChange={(event) => updateNewItem(id, { aisleCategory: event.target.value || null })}
        >
          <option value="">— schap</option>
          {Object.entries(AISLES).map(([aisle, label]) => <option key={aisle} value={aisle}>{label}</option>)}
        </select>
      </div>
      <ErrorText>{failed && "Toevoegen lukte niet. Controleer je verbinding en probeer het nog eens."}</ErrorText>
    </li>
  );
}
