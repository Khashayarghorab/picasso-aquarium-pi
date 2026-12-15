// ===== Turn on the live stream here =====
// Paste your YouTube channel ID between the quotes (it starts with "UC").
// Leave it empty until your stream is ready.
const YOUTUBE_CHANNEL_ID = 'UCK4IvVzf6iu9TspxbF5R15g';
// =========================================

const frame = document.getElementById('stream-frame');
const placeholder = document.getElementById('camera-placeholder');
const status = document.getElementById('camera-status');
const dot = document.getElementById('live-dot');

if (/^UC[\w-]{22}$/.test(YOUTUBE_CHANNEL_ID)) {
  const player = document.createElement('iframe');
  player.src = 'https://www.youtube.com/embed/live_stream?channel=' + YOUTUBE_CHANNEL_ID + '&autoplay=1&mute=1';
  player.title = 'Picasso live stream';
  player.allow = 'autoplay; encrypted-media; picture-in-picture';
  player.allowFullscreen = true;
  player.className = 'stream-player';
  frame.appendChild(player);
  frame.classList.add('is-live'); // the camera sends a 4:3 picture, so the box becomes 4:3
  frame.closest('.aquarium-card')?.classList.add('live-card'); // video on the left, text on the right
  placeholder.hidden = true;
  status.textContent = 'Live from the aquarium. If the video does not play, Picasso is resting. Please check back soon.';
  dot.hidden = false;
} else {
  status.textContent = 'The live stream is coming soon. Picasso is getting camera-ready.';
}
