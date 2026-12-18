# Picasso's Aquarium

A calm little corner of the internet with a betta fish named Picasso.

![Picasso's Aquarium website](docs/screenshot.jpg)

**Live site:** https://picassos-aquarium.vercel.app

## Watch the video

[![Focus with Picasso: watch the video on YouTube](https://img.youtube.com/vi/P3JR3qLwI00/maxresdefault.jpg)](https://youtu.be/P3JR3qLwI00)

▶️ **[Focus with Picasso on YouTube](https://youtu.be/P3JR3qLwI00)**

Visitors can watch Picasso, mix calm sounds, use a focus timer, chat with Picasso's AI voice, and help his home grow with small gifts on [Ko-fi](https://ko-fi.com/picassosaquarium).

## What is in this repository

| Folder | What it is |
|---|---|
| `website/` | The live website (HTML, CSS, JavaScript) and its small server part on Vercel. |
| `youtube-stream/` | How to stream the Raspberry Pi camera to YouTube Live. Start with `SETUP.md`. |
| Root `.py` / `.js` files | Raspberry Pi scripts: aquarium dashboard, sensors, camera and a small game. |
| `public/`, `api/` | An older version of the site. Kept for reference. |

## How the live view works

![How the camera, Raspberry Pi and website work together](docs/hardware.jpg)

A small camera on a 3D-printed stand watches Picasso's tank through the glass. A Raspberry Pi turns the picture into a live video, and the website shows it. Setup steps are in [`youtube-stream/SETUP.md`](youtube-stream/SETUP.md).

## Website features

- A cartoon Picasso swims around the page and darts away when your mouse comes close.
- Calm sounds made in the browser (water, rain, waves, fire, birds, chimes, music). No audio files.
- A focus timer (25/5 or 50/10) and a full-screen focus mode.
- "Picasso says" messages and an AI chat with Picasso.
- A wishlist of gifts for Picasso's home. Ko-fi payments fill the progress bars by themselves.
- "You and 3 others are here with Picasso": a live count of people on the site.

![Calm sounds and a focus timer](docs/focus.jpg)

## Run it on your computer

Open `website/index.html` in a browser. The server parts (gift totals, chat, live count) only work on Vercel.

## Deploy (Vercel)

The Vercel project uses `website` as its **Root Directory**. Every push to `main` goes live.

Secret settings live only in Vercel (Project > Settings > Environment Variables), never in this repository:

- `KOFI_VERIFICATION_TOKEN`: from Ko-fi webhooks
- `KV_REST_API_URL`, `KV_REST_API_TOKEN`: from the Upstash Redis database
- `AI_GATEWAY_API_KEY`: for Picasso's chat

## Privacy

The site keeps no names or emails. It stores only gift totals per wish, a short daily chat limit per visitor, and a random tab id for about 2 minutes for the live count.
