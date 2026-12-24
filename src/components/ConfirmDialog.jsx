import { useState } from "react";
import { Button } from "./Button.jsx";
import { ErrorText } from "./Field.jsx";
import Modal, { ModalButtons, ModalText } from "./Modal.jsx";
import { failureText } from "./failureText.js";

// Asks before something that can't be undone. `onConfirm` may take a while and may fail.
export default function ConfirmDialog({ title, action, cancel = "Annuleren", onConfirm, onClose, children }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const confirm = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(failureText(failure));
      setIsBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <ModalText>{children}</ModalText>
      <ErrorText>{error}</ErrorText>
      <ModalButtons>
        <Button tone="rust" disabled={isBusy} onClick={confirm}>{action}</Button>
        <Button onClick={onClose}>{cancel}</Button>
      </ModalButtons>
    </Modal>
  );
}
