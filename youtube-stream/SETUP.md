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
Copy the whole project folder to `/home/pi/aquarium`, including this `youtube-stream` folder.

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
1. Copy `youtube-stream/website/index.html` over `public/index.html`.
2. In it, replace `YOUR_CHANNEL_ID` with your channel ID (starts with `UC`).
3. Deploy to Vercel again.

These files are no longer needed. You can delete them:
`pi_bridge.py`, `camera_public.py`, `api/aquarium.js`, `public/live.js`.

## 7. Final test
- Unplug the Pi and plug it back in. After about 1 minute, the stream should come back.
- Open your site on your phone using mobile data, not Wi-Fi.

## If something goes wrong
- **"Camera in use" or no video:** another program uses the camera. Run `pkill -f aquarium_pro.py`, then restart the stream.
- **Stream stops and starts:** your upload speed may be too low. In `stream_youtube.sh`, change `--bitrate 3000000` to `1500000`.
- **Image is upside down:** add `--hflip --vflip` after `rpicam-vid` in `stream_youtube.sh`.
- **The video on your site says "unavailable":** check that the stream is Public and live in YouTube Studio.
