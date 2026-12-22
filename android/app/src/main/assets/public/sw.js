/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "4fabf18be8229f8f3b55e979997a8739"
  }, {
    "url": "pwa-512x512.png",
    "revision": "c8af8e900130e222b045c185a9284222"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8f4ef921df75c2a3cacc91fd0668c513"
  }, {
    "url": "index.html",
    "revision": "36b0535b57afa7221d532d479eba4c0d"
  }, {
    "url": "icon.svg",
    "revision": "db70f56ed8dafbf3df4c3006a96ce638"
  }, {
    "url": "icon-maskable.svg",
    "revision": "554a18163e34d531e9463ca7abcbde70"
  }, {
    "url": "favicon-32x32.png",
    "revision": "ba5ef03bbf1741f554bee13e98526c74"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "976ba3f44f57a6afc1bb8156e0a94ecc"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-DUPKDokc.js",
    "revision": null
  }, {
    "url": "assets/web-BPYtJCmv.js",
    "revision": null
  }, {
    "url": "assets/web-B44yQxFv.js",
    "revision": null
  }, {
    "url": "assets/index-DeU8GBaD.css",
    "revision": null
  }, {
    "url": "assets/index-CSUNxDX7.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "976ba3f44f57a6afc1bb8156e0a94ecc"
  }, {
    "url": "favicon-32x32.png",
    "revision": "ba5ef03bbf1741f554bee13e98526c74"
  }, {
    "url": "icon-maskable.svg",
    "revision": "554a18163e34d531e9463ca7abcbde70"
  }, {
    "url": "icon.svg",
    "revision": "db70f56ed8dafbf3df4c3006a96ce638"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8f4ef921df75c2a3cacc91fd0668c513"
  }, {
    "url": "pwa-512x512.png",
    "revision": "c8af8e900130e222b045c185a9284222"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "4fabf18be8229f8f3b55e979997a8739"
  }, {
    "url": "manifest.webmanifest",
    "revision": "44ac5f908e5309d2d6a49c35f2df2c5a"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
