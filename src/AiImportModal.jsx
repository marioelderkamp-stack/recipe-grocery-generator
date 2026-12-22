import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import Modal from "./Modal.jsx";
import { labelStyle, inputStyle, generateBtnStyle, navBtnStyle } from "./styles.js";

// Lets you hand the import-recipe edge function either a recipe URL or
// pasted recipe text; it asks Claude to extract it into Kookplan's shape and
// writes it. Errors shown here are almost always the edge function's own
// Dutch message (bad url, over the daily AI-import cap, Claude's extraction
// didn't validate) rather than a generic failure, since onAiImport throws
// that message straight through.
export default function AiImportModal({ onImport, onClose }) {
  const [mode, setMode] = useState("url"); // "url" | "text"
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null); // { name } once imported

  const submit = async () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const recipe = await onImport(mode === "url" ? { url: trimmed } : { text: trimmed });
      setDone(recipe);
    } catch (e) {
      setError(e.message || "onbekende fout");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div style={{ background: "#F7F5EE", border: "1px solid #C9C2AE", borderRadius: 10, padding: 20 }}>
        <h3 style={{ fontFamily: "'Abril Fatface', serif", fontWeight: 700, fontSize: 16, margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8 }}>
          <Sparkles size={18} color="#8B5FA6" /> Recept importeren met AI
        </h3>

        {done ? (
          <>
            <p style={{ fontSize: 13.5, color: "#4A4E42", lineHeight: 1.5, margin: "0 0 18px" }}>
              <strong>{done.name}</strong> is toegevoegd. Controleer de hoeveelheden en bereidingswijze even in de lijst — AI maakt af en toe een inschattingsfout.
            </p>
            <button onClick={onClose} style={{ ...generateBtnStyle, background: "#5C7A5E" }}>Sluiten</button>
          </>
        ) : (
          <>
            <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
              {[["url", "Link"], ["text", "Geplakte tekst"]].map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => { setMode(id); setError(null); }}
                  disabled={busy}
                  style={{
                    flex: 1, padding: "7px 0", borderRadius: 7, fontSize: 12.5, fontWeight: 600, cursor: busy ? "default" : "pointer",
                    border: mode === id ? "1.5px solid #8B5FA6" : "1.5px solid #C9C2AE",
                    background: mode === id ? "#8B5FA622" : "#fff",
                    color: mode === id ? "#8B5FA6" : "#5C5F52",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <label style={labelStyle}>{mode === "url" ? "Url van het recept" : "Plak hier de recepttekst"}</label>
            {mode === "url" ? (
              <input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="https://..."
                disabled={busy}
                style={inputStyle}
              />
            ) : (
              <textarea
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Ingrediënten en bereidingswijze, zoals ze op de pagina staan..."
                disabled={busy}
                rows={8}
                style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
              />
            )}

            {error && (
              <p style={{ fontSize: 12.5, color: "#A75135", marginTop: 8, lineHeight: 1.4 }}>{error}</p>
            )}

            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button
                onClick={submit}
                disabled={busy || !value.trim()}
                style={{ ...generateBtnStyle, background: "#8B5FA6", flex: 1, opacity: busy || !value.trim() ? 0.6 : 1 }}
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {busy ? "Bezig..." : "Importeren"}
              </button>
              <button onClick={onClose} disabled={busy} style={{ ...navBtnStyle, width: "auto", padding: "0 18px" }}>
                Annuleren
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
