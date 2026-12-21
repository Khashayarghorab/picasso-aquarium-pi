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

// Focus mode: make the video exactly as big as the free space, so the video and
// the timer panel both fit on the screen with no scrolling.
(() => {
  const frame = document.getElementById('stream-frame');
  if (!frame) return;
  function fit() {
    if (!document.body.classList.contains('focus-mode') || !frame.classList.contains('is-live')) {
      frame.style.removeProperty('width');
      return;
    }
    if (innerWidth >= 1200) {
      // side by side: as tall as the screen, leaving room for the panel on the right
      // always leave 540 px for the timer panel, plus the gap and the page edges
      // and leave room under the video for the "Ask Picasso" box
      const room = document.documentElement.clientWidth - 540 - 22 - 72;
      const cap = frame.parentElement.querySelector('.camera-caption');
      const below = cap ? cap.getBoundingClientRect().height : 0;
      frame.style.width = Math.max(320, Math.min((innerHeight - 72 - below) * 4 / 3, room)) + 'px';
      return;
    }
    // stacked: shrink the video until the timer panel fits under it
    const now = frame.getBoundingClientRect().height;
    const extra = document.documentElement.scrollHeight - innerHeight; // how much is below the screen
    const h = Math.max(220, Math.floor(now - extra - 4));
    frame.style.width = Math.min(h * 4 / 3, innerWidth - 48) + 'px';
  }
  let t;
  const later = () => { clearTimeout(t); t = setTimeout(() => { fit(); setTimeout(fit, 120); }, 60); };
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', later);
})();
