"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import AvatarFrameWrap from "@/components/profile/AvatarFrameWrap";
import UserName from "@/components/profile/UserName";
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  Monitor,
  PhoneOff,
  Minimize2,
} from "lucide-react";
import { formatSeconds } from "./callFormat";

/** Voice call screen: the avatar layout (unchanged from the old ActiveCallModal). */
export default function VoiceCallView({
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
}) {
  const isConnected = callStatus === "connected";

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl h-[85dvh] max-h-[720px] rounded-3xl bg-neutral-900 border border-neutral-800 shadow-2xl overflow-hidden flex flex-col justify-between">
        {/* Top Header Bar */}
        <div className="relative z-20 flex items-center justify-between px-6 py-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center gap-3">
            <AvatarFrameWrap theme={otherUser?.profile_theme}>
              <Avatar className="w-10 h-10 border border-white/20">
                {avatarUrl ? (
                  <AvatarImage src={avatarUrl} alt={otherName} />
                ) : (
                  <AvatarFallback className="bg-primary-500 text-white font-bold">
                    {otherName[0]?.toUpperCase() || "?"}
                  </AvatarFallback>
                )}
              </Avatar>
            </AvatarFrameWrap>

            <div className="flex flex-col text-white">
              <span className="font-semibold text-sm flex items-center gap-1.5">
                <UserName
                  name={otherName}
                  theme={otherUser?.profile_theme}
                  variant="compact"
                />
              </span>
              <span className="text-xs text-neutral-300 font-mono flex items-center gap-1">
                {isConnected ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    <span>{formatSeconds(callDuration)}</span>
                  </>
                ) : (
                  <span className="text-amber-400 animate-pulse">
                    {callStatus === "ringing" || callStatus === "ringingOutward"
                      ? "Đang đổ chuông..."
                      : "Đang kết nối..."}
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Minimize Button */}
          <button
            onClick={toggleMinimize}
            className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Thu nhỏ để lướt diễn đàn"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
        </div>

        {/* Main Stage View */}
        <div className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden">
          <div className="flex flex-col items-center justify-center gap-6 text-white p-6">
            <div className="relative flex items-center justify-center my-4">
              {isConnected ? (
                <>
                  <div className="w-36 h-36 rounded-full bg-primary-500/10 animate-ping absolute" />
                  <div className="w-44 h-44 rounded-full bg-primary-500/5 absolute" />
                </>
              ) : (
                <div className="w-36 h-36 rounded-full bg-amber-500/20 animate-ping absolute" />
              )}
              <AvatarFrameWrap theme={otherUser?.profile_theme}>
                <Avatar className="w-32 h-32 border-4 border-primary-500 shadow-2xl">
                  {avatarUrl ? (
                    <AvatarImage src={avatarUrl} alt={otherName} />
                  ) : (
                    <AvatarFallback className="bg-primary-500 text-white text-4xl font-bold">
                      {otherName[0]?.toUpperCase() || "?"}
                    </AvatarFallback>
                  )}
                </Avatar>
              </AvatarFrameWrap>
            </div>

            <div className="text-center">
              <h2 className="text-2xl font-bold">{otherName}</h2>
              <p className="text-sm text-neutral-400 mt-1">
                {isConnected ? (
                  <span className="text-primary-400 font-mono text-base">
                    {formatSeconds(callDuration)}
                  </span>
                ) : callStatus === "ringing" || callStatus === "ringingOutward" ? (
                  <span className="text-primary-400 font-medium animate-pulse">
                    Đang đổ chuông...
                  </span>
                ) : (
                  "Đang kết nối..."
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Call Controls Bar */}
        <div className="relative z-20 flex items-center justify-center gap-4 sm:gap-6 py-6 px-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
          {/* Mute Mic Button */}
          <button
            onClick={toggleMute}
            className={`p-3.5 sm:p-4 rounded-full transition-all active:scale-95 shadow-lg ${
              isMuted
                ? "bg-red-500/90 hover:bg-red-600 text-white"
                : "bg-white/15 hover:bg-white/25 text-white"
            }`}
            title={isMuted ? "Bật Micro" : "Tắt Micro"}
          >
            {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>

          {/* Camera button on a voice call: turns it into a video call */}
          {isConnected && (
            <button
              onClick={toggleVideo}
              className="p-3.5 sm:p-4 rounded-full transition-all active:scale-95 shadow-lg bg-white/15 hover:bg-white/25 text-white"
              title="Bật video"
            >
              <VideoIcon className="w-6 h-6" />
            </button>
          )}

          {/* Screen Share Button (desktop browsers only) */}
          {isConnected && canShareScreen && (
            <button
              onClick={toggleScreenShare}
              className={`p-3.5 sm:p-4 rounded-full transition-all active:scale-95 shadow-lg ${
                isScreenSharing
                  ? "bg-primary-500 hover:bg-primary-600 text-white"
                  : "bg-white/15 hover:bg-white/25 text-white"
              }`}
              title={isScreenSharing ? "Dừng chia sẻ màn hình" : "Chia sẻ màn hình"}
            >
              <Monitor className="w-6 h-6" />
            </button>
          )}

          {/* End Call Button */}
          <button
            onClick={endCall}
            className="p-3.5 sm:p-4 rounded-full bg-red-600 hover:bg-red-700 text-white transition-transform active:scale-95 shadow-xl"
            title="Kết thúc cuộc gọi"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
