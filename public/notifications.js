self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const win of windows) {
        if (
          new URL(win.url).origin === self.location.origin &&
          new URL(win.url).pathname === "/console"
        ) {
          await win.focus();
          win.postMessage({ view: "Alerts" });
          return;
        }
      }
      await self.clients.openWindow("/console#alerts");
    })(),
  );
});
