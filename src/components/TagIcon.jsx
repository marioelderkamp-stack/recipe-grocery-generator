import { Beef, Carrot, Fish } from "lucide-react";
import { TAGS } from "../lib/recipes.js";

const ICONS = { veg: Carrot, vlees: Beef, vis: Fish };

export default function TagIcon({ tag, size = 18 }) {
  const Icon = ICONS[tag] ?? Carrot;
  return (
    <Icon size={size} strokeWidth={2.25} data-tag={tag} color="var(--tag)" role="img" aria-label={TAGS[tag]} style={{ flexShrink: 0 }} />
  );
}
