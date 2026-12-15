#!/bin/bash
# Stream the Pi camera to YouTube Live.
# The stream key comes from /etc/picasso-stream.env (YOUTUBE_KEY=...).
# Optional in the same file: BITRATE=2000000 (bits per second). Lower it if YouTube says "buffering".
set -o pipefail

if [ -z "$YOUTUBE_KEY" ]; then
  echo "YOUTUBE_KEY is not set. Put it in /etc/picasso-stream.env" >&2
  exit 1
fi
BITRATE="${BITRATE:-2000000}"

# Pi 4: rpicam-vid uses the hardware H.264 encoder.
# 1280x720, 30 fps, a keyframe every 2 seconds (YouTube wants this).
# YouTube needs an audio track, so ffmpeg adds silent audio.
# -fflags +genpts gives every video frame a time, so YouTube gets a smooth 30 fps.
rpicam-vid -t 0 -n --width 1280 --height 720 --framerate 30 \
  --codec h264 --profile high --level 4.1 --bitrate "$BITRATE" --intra 60 \
  --inline -o - | \
ffmpeg -hide_banner -loglevel warning -stats \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -thread_queue_size 1024 -fflags +genpts -r 30 -f h264 -i - \
  -map 1:v -map 0:a -c:v copy -c:a aac -b:a 128k -shortest \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_KEY}"
