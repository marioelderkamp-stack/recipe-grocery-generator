import { useState } from "react";
import { Carrot, ChefHat, Menu, ShoppingCart } from "lucide-react";
import { weekStartOf } from "./lib/dates.js";
import { useApp, useAppState } from "./state/useApp.js";
import styles from "./Header.module.css";

const MENU = [["ingredients", "Ingrediënten", Carrot], ["recipes", "Recepten", ChefHat]];

export default function Header({ view, onShow }) {
  const { goToWeek } = useApp();
  const { today } = useAppState();
  const [isOpen, setIsOpen] = useState(false);

  // Leads to the planner, and from there to this week.
  const goHome = () => {
    if (view === "planner") goToWeek(weekStartOf(today));
    else onShow("planner");
  };
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <h1>
          <button type="button" aria-label="Regel Het Eten — terug naar startscherm" className={styles.title} onClick={goHome}>
            <ShoppingCart size={32} />
            <span>Regel Het Eten</span>
            <ChefHat size={32} />
          </button>
        </h1>
        <nav
          onKeyDown={(event) => { if (event.key === "Escape") setIsOpen(false); }}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false); }}
        >
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={isOpen}
            className={styles.menuButton}
            onClick={() => setIsOpen(!isOpen)}
          >
            <Menu size={20} />
          </button>
          {isOpen && (
            <>
              <div className={styles.backdrop} onClick={() => setIsOpen(false)} />
              <ul className={styles.menu}>
                {MENU.map(([id, label, Icon]) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={view === id ? "page" : undefined}
                      onMouseDown={(event) => event.preventDefault()} // see onBlur, which would close the menu first
                      onClick={() => { onShow(view === id ? "planner" : id); setIsOpen(false); }}
                    >
                      <Icon size={17} /> {label}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
