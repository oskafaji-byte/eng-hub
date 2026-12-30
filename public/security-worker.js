self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('push', event => event.waitUntil(self.registration.showNotification('أُوتُوا الْعِلْمَ', {
  body:'راجع مركز الأمان والحماية · Review Security Center',
  icon:'/app-192.png',tag:'security-review',renotify:true
})))
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/'))
})
