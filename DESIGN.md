---
name: Kookplan
description: A household meal-planning and grocery-list app with a warm, pantry-ledger aesthetic
colors:
  paper: "#EEEBE2"
  panel: "#F7F5EE"
  field: "#FFFFFF"
  ink: "#232823"
  body: "#4A4E42"
  label: "#5C5F52"
  muted: "#6E6A59"
  faint: "#B9B29C"
  line: "#C9C2AE"
  line-soft: "#E1DCC9"
  track: "#DDD6C4"
  sage: "#5C7A5E"
  sage-text: "#506A52"
  rust: "#A75135"
  blue: "#4C7A9E"
  blue-text: "#446D8D"
  purple: "#8B5FA6"
  purple-text: "#81589A"
  mustard: "#846526"
  mustard-tint: "#C99A3A"
typography:
  display:
    fontFamily: "'Abril Fatface', serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "'Abril Fatface', serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: "'Abril Fatface', serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.35
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: 500
    lineHeight: 1.25
  label:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  sm: "5px"
  hairline: "6px"
  field: "7px"
  md: "8px"
  lg: "10px"
  pill: "20px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-confirm:
    backgroundColor: "{colors.sage}"
    textColor: "#FFFFFF"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-delete:
    backgroundColor: "{colors.rust}"
    textColor: "#FFFFFF"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-plain:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  chip-filter:
    backgroundColor: "{colors.field}"
    textColor: "{colors.label}"
    rounded: "{rounded.pill}"
    padding: "5px 12px"
    height: "32px"
  input-text:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "8px 10px"
    height: "40px"
---

# Design System: Kookplan

The values live in `src/styles/tokens.css`, under the same names as above. This file is about when to use which.

## Overview

**Creative North Star: "The Pantry Ledger"**

Kookplan reads like a handwritten household inventory book, not a food-delivery app: warm paper tones, a heavy serif for headings, and JetBrains Mono standing in for a grocer's tally marks wherever a number appears: dates, quantities, minutes. Nothing here is trying to look premium or aspirational; it's trying to look like a tool that lives on a kitchen counter and gets used every week.

The mood is **warm and utilitarian**: function comes first, with flat rows, no ornamentation and a single accent color (sage) doing most of the signaling work, but the paper background and the Abril Fatface headings keep it from reading as a spreadsheet. Three colors for recipe tags (sage, rust, blue) and three for the supermarkets (mustard, blue, purple) are the only places where color carries meaning beyond text hierarchy.

**Key Characteristics:**
- Ledger-inspired: mono type for anything numeric, serif for anything read as a heading
- One dominant accent (sage), used sparingly and always for the same thing (positive, active, confirm)
- Flat list rows with thin dividers as the default; a shadow only for what floats above the content
- Colors are shared between the two systems (blue is both "vis" and Albert Heijn), which works because they never appear in the same place

## Colors

The palette reads as "pantry notebook": warm neutrals, one confident accent, and a few categorical colors used only where they carry real meaning.

### Primary
- **Sage** (`sage`): the one true accent. "Vegetarisch", active and positive states (the selected tab, a locked week, the slider thumb, checkboxes), icons you can tap, and buttons that confirm. If in doubt, sage is the answer for "this needs to look intentional and good."

### Neutral
- **Paper** (`paper`): the page itself.
- **Panel** (`panel`): slightly lighter than paper. A control or a grouped surface: plain buttons, dialogs, the cards of the grocery list.
- **Field** (`field`): pure white, for what you type in or change: text fields, chips, the bar with a dish on it.
- **Ink** (`ink`): primary text, and the background of a screen's main button.
- **Body** (`body`): slightly softer than ink, for longer copy such as cooking instructions.
- **Label** (`label`): form labels, column headings, inactive chips.
- **Muted** (`muted`): secondary text: dates, amounts, hints, empty states.
- **Faint** (`faint`): only for what's inactive, such as the store badge of a shop that doesn't sell something. Contrast minimums don't apply to inactive UI, so this stays intentionally faint.
- **Line** (`line`): the one border color used almost everywhere. **Line-soft** (`line-soft`) is a step quieter, for the long list under Ingrediënten.

### Categorical (recipe tags)
- **Sage**: vegetarisch
- **Rust** (`rust`): vlees. Also the only "danger" color: deleting, thumbs-down, error text.
- **Blue** (`blue`): vis

### Categorical (supermarkets)
- **Mustard** (`mustard`): Lidl. Its backdrop in the grocery list is `mustard-tint`, the lighter value that is too light for text.
- **Blue** (`blue`): Albert Heijn
- **Purple** (`purple`): Ekoplaza. Outside the shops it marks side dishes and the AI import.
- The "Winkelen" button of a shop is the one exception to the palette: it has the shop's own brand colors, so it's found at a glance in the store.

### Named Rules
**The One Accent Rule.** Sage is the only color used to mean "good / active / go." Everything else is either a neutral or a fixed identity (a tag, a store, a side dish). Don't introduce a second general-purpose accent color.

**The Dual-Category Rule.** Blue means two different things depending on context, the "vis" tag or the Albert Heijn badge, and that's fine because nothing is ever asked to represent both systems at once. Don't let a third meaning creep onto this color.

**The Accessible-Text Rule.** Text has a contrast of at least 4.5:1 against both `paper` and `panel`. `muted`, `rust` and `mustard` were tuned for that. `sage`, `blue` and `purple` fall just short on paper, so text in those colors uses the darker `sage-text`, `blue-text` and `purple-text`; icons, borders and fills keep the original.

## Typography

