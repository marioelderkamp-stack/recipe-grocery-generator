import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button, Chip, Chips } from "../components/Button.jsx";
import { Field } from "../components/Field.jsx";
import Modal, { ModalButtons, ModalText } from "../components/Modal.jsx";
import Spinner from "../components/Spinner.jsx";
import fields from "../components/fields.module.css";
import { useApp, useAppState } from "../state/useApp.js";

// Has a recipe read from a web page or a piece of text, by the import-recipe function. That saves it as
// well, so afterwards it's only a matter of checking.
export default function ImportRecipe({ onReview, onClose }) {
  const { importRecipe } = useApp();
  const { recipes } = useAppState();
  const [source, setSource] = useState("url");
  const [input, setInput] = useState({ url: "", text: "" });
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);
  const [imported, setImported] = useState(null);
  const typed = input[source].trim();

  const start = async () => {
    setIsBusy(true);
    setError(null);
    try {
      setImported(await importRecipe({ [source]: typed }));
    } catch (failure) {
      setError(failure.message);
    }
    setIsBusy(false);
  };
  const type = (event) => {
    setInput({ ...input, [source]: event.target.value });
    setError(null);
  };

  if (imported) {
    return (
      <Modal title="Recept toegevoegd" icon={Sparkles} onClose={onClose}>
        <ModalText>
          <strong>{imported.name}</strong> staat bij je recepten. Kijk de hoeveelheden en de bereidingswijze even
          na — AI maakt af en toe een inschattingsfout.
        </ModalText>
        <ModalButtons>
          <Button tone="sage" disabled={!recipes[imported.id]} onClick={() => onReview(imported.id)}>Nakijken</Button>
          <Button onClick={onClose}>Sluiten</Button>
        </ModalButtons>
      </Modal>
    );
  }
  return (
    <Modal title="Recept importeren met AI" icon={Sparkles} onClose={() => { if (!isBusy) onClose(); }}>
      <Chips role="group" aria-label="Waar komt het recept vandaan" className={fields.field}>
        {[["url", "Link"], ["text", "Geplakte tekst"]].map(([id, label]) => (
          <Chip key={id} isActive={source === id} disabled={isBusy} onClick={() => { setSource(id); setError(null); }}>
            {label}
          </Chip>
        ))}
      </Chips>
      {source === "url" ? (
        <Field key="url" label="Link naar het recept" error={error}>
          {(props) => (
            <input
              {...props}
              type="url"
              placeholder="https://…"
              autoComplete="off"
              value={input.url}
              disabled={isBusy}
              onChange={type}
            />
          )}
        </Field>
      ) : (
        <Field key="text" label="Plak hier de recepttekst" error={error}>
          {(props) => (
            <textarea
              {...props}
              placeholder="Ingrediënten en bereidingswijze, zoals ze op de pagina staan…"
              rows={8}
              value={input.text}
              disabled={isBusy}
              onChange={type}
            />
          )}
        </Field>
      )}
      <ModalButtons>
        <Button
          tone="purple"
          icon={isBusy ? Spinner : Sparkles}
          disabled={isBusy || !typed}
          onClick={start}
        >
          {isBusy ? "Recept wordt gelezen…" : "Importeren"}
        </Button>
        <Button disabled={isBusy} onClick={onClose}>Annuleren</Button>
      </ModalButtons>
    </Modal>
  );
}
