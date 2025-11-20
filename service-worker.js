self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  // Claim clients so pages are immediately controlled
  e.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;

  // If user pressed the stop action, message all clients to stop sound
  if (action === 'stop') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(clients => {
        clients.forEach(client => {
          client.postMessage({ action: 'stopSound' });
        });
      })
    );
    return;
  }

  // If open action or notification body clicked, focus/open the app
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      // try to focus an open window
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      // otherwise open a new window
      if (self.clients.openWindow) return self.clients.openWindow('/');
    })
  );
});

