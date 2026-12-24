import { useState } from "react";
import { ChevronLeft, ChevronRight, Lock, MessageSquareText, RefreshCw, Trash2, Unlock } from "lucide-react";
import { Button } from "../components/Button.jsx";
import { TabPanel, Tabs } from "../components/Tabs.jsx";
import StoreLists from "../groceries/StoreLists.jsx";
import WeekList from "../groceries/WeekList.jsx";
import { DAY_NAMES_FULL, addDays, formatDay, weekDays, weekStartOf, weekdayOf } from "../lib/dates.js";
import {
  canGenerate, dishesOf, generateWeek, mealOn, moveDish, moveSide, removeDish, removeSide, setDish, setSide, sideOn,
} from "../lib/plan.js";
import { useApp, useAppState } from "../state/useApp.js";
import DayRow from "./DayRow.jsx";
import MealPicker from "./MealPicker.jsx";
import WeekReview from "./WeekReview.jsx";
import { usePlannerGestures } from "./usePlannerGestures.js";
import styles from "./Planner.module.css";

const TABS = [["gerechten", "Gerechten"], ["lijst", "Lijst"], ["winkel", "Winkel"], ["koken", "Koken"]];

export default function Planner({ tab, onTabChange, onEditRecipe }) {
  const { goToWeek, updatePlan } = useApp();
  const { plan, recipes, weekStart } = useAppState();
  const [openDay, setOpenDay] = useState(null);
  const [search, setSearch] = useState(null); // what MealPicker is looking for: { day, kind, current, query }
  const [isReviewing, setIsReviewing] = useState(false);

  // Letting go of a dish: on another day, or on the banner at the top.
  const drop = ({ day, kind }, target) => {
    if (!target || target === day) return;
    const isSide = kind === "side";
    const { name } = recipes[(isSide ? sideOn : mealOn)(plan, day)?.recipeId] ?? {};
    if (!name) return; // somebody else just removed it
    if (target === "remove") {
      updatePlan((now) => (isSide ? removeSide : removeDish)(now, day), `${name} verwijderd`);
    } else {
      updatePlan(
        (now) => (isSide ? moveSide : moveDish)(now, day, target),
        `${name} verplaatst naar ${DAY_NAMES_FULL[weekdayOf(target)]}`,
      );
    }
  };
  const { ref, drag } = usePlannerGestures({
    onSwipe: (weeks) => goToWeek(addDays(weekStart, 7 * weeks)),
    onDrop: drop,
  });

  return (
    <>
      <div ref={ref} className={styles.planner}>
        <WeekNav />
        <WeekActions onReview={() => setIsReviewing(true)} />
        <Tabs name="planner" label="Weekplan" tabs={TABS} active={tab} onChange={onTabChange} />
        <TabPanel name="planner" active={tab}>
          {tab === "gerechten" && (
            <ul>
              {weekDays(weekStart).map((day) => (
                <DayRow
                  key={day}
                  day={day}
                  drag={drag}
                  isOpen={openDay === day}
                  onToggle={() => setOpenDay(openDay === day ? null : day)}
                  onSearch={setSearch}
                  onEditRecipe={onEditRecipe}
                />
              ))}
            </ul>
          )}
          {tab === "lijst" && <WeekList />}
          {tab === "winkel" && <StoreLists />}
          {tab === "koken" && <p className={styles.soon}>Binnenkort beschikbaar.</p>}
        </TabPanel>
      </div>

      {drag && (
        <div data-drop="remove" data-over={drag.over === "remove" || undefined} className={styles.removeZone}>
          <Trash2 size={22} /> Sleep hierheen om te verwijderen
        </div>
      )}
      {search && (
        <MealPicker
          {...search}
          onPick={(recipe) => {
            updatePlan((now) => (search.kind === "side" ? setSide : setDish)(now, search.day, recipe.id));
            setSearch(null);
          }}
          onClose={() => setSearch(null)}
        />
      )}
      {isReviewing && <WeekReview onClose={() => setIsReviewing(false)} />}
    </>
  );
}

function WeekNav() {
  const { goToWeek } = useApp();
  const { today, weekStart } = useAppState();
  const thisWeek = weekStartOf(today);
  const titles = { [addDays(thisWeek, -7)]: "Vorige week", [thisWeek]: "Deze week", [addDays(thisWeek, 7)]: "Volgende week" };
  return (
    <div className={styles.nav}>
      <Button aria-label="Vorige week" icon={ChevronLeft} className={styles.square} onClick={() => goToWeek(addDays(weekStart, -7))} />
      <div className={styles.week}>
        <h2>{titles[weekStart] ?? `Week van ${formatDay(weekStart)}`}</h2>
        <p>{formatDay(weekStart)} – {formatDay(addDays(weekStart, 6))}</p>
      </div>
      <Button aria-label="Volgende week" icon={ChevronRight} className={styles.square} onClick={() => goToWeek(addDays(weekStart, 7))} />
    </div>
  );
}

function WeekActions({ onReview }) {
  const { toggleLock, updatePlan } = useApp();
  const { plan, recipes, locked, weekStart } = useAppState();
  const isLocked = Boolean(locked[weekStart]);
  const allRecipes = Object.values(recipes);
  const canPlan = canGenerate(allRecipes);
  const lockLabel = isLocked ? "Weekplan ontgrendelen" : "Weekplan vergrendelen";
  return (
    <div className={styles.actions}>
      <Button
        tone="ink"
        icon={RefreshCw}
        className={styles.generate}
        disabled={isLocked || !canPlan}
        onClick={() => updatePlan((now) => generateWeek(now, weekStart, allRecipes), "Nieuw weekplan gemaakt")}
      >
        Maak weekplan
      </Button>
      <Button
        tone={isLocked ? "sage" : "plain"}
        icon={isLocked ? Lock : Unlock}
        className={styles.square}
        aria-label={lockLabel}
        title={lockLabel}
        onClick={toggleLock}
      />
      <Button
        icon={MessageSquareText}
        aria-label="Beoordeel weekplan"
        className={styles.review}
        disabled={dishesOf(plan, weekStart).length === 0}
        onClick={onReview}
      >
        Beoordeel
      </Button>
      {!isLocked && !canPlan && (
        <p className={styles.hint}>
          {allRecipes.length === 0
            ? "Voeg eerst een recept toe via “Recepten” rechtsboven."
            : "Alle recepten staan gepauzeerd — pas er eentje aan om ze weer te kunnen plannen."}
        </p>
      )}
    </div>
  );
}
