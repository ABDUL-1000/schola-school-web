import { useEffect } from "react";
import { checkSession } from "./factory";

/**
 * Signs the user out as soon as their session ends, even when they're idle:
 * checks every 30 seconds and whenever the tab becomes visible again.
 * Mounted once in the signed-in layout.
 */
export function useSessionWatch() {
  useEffect(() => {
    const run = () => void checkSession();
    run();
    const timer = window.setInterval(run, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", run);
    };
  }, []);
}

// A deliberate logout (not an expired session): the guard skips its "Session expired" message.
let signingOut = false;
export const markSigningOut = () => {
  signingOut = true;
};
export const isSigningOut = () => signingOut;
