import { useState } from "react";
import { PauseCircle, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Button, IconButton } from "../components/Button.jsx";
import { ErrorText } from "../components/Field.jsx";
import Modal, { ModalButtons, ModalText } from "../components/Modal.jsx";
import { failureText } from "../components/failureText.js";
import { dishesOf } from "../lib/plan.js";
import { useApp, useAppState } from "../state/useApp.js";
import styles from "./WeekReview.module.css";

const TITLES = {
  rate: "Hoe was deze week?",
  thanks: "Fijn om te horen!",
  pick: "Welke gerechten vielen tegen?",
  act: "Wat wil je ermee doen?",
};

// Looks back on a week: dishes that were a disappointment can be paused or deleted.
export default function WeekReview({ onClose }) {
  const { plan, weekStart, recipes } = useAppState();
  const [step, setStep] = useState("rate");
  const [disliked, setDisliked] = useState([]);
  const eaten = [...new Set(dishesOf(plan, weekStart).map(({ recipeId }) => recipes[recipeId]))].filter(Boolean);

  const toggle = (id) => setDisliked(disliked.includes(id) ? disliked.filter((other) => other !== id) : [...disliked, id]);

  return (
    <Modal title={TITLES[step]} onClose={onClose}>
      {step === "rate" && (
        <>
          <ModalText>{eaten.map(({ name }) => name).join(", ")}</ModalText>
          <div className={styles.rating}>
            <Button tone="sage" icon={ThumbsUp} onClick={() => setStep("thanks")}>Prima zo</Button>
            <Button tone="rust" icon={ThumbsDown} onClick={() => setStep("pick")}>Niet alles was raak</Button>
          </div>
        </>
      )}
      {step === "thanks" && (
        <>
          <ModalText>Deze week is beoordeeld — er is verder niets dat je hoeft te doen.</ModalText>
          <ModalButtons><Button onClick={onClose}>Sluiten</Button></ModalButtons>
        </>
      )}
      {step === "pick" && (
        <>
          <ModalText>Vink aan wat je niet beviel.</ModalText>
          {eaten.map(({ id, name }) => (
            <label key={id} className={styles.choice}>
              <input type="checkbox" checked={disliked.includes(id)} onChange={() => toggle(id)} />
              {name}
            </label>
          ))}
          <ModalButtons>
            <Button tone="ink" disabled={disliked.length === 0} onClick={() => setStep("act")}>Volgende</Button>
            <Button onClick={onClose}>Sluiten</Button>
          </ModalButtons>
        </>
      )}
      {step === "act" && (
        <>
          <ModalText>Pauzeren houdt het recept, maar slaat het over in het kookplan totdat je het aanpast.</ModalText>
          {disliked.filter((id) => recipes[id]).map((id) => <Disliked key={id} recipe={recipes[id]} />)}
          <ModalButtons><Button onClick={onClose}>Klaar</Button></ModalButtons>
        </>
      )}
    </Modal>
  );
}

function Disliked({ recipe }) {
  const { suspendRecipe, deleteRecipe } = useApp();
  const [isSure, setIsSure] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const act = async (action) => {
    setIsBusy(true);
    setError(null);
    try {
      await action(recipe.id);
    } catch (failure) {
      setError(failureText(failure));
    }
    setIsBusy(false);
  };

  return (
    <div className={styles.disliked}>
      <span className={styles.name}>{recipe.name}</span>
      {recipe.suspended && <span className={styles.paused}>Gepauzeerd</span>}
      {!recipe.suspended && isSure && (
        <button type="button" disabled={isBusy} className={styles.sure} onClick={() => act(deleteRecipe)}>
          Zeker weten?
        </button>
      )}
      {!recipe.suspended && !isSure && (
        <>
          <IconButton
            label={`${recipe.name} pauzeren`}
            icon={PauseCircle}
            size={18}
            className={styles.pause}
            disabled={isBusy}
            onClick={() => act(suspendRecipe)}
          />
          <IconButton
            label={`${recipe.name} verwijderen`}
            icon={Trash2}
            size={18}
            className={styles.delete}
            disabled={isBusy}
            onClick={() => setIsSure(true)}
          />
        </>
      )}
      {error && <div className={styles.error}><ErrorText>{error}</ErrorText></div>}
    </div>
  );
}
