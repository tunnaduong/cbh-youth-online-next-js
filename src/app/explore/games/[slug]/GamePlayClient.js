"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Play, Monitor, Smartphone, ExternalLink } from "lucide-react";
import { message } from "antd";
import {
  getGame,
  getGamePlayTicket,
  startGameSession,
  gameSessionHeartbeat,
  endGameSession,
} from "@/app/Api";
import { useAuthContext } from "@/contexts/Support";
import { openDeepLink, isMobileDevice } from "@/lib/deepLink";

const HEARTBEAT_INTERVAL_MS = 20000;

// A guest's save for a game played through game.chuyenbienhoa.com. The game
// runs without storage of its own there (sandboxed), so this page keeps it and
// hands it back in the address (#cyo=...). Signed-in players' saves live on
// the server instead and follow them to every device.
const GUEST_SAVE_PREFIX = "cyo_game_save:";
const MAX_GUEST_HASH_CHARS = 200000;

const readGuestSave = (slug) => {
  try {
    return window.localStorage.getItem(GUEST_SAVE_PREFIX + slug);
  } catch {
    return null;
  }
};

const writeGuestSave = (slug, data) => {
  try {
    window.localStorage.setItem(
      GUEST_SAVE_PREFIX + slug,
      JSON.stringify({ storage: data.storage || {}, cookies: data.cookies || {} })
    );
  } catch {
    // Storage full or blocked: the guest just starts over next time.
  }
};

const detectPlatform = () => {
  if (typeof navigator === "undefined") return "pc";
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    ? "mobile"
    : "pc";
};

