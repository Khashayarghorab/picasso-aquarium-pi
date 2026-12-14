# Picasso's Aquarium website

A small website with Vercel functions for gift totals and Picasso's AI chat.

## See it on your computer
Double-click `index.html`.

## Live site
https://picassos-aquarium.vercel.app (Vercel project: picassos-aquarium)
To update it: in Vercel, open New Project, choose these files, click "Deploy to an existing project instead" and pick picassos-aquarium.

## Put it online (Vercel, first time)
1. Go to vercel.com and sign in.
2. Click **Add New → Project**, then upload or connect this `website` folder.
3. Framework preset: **Other**. No build command. Output directory: `.` (this folder).
4. Click **Deploy**.

## Turn on the YouTube live stream later
1. Open `stream.js`.
2. Put your YouTube channel ID between the quotes:
   `const YOUTUBE_CHANNEL_ID = 'UCxxxxxxxxxxxxxxxxxxxxxx';`
3. Deploy again. The player and a red LIVE badge appear.


## Edit the wishlist
Open `wishlist.js`. Each item has a `goal` (price in CA$) and `raised` (money given so far).
Gifts on Ko-fi are added automatically (see below). `raised` is only for gifts you received another way.
To add your PayPal button, put your PayPal.Me link in `PAYPAL_ME`.

## Files
- `sounds.js` – the calm music, water and rain (made in the browser, no audio files)
- `focus.js` – sound mixer, focus timer and focus mode
- `chat.js`, `chat.css`, and `api/chat.js` – floating Picasso chat, step-by-step planning, and end-of-session messages
- `wishlist.js` – wishlist items and payment links
- `stream.js` – YouTube live stream switch

## Picasso's AI chat
- `api/chat.js` uses Vercel AI Gateway with `openai/gpt-4.1-nano` for encouraging chat and `openai/gpt-4.1-mini` for explicit detailed plans.
- Set `AI_GATEWAY_API_KEY` as a **secret** environment variable on the Vercel project. Never put it in a browser file.
- The endpoint uses the existing Upstash Redis connection (`KV_REST_API_URL` and `KV_REST_API_TOKEN`) to limit each visitor to 40 AI requests per day. It returns an unavailable message when the key or Redis is missing.
- Chat history stays in the current browser tab. Only a short recent history goes to the model for the next response.
- Run `node --test tests/chat.test.js` from this folder to check input validation and the usage limit.

## Automatic gift totals (Ko-fi)
- `middleware.js` is the server part. Ko-fi sends a notice to /api/kofi after each payment.
  The site reads the totals from /api/totals and fills the progress bars by itself.
- It works out the wish from the Ko-fi message (for example "for the live plants").
  Gifts with no wish named go into a general fund.
- Settings in Vercel (Project > Settings > Environment Variables):
  KOFI_VERIFICATION_TOKEN (from Ko-fi > More > API > Webhooks) and the KV_REST_API_* values
  (added by the free Upstash Redis database "picasso-wishes").
- If you add a new wish, use the same id in `wishlist.js` and in the WISHES list in `middleware.js`.
- Only totals are stored. No names, emails or messages.
