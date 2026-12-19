# How to photograph a piece

Good flaw photos are the whole product. A buyer should be able to judge the flaw better from your photos than from holding the piece in a shop.

## Set-up (once)
- A plain light grey or off-white sheet or board, at least 1.2 m wide, on the floor or a table.
- Daylight from a window, no direct sun. Or two cheap LED lights at 45 degrees. No flash.
- Phone on 1x lens (not wide angle). Clean the lens.
- A steel ruler with cm marks, and a ₹5 coin for scale.

## For every piece, in this order
1. **Front, flat lay: the hero photo.** Whole piece, buttoned, smoothed, sleeves straight, from straight above, filling about 80% of the frame. This is the photo buyers see in the shop, so show the piece at its best (the flaw does not need to be in it). Never edit a flaw out of any photo.
2. **Back, flat lay.** Same framing.
3. **Brand label.** The neck or waist label, sharp and readable, plus the size label. If the label was cut by the company, write that in the listing note and do not call it a brand piece unless you can prove it another way (for example the tag, a button stamp or the inner print, photographed).
4. **One close-up per flaw.** About 10 to 15 cm away, the ruler or coin right next to the flaw, sharp focus on the flaw. If the flaw is hard to see, also take one at an angle with side light.
5. Optional: the original price tag, if it is still attached. This also proves the "price on the tag".

## Optional: 360° view (8 photos)
Buyers can turn the piece on the product page. Worth it for jeans, hoodies and jackets.
- Put the piece on a mannequin (or a friend) on a cheap turning stand (a "lazy Susan", about ₹300). Plain backdrop behind it.
- Phone on a tripod, same height and distance for all 8 photos. Same light. No zoom.
- Front photo first. Then turn the stand about 45 degrees to the right (one eighth of a turn) for each next photo: 8 photos in all, ending one step before the front again.
- `npm run spin -- <id> spin1.jpg spin2.jpg ... spin8.jpg` makes small frames (under 120 KB each, location data removed) and prints what to put in products.json. The first one becomes photo 1.

## Measure, laid flat (cm)
- Shirts, tees, jackets, hoodies: chest (armpit to armpit), length (shoulder seam to hem), shoulder (seam to seam), sleeve (shoulder seam to cuff).
- Jeans, trousers: waist (straight across the top), rise (crotch seam to top), inseam (crotch to hem), thigh (2 cm below crotch, across one leg).

## Write the flaw like this
What it is + size + where. "Ink stain about 4 mm on the left cuff." "Small hole about 1.5 cm on the left knee." The listing maker builds this sentence for you.

## Grade it
- Small (70 to 80% off): under 1 cm, or in a spot hard to notice (inside a hem, under an arm, near a seam).
- Medium (75 to 80% off): 1 to 3 cm, or anywhere you see it when the piece is worn.
- Large (80 to 90% off): over 3 cm, more than one flaw, or on the main front panel.
- Inside or outside: inside = on the inner side of the fabric, not seen when worn (inner seam, lining, inside a hem). Outside = on the face of the fabric.
- Inside a range, give more off for a bigger, more visible or harder-to-sell piece.
The biggest flaw sets the grade. When in doubt, pick the higher grade: the buyer pays less and is happier.

## Then
`npm run photos -- <id> front.jpg back.jpg label.jpg flaw1.jpg ...` and open `tools/listing-maker.html`.

The script removes the location data your phone stores inside every photo. Do not upload original phone photos anywhere else without stripping it.
