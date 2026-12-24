import { useId } from "react";
import fields from "./fields.module.css";

export const ErrorText = ({ id, children }) =>
  (children ? <p id={id} role="alert" className={fields.error}>{children}</p> : null);

// A field with its label above it and what's wrong with it below. `children` gets the props that tie the
// three together: <Field label="Naam">{(props) => <input {...props} value={…} />}</Field>
export function Field({ label, error, children }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={fields.field}>
      <label htmlFor={id} className={fields.label}>{label}</label>
      {children({
        id, className: fields.input, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined,
      })}
      <ErrorText id={errorId}>{error}</ErrorText>
    </div>
  );
}

// The same for a number of controls that belong together.
export function FieldGroup({ label, hint, error, children }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={fields.field}>
      <span id={id} className={fields.label}>{label} {hint && <span className={fields.hint}>{hint}</span>}</span>
      {children}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
