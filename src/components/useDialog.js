import { useLayoutEffect, useRef } from "react";

// Props for a <dialog> that is open for as long as it's rendered. The browser keeps the rest of the page out
// of reach and returns the focus afterwards; Escape and Android's back button call `onDismiss`, which may
// decide to keep the dialog.
export function useDialog(onDismiss) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    // Focus goes to the dialog itself, since a first field would bring up the keyboard. Chrome ignores the
    // attribute and needs to be told; elsewhere it prevents the keyboard from appearing for a moment.
    dialog.autofocus = true;
    dialog.showModal();
    dialog.focus();
    return () => dialog.close();
  }, []);
  // React passes these on from a dialog inside this one, hence the comparisons.
  return {
    ref,
    tabIndex: -1,
    onCancel(event) {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onDismiss();
    },
    // A second Escape in a row closes it whatever the first one did.
    onClose(event) {
      const dialog = event.currentTarget;
      if (event.target !== dialog || dialog.open) return;
      dialog.showModal();
      onDismiss();
    },
  };
}
