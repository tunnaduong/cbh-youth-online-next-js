"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import AvatarFrameWrap from "@/components/profile/AvatarFrameWrap";
import UserName from "@/components/profile/UserName";
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  Monitor,
  PhoneOff,
  Minimize2,
  Maximize,
  Minimize,
  SwitchCamera,
  Loader2,
} from "lucide-react";
import { formatSeconds } from "./callFormat";

const PIP_MARGIN = 16;
const CONTROLS_HIDE_MS = 3500;

/** Attach a stream to a <video> and keep it playing (autoplay alone can stall). */
function useVideoStream(ref, stream) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream || null;
    const play = () => el.play?.().catch(() => {});
    el.addEventListener("loadedmetadata", play);
    play();
    return () => el.removeEventListener("loadedmetadata", play);
  }, [ref, stream]);
}

function CallAvatar({ otherUser, otherName, avatarUrl, size = "w-28 h-28" }) {
  return (
    <AvatarFrameWrap theme={otherUser?.profile_theme}>
      <Avatar className={`${size} border-2 border-white/20 shadow-2xl`}>
        {avatarUrl ? (
          <AvatarImage src={avatarUrl} alt={otherName} />
        ) : (
          <AvatarFallback className="bg-primary-500 text-white text-4xl font-bold">
            {otherName[0]?.toUpperCase() || "?"}
          </AvatarFallback>
        )}
      </Avatar>
    </AvatarFrameWrap>
  );
}

