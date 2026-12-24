import { Search } from "lucide-react";
import { classes } from "./classes.js";
import fields from "./fields.module.css";

// `label` is for screen readers; the placeholder says it to everyone else.
export default function SearchInput({ label, onChange, className, ...props }) {
  return (
    <div className={classes(fields.search, className)}>
      <Search size={15} />
      <input
        type="search"
        aria-label={label}
        autoComplete="off"
        className={fields.input}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
    </div>
  );
}
