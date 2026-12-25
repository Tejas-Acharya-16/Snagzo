# Buyer photos ("Worn by buyers" on product pages)

Real buyers' photos of themselves wearing a piece. Never an AI picture, a model shoot or a photo found online.

1. A buyer sends a photo after delivery (email or WhatsApp) and says yes to it being on the site.
2. Save the photo as `public/customers/<piece id>-<n>.webp` (run it through `npm run photos` style resizing: 1200 x 1500 or smaller, metadata removed).
3. Add a line to `customer-photos.json`:
   `{ "piece": "hoalen-overshirt-blue-m", "file": "hoalen-overshirt-blue-m-1.webp", "name": "Arjun", "city": "Bengaluru", "date": "2027-01-04", "consented": true }`
   `name` and `city` only as the buyer gave them; leave `city` out if unknown. The photo shows on every size of the same model.
4. `npm run validate` checks the file exists and consent is recorded.
