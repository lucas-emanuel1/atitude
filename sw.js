self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener('push', (evento) => {
  let dados = { titulo: 'Auto Escola Atitude', corpo: 'Você tem uma aula chegando.' };

  try {
    if (evento.data) dados = { ...dados, ...evento.data.json() };
  } catch (erro) {
    // mantém o texto padrão
  }

  // o iPhone exige mostrar a notificação imediatamente
  evento.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      icon: 'img/icon-192.png',
      badge: 'img/icon-192.png',
      data: { url: 'painel.html' },
    })
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = new URL(evento.notification.data.url, self.registration.scope).href;

  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      if (janelas.length > 0) return janelas[0].focus();
      return self.clients.openWindow(destino);
    })
  );
});