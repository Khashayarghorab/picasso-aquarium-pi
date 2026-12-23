# Picasso live stream: setup (Raspberry Pi 4 + YouTube)

These steps assume your Pi user is `pi` and the project is in `/home/pi/aquarium`.
If yours is different, change those two things in both `.service` files.

## 1. YouTube (do this first, it can take 24 hours)
1. Open YouTube Studio and click **Create → Go live**.
2. The first time, YouTube asks you to wait up to 24 hours.
3. Go to the **Stream** tab:
   - Copy the **Stream key**.
   - Turn on **Auto-start** and **Auto-stop**.
   - Set **Latency** to **Low latency**.
   - Set **Visibility** to **Public**. (A private stream will not play on your site.)
4. Find your **Channel ID**: YouTube Studio → Settings → Channel → Advanced settings. It starts with `UC`.

## 2. Copy the project to the Pi
Get the project from GitHub:
```bash
git clone https://github.com/Khashayarghorab/picasso-aquarium-pi.git /home/pi/aquarium
```

## 3. Install and test
```bash
sudo apt update
sudo apt install -y ffmpeg
rpicam-hello -t 3000          # camera test (on an older OS use libcamera-hello)
```

Save your stream key:
```bash
sudo cp /home/pi/aquarium/youtube-stream/picasso-stream.env.example /etc/picasso-stream.env
sudo nano /etc/picasso-stream.env      # paste your real key
sudo chmod 600 /etc/picasso-stream.env
```

Test the stream by hand. Stop the old dashboard first, because only one program can use the camera:
```bash
pkill -f aquarium_pro.py
sudo bash -c 'set -a; . /etc/picasso-stream.env; bash /home/pi/aquarium/youtube-stream/stream_youtube.sh'
```
After about 20 seconds, the video should appear in YouTube Studio. Press Ctrl+C to stop.

## 4. Use the new dashboard file
Copy `youtube-stream/aquarium_pro.py` over the old `aquarium_pro.py`.
The only change: a new `--no-camera` option, so the dashboard leaves the camera free for the stream.
Your care log, readings and settings still work.

## 5. Start everything on boot
```bash
sudo cp /home/pi/aquarium/youtube-stream/picasso-stream.service /etc/systemd/system/
sudo cp /home/pi/aquarium/youtube-stream/picasso-dashboard.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now picasso-stream picasso-dashboard
```

Check them:
```bash
systemctl status picasso-stream
journalctl -u picasso-stream -f       # live log, Ctrl+C to exit
```

## 6. Update the website
The website is already set up. `website/stream.js` has the channel ID `UCK4IvVzf6iu9TspxbF5R15g`.
When the stream is live and Public, the player shows it by itself.

## 7. Final test
- Unplug the Pi and plug it back in. After about 1 minute, the stream should come back.
- Open your site on your phone using mobile data, not Wi-Fi.

## If something goes wrong
- **"Camera in use" or no video:** another program uses the camera. Run `pkill -f aquarium_pro.py`, then restart the stream.
- **Stream stops and starts:** your upload speed may be too low. In `stream_youtube.sh`, change `--bitrate 3000000` to `1500000`.
- **Image is upside down:** add `--hflip --vflip` after `rpicam-vid` in `stream_youtube.sh`.
- **The video on your site says "unavailable":** check that the stream is Public and live in YouTube Studio.

## Talking bubble (Picasso speaks on the video)

`stream_youtube.sh` starts `picasso_live.py` when Picamera2 is installed.
It finds Picasso by his blue and red colours, and by movement when he looks dark, and shows a bubble:

- every 5 minutes: something motivating (he is in the picture), something fun or motivating (he is hiding), or "Zzz..." (light off)
- website chat: a short, safe answer, shown next to Picasso only when he is in the picture

Install once:

```bash
sudo apt install -y --no-install-recommends python3-picamera2 fonts-dejavu-core
```

Optional settings in `/etc/picasso-stream.env`:

```
TALKING=0          # turn the bubble off
SAY_EVERY_MIN=5    # minutes between sayings
FISH_BLUE=18       # lower = finds Picasso more easily (but may mistake other things)
FISH_RED=12
FISH_MOTION=14     # lower = notices smaller movements (but may react to plants)
FISH_MEMORY=4      # seconds to remember where he was
CAM_EV=0.5         # camera brightness (0 = normal, 1 = brighter)
FISH_SNAPS=0       # stop the test pictures
```

Test pictures: every minute the Pi saves one picture with a red circle where it thinks
Picasso is, in `~/picasso-snaps` (only the newest 60 are kept). Copy them to a Windows PC:

```powershell
scp khash@picasso-pi.local:~/picasso-snaps/*.jpg .
```

Test on a photo without the camera:

```bash
python3 picasso_live.py --preview photo.jpg out.jpg "Hello!"
```

## Save what people ask

The Pi can save every question from the website, with Picasso's answer, in
`~/picasso-questions` (one CSV file per month). It needs a secret word that the Pi and
Vercel share. Make it on the Pi:

```bash
T=$(openssl rand -hex 24); printf '\nPI_TOKEN=%s\n' "$T" | sudo tee -a /etc/picasso-stream.env >/dev/null; echo "$T"
```

Add the same value in Vercel (Project > Settings > Environment Variables) as `PI_TOKEN`,
redeploy, then restart the stream: `sudo systemctl restart picasso-stream`.
Never put this value in the repository.
