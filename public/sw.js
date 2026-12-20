import { skipWaiting, clientsClaim } from 'workbox-core';
import { precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

skipWaiting();
clientsClaim();

registerRoute(
  new RegExp(/\.(?:png|gif|jpg|svg|ico|webp)$/),
  new CacheFirst({
    cacheName: 'image-cache',
  }),
  'GET'
);

// The precache routes for workbox-webpack-plugin
precacheAndRoute(self.__WB_MANIFEST);
const handler = createHandlerBoundToURL(`${self.registration.scope}index.html`);
// only pages of this app; other github.io paths of the same origin stay untouched
const navigationRoute = new NavigationRoute(handler, {
  allowlist: [new RegExp(`^${new URL(self.registration.scope).pathname}`)],
});
registerRoute(navigationRoute);
