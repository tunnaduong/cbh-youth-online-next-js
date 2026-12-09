"use client";

import { useEffect, useRef } from "react";
import { useCallContext, useAuthContext } from "@/contexts/Support";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import AvatarFrameWrap from "@/components/profile/AvatarFrameWrap";
import { PhoneOff, Maximize2 } from "lucide-react";
import VoiceCallView from "./VoiceCallView";
import VideoCallView from "./VideoCallView";
import { formatSeconds } from "./callFormat";

/** Routes the active call to the voice or video screen, or the minimised widget. */
export default function ActiveCallModal() {
  const {
    callStatus,
    callType,
    activeCall,
    localStream,
    remoteStream,
    remoteVideoOff,
    remoteVideoActive,
    isReconnecting,
    isMuted,
    isVideoOff,
    isScreenSharing,
    screenStream,
    isMinimized,
    callDuration,
    endCall,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    toggleMinimize,
    switchCamera,
    canSwitchCamera,
  } = useCallContext();

  // Remote video is drawn only while frames really arrive (CallProvider stats).
  const hasRemoteVideo = !!remoteStream && remoteVideoActive;
  const canShareScreen =
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  const remoteVideoRef = useRef(null);
  const { currentUser } = useAuthContext();

  // Minimised widget thumbnail. Remote audio is played by CallProvider's <audio>.
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el && remoteStream) {
      el.srcObject = remoteStream;
      el.play?.().catch(() => {});
    }
  }, [remoteStream, isMinimized, callStatus, hasRemoteVideo]);

  const isCaller =
    Boolean(
      currentUser?.id &&
        activeCall?.caller?.id &&
        String(activeCall.caller.id) === String(currentUser.id)
    ) ||
    Boolean(
      currentUser?.username &&
        activeCall?.caller?.username &&
        activeCall.caller.username === currentUser.username
    ) ||
    Boolean(!activeCall?.caller && activeCall?.receiver);

  // Never render ActiveCallModal for incoming ringing calls (IncomingCallModal handles those)
  if (!activeCall) {
    return null;
  }
  if (callStatus === "ringing" && !isCaller) {
    return null;
  }
  if (
    callStatus !== "calling" &&
    callStatus !== "ringing" &&
    callStatus !== "ringingOutward" &&
    callStatus !== "connected"
  ) {
    return null;
  }

  const isConnected = callStatus === "connected";
  const isVideo = callType === "video";
  const otherUser = isCaller
    ? activeCall?.receiver || activeCall?.caller
    : activeCall?.caller || activeCall?.receiver;
  const otherName =
    otherUser?.profile_name || otherUser?.username || "Người dùng";
  const avatarUrl = otherUser?.avatar_url;

  // --- MINIMIZED FLOATING PIP WIDGET ---
  if (isMinimized) {
    return (
      <div className="fixed bottom-20 right-6 z-[99999] flex items-center gap-3 bg-gray-900/90 backdrop-blur-md text-white p-3 rounded-2xl shadow-2xl border border-gray-700 animate-in slide-in-from-bottom-5">
        <div className="relative w-12 h-12 rounded-full overflow-hidden flex-shrink-0 bg-neutral-800 flex items-center justify-center">
          {isVideo && hasRemoteVideo ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <AvatarFrameWrap theme={otherUser?.profile_theme}>
              <Avatar className="w-12 h-12">
                {avatarUrl ? (
                  <AvatarImage src={avatarUrl} alt={otherName} />
                ) : (
                  <AvatarFallback className="bg-primary-500 text-white font-bold">
                    {otherName[0]?.toUpperCase() || "?"}
                  </AvatarFallback>
                )}
              </Avatar>
            </AvatarFrameWrap>
          )}
        </div>

        <div className="flex flex-col min-w-0 pr-2">
          <span className="text-xs font-semibold truncate max-w-[120px]">
            {otherName}
          </span>
          <span className="text-xs text-green-400 font-mono">
            {isConnected
              ? formatSeconds(callDuration)
              : callStatus === "ringing" || callStatus === "ringingOutward"
                ? "Đang đổ chuông..."
                : "Đang kết nối..."}
          </span>
        </div>

        {/* Maximize Button */}
        <button
          onClick={toggleMinimize}
          className="p-2 hover:bg-white/10 rounded-xl transition-colors text-gray-300 hover:text-white"
          title="Mở rộng"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* Quick End Button */}
        <button
          onClick={endCall}
          className="p-2 bg-red-600 hover:bg-red-700 rounded-xl transition-colors text-white"
          title="Kết thúc cuộc gọi"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const viewProps = {
    otherUser,
    otherName,
    avatarUrl,
    callStatus,
    callDuration,
    isMuted,
    isScreenSharing,
    canShareScreen,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    toggleMinimize,
    endCall,
  };

  if (!isVideo) return <VoiceCallView {...viewProps} />;

  return (
    <VideoCallView
      {...viewProps}
      localStream={localStream}
      remoteStream={remoteStream}
      remoteVideoActive={remoteVideoActive}
      remoteVideoOff={remoteVideoOff}
      isReconnecting={isReconnecting}
      isVideoOff={isVideoOff}
      screenStream={screenStream}
      canSwitchCamera={canSwitchCamera}
      switchCamera={switchCamera}
    />
  );
}
