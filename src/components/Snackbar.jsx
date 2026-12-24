import { useEffect } from "react";
import { X } from "lucide-react";
import { useApp, useAppState } from "../state/useApp.js";
import { IconButton } from "./Button.jsx";
import styles from "./Snackbar.module.css";

const SHOWN_FOR_MS = 7_000;

// Says what just happened, and offers the way back.
export default function Snackbar() {
  const { dismissNotice } = useApp();
  const { notice } = useAppState();
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(dismissNotice, SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [notice, dismissNotice]);
  return (
    <div role="status" className={styles.place}>
      {notice && (
        <div className={styles.snackbar}>
          <span className={styles.text}>{notice.text}</span>
          <button type="button" className={styles.undo} onClick={notice.undo}>Ongedaan maken</button>
          <IconButton label="Melding sluiten" icon={X} className={styles.close} onClick={dismissNotice} />
        </div>
      )}
    </div>
  );
}
