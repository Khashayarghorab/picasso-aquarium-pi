// Enable after the Ko-fi payment method has been connected.
const supportEnabled = false;
const supportUrl = 'https://ko-fi.com/picassosaquarium';
try {
  const url = new URL(supportUrl);
  if (supportEnabled && url.protocol === 'https:' && url.hostname === 'ko-fi.com' && url.pathname !== '/') {
    document.getElementById('coffee-link').href = url.href;
    document.getElementById('coffee').hidden = false;
    document.querySelector('footer span:last-child').textContent = 'Care records and controls stay private. Tips are optional and do not affect fish care.';
  }
} catch { /* Support link is not ready yet. */ }
