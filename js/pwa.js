// PWA setup: service worker registration and browser install prompt.
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const button = document.getElementById('pwa-install-button');
  if (button) button.hidden = false;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const button = document.getElementById('pwa-install-button');
  if (button) button.hidden = true;
});

async function installMindHub() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  const button = document.getElementById('pwa-install-button');
  if (button) button.hidden = true;
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .catch(error => console.error('Falha ao registrar o Service Worker do MindHub:', error));
  });
}