export default function GamePlayClient({ slug }) {
  const { loggedIn } = useAuthContext();
  // The mobile app opens this page in a WebView with its own floating back
  // button (see GamePlayScreen) - hide this one to avoid showing two. Read
  // directly off window.location instead of useSearchParams() so this
  // client component doesn't need a <Suspense> boundary just for a simple
  // UI toggle that has no bearing on the initial server-rendered HTML.
  const [isInApp, setIsInApp] = useState(false);
  const isInAppRef = useRef(false);
  const [canOpenInApp, setCanOpenInApp] = useState(false);
  useEffect(() => {
    const inApp = new URLSearchParams(window.location.search).get("app") === "true";
    setIsInApp(inApp);
    isInAppRef.current = inApp;
    setCanOpenInApp(isMobileDevice() && !inApp);
  }, []);
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  // What the iframe loads: the proxy (no ads, synced save) or, if the game
  // has no proxy copy, the game's own address.
  const [frameSrc, setFrameSrc] = useState(null);
  const [proxied, setProxied] = useState(false);
  const iframeRef = useRef(null);
  const sessionIdRef = useRef(null);
  const heartbeatRef = useRef(null);
  const [platform, setPlatform] = useState("pc");

  useEffect(() => {
    setPlatform(detectPlatform());
    getGame(slug)
      .then((res) => setGame(res?.data || res))
      .catch(() => {
        // Skip the toast when embedded in the mobile app's WebView (?app=true)
        // - the app shows its own native error handling for a failed load.
        if (!isInAppRef.current) message.error("Không tìm thấy game này");
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const stopHeartbeat = () => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  };

  const endSession = () => {
    stopHeartbeat();
    if (sessionIdRef.current && loggedIn) {
      endGameSession(sessionIdRef.current).catch(() => {});
      sessionIdRef.current = null;
    }
  };

  // End the play session if the user navigates away/closes the tab mid-game.
  useEffect(() => {
    return () => endSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleUnload = () => endSession();
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  // A guest's save, posted by the proxied game page whenever it changes.
  useEffect(() => {
    if (!proxied || loggedIn) return undefined;
    const onMessage = (event) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "cyo-game-save" || data.slug !== slug) return;
      writeGuestSave(slug, data);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [proxied, loggedIn, slug]);

  const resolveFrameSrc = async () => {
    if (game?.proxy_url) {
      if (loggedIn) {
        try {
          const res = await getGamePlayTicket(slug);
          const url = (res?.data || res)?.url;
          if (url) return { src: url, proxied: true };
        } catch {
          // No ticket (expired login, proxy off): play as a guest below.
        }
      }
      const saved = readGuestSave(slug);
      const hash =
        saved && saved.length * 3 < MAX_GUEST_HASH_CHARS
          ? `#cyo=${encodeURIComponent(saved)}`
          : "";
      return { src: game.proxy_url + hash, proxied: true };
    }
    return { src: game.iframe_url, proxied: false };
  };

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    const target = await resolveFrameSrc();
    setFrameSrc(target.src);
    setProxied(target.proxied);
    setStarting(false);
    setPlaying(true);
    if (!loggedIn) return; // guests can still play, just don't earn XP
    try {
      const res = await startGameSession(slug);
      sessionIdRef.current = (res?.data || res)?.session_id;
      heartbeatRef.current = setInterval(() => {
        if (sessionIdRef.current) {
          gameSessionHeartbeat(sessionIdRef.current).catch(() => {});
        }
      }, HEARTBEAT_INTERVAL_MS);
    } catch {
      // XP tracking is best-effort - a failed session start shouldn't block play
    }
  };

  const handleBack = () => {
    endSession();
    window.history.back();
  };

  const handleOpenInApp = () => {
    openDeepLink("game", slug, {
      onFallback: (storeUrl) => {
        if (confirm("Chưa cài app? Tải về ngay để trải nghiệm tốt nhất!")) {
          window.location.href = storeUrl;
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center text-white">
        Đang tải...
      </div>
    );
  }

  if (!game) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center text-white gap-4">
        <p>Không tìm thấy game này.</p>
        <Link
          href="/explore/games"
          className="px-4 py-2 rounded-full bg-[#319527] text-sm font-medium"
        >
          Về trang Game
        </Link>
      </div>
    );
  }

  const unsupported =
    (game.platform === "pc" && platform === "mobile") ||
    (game.platform === "mobile" && platform === "pc");

  const showingGame = playing && !unsupported;

  return (
    // Before the game starts this screen can be taller than the window (a phone
    // held sideways in the app's WebView is only ~360px high), so it has to
    // scroll - otherwise the "Bắt đầu chơi" button sits below the fold and
    // cannot be reached. While the game runs the iframe fills the screen and
    // scrolling stays off so it doesn't fight the game's own touch controls.
    <div
      className={`fixed inset-0 bg-black z-[100] flex flex-col ${
        showingGame
          ? "overflow-hidden"
          : "overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] touch-pan-y"
      }`}
    >
      {!isInApp && (
        <button
          onClick={handleBack}
          aria-label="Quay lại"
          className="fixed top-4 left-4 z-10 flex items-center justify-center w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      )}

      {canOpenInApp && (
        <button
          onClick={handleOpenInApp}
          className="fixed top-4 right-4 z-10 flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#319527] hover:bg-[#3dbb31] text-white text-xs font-medium transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          Mở trong app
        </button>
      )}

      {showingGame ? (
        <iframe
          ref={iframeRef}
          src={frameSrc}
          title={game.name}
          className="w-full h-full border-0"
          // No `allow-top-navigation`, so a game can't take the whole page
          // away. Through the proxy (game.chuyenbienhoa.com) the game also
          // gets no same-origin access: auth_token is a .chuyenbienhoa.com
          // cookie, and the proxy keeps the save on the server instead. The
          // game's own address (no proxy copy) keeps the old rules: pop-ups
          // allowed, or Famobi's games stalled after "Play" (their opening ad).
          sandbox={
            proxied
              ? "allow-scripts allow-pointer-lock allow-orientation-lock allow-forms allow-modals"
              : "allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
          }
          allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope"
          allowFullScreen
        />
      ) : (
        // Room at the top for the fixed back / "open in app" buttons, and at
        // the bottom so the play button clears the home bar.
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 pt-[72px] pb-10">
          <div className="w-full max-w-sm">
            {/* Capped to 40% of the window height so on a short (landscape)
                screen the title, text and play button are mostly on screen. */}
            <div className="rounded-2xl overflow-hidden aspect-[4/3] max-h-[40vh] bg-gray-800 mb-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={game.image_url}
                alt={game.name}
                className="w-full h-full object-cover"
              />
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">
              {game.name}
            </h1>
            {game.description && (
              <p className="text-gray-300 text-sm mb-4">{game.description}</p>
            )}

            {unsupported ? (
              <div className="bg-yellow-500/10 border border-yellow-500/40 text-yellow-300 rounded-xl px-4 py-3 text-sm flex items-center gap-2 justify-center">
                {game.platform === "pc" ? (
                  <Monitor className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <Smartphone className="w-4 h-4 flex-shrink-0" />
                )}
                {game.platform === "pc"
                  ? "Game này chỉ hỗ trợ trên máy tính, không hỗ trợ trên điện thoại."
                  : "Game này chỉ hỗ trợ trên điện thoại, không hỗ trợ trên máy tính."}
              </div>
            ) : (
              <button
                onClick={handleStart}
                disabled={starting}
                className="inline-flex items-center gap-2 bg-[#319527] hover:bg-[#3dbb31] disabled:opacity-60 text-white font-semibold px-6 py-3 rounded-full transition-colors"
              >
                <Play className="w-5 h-5" />
                {starting ? "Đang mở game..." : "Bắt đầu chơi"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
