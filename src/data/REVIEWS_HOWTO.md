# Reviews

Only real buyers, in their own words, who said yes to being shown. Never write a review for someone, and never make one up.

## From the site (after launch)
1. A buyer opens their order page (the link after checkout) and fills in "Rate your piece": stars, words, name to show, the last 4 digits of their phone, and a consent box they tick themselves.
2. The server checks the order is confirmed, the phone matches and the piece is in the order, then saves it in Supabase as `pending`. One review per piece.
3. You check it in the Supabase table editor (table `reviews`), after the piece was delivered. Set `status` to `approved` or `rejected`.
4. In your terminal: `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run reviews:pull`. Approved reviews are added to `reviews.json` with a "Verified buyer" chip.
5. `npm run check`, then deploy.

Before launch, run `supabase/migrations/003_reviews.sql` once in the Supabase SQL editor.

## By hand (someone who bought in person)
Add one object to `reviews.json`:

```json
{ "name": "Ananya", "city": "Bengaluru", "piece": "Levi's straight-fit jeans", "text": "Their words.", "date": "2026-12-20", "rating": 4.5, "consented": true }
```

- `name`: first name, or first name and initial, as they want it shown
- `city`, `piece`: only if you know them; otherwise leave the line out
- `rating`: 1 to 5 in half steps if they gave one, otherwise leave the line out
- Do not edit their words except to fix an obvious typo
