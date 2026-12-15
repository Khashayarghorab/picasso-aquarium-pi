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
# correctly timed video (raw H.264 has no frame times).
# The camera reads its WHOLE sensor at full detail (--mode 2592:1944, no zoom) and makes a
# 1440x1080 (4:3) picture. Because it is 1080 lines tall, YouTube makes a sharp 1080p version
# (960 lines only gets 720p). Full detail allows 15 frames per second, which is plenty for a calm fish tank.
# A keyframe every 2 seconds (30 frames at 15 fps), as YouTube wants.
rpicam-vid -t 0 -n --mode 2592:1944:10:P --width 1440 --height 1080 --framerate 15 \
  --codec libav --libav-format mpegts --bitrate "$BITRATE" --intra 30 \
  -o - | \
ffmpeg -hide_banner -loglevel warning -stats \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 \
  -thread_queue_size 1024 -f mpegts -i - \
  -map 1:v -map 0:a -c:v copy -c:a aac -b:a 128k -shortest \
  -f flv "rtmp://a.rtmp.youtube.com/live2/${YOUTUBE_KEY}"
