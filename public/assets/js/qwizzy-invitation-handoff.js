function createQwizzyInvitationHandoff(download) {
  const { userAgent, platform, maxTouchPoints } = navigator;
  const desktopIPad = maxTouchPoints > 1 && (platform === "MacIntel" || /Macintosh/i.test(userAgent));
  const mobile = /Android|iPad|iPhone|iPod/i.test(userAgent) || desktopIPad;
  let cancelled = document.visibilityState !== "visible";
  let fallbackTimer;

  function cancel() {
    cancelled = true;
    window.clearTimeout(fallbackTimer);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") cancel();
  });
  window.addEventListener("pagehide", cancel);
  window.addEventListener("blur", cancel);

  function schedule() {
    if (!mobile || cancelled || fallbackTimer !== undefined || document.visibilityState !== "visible") {
      return false;
    }
    // Verified HTTPS links open the app before the landing page loads. Give
    // anyone still in the browser time to choose an explicit action.
    fallbackTimer = window.setTimeout(() => {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        window.location.replace(download.href);
      } catch {
        // The download link stays available if navigation is blocked.
      }
    }, 2500);
    return true;
  }

  return { schedule, cancel };
}
