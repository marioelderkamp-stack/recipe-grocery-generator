import { classes } from "./classes.js";
import styles from "./Button.module.css";

// Tones: "ink" for a screen's main action, "sage" to confirm, "rust" to delete, "purple" for AI, "plain" for
// whatever goes next to it.
export function Button({ tone = "plain", icon: Icon, className, children, ...props }) {
  return (
    <button type="button" className={classes(styles.button, styles[tone], className)} {...props}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

// An icon to tap. The part that responds is larger than the icon, see the stylesheet.
export function IconButton({ label, icon: Icon, size = 15, strokeWidth, className, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={classes(styles.icon, className)} {...props}>
      <Icon size={size} strokeWidth={strokeWidth} />
    </button>
  );
}

// A choice out of a few, shown as pills: <Chips><Chip isActive>…</Chip>…</Chips>
export const Chips = ({ className, ...props }) => <div className={classes(styles.chips, className)} {...props} />;

export function Chip({ isActive, className, ...props }) {
  return (
    <button type="button" aria-pressed={isActive} className={classes(styles.chip, className)} {...props} />
  );
}
