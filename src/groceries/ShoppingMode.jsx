import { ArrowLeft, Leaf } from "lucide-react";
import { useDialog } from "../components/useDialog.js";
import { LIST_NAMES } from "../lib/stores.js";
import { useApp, useAppState } from "../state/useApp.js";
import styles from "./ShoppingMode.module.css";

const TWO_COLUMNS_FROM = 5;
const LEAF_WIDTH = 0.85; // in ems, with the space after it; see .leaf

// How wide the widest word is, in ems of the font the names are in. The leaf counts as part of the first word.
function widestWord(items) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = "600 100px Manrope, system-ui, sans-serif";
  const widths = items.flatMap(({ name, bio }) => name.split(" ").map((word, index) =>
    context.measureText(word).width / 100 + (bio && index === 0 ? LEAF_WIDTH : 0)));
  return Math.max(...widths);
}

// One shop's list and nothing else, as large as the screen allows, to have next to the shop's own app in
// split screen. The list is the one from the moment it was opened: what's ticked off dims but stays where
// it is, so nothing jumps around while you're looking for the next thing.
export default function ShoppingMode({ store, items, weekStart, onClose }) {
  const { setCrossedOff } = useApp();
  const { checked } = useAppState();
  const dialog = useDialog(onClose);
  const columns = items.length < TWO_COLUMNS_FROM ? 1 : 2;
  const layout = {
    "--columns": columns,
    "--rows": Math.ceil(items.length / columns),
    "--widest-word": widestWord(items),
  };
  return (
    <dialog {...dialog} aria-label={`Afstreeplijstje ${LIST_NAMES[store]}`} data-store={store} className={styles.mode}>
      <div className={styles.screen}>
        <button type="button" aria-label="Terug naar boodschappenlijst" className={styles.back} onClick={onClose}>
          <ArrowLeft size={17} />
        </button>
        <ul className={styles.items} style={layout}>
          {items.map(({ id, name, amount, bio }) => {
            const isDone = checked[weekStart]?.[id] ?? false;
            const [firstWord, ...otherWords] = name.split(" ");
            return (
              <li key={id}>
                <label className={styles.item}>
                  <input
                    type="checkbox"
                    className="visually-hidden"
                    checked={isDone}
                    onChange={() => setCrossedOff(id, !isDone, { weekStart })}
                  />
                  <span className={styles.name}>
                    <span className={styles.start}>
                      {bio && <Leaf strokeWidth={2.5} role="img" aria-label="bio" className={styles.leaf} />}
                      {firstWord}
                    </span>
                    {otherWords.map((word) => ` ${word}`)}
                  </span>
                  {amount && <span className={styles.amount}>{amount}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
