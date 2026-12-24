import { Leaf } from "lucide-react";
import { STORE_STATUSES } from "../lib/stores.js";
import styles from "./StoreBadge.module.css";

// A shop's initial, showing whether it has an ingredient: filled in for bio, outlined for non-bio, faint if
// it doesn't have it or nobody knows. With `onClick` it can be changed.
export default function StoreBadge({ store, status, onClick }) {
  const label = `${store.name}: ${STORE_STATUSES[status]?.toLowerCase() ?? "onbekend"}`;
  const content = <>{store.short}{status === "bio" && <Leaf size={9} strokeWidth={3} />}</>;
  const props = { className: styles.badge, "data-store": store.id, "data-status": status, title: label };
  return onClick
    ? <button type="button" aria-label={`${label} — wijzigen`} onClick={onClick} {...props}>{content}</button>
    : <span role="img" aria-label={label} {...props}>{content}</span>;
}
