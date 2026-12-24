import { Minus, Plus } from "lucide-react";
import { IconButton } from "./Button.jsx";
import styles from "./PersonsStepper.module.css";

// `dish` says whose number of people it is, since a day can show two of these.
export default function PersonsStepper({ dish, persons, disabled, onChange }) {
  return (
    <div role="group" aria-label={`Aantal personen voor ${dish}`} className={styles.stepper}>
      <span className={styles.label}>Aantal personen</span>
      <IconButton
        label="Minder personen"
        icon={Minus}
        size={14}
        className={styles.step}
        disabled={disabled || persons <= 1}
        onClick={() => onChange(persons - 1)}
      />
      <output className={styles.number}>{persons}</output>
      <IconButton
        label="Meer personen"
        icon={Plus}
        size={14}
        className={styles.step}
        disabled={disabled}
        onClick={() => onChange(persons + 1)}
      />
    </div>
  );
}
