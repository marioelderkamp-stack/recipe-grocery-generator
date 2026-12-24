import { Component } from "react";
import { Button } from "./components/Button.jsx";
import { clearCache } from "./state/cache.js";
import styles from "./App.module.css";

const LAST_CRASH = "kookplan.crashed";

function reload() {
  // Back here within a minute of starting again? Then what the phone remembers is probably the problem.
  if (Date.now() - Number(sessionStorage.getItem(LAST_CRASH)) < 60_000) clearCache(localStorage);
  sessionStorage.setItem(LAST_CRASH, String(Date.now()));
  location.reload();
}

// What's left when a mistake in the app would otherwise leave an empty screen.
export default class ErrorBoundary extends Component {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <main className={styles.opening}>
        <h1>Er ging iets mis</h1>
        <p>Dat ligt aan de app en niet aan jou. Je planning is gewoon bewaard.</p>
        <Button tone="ink" onClick={reload}>Opnieuw laden</Button>
      </main>
    );
  }
}