**Display Font:** Abril Fatface, a heavy serif that only comes in one weight
**Body Font:** Manrope, with system-ui as fallback
**Label/Mono Font:** JetBrains Mono, with the system's monospace as fallback

The fonts are part of the app (`src/styles/fonts.css`), so they are there without a connection too.

**Character:** Abril Fatface gives headings a printed, notebook feel; Manrope stays completely out of the way; JetBrains Mono is the "this is a number you'd write in a ledger" signal, and it's used consistently: never for headings, always for quantities, dates and minutes.

### Hierarchy
- **Display** (20px, smaller on a narrow phone): the app title only.
- **Headline** (21px): the title of a screen ("Recepten beheren").
- **Title** (16–18px): the week ("Deze week"), the day numbers, dialog headings.
- **Body** (500, 14.5px; 13–14px where it's secondary): names, form fields, general copy.
- **Label** (mono, 10.5–12.5px): dates, quantities, minutes, how often an ingredient is used.

Never set Abril Fatface bolder than 400: the font has no other weight, so the browser would smear it.

### Named Rules
**The Ledger Number Rule.** Any number a user would actually write down while shopping or cooking (a quantity, a date, a prep time) renders in JetBrains Mono, at a smaller size and a muted color than the text around it. This is what makes the app feel like a tally sheet instead of a form.

## Layout

A single column of at most 760px with 20px on either side. There is no desktop layout; the app is designed to be used one-handed on a phone. Content stacks vertically: week navigation → action buttons → tabs → tab content. Rows in a list have an indicator on the left, the name in the middle taking the room there is, and actions on the right. That same skeleton in every list is a big part of why the app feels coherent.

**Everything fits from 320px wide, without cutting names off.** Names wrap instead, over as many lines as they need. Columns that line up between a header and its rows (Lijst, Ingrediënten) have a fixed width, whatever is in them. Only a few buttons give up their icon on the narrowest phones.

## Elevation & Depth

**Rows and cards stay flat by default**: a 1px border or a tinted background, never a shadow; they're part of the normal page flow. What floats gets a genuine shadow instead, so it reads as "above" the page rather than "a bordered box on top of it."

### Shadow Vocabulary
- **Menu** (`--shadow-menu`): suggestions under a field: floats over other content without taking over the screen.
- **Dialog** (`--shadow-dialog`): dialogs, the header menu and the message at the bottom.

### Named Rules
**The Page vs. Float Rule.** If content is part of the normal page flow (a day, a list item, a grocery section), it stays flat. If it overlays other content (a dialog, a dropdown), it gets a shadow. Never add a shadow to something that isn't actually floating above something else.

## Shapes

Rounded corners throughout, no sharp edges anywhere. The radius grows with the size of the element: badges and checkboxes 4–6px, fields 7px, icon buttons 8px, buttons, cards and dialogs 10px, chips fully round. Borders are 1–1.5px, never heavier.

## Components

### Buttons (`components/Button.jsx`)
- **Ink:** the main action of a screen ("Maak weekplan").
- **Sage:** confirms ("Recept opslaan"). **Rust:** deletes. **Purple:** the AI import.
- **Plain:** panel with a line around it, for everything next to that.
- All are 44px high. An **icon button** looks smaller, so rows stay compact, but still responds to 44 by 44px around it.

### Chips (`components/Field.jsx`)
White with a line-colored border at rest. When active, the border and the text take the color of what the chip stands for, on a light tint of it.

### List Rows
Full-width with a bottom border, not individual cards. Transparent; a very light sage tint marks today.

**Nothing in a row can be edited until its pencil is tapped.** Then the name becomes a field and the store badges unlock, and nothing is saved until it's confirmed. This is the app's general answer to "how do we show that something is editable without every row looking like a form."

### Store Badges (`components/StoreBadge.jsx`)
The shop's initial (L / AH / E) in a small rounded square. Filled: sold organic, with a leaf. Outlined: sold, but not organic. Faint and struck through: not sold there. As long as the row is locked the colors are toned down; unlocked they come out in full and a tap goes to the next status.

### Dialogs (`components/Modal.jsx`)
A panel of at most 520px over a dimmed page. Closes with the cross, Escape, the back button or a tap beside it, and gives the focus back to where it was.

### Slider (`groceries/StoreLists.jsx`)
A thick track with a deliberately oversized sage thumb, so the choice between "Meeste bio", "Meest lidl" and "Complete lijst" reads as an important decision, not a minor setting. The labels can be tapped too.

### Lock
A square button. Unlocked: plain, with an open lock. Locked: solid sage, with a closed one. The fill changes, not just the icon, which is what makes the state legible at a glance.

### Undo instead of asking
What can be put back happens right away, with "Ongedaan maken" at the bottom of the screen. Only what can't be undone, such as deleting a recipe, asks first.

## Do's and Don'ts

### Do:
- **Do** use JetBrains Mono for any number the user would treat as data; never for headings or prose.
- **Do** keep sage as the only "positive/active" accent; reach for a neutral or the relevant categorical color otherwise.
- **Do** give what floats (dialogs, dropdowns) a real shadow.
- **Do** keep list rows flat with a bottom border.
- **Do** lock editable rows behind a pencil by default.
- **Do** give every field a label, or an `aria-label` where there's no room for one; a placeholder alone isn't enough.
- **Do** let anything that can be tapped respond to at least 24×24px, and preferably 44×44px.

### Don't:
- **Don't** add a shadow to something that isn't floating above other content.
- **Don't** introduce a second general-purpose accent next to sage.
- **Don't** use rust for anything other than "vlees" or something destructive or negative.
- **Don't** give blue a third meaning beyond "vis" and Albert Heijn.
- **Don't** cut names off with an ellipsis; let them wrap.
