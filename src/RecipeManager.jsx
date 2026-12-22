import { useState, useMemo } from "react";
import { Plus, Search, Pencil, Trash2, ChevronDown, ChevronUp, Carrot, Beef, Fish, Sparkles } from "lucide-react";
import { TAGS } from "./data.js";
import { tagColor, toReferenceSix } from "./lib.js";
import { generateBtnStyle, navBtnStyle, inputStyle } from "./styles.js";
import Modal from "./Modal.jsx";
import AiImportModal from "./AiImportModal.jsx";

// Same tag icons as the day-grid in App.jsx (Beef/Fish for vlees/vis, Carrot
// as the default for veg/anything else) so a recipe reads the same way in
// both places, not just as a color dot here.
const TAG_ICONS = { vlees: Beef, vis: Fish };

export default function RecipeManager({ recipes, editing, setEditing, onRemove, onAiImport, onClose }) {
  const [statusTab, setStatusTab] = useState("actief"); // "actief" | "gepauzeerd"
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [aiImportOpen, setAiImportOpen] = useState(false);
  // Every recipe starts folded to just its name — ingredients/instructions
  // are the "details" a tap reveals, one recipe at a time, matching the
  // day-grid's own expand-on-tap pattern rather than always showing everything.
  const [expandedId, setExpandedId] = useState(null);
  const startNew = () => setEditing({ name: "", tag: "veg", course: "main", sideRecommended: false, suspended: false, ingredients: [["", ""]], instructions: "", prepMinutes: "" });
  const startEdit = (r) => setEditing({ id: r.id, name: r.name, tag: r.tag, course: r.course ?? "main", sideRecommended: r.sideRecommended ?? false, suspended: r.suspended ?? false, instructions: r.instructions, prepMinutes: r.prepMinutes ? String(r.prepMinutes) : "", ingredients: r.ingredients.map(([n, q]) => [n, toReferenceSix(q)]) });

  const recipesInTab = useMemo(
    () => recipes.filter((r) => (statusTab === "gepauzeerd" ? r.suspended : !r.suspended)),
    [recipes, statusTab],
  );

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipesInTab
      .filter((r) => {
        if (tagFilter !== "all" && r.tag !== tagFilter) return false;
        if (!q) return true;
        const inName = r.name.toLowerCase().includes(q);
        const inIngredients = r.ingredients.some(([n]) => n.toLowerCase().includes(q));
        return inName || inIngredients;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [recipesInTab, query, tagFilter]);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
        <h2 style={{ fontFamily: "'Abril Fatface', serif", fontWeight: 700, fontSize: 21, margin: 0 }}>Recepten beheren</h2>
        <button className="ledger-btn link-btn" onClick={onClose} style={{ background: "none", border: "none", fontSize: 13, color: "#5C7A5E", cursor: "pointer", fontWeight: 600 }}>
          Terug naar planning
        </button>
      </div>

      {/* The actual edit/add form (Modal + RecipeForm) now lives in App.jsx,
          not here — the day-grid can also set `editing`, via its own pencil
          on an expanded recipe, and needs that form to open over whatever
          view is currently showing, not just this one. */}
      {!editing && (
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          <button className="ledger-btn" onClick={startNew} style={{ ...generateBtnStyle, background: "#5C7A5E" }}>
            <Plus size={16} /> Nieuw recept toevoegen
          </button>
          <button
            className="ledger-btn"
            onClick={() => setAiImportOpen(true)}
            aria-label="Recept importeren met AI"
            title="Recept importeren met AI"
            style={{ ...generateBtnStyle, background: "#8B5FA6", width: 52, flexShrink: 0 }}
          >
            <Sparkles size={18} />
          </button>
        </div>
      )}

      {aiImportOpen && <AiImportModal onImport={onAiImport} onClose={() => setAiImportOpen(false)} />}

      {!editing && recipes.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginBottom: 16, borderBottom: "1px solid #C9C2AE" }}>
          {[["actief", "Actief"], ["gepauzeerd", "Gepauzeerd"]].map(([id, label]) => (
            <button
              key={id}
              className="ledger-btn"
              onClick={() => setStatusTab(id)}
              style={{
                flex: 1, background: "none", border: "none", cursor: "pointer", padding: "10px 0",
                fontSize: 14.5, fontWeight: 700, color: statusTab === id ? "#232823" : "#6E6A59",
                borderBottom: statusTab === id ? "2px solid #5C7A5E" : "2px solid transparent",
                marginBottom: -1,
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {!editing && recipesInTab.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ position: "relative" }}>
            <Search size={15} color="#6E6A59" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek op naam of ingrediënt…"
              aria-label="Zoek recepten"
              style={{ ...inputStyle, marginTop: 0, paddingLeft: 32 }}
            />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              onClick={() => setTagFilter("all")}
              style={{
                padding: "5px 12px", borderRadius: 20, fontSize: 12.5, cursor: "pointer",
                border: tagFilter === "all" ? "1.5px solid #232823" : "1.5px solid #C9C2AE",
                background: tagFilter === "all" ? "#23282322" : "#fff",
                color: tagFilter === "all" ? "#232823" : "#5C5F52", fontWeight: 600,
              }}
            >
              Alle
            </button>
            {TAGS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTagFilter(t.id)}
                style={{
                  padding: "5px 12px", borderRadius: 20, fontSize: 12.5, cursor: "pointer",
                  border: tagFilter === t.id ? `1.5px solid ${t.color}` : "1.5px solid #C9C2AE",
                  background: tagFilter === t.id ? `${t.color}22` : "#fff",
                  color: tagFilter === t.id ? t.color : "#5C5F52", fontWeight: 600,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ borderTop: "1px solid #C9C2AE" }}>
        {recipes.length === 0 && (
          <p style={{ fontSize: 13, color: "#6E6A59", padding: "16px 4px" }}>Nog geen recepten. Voeg er hierboven een toe.</p>
        )}
        {recipes.length > 0 && recipesInTab.length === 0 && (
          <p style={{ fontSize: 13, color: "#6E6A59", padding: "16px 4px" }}>
            {statusTab === "gepauzeerd" ? "Geen gepauzeerde recepten." : "Geen actieve recepten."}
          </p>
        )}
        {recipesInTab.length > 0 && filteredRecipes.length === 0 && (
          <p style={{ fontSize: 13, color: "#6E6A59", padding: "16px 4px" }}>Geen recepten gevonden voor deze zoekopdracht.</p>
        )}
        {filteredRecipes.map((r) => {
          const expanded = expandedId === r.id;
          const TagIcon = TAG_ICONS[r.tag] || Carrot;
          return (
          <div key={r.id} style={{ padding: "13px 4px", borderBottom: "1px solid #C9C2AE" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button onClick={() => setConfirmDelete(r)} aria-label={`${r.name} verwijderen`} style={{ background: "none", border: "none", cursor: "pointer", color: "#A75135", padding: 4, flexShrink: 0 }}>
                <Trash2 size={15} />
              </button>
              <button
                onClick={() => setExpandedId(expanded ? null : r.id)}
                aria-expanded={expanded}
                aria-label={`${r.name} details ${expanded ? "verbergen" : "tonen"}`}
                style={{
                  background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left",
                  display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0,
                }}
              >
                <TagIcon size={18} color={tagColor(r.tag)} strokeWidth={2.25} style={{ flexShrink: 0 }} />
                <span style={{ fontWeight: 600, fontSize: 15, flex: 1, minWidth: 0 }}>{r.name}</span>
              </button>
              {r.course === "side" && (
                <span style={{
                  fontSize: 10.5, fontWeight: 700, color: "#8B5FA6", background: "#8B5FA622",
                  border: "1px solid #8B5FA6", borderRadius: 20, padding: "2px 8px", flexShrink: 0,
                }}>
                  Bijgerecht
                </span>
              )}
              {r.prepMinutes && (
                <span style={{ fontSize: 11.5, color: "#6E6A59", fontFamily: "'JetBrains Mono', monospace" }}>{r.prepMinutes} min</span>
              )}
              <button onClick={() => startEdit(r)} aria-label={`${r.name} bewerken`} style={{ background: "none", border: "none", cursor: "pointer", color: "#5C7A5E", padding: 4, flexShrink: 0 }}>
                <Pencil size={15} />
              </button>
              {/* Decorative — the name button above already toggles and carries
                  the accessible label, so this trailing copy stays out of the
                  a11y tree instead of announcing the same action twice. */}
              <button
                onClick={() => setExpandedId(expanded ? null : r.id)}
                aria-hidden="true"
                tabIndex={-1}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#6E6A59", padding: 4, flexShrink: 0, display: "flex" }}
              >
                {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
              </button>
            </div>
            {expanded && (
              <>
                <div style={{ marginLeft: 61, marginTop: 4, fontSize: 12.5, color: "#6E6A59", fontFamily: "'JetBrains Mono', monospace" }}>
                  {r.ingredients.map(([n, q]) => `${n} ${toReferenceSix(q)}`).join(" · ")}
                </div>
                {r.instructions && (
                  <div style={{ marginLeft: 61, marginTop: 6, fontSize: 12.5, color: "#4A4E42", lineHeight: 1.5 }}>
                    {r.instructions}
                  </div>
                )}
              </>
            )}
          </div>
          );
        })}
      </div>

      {confirmDelete && (
        <Modal onClose={() => setConfirmDelete(null)}>
          <div style={{ background: "#F7F5EE", border: "1px solid #C9C2AE", borderRadius: 10, padding: 20 }}>
            <h3 style={{ fontFamily: "'Abril Fatface', serif", fontWeight: 700, fontSize: 16, margin: "0 0 10px" }}>
              Recept verwijderen?
            </h3>
            <p style={{ fontSize: 13.5, color: "#4A4E42", lineHeight: 1.5, margin: "0 0 18px" }}>
              Weet je zeker dat je <strong>{confirmDelete.name}</strong> wilt verwijderen? Dit kan niet ongedaan worden gemaakt.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => { onRemove(confirmDelete.id); setConfirmDelete(null); }}
                style={{ ...generateBtnStyle, background: "#A75135", flex: 1 }}
              >
                Verwijderen
              </button>
              <button onClick={() => setConfirmDelete(null)} style={{ ...navBtnStyle, width: "auto", padding: "0 18px" }}>
                Annuleren
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
