#!/bin/bash
# Stream the Pi camera to YouTube Live.
# The stream key comes from /etc/picasso-stream.env (YOUTUBE_KEY=...).
set -o pipefail

if [ -z "$YOUTUBE_KEY" ]; then
  echo "YOUTUBE_KEY is not set. Put it in /etc/picasso-stream.env" >&2
  exit 1
fi

# Pi 4: rpicam-vid uses the hardware H.264 encoder.
# 1280x720, 30 fps, 3 Mbps, a keyframe every 2 seconds (YouTube wants this).
# YouTube needs an audio track, so ffmpeg adds silent audio.
rpicam-vid -t 0 -n --width 1280 --height 720 --framerate 30 \
  --codec h264 --profile high --level 4.1 --bitrate 3000000 --intra 60 \
  --inline -o - | \
ffmpeg -hide_banner -loglevel warning \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -thread_queue_size 1024 -f h264 -framerate 30 -i - \
  -map 1:v -map 0:a -c:v copy -c:a aac -b:a 128k -shortest \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_KEY}"
