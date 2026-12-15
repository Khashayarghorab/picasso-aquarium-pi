#!/bin/bash
# Stream the Pi camera to YouTube Live.
# The stream key comes from /etc/picasso-stream.env (YOUTUBE_KEY=...).
# Optional in the same file: BITRATE=4500000 (bits per second).
set -o pipefail

if [ -z "$YOUTUBE_KEY" ]; then
  echo "YOUTUBE_KEY is not set. Put it in /etc/picasso-stream.env" >&2
  exit 1
fi
BITRATE="${BITRATE:-4500000}"

# rpicam-vid makes the video with the Pi 4 hardware encoder and puts it in an
# MPEG-TS stream. MPEG-TS carries a time for every frame, so YouTube gets a smooth,
# correctly timed 30 fps video (raw H.264 has no frame times).
# 1280x960 (4:3), 30 fps, a keyframe every 2 seconds (YouTube wants this).
# --mode 1296:972 makes the camera use its WHOLE sensor (no zoom). Bigger sizes like 1440x1080
# make the camera switch to a cropped mode, and the picture looks zoomed in.
# YouTube needs an audio track, so ffmpeg adds silent audio.
rpicam-vid -t 0 -n --mode 1296:972:10:P --width 1280 --height 960 --framerate 30 \
  --codec libav --libav-format mpegts --bitrate "$BITRATE" --intra 60 \
  -o - | \
ffmpeg -hide_banner -loglevel warning -stats \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -thread_queue_size 1024 -f mpegts -i - \
  -map 1:v -map 0:a -c:v copy -c:a aac -b:a 128k -shortest \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_KEY}"
