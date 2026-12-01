(() => {
  "use strict";
  if (window.__DC_NYAN_CAR_LOADED) return;
  window.__DC_NYAN_CAR_LOADED = true;
  const ds = () => document.documentElement.dataset;
  const ASSETS = {
    get smokePng() { return ds().nyanSmokePng; },
    get skidmarksPng() { return ds().nyanSkidmarksPng; },
    get glitterAudio() { return ds().nyanGlitterAudio; },
    get nyanMusic() { return ds().nyanMusic; },
  };
  const audioBufferCache = new Map();
  const audioBlobUrlCache = new Map();

  function preloadAudio(assetUrl) {
    if (!assetUrl) return Promise.resolve(null);
    if (audioBufferCache.has(assetUrl)) return Promise.resolve(audioBufferCache.get(assetUrl));

    return fetch(assetUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (buf) {
          audioBufferCache.set(assetUrl, buf);
          audioBlobUrlCache.set(
            assetUrl,
            URL.createObjectURL(new Blob([buf], { type: "audio/ogg" }))
          );
        }
        return buf;
      })
      .catch((err) => {
        console.warn("[NyanCar] Failed to preload audio:", assetUrl, err);
        return null;
      });
  }
  let audioReadyPromise = null;
  function ensureAudioReady() {
    if (!audioReadyPromise) {
      audioReadyPromise = Promise.all([
        preloadAudio(ASSETS.glitterAudio),
        preloadAudio(ASSETS.nyanMusic),
      ]);
    }
    return audioReadyPromise;
  }
  setTimeout(ensureAudioReady, 0);
  function getMappedAudioAsset(url) {
    if (typeof url !== "string" || !/\.ogg(\?|$)/i.test(url)) return null;
    if (/\/(?:car-engine|car-slip-asphalt|car-slip-gravel|car-slip-ice)-[A-Za-z0-9_-]+\.ogg(\?|$)/i.test(url)) {
      return ASSETS.glitterAudio;
    }
    if (/\/music-race-[A-Za-z0-9_-]+\.ogg(\?|$)/i.test(url)) {
      return ASSETS.nyanMusic;
    }
    return null;
  }
  const SMOKE_URL_REGEX = /\/smoke-[A-Za-z0-9_-]+\.png(\?|$)/i;
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, options) {
    const url = typeof input === "string" ? input : input?.url || "";
    if (SMOKE_URL_REGEX.test(url) && ASSETS.smokePng) {
      try {
        const assetRes = await origFetch(ASSETS.smokePng);
        if (assetRes.ok) {
          return new Response(await assetRes.blob(), {
            status: 200,
            statusText: "OK",
            headers: { "Content-Type": "image/png" },
          });
        }
      } catch (err) {
        console.warn("[NyanCar] Smoke fetch swap failed:", err);
      }
    }
    const mappedAudio = getMappedAudioAsset(url);
    if (mappedAudio) {
      await ensureAudioReady();
      const buf = audioBufferCache.get(mappedAudio);
      if (buf) {
        return new Response(buf.slice(0), {
          status: 200,
          statusText: "OK",
          headers: { "Content-Type": "audio/ogg" },
        });
      }
    }
    return origFetch(input, options);
  };
  function rewriteMediaUrl(url) {
    const mappedAudio = getMappedAudioAsset(url);
    if (!mappedAudio) return url;
    return audioBlobUrlCache.get(mappedAudio) || mappedAudio;
  }
  const origMediaSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
  if (origMediaSrc?.set) {
    Object.defineProperty(HTMLMediaElement.prototype, "src", {
      get() {
        return origMediaSrc.get.call(this);
      },
      set(val) {
        return origMediaSrc.set.call(this, rewriteMediaUrl(val));
      },
      configurable: true,
    });
  }
  const origSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLMediaElement && name.toLowerCase() === "src") {
      value = rewriteMediaUrl(value);
    }
    return origSetAttribute.call(this, name, value);
  };
  const SKIDMARK_URL_REGEX = /\/skidmarks-[A-Za-z0-9_-]+\.png(?:[?#].*)?$/i;
  const origImgSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  if (origImgSrc?.set && origImgSrc.configurable) {
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...origImgSrc,
      set(value) {
        const url = String(value);
        if (SKIDMARK_URL_REGEX.test(url) && ASSETS.skidmarksPng) {
          return origImgSrc.set.call(this, ASSETS.skidmarksPng);
        }
        if (SMOKE_URL_REGEX.test(url) && ASSETS.smokePng) {
          return origImgSrc.set.call(this, ASSETS.smokePng);
        }
        return origImgSrc.set.call(this, value);
      },
    });
  }
  const BLACK_MAP_COLOR = /vec4\(\s*0\.0\s*,\s*0\.0\s*,\s*0\.0\s*,\s*alpha\s*\*\s*(texture2D|texture)\s*\(\s*uMap\s*,\s*vUv\s*\)\s*\.a\s*\)/;

  function installShaderHook(prototype) {
    if (!prototype || typeof prototype.shaderSource !== "function" || prototype.shaderSource.__dcNyanHook) {
      return;
    }
    const originalShaderSource = prototype.shaderSource;
    const wrappedShaderSource = function (shader, source) {
      if (
        ASSETS.skidmarksPng &&
        typeof source === "string" &&
        source.includes("uMap") &&
        source.includes("uFadeStart")
      ) {
        source = source.replace(
          BLACK_MAP_COLOR,
          (_, sampleFn) => `vec4(${sampleFn}(uMap, vUv).rgb, ${sampleFn}(uMap, vUv).a)`
        );
      }
      return originalShaderSource.call(this, shader, source);
    };
    Object.defineProperty(wrappedShaderSource, "__dcNyanHook", { value: true });
    prototype.shaderSource = wrappedShaderSource;
  }
  installShaderHook(window.WebGLRenderingContext?.prototype);
  installShaderHook(window.WebGL2RenderingContext?.prototype);
})();