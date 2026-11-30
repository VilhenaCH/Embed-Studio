const installButton = document.querySelector('#install-app');
const installHelp = document.querySelector('#install-help');
const offlineNotice = document.querySelector('#offline-notice');
const standalone = matchMedia('(display-mode: standalone)');
let promptEvent;
let installed = false;

function syncInstallButton() {
  installButton.hidden = standalone.matches || navigator.standalone === true || installed;
}

function syncNetworkStatus() {
  offlineNotice.hidden = navigator.onLine;
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  syncInstallButton();
});

window.addEventListener('appinstalled', () => {
  installed = true;
  promptEvent = undefined;
  if (installHelp.open) installHelp.close();
  syncInstallButton();
});

installButton.addEventListener('click', async () => {
  if (!promptEvent) {
    installHelp.showModal();
    return;
  }

  const prompt = promptEvent;
  promptEvent = undefined;
  installButton.disabled = true;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice?.outcome === 'accepted') installed = true;
  } catch {
    installHelp.showModal();
  } finally {
    installButton.disabled = false;
    syncInstallButton();
  }
});

document.querySelector('#close-install-help').addEventListener('click', () => installHelp.close());
standalone.addEventListener('change', syncInstallButton);
window.addEventListener('online', syncNetworkStatus);
window.addEventListener('offline', syncNetworkStatus);
syncInstallButton();
syncNetworkStatus();

if (window.isSecureContext && 'serviceWorker' in navigator) {
  const serviceWorker = new URL('./sw.js', import.meta.url);
  navigator.serviceWorker.register(serviceWorker, { updateViaCache: 'none' }).catch(error => {
    console.warn('O modo offline do Embed Studio não pôde ser ativado.', error);
  });
}
