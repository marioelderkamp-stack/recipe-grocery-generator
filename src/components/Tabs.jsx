import styles from "./Tabs.module.css";

// `tabs` is a list of [id, label]. The panel that goes with them is a <TabPanel> with the same `name`.
export function Tabs({ name, label, tabs, active, onChange, className = styles.tabs }) {
  const move = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const position = tabs.findIndex(([id]) => id === active);
    const [next] = tabs[(position + step + tabs.length) % tabs.length];
    onChange(next);
    document.getElementById(`${name}-${next}`).focus();
  };
  return (
    <div role="tablist" aria-label={label} className={className} onKeyDown={move}>
      {tabs.map(([id, text]) => (
        <button
          key={id}
          id={`${name}-${id}`}
          type="button"
          role="tab"
          aria-selected={id === active}
          aria-controls={`${name}-panel`}
          tabIndex={id === active ? 0 : -1}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export const TabPanel = ({ name, active, ...props }) => (
  <div role="tabpanel" id={`${name}-panel`} aria-labelledby={`${name}-${active}`} {...props} />
);
