const photo = document.getElementById('aquarium-photo');
const placeholder = document.getElementById('camera-placeholder');
const status = document.getElementById('camera-status');
const refresh = document.getElementById('refresh-photo');
function hidePhoto() { photo.hidden = true; placeholder.hidden = false; }

async function updateAquarium() {
  refresh.disabled = true;
  try {
    const response = await fetch('/api/aquarium', { cache: 'no-store' });
    if (!response.ok) throw new Error('Camera update unavailable');
    const data = await response.json();
    if (!data.connected || !data.photo || !data.camera_live) {
      hidePhoto();
      status.textContent = 'The camera is offline right now. Please check back soon.';
      return;
    }
    const updated = Date.parse(data.updated_at);
    if (!Number.isFinite(updated)) throw new Error('Missing update time');
    const age = Date.now() - updated;
    if (age > 10 * 60 * 1000) {
      hidePhoto();
      status.textContent = 'The camera has not updated recently. Please check back soon.';
      return;
    }
    if (photo.dataset.updated !== data.updated_at) {
      photo.onload = () => { photo.hidden = false; placeholder.hidden = true; };
      photo.onerror = () => { status.textContent = 'The latest photo could not load.'; };
      photo.src = data.photo;
      photo.dataset.updated = data.updated_at;
    }
    const minutes = Math.max(0, Math.floor(age / 60000));
    status.textContent = minutes < 1 ? 'Updated just now · refreshes automatically' : `Updated ${minutes} minute${minutes === 1 ? '' : 's'} ago · refreshes automatically`;
  } catch {
    hidePhoto();
    status.textContent = 'The camera is unavailable right now. Please check back soon.';
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', updateAquarium);
updateAquarium();
setInterval(updateAquarium, 90000);