/** Video call screen: full-bleed remote video, draggable self-view, auto-hiding controls. */
export default function VideoCallView({
  otherUser,
  otherName,
  avatarUrl,
  callStatus,
  callDuration,
  localStream,
  remoteStream,
  remoteVideoActive,
  remoteVideoOff,
  isReconnecting,
  isMuted,
  isVideoOff,
  isScreenSharing,
  screenStream,
  canShareScreen,
  canSwitchCamera,
  toggleMute,
  toggleVideo,
  toggleScreenShare,
  toggleMinimize,
  switchCamera,
  endCall,
}) {
  const isConnected = callStatus === "connected";
  const rootRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const pipRef = useRef(null);

  const hasLocalCamera =
    !!localStream && localStream.getVideoTracks().some((t) => t.readyState === "live");
  const previewStream = isScreenSharing && screenStream ? screenStream : localStream;
  const showLocalPreview = isScreenSharing || (hasLocalCamera && !isVideoOff);
  const cameraOff = isVideoOff || !hasLocalCamera;

  // Frames arriving decide; video_state only brings the overlay up sooner.
  const showRemoteVideo = !!remoteStream && remoteVideoActive;

  useVideoStream(remoteVideoRef, remoteStream);
  useVideoStream(localVideoRef, previewStream);

  // --- Controls: show on hover / tap, hide after a while ---
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef(null);
  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
  }, []);
  useEffect(() => {
    pokeControls();
    return () => clearTimeout(hideTimerRef.current);
  }, [pokeControls]);
  const controlsShown = controlsVisible || !showRemoteVideo;

  // --- Keyboard shortcuts: M mute, V camera ---
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === "m") {
        toggleMute();
        pokeControls();
      } else if (k === "v") {
        toggleVideo();
        pokeControls();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleMute, toggleVideo, pokeControls]);

  // --- Fullscreen ---
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const canFullscreen =
    typeof document !== "undefined" && !!document.documentElement?.requestFullscreen;
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(
    () => () => {
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    },
    []
  );

  // --- Draggable self-view that snaps to the nearest corner ---
  const [corner, setCorner] = useState("tr"); // tl | tr | bl | br
  const [drag, setDrag] = useState(null); // { x, y } while dragging
  const dragStartRef = useRef(null);
  const onPipPointerDown = (e) => {
    const pip = pipRef.current;
    const root = rootRef.current;
    if (!pip || !root) return;
    const p = pip.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    dragStartRef.current = {
      dx: e.clientX - p.left,
      dy: e.clientY - p.top,
      rootLeft: r.left,
      rootTop: r.top,
      moved: false,
    };
    pip.setPointerCapture?.(e.pointerId);
  };
  const onPipPointerMove = (e) => {
    const s = dragStartRef.current;
    if (!s) return;
    s.moved = true;
    setDrag({ x: e.clientX - s.rootLeft - s.dx, y: e.clientY - s.rootTop - s.dy });
  };
  const onPipPointerUp = (e) => {
    const s = dragStartRef.current;
    dragStartRef.current = null;
    if (!s || !s.moved) {
      setDrag(null);
      return;
    }
    const root = rootRef.current?.getBoundingClientRect();
    const pip = pipRef.current?.getBoundingClientRect();
    if (root && pip) {
      const cx = pip.left + pip.width / 2 - root.left;
      const cy = pip.top + pip.height / 2 - root.top;
      setCorner(`${cy < root.height / 2 ? "t" : "b"}${cx < root.width / 2 ? "l" : "r"}`);
    }
    setDrag(null);
    pipRef.current?.releasePointerCapture?.(e.pointerId);
  };
  const cornerStyle = drag
    ? { left: drag.x, top: drag.y }
    : {
        [corner[0] === "t" ? "top" : "bottom"]:
          corner[0] === "t" ? PIP_MARGIN + 64 : PIP_MARGIN + (controlsShown ? 104 : 0),
        [corner[1] === "l" ? "left" : "right"]: PIP_MARGIN,
      };

  const statusText = !isConnected
    ? callStatus === "ringing" || callStatus === "ringingOutward"
      ? "Đang đổ chuông..."
      : "Đang kết nối..."
    : formatSeconds(callDuration);

  const btn = "p-3.5 sm:p-4 rounded-full transition-all active:scale-95 shadow-lg text-white";
  const idle = "bg-white/15 hover:bg-white/25 backdrop-blur-md";
  const danger = "bg-red-500/90 hover:bg-red-600";

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-[99999] bg-black overflow-hidden select-none ${
        controlsShown ? "" : "cursor-none"
      }`}
      onMouseMove={pokeControls}
      onClick={pokeControls}
      onTouchStart={pokeControls}
    >
      {/* Remote video: always mounted so it starts playing as soon as frames come */}
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover ${
          showRemoteVideo ? "" : "invisible"
        }`}
      />

      {/* No remote frames: waiting / camera off */}
      {!showRemoteVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-white bg-gradient-to-b from-neutral-800 to-neutral-950">
          <CallAvatar otherUser={otherUser} otherName={otherName} avatarUrl={avatarUrl} />
          <h2 className="text-2xl font-bold">{otherName}</h2>
          <p className="text-sm text-neutral-300 flex items-center gap-2">
            {isConnected && remoteVideoOff ? (
              <>
                <VideoOff className="w-4 h-4" />
                {`Camera của ${otherName} đang tắt`}
              </>
            ) : isConnected ? (
              "Đang tải luồng video..."
            ) : (
              <span className="animate-pulse">{statusText}</span>
            )}
          </p>
        </div>
      )}

      {/* Reconnecting overlay */}
      {isConnected && isReconnecting && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 pointer-events-none">
          <div className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm text-white">
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang kết nối lại...
          </div>
        </div>
      )}

      {/* Top bar */}
      <div
        className={`absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 sm:px-6 py-4 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-300 ${
          controlsShown ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex min-w-0 flex-col text-white">
          <span className="font-semibold text-sm flex min-w-0 items-center">
            <UserName name={otherName} theme={otherUser?.profile_theme} variant="compact" />
          </span>
          <span className="text-xs text-neutral-300 font-mono">{statusText}</span>
        </div>
        <button
          type="button"
          onClick={toggleMinimize}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          title="Thu nhỏ để lướt diễn đàn"
          aria-label="Thu nhỏ"
        >
          <Minimize2 className="w-5 h-5" />
        </button>
      </div>

      {/* Self-view picture-in-picture */}
      {localStream && (
        <div
          ref={pipRef}
          onPointerDown={onPipPointerDown}
          onPointerMove={onPipPointerMove}
          onPointerUp={onPipPointerUp}
          onPointerCancel={onPipPointerUp}
          style={cornerStyle}
          className={`absolute z-20 w-28 sm:w-44 aspect-[3/4] sm:aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-neutral-800 touch-none cursor-grab active:cursor-grabbing ${
            drag ? "" : "transition-all duration-300"
          }`}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${
              isScreenSharing ? "" : "-scale-x-100"
            } ${showLocalPreview ? "" : "hidden"}`}
          />
          {!showLocalPreview && (
            <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400">
              <VideoOff className="w-6 h-6" />
              <span className="text-[10px] mt-1">Đã tắt Camera</span>
            </div>
          )}
          {isMuted && (
            <span className="absolute top-1.5 right-1.5 rounded-full bg-red-500/90 p-1">
              <MicOff className="w-3 h-3 text-white" />
            </span>
          )}
        </div>
      )}

      {/* Control bar */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-3 sm:gap-5 px-4 pt-10 pb-6 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-300 ${
          controlsShown ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <button
          type="button"
          onClick={toggleMute}
          className={`${btn} ${isMuted ? danger : idle}`}
          title={isMuted ? "Bật Micro (M)" : "Tắt Micro (M)"}
          aria-label={isMuted ? "Bật Micro" : "Tắt Micro"}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={toggleVideo}
          className={`${btn} ${cameraOff ? danger : idle}`}
          title={cameraOff ? "Bật Camera (V)" : "Tắt Camera (V)"}
          aria-label={cameraOff ? "Bật Camera" : "Tắt Camera"}
        >
          {cameraOff ? <VideoOff className="w-6 h-6" /> : <VideoIcon className="w-6 h-6" />}
        </button>

        {hasLocalCamera && canSwitchCamera && !isVideoOff && !isScreenSharing && (
          <button
            type="button"
            onClick={switchCamera}
            className={`${btn} ${idle}`}
            title="Đổi camera"
            aria-label="Đổi camera"
          >
            <SwitchCamera className="w-6 h-6" />
          </button>
        )}

        {isConnected && canShareScreen && (
          <button
            type="button"
            onClick={toggleScreenShare}
            className={`${btn} ${isScreenSharing ? "bg-primary-500 hover:bg-primary-600" : idle}`}
            title={isScreenSharing ? "Dừng chia sẻ màn hình" : "Chia sẻ màn hình"}
            aria-label={isScreenSharing ? "Dừng chia sẻ màn hình" : "Chia sẻ màn hình"}
          >
            <Monitor className="w-6 h-6" />
          </button>
        )}

        {canFullscreen && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className={`${btn} ${idle} hidden sm:inline-flex`}
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
            aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
          >
            {isFullscreen ? <Minimize className="w-6 h-6" /> : <Maximize className="w-6 h-6" />}
          </button>
        )}

        <button
          type="button"
          onClick={endCall}
          className={`${btn} bg-red-600 hover:bg-red-700`}
          title="Kết thúc cuộc gọi"
          aria-label="Kết thúc cuộc gọi"
        >
          <PhoneOff className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
