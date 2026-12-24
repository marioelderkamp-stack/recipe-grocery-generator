import { Button } from "../components/Button.jsx";
import Modal, { ModalButtons } from "../components/Modal.jsx";
import { classes } from "../components/classes.js";
import fields from "../components/fields.module.css";
import { AISLES, NO_FILTERS, REGULAR_THRESHOLD, STAPLES } from "../lib/ingredients.js";
import { STORES, STORE_STATUSES } from "../lib/stores.js";
import styles from "./Filters.module.css";

// Filters on everything but the name, which is what the search field is for. They apply right away.
export default function Filters({ filters, onChange, onClose }) {
  const filter = (field, label, options) => (
    <Filter
      label={label}
      options={options}
      value={filters[field]}
      onChange={(value) => onChange({ ...filters, [field]: value })}
    />
  );
  return (
    <Modal title="Filteren" hasCloseButton onClose={onClose}>
      {STORES.map(({ id, name }) => (
        <Filter
          key={id}
          label={name}
          options={STORE_STATUSES}
          value={filters.stores[id]}
          onChange={(value) => onChange({ ...filters, stores: { ...filters.stores, [id]: value } })}
        />
      ))}
      {filter("aisle", "Schap", { none: "— (maakt niet uit)", ...AISLES })}
      {filter("regularity", "Per aankoop", { fresh: "Regulier", stock: `Vaste voorraad (boven de ${REGULAR_THRESHOLD})` })}
      {filter("staple", "Vast op de lijst", { ...STAPLES, none: "Niet vast" })}
      {filter("usage", "Gebruik", { used: "Gebruikt in recepten", unused: "Ongebruikt" })}
      <ModalButtons>
        <Button tone="ink" onClick={onClose}>Toepassen</Button>
        <Button onClick={() => onChange(NO_FILTERS)}>Wis filters</Button>
      </ModalButtons>
    </Modal>
  );
}

const Filter = ({ label, options, value, onChange }) => (
  <label className={classes(fields.label, styles.filter)}>
    {label}
    <select className={fields.input} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="any">Alle</option>
      {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
);
