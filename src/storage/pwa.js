/**
 * @fileoverview Safe progressive web app service worker registration with quiet update notification.
 */

export function registerPWA({ onUpdate = null } = {}) {
     if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
     const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
     if (location.protocol !== 'https:' && !isLocal) return;

     window.addEventListener('load', () => {
          navigator.serviceWorker.register('./sw.js', { scope: './' })
               .then(reg => {
                    reg.addEventListener('updatefound', () => {
                         const nw = reg.installing;
                         if (!nw) return;
                         nw.addEventListener('statechange', () => {
                              if (nw.state === 'installed' && navigator.serviceWorker.controller && typeof onUpdate === 'function') {
                                   onUpdate();
                              }
                         });
                    });
               })
               .catch(() => {});
     }, { once: true });
}
