# Picasso's Aquarium

A calm little corner of the internet with a betta fish named Picasso.

**Live site:** https://picassos-aquarium.vercel.app

## Watch the video

[![Play the video: Focus with Picasso, on YouTube](docs/video.jpg)](https://youtu.be/P3JR3qLwI00)

▶️ **[Focus with Picasso on YouTube](https://youtu.be/P3JR3qLwI00)**

Visitors can watch Picasso, mix calm sounds, use a focus timer, talk to Picasso (he answers in a bubble on the live video), and help his home grow with small gifts on [Ko-fi](https://ko-fi.com/picassosaquarium).

## What is in this repository

| Folder | What it is |
|---|---|
| `website/` | The live website (HTML, CSS, JavaScript) and its small server part on Vercel. |
| `youtube-stream/` | How to stream the Raspberry Pi camera to YouTube Live, and Picasso's talking bubble (`picasso_live.py`). Start with `SETUP.md`. |
| Root `.py` / `.js` files | Raspberry Pi scripts: aquarium dashboard, sensors, camera and a small game. |
| `public/`, `api/` | An older version of the site. Kept for reference. |

## How the live view works

![How the camera, Raspberry Pi and website work together](docs/hardware.jpg)

A small camera on a 3D-printed stand watches Picasso's tank through the glass. A Raspberry Pi turns the picture into a live video, and the website shows it. Setup steps are in [`youtube-stream/SETUP.md`](youtube-stream/SETUP.md).

## Picasso talks on the live video

![Picasso's talking bubble on the live video](docs/talking-bubble.jpg)

The Raspberry Pi finds Picasso in the picture by his blue and red colours and draws a speech bubble that follows him as he swims.

- **Every 5 minutes** he says something: a motivating line when he is in view, a fun or motivating line in the corner when he is hiding, and "Zzz..." when his light is off (10 pm to 7 am).
- **Talk to Picasso:** a visitor writes a message on the website. A small AI model writes one short, kind answer (at most 90 characters). The Pi shows it next to Picasso, only when he is in view. The website box waits until the answer is on the video, then opens again.
- Rude, personal or unsafe messages are skipped. The visitor's name and exact words are never shown.
- The Pi needs no API key. It only asks the website for new answers.

Details are in [`youtube-stream/SETUP.md`](youtube-stream/SETUP.md).

## Website features

- A cartoon Picasso swims around the page and darts away when your mouse comes close.
- Calm sounds made in the browser (water, rain, waves, fire, birds, chimes, music). No audio files.
- A focus timer (25/5 or 50/10) and a full-screen focus mode.
- "Picasso says" messages while you focus.
- **More pages:** `/gallery`, `/about`, `/tank` (a map of Picasso's favourite spots, made by the Pi), `/diary` (news from `website/diary.json`), `/betta-care` (with sources) and `/build`.
- **Statistics page** (`/statistics`): visits, focus time, snacks and Picasso's answers per day, a world map of the countries, how people found the site, and phone or computer. Only counts are kept.
- **Talk to Picasso:** a small box next to the video (and under the timer in focus mode). Picasso answers in a bubble on the live video.
- A wishlist of gifts for Picasso's home. Ko-fi payments fill the progress bars by themselves.
- "You and 3 others are here with Picasso": a live count of people on the site.

![Calm sounds and a focus timer](docs/focus.jpg)

## Run it on your computer

Open `website/index.html` in a browser. The server parts (gift totals, Talk to Picasso, live count) only work on Vercel.

## Deploy (Vercel)

The Vercel project uses `website` as its **Root Directory**. Every push to `main` goes live.

Secret settings live only in Vercel (Project > Settings > Environment Variables), never in this repository:

- `KOFI_VERIFICATION_TOKEN`: from Ko-fi webhooks
- `KV_REST_API_URL`, `KV_REST_API_TOKEN`: from the Upstash Redis database
- `AI_GATEWAY_API_KEY`: for Picasso's short answers on the video

## Privacy

The site keeps no names or emails. It stores only gift totals per wish, a daily limit of 40 messages per visitor, and Picasso's last 10 short video answers (never the visitor's name or exact words), and a random tab id for about 2 minutes for the live count. For the statistics page it keeps only counts (visits per country, kind of device, kind of website people came from), and keeps a scrambled network code for 2 days so one network is not counted twice in a day.
