import { useState } from "react";
import { ArrowUpRight, Check, Leaf } from "lucide-react";
import { offerToShow } from "../lib/offers.js";
import { LIST_NAMES, splitByStore } from "../lib/stores.js";
import { useApp, useAppState, useGroceries, useOffers } from "../state/useApp.js";
import { OfferButton, OfferFooter } from "./Offers.jsx";
import ShoppingMode from "./ShoppingMode.jsx";
import styles from "./StoreLists.module.css";

const SHOP_BY = [["bio", "Meeste bio"], ["trips", "Meest lidl"], ["all", "Complete lijst"]];

// The Winkel tab: what's left to buy, per shop.
export default function StoreLists() {
  const { shopBy, weekStart } = useAppState();
  const groceries = useGroceries();
  const [shopping, setShopping] = useState(null); // the list being ticked off full screen

  const items = groceries.filter(({ toBuy }) => toBuy);
  const sections = shopBy === "all" ? [{ store: "all", items }] : splitByStore(items, shopBy);

  return (
    <div className={styles.lists}>
      {items.length === 0 ? (
        <p className={styles.nothing}>
          {groceries.length === 0
            ? "Plan bij Gerechten kookdagen om deze lijst te vullen."
            : "Alles is uitgevinkt bij Lijst — niets te doen deze week."}
        </p>
      ) : (
        <>
          <ShopBySlider />
          {sections.map((section) => (
            <StoreList key={section.store} {...section} onShop={() => setShopping({ ...section, weekStart })} />
          ))}
        </>
      )}
      <OfferFooter items={groceries} />
      {shopping && <ShoppingMode {...shopping} onClose={() => setShopping(null)} />}
    </div>
  );
}

function ShopBySlider() {
  const { setShopBy } = useApp();
  const { shopBy } = useAppState();
  const position = SHOP_BY.findIndex(([id]) => id === shopBy);
  return (
    <div className={styles.shopBy}>
      <div className={styles.labels}>
        {SHOP_BY.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={id === shopBy} onClick={() => setShopBy(id)}>{label}</button>
        ))}
      </div>
      <input
        type="range"
        className={styles.slider}
        min={0}
        max={SHOP_BY.length - 1}
        value={position}
        aria-label="Hoe de lijst over de winkels verdeeld wordt"
        aria-valuetext={SHOP_BY[position][1]}
        onChange={(event) => setShopBy(SHOP_BY[event.target.value][0])}
      />
    </div>
  );
}

function StoreList({ store, items, onShop }) {
  const { setCrossedOff } = useApp();
  const { byIngredient, choices } = useOffers();
  return (
    <section className={styles.store} data-store={store}>
      <header>
        <h3>{LIST_NAMES[store]}</h3>
        {/* Without a shop there's nowhere to go with it. */}
        {store !== "other" && (
          <button type="button" className={styles.shop} onClick={onShop}>
            Afstreeplijstje <ArrowUpRight size={15} strokeWidth={2.5} />
          </button>
        )}
      </header>
      <ul>
        {items.map(({ id, name, amount, bio, crossedOff, isExtra }) => (
          <li key={id} className={styles.row}>
            <label className={styles.item}>
              <input
                type="checkbox"
                className="visually-hidden"
                checked={crossedOff}
                // Something added by hand stays where it is, everything else goes, hence the way back.
                onChange={() => setCrossedOff(id, !crossedOff, { undoText: !isExtra && `${name} afgevinkt` })}
              />
              <span className={styles.box}><Check size={13} strokeWidth={3} /></span>
              {store !== "all" && store !== "other" && (
                <Leaf size={14} data-bio={bio} role="img" aria-label={bio ? "bio" : "niet bio"} className={styles.leaf} />
              )}
              <span className={styles.name}>{name}</span>
              <span className={styles.amount}>{amount}</span>
            </label>
            <OfferButton id={id} name={name} store={store} offer={offerToShow(byIngredient.get(id) ?? [], choices, store)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
