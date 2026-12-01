(() => {
  "use strict";
  const ds = document.documentElement.dataset;
  ds.nyanSmokePng = chrome.runtime.getURL("Assets/rainbow_smoke.png");
  ds.nyanSkidmarksPng = chrome.runtime.getURL("Assets/rainbowdrift.png");
  ds.nyanGlitterAudio = chrome.runtime.getURL("Assets/glitter.ogg");
  ds.nyanMusic = chrome.runtime.getURL("Assets/nyan_cat.ogg");
})();