// EcoPulse 5-Second Animated Opening Screen (Pure Visual Sequence — Zero Audio)
// Starts automatically on page load and smoothly opens the dashboard after 5 seconds.
(function () {
  "use strict";

  const INTRO_TOTAL_MS = 5000;

  let introActive = true;
  let introFinished = false;
  let endTimerId = null;
  let fillIntervalId = null;

  window.ecoIntroController = {
    get active() { return introActive; },
    get finished() { return introFinished; }
  };

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function finishIntro() {
    if (introFinished) return;
    introFinished = true;
    introActive = false;

    if (endTimerId) {
      clearTimeout(endTimerId);
      endTimerId = null;
    }
    if (fillIntervalId) {
      clearInterval(fillIntervalId);
      fillIntervalId = null;
    }

    const overlay = document.getElementById("ecoIntroOverlay");
    document.documentElement.classList.remove("intro-lock");
    document.body.classList.remove("intro-lock");

    if (overlay) {
      overlay.classList.add("is-exiting");
      setTimeout(() => {
        overlay.hidden = true;
        overlay.style.display = "none";
        if (window.app && typeof window.app.onIntroCompleted === "function") {
          window.app.onIntroCompleted();
        }
      }, 480);
    } else if (window.app && typeof window.app.onIntroCompleted === "function") {
      window.app.onIntroCompleted();
    }
  }

  function runIntroSequence() {
    const overlay = document.getElementById("ecoIntroOverlay");
    if (!overlay) {
      finishIntro();
      return;
    }

    document.documentElement.classList.add("intro-lock");
    document.body.classList.add("intro-lock");
    overlay.hidden = false;
    overlay.setAttribute("data-phase", "1");

    const statusText = document.getElementById("introStatusText");
    const wasteLevel = document.getElementById("introWasteFill");
    const pctLabel = document.getElementById("introFillPct");
    const reduced = prefersReducedMotion();

    // 1-2s: ECHO PULSE branding
    setTimeout(() => {
      if (!introFinished) overlay.setAttribute("data-phase", "2");
    }, 950);

    // 2-4s: Smart bin + ultrasonic waves + fill indicator + collection truck
    setTimeout(() => {
      if (introFinished) return;
      overlay.setAttribute("data-phase", "3");
      if (wasteLevel) wasteLevel.style.height = "64%";
      if (pctLabel && !reduced) {
        let cur = 0;
        fillIntervalId = setInterval(() => {
          if (introFinished || cur >= 64) {
            clearInterval(fillIntervalId);
            fillIntervalId = null;
            if (pctLabel) pctLabel.textContent = "64%";
            return;
          }
          cur += 4;
          pctLabel.textContent = `${Math.min(64, cur)}%`;
        }, 70);
      } else if (pctLabel) {
        pctLabel.textContent = "64%";
      }
    }, 1950);

    // 4-5s: Transition status
    setTimeout(() => {
      if (introFinished) return;
      overlay.setAttribute("data-phase", "4");
      if (statusText) statusText.textContent = "EcoPulse is opening...";
    }, 3950);

    endTimerId = setTimeout(() => {
      finishIntro();
    }, INTRO_TOTAL_MS);
  }

  window.addEventListener("DOMContentLoaded", runIntroSequence);

  // Hard safety guard in case DOMContentLoaded handler encounters an unexpected delay
  setTimeout(() => {
    if (!introFinished) finishIntro();
  }, 6200);
})();
