# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The user and their household — a personal meal-planning tool for people who cook and shop together, not a multi-tenant product for strangers. No accounts or sign-up; anyone with the link shares the same plan.

## Product Purpose
One-click optimization of the weekly dinner experience for the least amount of effort and cost: generate a week of dinners from a personal recipe collection, automatically avoiding recent repeats, and produce a grocery list already sorted by which store to buy each item from.

## Positioning
Ties each recipe's ingredients to real per-supermarket availability (Lidl, Albert Heijn, Ekoplaza — bio vs. non-bio vs. unavailable) so the grocery list says exactly where to shop, not just what to buy, and lets the household pick between minimizing store trips or maximizing organic purchases with a single slider. Cooking for two evenings at once is one tap on a day: the next day then shows the same dish as "Tweede dag" and the groceries are counted for both.

## Operating Context
Used on a phone, in the kitchen and at the store, in Dutch throughout. Weekly cycle: generate or hand-pick the week's dinners, go through the list at home and cross off what's already there, lock the plan once shopping starts, tick off the rest in the store, then review the week afterward (thumbs up, or thumbs down to pause or delete recipes that didn't work out). Several phones are open on the same week at the same time, and reception in a store is often poor or gone.

## Capabilities and Constraints
- No login or accounts today — a single shared household database (Supabase). Writing takes a household secret that is built into the app, so having the link is what gives access.
- Dutch-only UI today.
- Store-availability data is specific to Lidl, Albert Heijn, and Ekoplaza, not a generic multi-store framework.
- Ingredient quantities are stored per person as an amount in grams, milliliters or pieces ("112,5g", "0,5st"), so they can be added up across recipes. Recipes are written and shown for six people; a normal evening is for three.
- Cook rhythm when a week is generated: zondag gets something that takes 40 minutes or more, dinsdag and donderdag something quicker, the other days anything. A week starts on zondag, and cooking for two evenings never crosses into the next one, because every week has its own grocery list.
- What the household buys whatever it eats is known per ingredient: "gebruikelijk" (on the list every week, such as butter) or "suggestie" (offered every week, but starts crossed off).

## Brand Commitments
Product name is "Kookplan" (renamed from an earlier working name, "Het Weekboek") — a confirmed, binding choice, not a placeholder.

## Evidence on Hand
Over 100 real recipes and 300 real ingredients with actual per-store availability data already entered — not placeholder or demo content.

## Product Principles
- Optimize every dinner for least effort and cost, not culinary ambition or variety for its own sake.
- Keep the household in control: every automated suggestion (the weekly plan, store assignment) stays manually overridable, deletable, or lockable rather than fully autonomous.
- Prefer real, observable shopping constraints (what's actually stocked at Lidl/AH/Ekoplaza) over abstract or idealized data sources when the two would otherwise conflict.
