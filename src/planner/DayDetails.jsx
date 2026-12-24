import { Pencil } from "lucide-react";
import { Chip, IconButton } from "../components/Button.jsx";
import PersonsStepper from "../components/PersonsStepper.jsx";
import { amountsFor } from "../lib/groceries.js";
import { setPersons, setSidePersons, setVegetable } from "../lib/plan.js";
import { vegetableChoices } from "../lib/recipes.js";
import { useApp, useAppState } from "../state/useApp.js";
import styles from "./DayDetails.module.css";

// Everything needed to cook what's planned on a day. `meal` and `side` come from lib/plan.js.
export default function DayDetails({ id, day, meal, side, isLocked, onEditRecipe }) {
  const { updatePlan } = useApp();
  return (
    <div id={id} className={styles.details}>
      <Dish
        dish={meal}
        course="Hoofdgerecht"
        isLocked={isLocked}
        onEditRecipe={onEditRecipe}
        onPersonsChange={(persons) => updatePlan((plan) => setPersons(plan, day, persons))}
      >
        <VegetableChoice day={day} meal={meal} isLocked={isLocked} />
      </Dish>
      {side && (
        <Dish
          dish={side}
          course="Bijgerecht"
          isLocked={isLocked}
          onEditRecipe={onEditRecipe}
          onPersonsChange={(persons) => updatePlan((plan) => setSidePersons(plan, day, persons))}
        />
      )}
    </div>
  );
}

function Dish({ dish, course, isLocked, onEditRecipe, onPersonsChange, children }) {
  const { recipes, ingredients } = useAppState();
  const recipe = recipes[dish.recipeId];
  const amounts = [...amountsFor([dish], recipes, ingredients)];
  return (
    <section className={styles.dish} data-course={course}>
      <div className={styles.heading}>
        <h4>{course}: {recipe.name}</h4>
        {/* This changes the recipe and not the week, so it's there for a locked week as well. */}
        <IconButton
          label={`${recipe.name} bewerken`}
          icon={Pencil}
          size={14}
          className={styles.edit}
          onClick={() => onEditRecipe(recipe)}
        />
      </div>
      <PersonsStepper dish={recipe.name} persons={dish.persons} disabled={isLocked} onChange={onPersonsChange} />
      {children}
      <p className={styles.amounts}>
        {amounts.map(([id, amount]) => `${ingredients[id]?.name ?? "?"}\u00a0${amount}`).join(" · ")}
      </p>
      {recipe.instructions && <p className={styles.instructions}>{recipe.instructions}</p>}
    </section>
  );
}

function VegetableChoice({ day, meal, isLocked }) {
  const { updatePlan } = useApp();
  const { recipes, ingredients } = useAppState();
  const choices = vegetableChoices(recipes[meal.recipeId], ingredients);
  if (!choices) return null;
  const chosen = choices.options.some(({ id }) => id === meal.vegOverrideId) ? meal.vegOverrideId : choices.defaultId;
  return (
    <div role="group" aria-label="Groente" className={styles.vegetables}>
      <span>Groente</span>
      {choices.options.map(({ id, name }) => (
        <Chip
          key={id}
          isActive={id === chosen}
          disabled={isLocked}
          onClick={() => updatePlan((plan) => setVegetable(plan, day, id === choices.defaultId ? null : id))}
        >
          {name}
        </Chip>
      ))}
    </div>
  );
}
