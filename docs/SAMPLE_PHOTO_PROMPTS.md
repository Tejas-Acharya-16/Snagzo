# Prompts for the sample model photos

For sample listings and banners only. A real listing always uses real photos of the real piece.

Use the Gemini app. Do not use Figma's image tool for people: on 24 Dec 2026 all three models tried there drew the
person, even when asked for a photo. That is how drawn models got onto the site.

Every person must clearly look 21 to 35. No logos and no text on the clothes.

## 1. Turn sheets (6 pictures, wide 3:2)
One sheet gives the 360° view. Paste this and change the two parts in brackets.

> A real studio photograph for a clothing lookbook, 85mm lens, soft light, plain light grey backdrop. The same Indian [PERSON] five times in one row, full body with shoes, same size, arms relaxed, feet on one line, wide gaps between them. Left to right the body turns: front; 45 degrees to the right; side view facing right; three-quarter back view; full back. Wearing [OUTFIT]. Real skin texture, real fabric creases. No text, no logos.

| Save as `assets/spin-sheets/` | PERSON | OUTFIT |
|---|---|---|
| `bomber` | man, 27, short beard | a very oversized black nylon bomber jacket, open, long white tee, very baggy light-blue jeans, chunky white sneakers |
| `wideleg` | woman, 26, hair in a claw clip | a cropped black tee and extra-wide light-blue jeans that cover white sneakers |
| `overshirt` | man, 31, full beard | a boxy oversized olive cotton overshirt, open, white tee, baggy dark-indigo jeans, white sneakers |
| `satin` | woman, 30, long wavy hair | a loose oversized champagne satin shirt, wide black pleated trousers, black loafers |
| `jeans-baggy` | man, 25, moustache | a boxy white tee and very baggy dark-indigo jeans stacking on white sneakers |
| `tee-oversized` | man, 28, short beard | an oversized heather-grey heavyweight tee, baggy black cargo trousers, white sneakers |

Then in the same chat ask: "Now one photo of the same person in the same clothes, front view, relaxed pose, tall 4:5."
That is the front photo, so the 360° view opens on the same person.

## 2. Front photos without a turn (4 pictures, tall 4:5)
Same first line as above, one person, front view, for: a loose sky-blue Oxford shirt with baggy beige chinos (man, 29);
relaxed black track joggers with an oversized white tee (man, 26); a blush-pink puff-sleeve top with wide-leg jeans
(woman, 27); a navy polka-dot midi dress with an oversized denim jacket on the shoulders (woman, 30).

## 3. Home banners (3 pictures, tall 4:5)
Same style, outdoors in Bengaluru in evening light: `hero` two friends, 27 and 28, laughing, oversized black bomber and
olive utility jacket, baggy jeans; `men` a man, 29, oversized tan suede jacket, black tee, baggy charcoal cargos;
`women` a woman, 27, oversized cropped denim jacket, white top, wide-leg jeans.

## Putting them in
- Sheets: `scripts/clean-turn.py` (steps are at the top of the file).
- Front photos: 960 x 1200 webp in `public/sample/photos/`. Check the "where it is" dot (`at` in `scripts/make-samples.mjs`).
- Banners: `incoming/looks/`, then `npm run looks`, then raise `VERSION` in `src/lib/looks.ts`.
- Use a new file name for a changed sample photo: browsers keep `/sample/*` for 7 days.
