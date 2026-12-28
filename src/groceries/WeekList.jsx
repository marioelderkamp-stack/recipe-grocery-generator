import { House } from "lucide-react";
import { offerToShow } from "../lib/offers.js";
import { useApp, useGroceries, useOffers } from "../state/useApp.js";
import AddItem from "./AddItem.jsx";
import AddedItems from "./AddedItems.jsx";
import { OfferFooter, OfferMark } from "./Offers.jsx";
import styles from "./WeekList.module.css";

const COLUMNS = { ingredient: "Ingrediënten", usual: "Gebruikelijk", suggestion: "Suggesties" };

// The Lijst tab: everything the week asks for, to go through at home. Whatever is in the house already is
// crossed off here and doesn't come up in the shop.
export default function WeekList() {
  const items = useGroceries();
  return (
    <div className={styles.list}>
      <AddItem />
      <AddedItems items={items.filter(({ isExtra }) => isExtra)} />
      {items.some(({ column }) => column) ? (
        <>
          <p className={styles.hint}>
            Tik het huisje aan voor spullen die je al in huis hebt — de rest verschijnt in Winkel.
          </p>
          <div className={styles.columns}>
            {Object.entries(COLUMNS).map(([id, title]) => (
              <Column key={id} title={title} items={items.filter(({ column }) => column === id)} />
            ))}
          </div>
        </>
      ) : (
        <p className={styles.hint}>Plan bij Gerechten kookdagen om deze lijst te vullen.</p>
      )}
      <OfferFooter items={items} />
    </div>
  );
}

function Column({ title, items }) {
  const { setCrossedOff } = useApp();
  const { byIngredient, choices } = useOffers();
  return (
    <section>
      <h3 className={styles.title}>{title}</h3>
      {items.length === 0
        ? <p className={styles.none}>Geen items</p>
        : (
          <ul className={styles.items}>
            {items.map(({ id, name, amount, crossedOff }) => (
              <li key={id}>
                <label className={styles.item}>
                  <input
                    type="checkbox"
                    className="visually-hidden"
                    checked={crossedOff}
                    onChange={() => setCrossedOff(id, !crossedOff)}
                  />
                  <span className={styles.house}><House size={9} strokeWidth={2.5} /></span>
                  <span className={styles.name}>{name}</span>
                  {amount && <span className={styles.amount}>{amount}</span>}
                  <OfferMark offer={offerToShow(byIngredient.get(id) ?? [], choices)} />
                </label>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
