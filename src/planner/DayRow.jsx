import { useId } from "react";
import { ArrowDown, Book, BookOpen, Plus, RefreshCw, X } from "lucide-react";
import { IconButton } from "../components/Button.jsx";
import TagIcon from "../components/TagIcon.jsx";
import { DAY_NAMES, DAY_NAMES_FULL, addDays, dayOfMonth, formatDay, weekStartOf, weekdayOf } from "../lib/dates.js";
import { canSpanTwoDays, mealOn, removeDish, removeSide, rerollDish, rerollSide, setTwoDay, sideOn } from "../lib/plan.js";
import { useApp, useAppState } from "../state/useApp.js";
import DayDetails from "./DayDetails.jsx";
import DishBar from "./DishBar.jsx";
import styles from "./DayRow.module.css";

// One day of the week: what's planned, and on an unlocked week everything to change it.
export default function DayRow({ day, drag, isOpen, onToggle, onSearch, onEditRecipe }) {
  const { updatePlan } = useApp();
  const { plan, recipes, locked, today } = useAppState();
  const detailsId = useId();

  const dayName = DAY_NAMES_FULL[weekdayOf(day)];
  const isLocked = Boolean(locked[weekStartOf(day)]);
  const meal = mealOn(plan, day);
  const side = sideOn(plan, day);
  const recipe = recipes[meal?.recipeId];
  const sideRecipe = recipes[side?.recipeId];
  const isSecondDay = Boolean(recipe) && meal.cookDay !== day;
  const canReceive = drag && drag.day !== day && (drag.kind === "main" || recipe);

  const remove = () => updatePlan(
    (now) => (isSecondDay ? setTwoDay(now, meal.cookDay, false) : removeDish(now, day)),
    isSecondDay ? `Tweede dag van ${recipe.name} verwijderd` : `${recipe.name} verwijderd`,
  );
  const toggleTwoDay = () => {
    const nextDish = recipes[plan[addDays(day, 1)]?.recipeId];
    updatePlan(
      (now) => setTwoDay(now, day, !meal.twoDay),
      !meal.twoDay && nextDish && `Tweede dag van ${recipe.name} in plaats van ${nextDish.name}`,
    );
  };

  return (
    <li
      className={styles.day}
      data-drop={day}
      data-today={day === today || undefined}
      data-picked-up={drag?.day === day || undefined}
      data-receiving={(canReceive && drag.over === day) || undefined}
    >
      <div className={styles.row}>
        <div className={styles.start}>
          <h3 className={styles.date} aria-label={`${dayName} ${formatDay(day)}`}>
            <span>{DAY_NAMES[weekdayOf(day)]}</span>
            {dayOfMonth(day)}
          </h3>
          {!isLocked && (
            <IconButton
              label={`Willekeurige maaltijd voor ${dayName}`}
              icon={RefreshCw}
              className={styles.dice}
              onClick={() => updatePlan((now) => rerollDish(now, day, Object.values(recipes)), `Nieuwe maaltijd voor ${dayName}`)}
            />
          )}
          {recipe && !isSecondDay && canSpanTwoDays(day) && (!isLocked || meal.twoDay) && (
            <IconButton
              label={`${recipe.name} voor twee dagen koken`}
              icon={ArrowDown}
              className={styles.twoDay}
              aria-pressed={meal.twoDay}
              disabled={isLocked}
              onClick={toggleTwoDay}
            />
          )}
        </div>

        {!recipe && (isLocked
          ? <p className={styles.nothing}>nog geen kookdag gepland</p>
          : (
            <button type="button" className={styles.add} onClick={() => onSearch({ day, kind: "main" })}>
              <Plus size={14} /> Maaltijd toevoegen
            </button>
          ))}

        {recipe && (
          <div className={styles.dishes}>
            <div className={styles.dish}>
              <TagIcon tag={recipe.tag} />
              {isLocked
                ? <button type="button" className={styles.lockedName} onClick={onToggle}>{recipe.name}</button>
                : (
                  <DishBar
                    kind="main"
                    recipe={recipe}
                    canBePickedUp={!isSecondDay}
                    onSearch={(query) => onSearch({ day, kind: "main", current: recipe, query })}
                  />
                )}
              <IconButton
                label={`Ingrediënten en bereidingswijze ${isOpen ? "verbergen" : "tonen"}`}
                icon={isOpen ? BookOpen : Book}
                size={20}
                strokeWidth={2.25}
                className={styles.book}
                aria-expanded={isOpen}
                aria-controls={isOpen ? detailsId : undefined}
                onClick={onToggle}
              />
              {!isLocked && (
                <IconButton
                  label={isSecondDay ? "Tweede dag verwijderen" : "Maaltijd verwijderen"}
                  icon={X}
                  className={styles.remove}
                  onClick={remove}
                />
              )}
            </div>
            <p className={styles.note}>{isSecondDay ? "Tweede dag" : `${recipe.prepMinutes} min`}</p>

            {sideRecipe && isLocked && <p className={styles.lockedSide}>met {sideRecipe.name}</p>}
            {!isLocked && (
              <div className={styles.side}>
                <IconButton
                  label={`Willekeurig bijgerecht voor ${dayName}`}
                  icon={RefreshCw}
                  size={13}
                  className={styles.sideDice}
                  onClick={() => updatePlan(
                    (now) => rerollSide(now, day, Object.values(recipes)),
                    sideRecipe && `Nieuw bijgerecht voor ${dayName}`,
                  )}
                />
                {sideRecipe ? (
                  <>
                    <DishBar
                      kind="side"
                      recipe={sideRecipe}
                      canBePickedUp
                      onSearch={(query) => onSearch({ day, kind: "side", current: sideRecipe, query })}
                    />
                    <IconButton
                      label={`${sideRecipe.name} (bijgerecht) verwijderen`}
                      icon={X}
                      size={13}
                      className={styles.remove}
                      onClick={() => updatePlan((now) => removeSide(now, day), `${sideRecipe.name} verwijderd`)}
                    />
                  </>
                ) : (
                  <button type="button" className={styles.addSide} onClick={() => onSearch({ day, kind: "side" })}>
                    <Plus size={12} /> Bijgerecht toevoegen
                  </button>
                )}
              </div>
            )}
            {sideRecipe && <p className={styles.note}>{sideRecipe.prepMinutes} min</p>}
          </div>
        )}
      </div>
      {isOpen && recipe && (
        <DayDetails
          id={detailsId}
          day={day}
          meal={meal}
          side={sideRecipe && side}
          isLocked={isLocked}
          onEditRecipe={onEditRecipe}
        />
      )}
    </li>
  );
}
