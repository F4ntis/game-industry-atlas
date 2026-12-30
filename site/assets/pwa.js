(() => {
  "use strict";

  if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
      .catch((error) => console.warn("GAME INDUSTRY ATLAS offline support is unavailable.", error));
  });
})();
