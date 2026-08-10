// ==UserScript==
// @name         IMDb: Copy artwork URL
// @namespace    https://github.com/jakebalas/flix
// @version      1.0.0
// @description  Copies the full-resolution artwork URL from IMDb media-viewer pages.
// @match        https://www.imdb.com/title/*/mediaviewer/*
// @grant        GM_setClipboard
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const IMAGE_HOST = "m.media-amazon.com";

  function fullResolutionUrl(rawUrl) {
    const url = new URL(rawUrl, window.location.href);
    if (url.hostname !== IMAGE_HOST) {
      return url.href;
    }

    // IMDb inserts sizing/cropping instructions between ._V1_ and the extension.
    url.pathname = url.pathname.replace(
      /\._V1_[^/]*\.(jpe?g|png|webp)$/i,
      "._V1_.$1",
    );
    return url.href;
  }

  function imageCandidates() {
    return [...document.images]
      .filter((image) => {
        try {
          return new URL(image.currentSrc || image.src).hostname === IMAGE_HOST;
        } catch {
          return false;
        }
      })
      .map((image) => {
        const rect = image.getBoundingClientRect();
        const visible = rect.bottom > 0 && rect.top < window.innerHeight;
        const displayedArea = Math.max(0, rect.width) * Math.max(0, rect.height);
        const naturalArea = image.naturalWidth * image.naturalHeight;
        return {
          image,
          score: (visible ? 1_000_000_000 : 0) + displayedArea * 100 + naturalArea,
        };
      })
      .sort((left, right) => right.score - left.score);
  }

  function findArtworkUrl() {
    const candidate = imageCandidates()[0]?.image;
    if (!candidate) {
      return null;
    }

    return fullResolutionUrl(candidate.currentSrc || candidate.src);
  }

  function copyArtworkUrl(button) {
    const artworkUrl = findArtworkUrl();
    if (!artworkUrl) {
      button.textContent = "Artwork not found";
      window.setTimeout(() => (button.textContent = "Copy artwork URL"), 1800);
      return;
    }

    GM_setClipboard(artworkUrl, "text");
    button.textContent = "Artwork URL copied";
    window.setTimeout(() => (button.textContent = "Copy artwork URL"), 1800);
  }

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Copy artwork URL";
  button.setAttribute("aria-label", "Copy full-resolution artwork URL");
  Object.assign(button.style, {
    position: "fixed",
    top: "72px",
    right: "18px",
    zIndex: "2147483647",
    padding: "10px 14px",
    border: "1px solid rgba(255,255,255,.35)",
    borderRadius: "8px",
    background: "#f5c518",
    color: "#111",
    font: "700 14px Arial, sans-serif",
    cursor: "pointer",
    boxShadow: "0 3px 14px rgba(0,0,0,.45)",
  });
  button.addEventListener("click", () => copyArtworkUrl(button));
  document.body.append(button);

  GM_registerMenuCommand("Copy full-resolution artwork URL", () =>
    copyArtworkUrl(button),
  );
})();
