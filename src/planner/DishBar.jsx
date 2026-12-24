import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Search } from "lucide-react";
import styles from "./DishBar.module.css";

// A planned dish, looking like the search field it turns into: a tap starts the search for another one,
// holding it picks it up (see usePlannerGestures). The first letter typed goes on to the MealPicker, which
// has the whole screen for its results.
export default function DishBar({ kind, recipe, canBePickedUp, onSearch }) {
  const [isSearching, setIsSearching] = useState(false);
  const bar = useRef(null);
  const label = kind === "side" ? "ander bijgerecht zoeken" : "andere maaltijd zoeken";
  const close = () => setIsSearching(false);

  if (!isSearching) {
    return (
      <button
        ref={bar}
        type="button"
        className={styles.bar}
        data-kind={kind}
        data-dish={canBePickedUp ? kind : undefined}
        aria-label={`${recipe.name} — ${label}`}
        onClick={() => setIsSearching(true)}
      >
        <span className={styles.name}>{recipe.name}</span>
        <Search size={kind === "side" ? 12 : 14} />
      </button>
    );
  }
  return (
    <div className={styles.search}>
      <input
        autoFocus
        className={styles.bar}
        data-kind={kind}
        placeholder={recipe.name}
        aria-label={`${recipe.name} — ${label}`}
        autoComplete="off"
        onChange={(event) => { close(); onSearch(event.target.value); }}
        onBlur={close}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          flushSync(close);
          bar.current.focus();
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        className={styles.current}
        onMouseDown={(event) => event.preventDefault()} // the field loses focus otherwise, and closes first
        onClick={close}
      >
        {recipe.name}
      </button>
    </div>
  );
}
