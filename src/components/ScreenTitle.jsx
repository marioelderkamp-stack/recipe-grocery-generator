import styles from "./ScreenTitle.module.css";

// The heading of a screen other than the planner, with the way back.
export default function ScreenTitle({ children, onBack }) {
  return (
    <div className={styles.title}>
      <h2>{children}</h2>
      <button type="button" onClick={onBack}>Terug naar planning</button>
    </div>
  );
}
