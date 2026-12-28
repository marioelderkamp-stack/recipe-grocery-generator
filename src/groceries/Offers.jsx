import { useState } from "react";
import { Check, Tag, X } from "lucide-react";
import { Button, IconButton } from "../components/Button.jsx";
import Modal, { ModalButtons, ModalText } from "../components/Modal.jsx";
import { choiceFor, dealText, offerToShow, periodText, usualText } from "../lib/offers.js";
import { LIST_NAMES, STORES } from "../lib/stores.js";
import { useApp, useOffers } from "../state/useApp.js";
import styles from "./Offers.module.css";

const SHOWN_AT_FIRST = 5;

const shortName = (store) => STORES.find(({ id }) => id === store).short;

// Naming where the offers come from, with a link, is what using them for free asks.
const Credit = () => (
  <p className={styles.credit}>
    Aanbiedingen via <a href="https://www.prijsprofeet.nl" target="_blank" rel="noreferrer">PrijsProfeet</a>
  </p>
);

// Under Lijst, where a tap on the row crosses it off: only says that there is something.
export function OfferMark({ offer }) {
  if (!offer) return null;
  return (
    <span className={styles.mark}>
      <Tag size={10} role="img" aria-label="aanbieding" /> {shortName(offer.store)} {dealText(offer)}
    </span>
  );
}

// Under Winkel, below an item. Opens what's behind it.
export function OfferButton({ id, name, store, offer }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!offer && !isOpen) return null;
  return (
    <>
      {offer && (
        <button type="button" className={styles.button} aria-label={`Aanbieding ${name}`} onClick={() => setIsOpen(true)}>
          <Tag size={12} />
          {offer.store !== store && `${shortName(offer.store)}: `}
          {dealText(offer)}
        </button>
      )}
      {isOpen && <OfferDialog title={name} items={[{ id, name }]} onClose={() => setIsOpen(false)} />}
    </>
  );
}

// Below Lijst and Winkel: the way to what still needs a look.
export function OfferFooter({ items }) {
  const { byIngredient, choices } = useOffers();
  const [reviewing, setReviewing] = useState(null); // the items in the dialog, as they were when it opened
  const offered = items.filter(({ id }) => byIngredient.has(id));
  // Worth a look: nothing approved is on offer, and there's something nobody has said anything about.
  const unsaid = offered.filter(({ id }) => !offerToShow(byIngredient.get(id), choices)
    && byIngredient.get(id).some((offer) => choiceFor(choices, offer) === null));
  if (offered.length === 0 && !reviewing) return null;
  return (
    <div className={styles.footer}>
      {unsaid.length > 0 && (
        <Button icon={Tag} onClick={() => setReviewing(unsaid)}>Mogelijke aanbiedingen ({unsaid.length})</Button>
      )}
      <Credit />
      {reviewing && <OfferDialog title="Aanbiedingen nakijken" items={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}

function OfferDialog({ title, items, onClose }) {
  return (
    <Modal title={title} icon={Tag} onClose={onClose} hasCloseButton>
      <ModalText>
        Vink aan wat jullie kopen: alleen dat verschijnt als aanbieding op de lijst, ook de volgende keer.
      </ModalText>
      {items.map((item) => <Candidates key={item.id} item={item} hasHeading={items.length > 1} />)}
      <Credit />
      <ModalButtons>
        <Button tone="ink" onClick={onClose}>Klaar</Button>
      </ModalButtons>
    </Modal>
  );
}

function Candidates({ item: { id, name }, hasHeading }) {
  const { chooseOffer } = useApp();
  const { byIngredient, choices, today } = useOffers();
  const offers = byIngredient.get(id) ?? [];
  // What was turned down before goes to the back. Settled once, so nothing jumps while tapping.
  const [order] = useState(() => [...offers]
    .sort((a, b) => (choiceFor(choices, a) === false) - (choiceFor(choices, b) === false))
    .map(({ key }) => key));
  const [shown, setShown] = useState(SHOWN_AT_FIRST);
  const listed = order.flatMap((key) => offers.find((offer) => offer.key === key) ?? []);
  const unsaid = listed.filter((offer) => choiceFor(choices, offer) === null);

  return (
    <section className={styles.group}>
      {hasHeading && <h3>{name}</h3>}
      <ul>
        {listed.slice(0, shown).map((offer) => {
          const choice = choiceFor(choices, offer);
          const say = (answer) => chooseOffer(id, offer.key, choice === answer ? null : answer);
          return (
            <li key={offer.key} className={styles.offer} data-choice={String(choice)}>
              <div className={styles.about}>
                <span className={styles.product}>{offer.name}</span>
                <span className={styles.deal}>
                  <b>{dealText(offer)}</b>
                  {usualText(offer) && <s>{usualText(offer)}</s>}
                </span>
                <span className={styles.details}>
                  {[LIST_NAMES[offer.store], offer.quantity, offer.bio && "bio", periodText(offer, today)].filter(Boolean).join(" · ")}
                </span>
              </div>
              <IconButton label={`Dit is het: ${offer.name}`} icon={Check} size={18} className={styles.yes} aria-pressed={choice === true} onClick={() => say(true)} />
              <IconButton label={`Niet dit: ${offer.name}`} icon={X} size={18} className={styles.no} aria-pressed={choice === false} onClick={() => say(false)} />
            </li>
          );
        })}
      </ul>
      <div className={styles.actions}>
        {listed.length > shown && (
          <button type="button" className={styles.more} onClick={() => setShown(shown + 20)}>
            Meer tonen ({listed.length - shown})
          </button>
        )}
        {unsaid.length > 0 && (
          <button type="button" className={styles.none} onClick={() => unsaid.forEach(({ key }) => chooseOffer(id, key, false))}>
            {listed.some((offer) => choiceFor(choices, offer)) ? "De rest niet" : "Niets hiervan"}
          </button>
        )}
      </div>
    </section>
  );
}
