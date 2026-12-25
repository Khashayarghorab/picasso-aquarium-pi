#!/bin/bash
# Stream the Pi camera to YouTube Live.
# The stream key comes from /etc/picasso-stream.env (YOUTUBE_KEY=...).
# Optional in the same file: BITRATE=4500000 (bits per second), TALKING=0 (no talking bubble).
set -o pipefail

if [ -z "$YOUTUBE_KEY" ]; then
  echo "YOUTUBE_KEY is not set. Put it in /etc/picasso-stream.env" >&2
  exit 1
fi
BITRATE="${BITRATE:-4500000}"

# Talking bubble: Picasso speaks on the video (see picasso_live.py).
# To turn it off, put TALKING=0 in /etc/picasso-stream.env and restart.
if [ "${TALKING:-1}" != "0" ] && python3 -c "import picamera2" 2>/dev/null; then
  start=$(date +%s)
  python3 "$(dirname "$0")/picasso_live.py"
  code=$?
  # The internet dropped (code 3), or it ran a while and then stopped: let systemd restart it.
  if [ "$code" = 3 ] || [ $(( $(date +%s) - start )) -gt 60 ]; then exit 1; fi
  # It failed right away: stream without the bubble this time, so Picasso stays live.
  echo "Talking version failed to start; streaming without the bubble." >&2
  sleep 3
fi

# rpicam-vid makes the video with the Pi 4 hardware encoder and puts it in an
# MPEG-TS stream. MPEG-TS carries a time for every frame, so YouTube gets a smooth,
# correctly timed video (raw H.264 has no frame times).
# The camera uses its 1296x972 mode: it adds up groups of pixels across the WHOLE sensor
# (no zoom), which gives a brighter, cleaner picture in a dim tank. Output is 1280x960 (4:3)
# at 30 frames per second, with a keyframe every 2 seconds (60 frames), as YouTube wants.
rpicam-vid -t 0 -n --mode 1296:972:10:P --width 1280 --height 960 --framerate 30 \
  --codec libav --libav-format mpegts --bitrate "$BITRATE" --intra 60 \
  -o - | \
ffmpeg -hide_banner -loglevel warning -stats \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -thread_queue_size 1024 -f mpegts -i - \
  -map 1:v -map 0:a -c:v copy -c:a aac -b:a 128k -shortest \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_KEY}"
