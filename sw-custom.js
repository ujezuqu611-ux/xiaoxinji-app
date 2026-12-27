// ═══════════════════════════════════════════════
// Custom Service Worker extensions for 小心机 PWA
// Imported by the main Workbox-generated SW via importScripts
// ═══════════════════════════════════════════════

// ─── AUTO-UPDATE SAFETY NET ───
// When a new SW installs (update scenario), we notify all open pages.
// If the page's ReloadPrompt ACKs within 30 s, it handles the UX (card etc.).
// If no ACK comes (old code, page crashed, etc.), we auto-skipWaiting
// so the update is applied on next navigation / reload.
let updateAcknowledged = false;

self.addEventListener('install', (event) => {
  // Only run the auto-update logic when this is an UPDATE (not first install).
  // On first install there's no existing controller, so skip.
  if (!self.registration || !self.registration.active) return;

  event.waitUntil((async () => {
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      if (clients.length > 0) {
        clients.forEach(c => c.postMessage({ type: 'SW_UPDATE_AVAILABLE' }));
      }
    } catch (e) {
      // ignore
    }

    // Wait 30 s for an ACK from the page's ReloadPrompt
    await new Promise(resolve => setTimeout(resolve, 30000));

    if (!updateAcknowledged) {
      // No ACK → old code or unresponsive page → force activate
      self.skipWaiting();
    }
  })());
});

// ─── Handle notification click: focus/open the PWA window ───
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  notification.close();

  // Extract data from the notification
  const data = notification.data || {};
  const targetUrl = data.sessionId
    ? `/?openChat=${data.sessionId}`
    : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, focus it
      for (const client of clientList) {
        if (client.url.includes(self.registration.scope) && 'focus' in client) {
          // Post message to the client so it can navigate to the right chat
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            sessionId: data.sessionId,
            personaId: data.personaId,
          });
          return client.focus();
        }
      }
      // No existing window — open a new one
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Handle notification close (optional analytics/cleanup)
self.addEventListener('notificationclose', (event) => {
  // No-op for now, but available for future analytics
});

// Handle messages from the main thread (keepalive pings, SKIP_WAITING, ACKs, etc.)
self.addEventListener('message', (event) => {
  if (!event.data) return;
  
  if (event.data.type === 'keepalive-ping') {
    // Just acknowledge — keeping the SW alive
    // No response needed; the ping itself prevents SW from going idle
  }
  
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  // ACK from ReloadPrompt — it's handling the update UX, don't auto-skipWaiting
  if (event.data.type === 'SW_UPDATE_ACK') {
    updateAcknowledged = true;
  }
});
