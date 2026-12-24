import { Button } from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import Modal, { ModalButtons, ModalText } from "../components/Modal.jsx";
import { replaceIngredient } from "../lib/recipes.js";
import { useApp, useAppState } from "../state/useApp.js";

// Shown when an ingredient gets the name of another one.
export default function MergeDialog({ from, into, onClose }) {
  const { mergeIngredient } = useApp();
  const { recipes } = useAppState();
  const { changed, blocked } = replaceIngredient(recipes, from.id, into.id);

  if (blocked.length > 0) {
    return (
      <Modal title="Samenvoegen kan nu niet" onClose={onClose}>
        <ModalText>
          <strong>{into.name}</strong> bestaat al, en deze recepten gebruiken allebei de ingrediënten met
          hoeveelheden die niet bij elkaar op te tellen zijn: {blocked.map(({ name }) => name).join(", ")}. Pas die
          eerst aan.
        </ModalText>
        <ModalButtons><Button onClick={onClose}>Sluiten</Button></ModalButtons>
      </Modal>
    );
  }
  return (
    <ConfirmDialog
      title="Samenvoegen?"
      action="Samenvoegen"
      onConfirm={() => mergeIngredient(from.id, into.id)}
      onClose={onClose}
    >
      <strong>{into.name}</strong> bestaat al. Wil je <strong>{from.name}</strong> daarmee samenvoegen?{" "}
      {changed.length > 0 && `${changed.length === 1 ? "Het recept" : `De ${changed.length} recepten`} met ${from.name} ${changed.length === 1 ? "gaat" : "gaan"} over naar ${into.name}. `}
      Wat over {into.name} al bekend is blijft staan. Dit kan niet ongedaan worden gemaakt.
    </ConfirmDialog>
  );
}
