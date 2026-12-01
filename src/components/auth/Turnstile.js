"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * Cloudflare Turnstile on the login and register forms: tells people from bots
 * without asking anything of most people.
 *
 * Starts in "interaction-only" mode so the check runs invisibly while the
 * person types, and automatically switches to the visible Cloudflare human-verify
 * widget (`appearance: "always"`) if background verification fails, times out,
 * or the backend rejects the attempt.
 *
 * Off - nothing rendered, nothing sent - until NEXT_PUBLIC_TURNSTILE_SITE_KEY
 * is set; the API checks the token once its TURNSTILE_SECRET_KEY is set.
 *
 * Usage:
 *   const turnstile = useRef(null);
 *   <Turnstile ref={turnstile} onVerified={...} />
 *   const token = await turnstile.current?.take();   // send as turnstile_token
 *   turnstile.current?.reset();                      // after a failed attempt
 *   turnstile.current?.showChallenge();              // force visible widget
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// How long a submit waits for a check that is still running.
const WAIT_MS = 10000;

export const turnstileEnabled = !!SITE_KEY;

let scriptPromise = null;

function loadScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
      script.onerror = () => {
        // Blocked or offline: let a later mount try again.
        scriptPromise = null;
        reject(new Error("turnstile"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

const Turnstile = forwardRef(function Turnstile({ className = "", onVerified }, ref) {
  const [forceAlways, setForceAlways] = useState(false);
  // Kept separate from forceAlways so opening Cloudflare's interactive checkbox
  // does not re-run the render effect and remove the active widget.
  const [interactiveOpen, setInteractiveOpen] = useState(false);
  const [renderKey, setRenderKey] = useState(0);
  const [widgetError, setWidgetError] = useState(null);

  const container = useRef(null);
  const widgetId = useRef(null);
  const token = useRef(null);
  const status = useRef("idle"); // "idle" | "ready" | "error" | "expired"
  const waiters = useRef([]);
  const onVerifiedRef = useRef(onVerified);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const settle = useCallback((value) => {
    token.current = value;
    const pending = waiters.current;
    waiters.current = [];
    pending.forEach((resolve) => resolve(value));
  }, []);

  const revealChallenge = useCallback(() => {
    token.current = null;
    status.current = "idle";
    setWidgetError(null);
    setForceAlways(true);
    setRenderKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!turnstileEnabled) return undefined;
    let cancelled = false;
    token.current = null;
    status.current = "idle";
    setWidgetError(null);

    const handleWidgetFailure = (code, fallback) => {
      status.current = "error";
      settle(null);
      if (!forceAlways) {
        setForceAlways(true);
      } else {
        setWidgetError(code ? String(code) : fallback);
      }
    };

    loadScript()
      .then((turnstile) => {
        if (cancelled || !container.current || widgetId.current !== null) return;
        widgetId.current = turnstile.render(container.current, {
          sitekey: SITE_KEY,
          appearance: forceAlways ? "always" : "interaction-only",
          theme: "auto",
          language: "vi",
          "refresh-expired": "auto",
          "before-interactive-callback": () => setInteractiveOpen(true),
          callback: (value) => {
            status.current = "ready";
            setWidgetError(null);
            settle(value);
            onVerifiedRef.current?.(value);
          },
          "expired-callback": () => {
            token.current = null;
            status.current = "expired";
          },
          // Reveal the visible checkbox when background verification cannot pass,
          // or surface the error + reload button if already in visible mode.
          "timeout-callback": () => handleWidgetFailure("timeout", "timeout"),
          "error-callback": (code) => handleWidgetFailure(code, "error"),
          "unsupported-callback": () => handleWidgetFailure("unsupported", "unsupported"),
        });
      })
      .catch(() => {
        if (!cancelled) {
          status.current = "error";
          setWidgetError("script");
          setForceAlways(true);
          settle(null);
        }
      });

    return () => {
      cancelled = true;
      if (widgetId.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {}
      }
      widgetId.current = null;
    };
  }, [forceAlways, renderKey, settle]);

  useImperativeHandle(
    ref,
    () => ({
      /**
       * The token for this attempt, waiting for a check that is still running.
       * Resolves to null immediately if the widget already errored, or after
       * WAIT_MS if still pending (revealing the visible widget).
       */
      take() {
        if (!turnstileEnabled) return Promise.resolve(null);
        if (token.current) return Promise.resolve(token.current);
        if (status.current === "error") {
          setForceAlways(true);
          return Promise.resolve(null);
        }
        if (status.current === "expired" && widgetId.current !== null && window.turnstile) {
          status.current = "idle";
          try {
            window.turnstile.reset(widgetId.current);
          } catch {}
        }

        return new Promise((resolve) => {
          let done = false;
          const finish = (value) => {
            if (done) return;
            done = true;
            resolve(value);
          };
          waiters.current.push(finish);
          setTimeout(() => {
            if (!done) setForceAlways(true);
            finish(null);
          }, WAIT_MS);
        });
      },
      /** Throw the used token away and run a new check. */
      reset() {
        token.current = null;
        status.current = "idle";
        setWidgetError(null);
        if (widgetId.current !== null && window.turnstile) {
          try {
            window.turnstile.reset(widgetId.current);
          } catch {}
        } else {
          setRenderKey((k) => k + 1);
        }
      },
      /** Force-show the visible Cloudflare human-verify checkbox widget. */
      showChallenge: revealChallenge,
    }),
    [revealChallenge]
  );

  if (!turnstileEnabled) return null;

  const showErrorCode =
    widgetError &&
    widgetError !== "script" &&
    widgetError !== "error" &&
    widgetError !== "timeout" &&
    widgetError !== "unsupported";

  // Empty (no height) unless Cloudflare shows its checkbox or an error occurs.
  return (
    <div
      className={`flex flex-col items-center gap-2 ${
        forceAlways || interactiveOpen || widgetError ? "" : "empty:hidden"
      } ${className}`}
    >
      <div ref={container} className="flex justify-center empty:hidden" />
      {widgetError && (
        <div className="flex flex-col items-center gap-1.5 text-center text-xs text-red-500 dark:text-red-400">
          <span>
            {widgetError === "script"
              ? "Không tải được xác minh Cloudflare. Hãy kiểm tra mạng hoặc trình chặn quảng cáo."
              : `Xác minh Cloudflare gặp lỗi${
                  showErrorCode ? ` (mã ${widgetError})` : ""
                }. Hãy thử tải lại.`}
          </span>
          <button
            type="button"
            onClick={revealChallenge}
            className="rounded-lg border border-gray-300 dark:border-neutral-500 px-3 py-1 text-xs font-medium text-gray-700 dark:text-neutral-200 hover:bg-gray-100 dark:hover:bg-neutral-600 transition-colors"
          >
            Tải lại xác minh Cloudflare
          </button>
        </div>
      )}
    </div>
  );
});

export default Turnstile;
