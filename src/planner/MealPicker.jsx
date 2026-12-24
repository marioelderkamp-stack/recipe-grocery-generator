import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { IconButton } from "../components/Button.jsx";
import SearchInput from "../components/SearchInput.jsx";
import TagIcon from "../components/TagIcon.jsx";
import { useDialog } from "../components/useDialog.js";
import { isSide, searchRecipes } from "../lib/recipes.js";
import { useAppState } from "../state/useApp.js";
import styles from "./MealPicker.module.css";

// The part of the screen that the keyboard leaves free.
function useVisibleArea() {
  const read = () => ({ top: window.visualViewport.offsetTop, height: window.visualViewport.height });
  const [area, setArea] = useState(read);
  useEffect(() => {
    const update = () => setArea(read());
    window.visualViewport.addEventListener("resize", update);
    window.visualViewport.addEventListener("scroll", update);
    return () => {
      window.visualViewport.removeEventListener("resize", update);
      window.visualViewport.removeEventListener("scroll", update);
    };
  }, []);
  return area;
}

// Searches the recipes, using the whole screen: next to a keyboard there's no room for anything smaller.
// `current` is the dish being replaced; until there's something to search for it's the only suggestion.
export default function MealPicker({ kind, current, query: initialQuery = "", onPick, onClose }) {
  const { recipes, ingredients } = useAppState();
  const [query, setQuery] = useState(initialQuery);
  const dialog = useDialog(onClose);
  const area = useVisibleArea();
  const field = useRef(null);
  const label = kind === "side" ? "Zoek een bijgerecht" : "Zoek een maaltijd";

  // Typing goes on where it left off in the bar of the day.
  useLayoutEffect(() => {
    const input = field.current.querySelector("input");
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }, []);

  const isSearching = query.trim() !== "";
  const results = !isSearching && current
    ? [current]
    : searchRecipes(Object.values(recipes).filter((recipe) => isSide(recipe) === (kind === "side")), query, ingredients);

  return (
    <dialog {...dialog} aria-label={label} className={styles.picker} style={area}>
      <div ref={field} className={styles.bar}>
        <IconButton label="Annuleren" icon={X} size={20} className={styles.cancel} onClick={onClose} />
        <SearchInput
          label={label}
          placeholder={`${label}…`}
          enterKeyHint="go"
          value={query}
          onChange={setQuery}
          onKeyDown={(event) => { if (event.key === "Enter" && isSearching && results[0]) onPick(results[0]); }}
        />
      </div>
      {results.length > 0 ? (
        <ul className={styles.results}>
          {results.map((recipe) => (
            <li key={recipe.id}>
              <button type="button" onClick={() => onPick(recipe)}>
                <TagIcon tag={recipe.tag} size={16} />
                <span className={styles.name}>{recipe.name}{recipe.suspended && " (gepauzeerd)"}</span>
                <span className={styles.minutes}>{recipe.prepMinutes} min</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.nothing}>Geen recepten gevonden.</p>
      )}
    </dialog>
  );
}
