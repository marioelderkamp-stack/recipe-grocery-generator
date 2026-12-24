import { useId, useState } from "react";
import { suggestNames } from "../lib/ingredients.js";
import { useAppState } from "../state/useApp.js";
import { classes } from "./classes.js";
import fields from "./fields.module.css";
import styles from "./SuggestInput.module.css";

// A text field that suggests ingredients the app already knows. `onPick` gets the one that was chosen,
// `onEnter` is for Enter without a suggestion selected.
export default function SuggestInput({ value, onChange, onPick, onEnter, className, ...props }) {
  const { ingredients } = useAppState();
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const listId = useId();
  const suggestions = isOpen ? suggestNames(ingredients, value) : [];

  const pick = (name) => {
    setIsOpen(false);
    setSelected(-1);
    onPick(name);
  };

  const handleKey = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && suggestions.length > 0) {
      event.preventDefault();
      setSelected((selected + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (suggestions[selected]) pick(suggestions[selected]);
      else onEnter?.();
    } else if (event.key === "Escape" && suggestions.length > 0) {
      event.preventDefault(); // closes the suggestions, not the dialog around them
      setIsOpen(false);
    }
  };

  return (
    <div className={classes(styles.wrapper, className)}>
      <input
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls={listId}
        aria-activedescendant={suggestions[selected] && `${listId}-${selected}`}
        autoComplete="off"
        autoCapitalize="none"
        className={fields.input}
        value={value}
        onChange={(event) => { onChange(event.target.value); setIsOpen(true); setSelected(-1); }}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKey}
        {...props}
      />
      {suggestions.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Suggesties" className={styles.list}>
          {suggestions.map((name, index) => (
            <li
              key={name}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              onMouseDown={(event) => event.preventDefault()} // or the field would lose focus, and close this
              onClick={() => pick(name)}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
