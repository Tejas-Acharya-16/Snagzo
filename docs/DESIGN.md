# Snagzo design system

## The idea
Snagzo sells honesty about flaws, so the design borrows from the language of making and labelling clothes: stitches, seams, hang tags, size labels. Dashed lines are stitches and flaw areas. The signature element is the **defect map**: pins on the garment photo, a round zoom lens that shows the flaw up close, and a sentence with the flaw's size. On the home page this sits inside a hang tag where the visitor switches Small, Medium and Large and watches the pins and the price change.

Boldness is spent there. Everything else stays quiet.

## Colour
| Name | Hex | Use |
|---|---|---|
| Ink | #0D100E | Text, borders, footer, dark buttons |
| Lime | #C8F135 | Main buttons, pins, grade chips, one accent at a time |
| Paper | #F3F4EF | Page background (cool off-white, not cream) |
| Stone | #E5E8DE | Photo backdrops, quiet panels |
| Graphite | #454B46 | Secondary text |
| Line | #C9CEC1 | Hairlines, dashed placeholders |
| Flaw red | #D92D20 | Only for marking a flaw: rings, flaw labels, the "Flaw close-up" tag. Never for prices or sale banners |

The owner tried extra party colours (indigo, gold, lilac) on 24 Dec 2026 and chose to stay with the brand colours only: ink, lime and paper.

The site has no dark theme and opts out of forced dark modes (`color-scheme: only light`, `darkreader-lock`). Without that, a phone browser in dark mode repainted lime as dark olive (#1F3A00-ish) and paper as near-black; the owner asked for the brand colours back on 30 Dec 2026.

Ink and Lime are the brand pair Tejas chose. The exact lime will be swapped for the logo file's value once final (`--lime` in `globals.css`, plus `tools/listing-maker.html` and the OG image).

## Type
- Headings and prices: Archivo, condensed (font-stretch 72 to 80%), weight 800. Feels like a size label.
- Text: Instrument Sans, 400 to 700.
- Both self-hosted, cut down to what the site uses (79 KB total). Scale: h1 clamp(2.7rem, 10.5vw, 5.6rem), body 17px, line length under 70 characters.

## Shapes and lines
- Dashed 2px ink lines: section dividers (stitches), the hang tag edge, sample stamps, flaw lists.
- Radius: 10px controls, 12px photos, 20px the hang tag. Not one radius on everything.
- No shadows except the pin ring and the selected thumbnail.

## Motion
One moment: the pin pings once when a flaw is selected. Everything else is instant. `prefers-reduced-motion` turns it off.

## Rejected on purpose
- Purple or blue gradients, glass, glow: generic "AI site" look.
- Three equal feature cards with icons: replaced by short lists that say real things.
- Countdown timers and "only 1 left!" banners: dark patterns, and every piece is one of a kind anyway.
- Red sale stickers and big "95% OFF" banners: cheap. The discount is shown as a fact on the tag.
- Cream background with a serif: the default for "premium" AI sites.
- Stock lifestyle photos: the real flaw photos are the content.

## Showing a flaw (the red mark)
- Photo 1 is always the clean piece. Flaw close-ups come next, with a ruler in the shot.
- The site draws a thin red ring, tight to the real flaw (white halo so it shows on black and navy), with a small white label: "Small hole, 2 cm". It is drawn over the photo, not into it, so a "Hide mark" button shows the flaw unmarked.
- Never make a small flaw look big: every close-up says "Shown much bigger than real. Real size 4 mm", has a "Where it is" inset of the whole piece with a dot, and the flaw box draws the flaw to scale next to a ₹5 coin (23 mm). No zoomed lenses.
- The ring draws itself once when the photo comes into view (off with reduced motion). Gallery dots for flaw photos are red.
- The flaw box under the price has the "where" thumbnail, the label, inside/outside, the sentence and the coin comparison. "See it" opens the close-up in place, no jumping. Below it, "Fix it before we ship" when a fix is possible.
- In the shop grid, cards never swap to the flaw close-up on hover.

## Components
- `HeroExplorer`: hang tag with grade switch, defect map and live price.
- `DefectMap`: photo, pins (size grows with grade), zoom lens, flaw sentence, flaw list when there is more than one.
- `ProductCard`: photo with grade chip, brand and size, flaw sentence first, price, tag price struck through.
- Grade rows and the ruler on `/grades`: severity shown with filled dots and a cm scale.

## Accessibility
Text contrast at least 4.5:1 (graphite on paper is about 8:1). Focus ring: ink outline plus lime halo. Pins are hidden from screen readers; the flaw list carries the same information as buttons. Skip link first in the Tab order.
