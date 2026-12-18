/* Crown the Pile — Park Invite + server push notifications.
   Lives under assets/ (the only folder served beside index.html), so its
   scope is assets/. It does not control the game page; it exists so:
   - a parked-invite notification can be shown while the app is
     backgrounded (Android Chrome requires showNotification from a
     service worker), and
   - server Web Push (invite received / invite accepted / room joined)
     can wake the device even when the app is closed, and tapping the
     notification brings the player straight back into the game.
   iOS: Web Push only works from the home-screen installed app
   (iOS 16.4+); a Safari tab receives nothing. */
"use strict";

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
  var payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { body: event.data ? event.data.text() : "" };
  }
  var title = payload.title || "Crown the Pile";
  var room = payload.room || "";
  var type = payload.type || "";
  /* same tag as the in-page parked notification, so a push and a local
     alert for the same join replace each other instead of doubling */
  var tag = type === "invite-received"
    ? "crown-invite-" + room
    : "crown-park-" + room;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Tap to play Crown the Pile.",
      tag: tag,
      renotify: true,
      vibrate: [200, 100, 200],
      icon: "icon-512.png",
      badge: "favicon.png",
      data: {
        room: room,
        type: type,
        from: payload.from || "",
        url: payload.url || ""
      }
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var room = data.room || "";
  var type = data.type || "";
  /* where a fresh window should land: the payload URL for server push
     (invite-received joins the friend's room as-is; accepted/joined
     also carry parkreturn so the parked host reclaims or recreates),
     else this origin's game page with parkreturn for local alerts */
  var target;
  if (data.url) {
    target = new URL(data.url);
    if (room && type !== "invite-received")
      target.searchParams.set("parkreturn", room);
  } else {
    target = new URL("../index.html", self.registration.scope);
    if (room) target.searchParams.set("parkreturn", room);
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(function (clients) {
        for (var i = 0; i < clients.length; i++) {
          var client = clients[i];
          /* the game page, in whatever tab/app window it is open */
          if (client.url.indexOf("index.html") !== -1 || client.url.endsWith("/")) {
            client.postMessage({
              type: "crown-park-open",
              room: room,
              pushType: type,
              from: data.from || "",
              url: data.url || ""
            });
            return client.focus();
          }
        }
        return self.clients.openWindow(target.href);
      })
  );
});
