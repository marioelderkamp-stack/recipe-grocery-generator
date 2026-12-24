import { useId } from "react";
import { X } from "lucide-react";
import { IconButton } from "./Button.jsx";
import { useDialog } from "./useDialog.js";
import styles from "./Modal.module.css";

export default function Modal({ title, icon: Icon, onClose, hasCloseButton = false, children }) {
  const titleId = useId();
  const dialog = useDialog(onClose);
  return (
    <dialog
      {...dialog}
      aria-labelledby={titleId}
      className={styles.dialog}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className={styles.panel}>
        <div className={styles.header}>
          {Icon && <Icon size={18} className={styles.icon} />}
          <h2 id={titleId} className={styles.title}>{title}</h2>
          {hasCloseButton && <IconButton label="Sluiten" icon={X} size={18} className={styles.close} onClick={onClose} />}
        </div>
        {children}
      </div>
    </dialog>
  );
}

export const ModalText = ({ children }) => <p className={styles.text}>{children}</p>;
export const ModalButtons = ({ children }) => <div className={styles.buttons}>{children}</div>;
