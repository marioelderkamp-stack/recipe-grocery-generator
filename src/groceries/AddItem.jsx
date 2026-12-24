import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "../components/Button.jsx";
import SuggestInput from "../components/SuggestInput.jsx";
import { useApp } from "../state/useApp.js";
import styles from "./AddItem.module.css";

export default function AddItem() {
  const { addItem } = useApp();
  const [typed, setTyped] = useState("");
  const add = (name) => {
    addItem(name);
    setTyped("");
  };
  return (
    <div className={styles.bar}>
      <SuggestInput
        className={styles.field}
        value={typed}
        onChange={setTyped}
        onPick={add}
        onEnter={() => add(typed)}
        placeholder="Item toevoegen aan deze week…"
        aria-label="Item toevoegen aan lijst van deze week"
        enterKeyHint="done"
      />
      <Button
        tone="sage"
        icon={Plus}
        aria-label="Item toevoegen"
        className={styles.add}
        disabled={!typed.trim()}
        onClick={() => add(typed)}
      />
    </div>
  );
}
