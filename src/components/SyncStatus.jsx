import { useApp, useAppState } from "../state/useApp.js";
import styles from "./SyncStatus.module.css";

// Only there when something's the matter: the app keeps working without a connection, but then it's good to
// know that the others don't see your changes yet.
export default function SyncStatus() {
  const { dismissRefused } = useApp();
  const { offline, waiting, refused } = useAppState();
  return (
    <div role="status">
      {offline && (
        <p className={styles.status}>
          {waiting > 0
            ? "Geen verbinding — je wijzigingen staan klaar en worden verstuurd zodra het weer kan."
            : "Geen verbinding — dit zijn de laatst bekende gegevens."}
        </p>
      )}
      {refused && (
        <p className={styles.status} data-refused>
          Een wijziging kon niet worden opgeslagen, waarschijnlijk omdat iemand anders net iets aanpaste. Hieronder
          zie je hoe het er nu voor staat.{" "}
          <button type="button" className={styles.dismiss} onClick={dismissRefused}>Oké</button>
        </p>
      )}
    </div>
  );
}
