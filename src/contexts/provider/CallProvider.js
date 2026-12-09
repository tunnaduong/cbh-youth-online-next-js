"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import CallContext from "../CallContext";
import { useAuthContext } from "../Support";
import { getEcho } from "@/lib/echo";
import {
  getIceServers,
  getActiveCall,
  initiateCall as initiateCallApi,
  answerCall as answerCallApi,
  rejectCall as rejectCallApi,
  endCall as endCallApi,
  sendCallSignal as sendCallSignalApi,
} from "@/app/Api";
import {
  playOutgoingRing,
  playIncomingRing,
  playConnectedTone,
  playEndTone,
  stopAllSounds,
} from "@/utils/callSounds";
import { message as antdMessage } from "antd";

const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
  { urls: "stun:stun4.l.google.com:19302" },
];

function filterDeadIceServers(list) {
  if (!Array.isArray(list)) return [...DEFAULT_ICE_SERVERS];
  const filtered = list.filter((s) => {
    if (!s || !s.urls) return false;
    return !JSON.stringify(s.urls).includes("openrelay.metered.ca");
  });
  return filtered.length > 0 ? filtered : [...DEFAULT_ICE_SERVERS];
}

function enhanceSdpOpus(sdpStr) {
  if (!sdpStr || typeof sdpStr !== "string") return sdpStr;
  // [^\r\n]: "." also matches the CR of "\r\n", which put the added params after
  // it and broke the line (react-native-webrtc then rejects the whole offer).
  return sdpStr.replace(/a=fmtp:111 ([^\r\n]*)/g, (match, params) => {
    let next = params;
    if (!next.includes("useinbandfec=")) next += ";useinbandfec=1";
    if (!next.includes("maxaveragebitrate=")) next += ";maxaveragebitrate=64000";
    return `a=fmtp:111 ${next}`;
  });
}

function linearToUlaw(sample) {
  const BIAS = 0x84;
  const CLIP = 32635;
  let sign = (sample >> 8) & 0x80;
  if (sign !== 0) sample = -sample;
  if (sample > CLIP) sample = CLIP;
  sample = sample + BIAS;
  let exponent = 7;
  for (
    let expMask = 0x4000;
    (sample & expMask) === 0 && exponent > 0;
    exponent--, expMask >>= 1
  ) {}
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function ulawToLinear(uVal) {
  uVal = ~uVal & 0xff;
  let t = ((uVal & 0x0f) << 3) + 0x84;
  t <<= (uVal & 0x70) >> 4;
  return uVal & 0x80 ? 0x84 - t : t - 0x84;
}

// The mobile app (react-native-webrtc) still writes legacy per-SSRC stream lines
// ("a=ssrc:N msid:stream track", mslabel, label) that current Chrome rejects as
// "Invalid SDP line", failing the whole offer. Unified Plan carries the same ids
// in the section's a=msid line, so these are dropped before parsing.
function cleanRemoteSdp(desc) {
  if (!desc?.sdp) return desc;
  const lines = String(desc.sdp)
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l && !/^a=ssrc:\d+ (msid|mslabel|label):/.test(l));
  return { type: desc.type, sdp: lines.join("\r\n") + "\r\n" };
}

function serializeSdp(desc) {
  if (!desc) return null;
  return {
    type: desc.type,
    sdp: enhanceSdpOpus(desc.sdp),
  };
}

// Diagnostics for "video does not arrive": add ?debugCall=1 to the URL once
// (remembered for the tab) and the console logs the video path every 2 s.
let lastVideoStatsLog = 0;
function callDebugEnabled() {
  try {
    if (/[?&]debugCall=1/.test(window.location.search)) {
      sessionStorage.setItem("cbh_debug_call", "1");
    }
    return sessionStorage.getItem("cbh_debug_call") === "1";
  } catch {
    return false;
  }
}

function logVideoStats(pc, stats) {
  if (typeof window === "undefined" || Date.now() - lastVideoStatsLog < 2000) return;
  if (!callDebugEnabled()) return;
  lastVideoStatsLog = Date.now();
  const all = [];
  stats.forEach((r) => all.push(r));
  const byId = {};
  all.forEach((r) => (byId[r.id] = r));
  const codecOf = (r) => (r?.codecId && byId[r.codecId]?.mimeType) || null;
  const out = all.find((r) => r.type === "outbound-rtp" && (r.kind || r.mediaType) === "video");
  const inn = all.find((r) => r.type === "inbound-rtp" && (r.kind || r.mediaType) === "video");
  const pair = all.find((r) => r.type === "candidate-pair" && r.nominated && r.state === "succeeded");
  const mLines = (sdp) =>
    (sdp || "")
      .split("m=")
      .slice(1)
      .map((b) => {
        const [kind, port] = b.split(" ");
        const dir = (b.match(/a=(sendrecv|sendonly|recvonly|inactive)/) || [])[1] || "sendrecv";
        return `${kind}:${port === "0" ? "rejected" : dir}`;
      });
  console.log("[CallStats]", {
    connection: pc.connectionState,
    signaling: pc.signalingState,
    local: mLines(pc.localDescription?.sdp),
    remote: mLines(pc.remoteDescription?.sdp),
    videoOut: out && { codec: codecOf(out), frames: out.framesEncoded, bytes: out.bytesSent, limit: out.qualityLimitationReason },
    videoIn: inn && { codec: codecOf(inn), decoded: inn.framesDecoded, received: inn.framesReceived, bytes: inn.bytesReceived },
    route: pair && `${byId[pair.localCandidateId]?.candidateType} -> ${byId[pair.remoteCandidateId]?.candidateType}`,
  });
}

function serializeCandidate(cand) {
  if (!cand) return null;
  const inner =
    cand.candidate && typeof cand.candidate === "object"
      ? cand.candidate
      : cand;
  return {
    candidate: inner.candidate,
    sdpMid: inner.sdpMid ?? null,
    sdpMLineIndex: inner.sdpMLineIndex ?? null,
    usernameFragment: inner.usernameFragment ?? null,
  };
}

export const CallProvider = ({ children }) => {
  const { loggedIn, currentUser } = useAuthContext();

  const [callStatus, setCallStatus] = useState("idle"); // 'idle' | 'calling' | 'ringing' | 'ringingOutward' | 'connected' | 'ended'
  const [callType, setCallType] = useState("audio"); // 'audio' | 'video'
  const [activeCall, setActiveCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteVideoOff, setRemoteVideoOff] = useState(false);
  // Frames are really arriving (track unmuted + framesDecoded growing). This,
  // not the video_state signal, decides whether the remote video is drawn.
  const [remoteVideoActive, setRemoteVideoActive] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  // The shared screen, for our own preview while sharing.
  const [screenStream, setScreenStream] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  // References to keep async callbacks updated with latest state
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const activeCallRef = useRef(null);
  const callStatusRef = useRef("idle");
  const callTypeRef = useRef("audio");
  const timerIntervalRef = useRef(null);
  const ringingTimeoutRef = useRef(null);
  const connectingTimeoutRef = useRef(null);
  const ringingRetryTimersRef = useRef([]);
  const pendingOfferRef = useRef(null);
  const offerCreatedForCallRef = useRef(null);
  const answerProcessedForCallRef = useRef(null);
  const offerProcessedForCallRef = useRef(null);
  const ringingAckReceivedRef = useRef(false);
  const sdpChunksBufferRef = useRef({});
  const processedSignalSeqRef = useRef(0);
  const processedAudioSeqRef = useRef(0);
  const processedCandidatesSetRef = useRef(new Set());
  const persistentAudioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const remoteGainNodeRef = useRef(null);
  const captureSourceRef = useRef(null);
  const captureProcessorRef = useRef(null);
  const captureSilentGainRef = useRef(null);
  const statsIntervalRef = useRef(null);
  const webrtcAudioReceivingRef = useRef(false);
  const lastInboundBytesRef = useRef(0);
  const nextRelayPlayTimeRef = useRef(0);
  const isMutedRef = useRef(false);
  // Seconds in a row the peer connection has not been connected (relay kicks in after 3)
  const transportDownSecondsRef = useRef(0);
  const transportConnectedRef = useRef(false);
  const lastRelayAseqRef = useRef(0);
  const recentRelayChunkKeysRef = useRef([]);

  const clearConnectingTimeout = useCallback(() => {
    if (connectingTimeoutRef.current) {
      clearTimeout(connectingTimeoutRef.current);
      connectingTimeoutRef.current = null;
    }
  }, []);

  const clearRingingRetryTimers = useCallback(() => {
    ringingRetryTimersRef.current.forEach((t) => clearTimeout(t));
    ringingRetryTimersRef.current = [];
  }, []);

  const iceCandidatesQueueRef = useRef([]);

  const clearRingingTimeout = useCallback(() => {
    if (ringingTimeoutRef.current) {
      clearTimeout(ringingTimeoutRef.current);
      ringingTimeoutRef.current = null;
    }
  }, []);

  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const originalVideoTrackRef = useRef(null);
  const screenTrackRef = useRef(null);
  const cameraFacingRef = useRef("user");
  const currentUserIdRef = useRef(null);
  currentUserIdRef.current = currentUser?.id ?? null;
  const lastFramesDecodedRef = useRef(0);
  const lastFramesChangeAtRef = useRef(0);
  const remoteVideoActiveRef = useRef(false);
  const iceRestartCountRef = useRef(0);
  const iceRestartAtRef = useRef(0);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  // Camera denied/missing on a video call: we receive video but send none.
  const cameraUnavailableRef = useRef(false);
  // Renegotiation (camera turned on mid-call, voice -> video, screen share
  // without a camera, ICE restarts from the app): offers/answers are
  // de-duplicated by their SDP, not per call, so every new exchange is applied.
  const lastRemoteOfferSdpRef = useRef(null);
  const lastRemoteAnswerSdpRef = useRef(null);
  const needsNegotiationRef = useRef(false);
  const negotiateRef = useRef(null);
  // Newest video_state applied (socket + poll + pinned re-sends arrive out of order).
  const lastVideoStateSeqRef = useRef(0);
  const videoStateAnnouncedRef = useRef(false);

  // Update refs on state changes
  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  useEffect(() => {
    callTypeRef.current = callType;
  }, [callType]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const ensureCallAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          audioCtxRef.current = new AudioCtx();
        }
      }
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      if (audioCtxRef.current && !remoteGainNodeRef.current) {
        const gain = audioCtxRef.current.createGain();
        gain.gain.value = 1;
        gain.connect(audioCtxRef.current.destination);
        remoteGainNodeRef.current = gain;
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const stopAudioFallbackCapture = useCallback(() => {
    if (captureProcessorRef.current) {
      try {
        captureProcessorRef.current.disconnect();
        captureProcessorRef.current.onaudioprocess = null;
      } catch {}
      captureProcessorRef.current = null;
    }
    if (captureSourceRef.current) {
      try {
        captureSourceRef.current.disconnect();
      } catch {}
      captureSourceRef.current = null;
    }
    if (captureSilentGainRef.current) {
      try {
        captureSilentGainRef.current.disconnect();
      } catch {}
      captureSilentGainRef.current = null;
    }
  }, []);

  const startAudioFallbackCapture = useCallback(
    (stream, callId) => {
      stopAudioFallbackCapture();
      if (!stream || stream.getAudioTracks().length === 0) return;
      try {
        const ctx = ensureCallAudioContext();
        if (!ctx) return;
        const inRate = ctx.sampleRate || 48000;
        const outRate = 8000;
        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;

        let sampleBuf = [];
        let bufSumSq = 0;
        let lastSentAt = 0;

        processor.onaudioprocess = (e) => {
          const activeId = callId || activeCallRef.current?.id;
          if (
            isMutedRef.current ||
            webrtcAudioReceivingRef.current ||
            !activeId ||
            callStatusRef.current !== "connected"
          ) {
            sampleBuf = [];
            bufSumSq = 0;
            return;
          }
          const input = e.inputBuffer.getChannelData(0);
          const ratio = inRate / outRate;
          for (let i = 0; i < input.length; i += ratio) {
            // Average the source samples behind each 8 kHz sample: taking one
            // in six without filtering folds high frequencies back as noise.
            const from = Math.floor(i);
            const to = Math.min(input.length, Math.max(from + 1, Math.floor(i + ratio)));
            let acc = 0;
            for (let k = from; k < to; k++) acc += input[k];
            const s = acc / (to - from);
            bufSumSq += s * s;
            const pcm16 = Math.max(
              -32768,
              Math.min(32767, Math.round(s * 32767))
            );
            sampleBuf.push(linearToUlaw(pcm16));
          }

          const now = Date.now();
          if (sampleBuf.length >= 2000 && now - lastSentAt >= 220) {
            lastSentAt = now;
            const chunkBytes = sampleBuf.splice(0, sampleBuf.length);
            const rms = Math.sqrt(bufSumSq / Math.max(1, chunkBytes.length));
            bufSumSq = 0;
            if (rms < 0.002) return;
            let binary = "";
            for (let j = 0; j < chunkBytes.length; j++) {
              binary += String.fromCharCode(chunkBytes[j]);
            }
            sendCallSignalApi(activeId, "audio_chunk", {
              d: btoa(binary),
              sr: outRate,
            }).catch(() => {});
          }
        };

        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(ctx.destination);

        captureSourceRef.current = source;
        captureProcessorRef.current = processor;
        captureSilentGainRef.current = silentGain;
      } catch {}
    },
    [ensureCallAudioContext, stopAudioFallbackCapture]
  );

  const playIncomingAudioChunk = useCallback(
    (payload, aseq) => {
      if (webrtcAudioReceivingRef.current || !payload) return;
      const b64 =
        typeof payload === "string" ? payload : payload.d || payload.chunk;
      if (!b64) return;

      // One chunk reaches us up to three times (user channel, conversation
      // channel, HTTP poll). Play it once, and never one older than the last.
      const seq = Number(aseq ?? payload?.aseq) || 0;
      if (seq) {
        if (seq <= lastRelayAseqRef.current) return;
        lastRelayAseqRef.current = seq;
      }
      const key = `${b64.length}:${b64.slice(0, 32)}:${b64.slice(-32)}`;
      const recent = recentRelayChunkKeysRef.current;
      if (recent.includes(key)) return;
      recent.push(key);
      if (recent.length > 64) recent.shift();

      const sr = payload?.sr || payload?.sampleRate || 8000;
      try {
        const ctx = ensureCallAudioContext();
        if (!ctx) return;
        const bin = atob(b64);
        const len = bin.length;
        if (len === 0) return;
        const audioBuffer = ctx.createBuffer(1, len, sr);
        const channel = audioBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          channel[i] = ulawToLinear(bin.charCodeAt(i)) / 32768.0;
        }
        const now = ctx.currentTime;
        let startAt = nextRelayPlayTimeRef.current;
        if (startAt < now + 0.02) {
          // Queue ran dry: wait a little so the next chunks, which arrive
          // unevenly over HTTP, play back to back instead of with gaps.
          startAt = now + 0.18;
        } else if (startAt > now + 1.2) {
          // More than a second queued: drop this chunk to catch up, rather
          // than letting the delay grow or playing it over the queued audio.
          return;
        }
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(remoteGainNodeRef.current || ctx.destination);
        src.start(startAt);
        nextRelayPlayTimeRef.current = startAt + audioBuffer.duration;
      } catch {}
    },
    [ensureCallAudioContext]
  );

  /**
   * Play the remote audio through ONE element. It used to go to an <audio>, a
   * <video>, a WebAudio graph and the call window's own <audio> at once; each
   * output has its own delay, so the voice came out doubled and echoing.
   */
  const attachRemoteAudio = useCallback((stream) => {
    const el = persistentAudioRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = false;
    el.volume = 1.0;
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        setTimeout(() => {
          try {
            persistentAudioRef.current?.play().catch(() => {});
          } catch {}
        }, 250);
      });
    }
  }, []);

  // Fetch STUN/TURN servers on mount
  useEffect(() => {
    if (!loggedIn) return;
    getIceServers()
      .then((res) => {
        if (res?.data?.ice_servers && Array.isArray(res.data.ice_servers)) {
          iceServersRef.current = filterDeadIceServers(res.data.ice_servers);
        }
      })
      .catch(() => {
        // Fallback already in place
      });
  }, [loggedIn]);

  /**
   * Complete reset and cleanup of media streams, WebRTC connections and timers.
   */
  const cleanupCall = useCallback(() => {
    stopAllSounds();
    clearConnectingTimeout();
    clearRingingTimeout();
    clearRingingRetryTimers();

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }

    stopAudioFallbackCapture();

    if (persistentAudioRef.current) {
      try {
        persistentAudioRef.current.srcObject = null;
      } catch {}
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      remoteStreamRef.current = null;
    }

    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }

    iceCandidatesQueueRef.current = [];
    originalVideoTrackRef.current = null;
    if (screenTrackRef.current) {
      try {
        screenTrackRef.current.stop();
      } catch {}
      screenTrackRef.current = null;
    }
    cameraUnavailableRef.current = false;
    lastRemoteOfferSdpRef.current = null;
    lastRemoteAnswerSdpRef.current = null;
    needsNegotiationRef.current = false;
    lastVideoStateSeqRef.current = 0;
    videoStateAnnouncedRef.current = false;
    setScreenStream(null);
    pendingOfferRef.current = null;
    offerCreatedForCallRef.current = null;
    answerProcessedForCallRef.current = null;
    offerProcessedForCallRef.current = null;
    ringingAckReceivedRef.current = false;
    sdpChunksBufferRef.current = {};
    processedSignalSeqRef.current = 0;
    processedAudioSeqRef.current = 0;
    processedCandidatesSetRef.current = new Set();
    webrtcAudioReceivingRef.current = false;
    lastInboundBytesRef.current = 0;
    nextRelayPlayTimeRef.current = 0;
    transportDownSecondsRef.current = 0;
    transportConnectedRef.current = false;
    lastRelayAseqRef.current = 0;
    recentRelayChunkKeysRef.current = [];

    setLocalStream(null);
    setRemoteStream(null);
    setRemoteVideoOff(false);
    setRemoteVideoActive(false);
    setIsReconnecting(false);
    remoteVideoActiveRef.current = false;
    lastFramesDecodedRef.current = 0;
    lastFramesChangeAtRef.current = 0;
    iceRestartCountRef.current = 0;
    iceRestartAtRef.current = 0;
    setActiveCall(null);
    callStatusRef.current = "idle";
    setCallStatus("idle");
    setCallDuration(0);
    setIsMuted(false);
    setIsVideoOff(false);
    setIsScreenSharing(false);
    setCanSwitchCamera(false);
    cameraFacingRef.current = "user";
    setIsMinimized(false);
  }, [clearConnectingTimeout, clearRingingTimeout, clearRingingRetryTimers, stopAudioFallbackCapture]);

  /**
   * Helper to start the duration timer once connected.
   */
  const startTimer = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setCallDuration(0);
    timerIntervalRef.current = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
  }, []);

  /**
   * Initialize a new RTCPeerConnection with listeners.
   */
  const createPeerConnection = useCallback((callId) => {
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {}
    }

    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && callId) {
        sendCallSignalApi(
          callId,
          "candidate",
          serializeCandidate(event.candidate)
        ).catch((err) => {
          console.warn("[WebRTC] send ICE candidate error:", err?.message);
        });
      }
    };

    pc.ontrack = (event) => {
      console.log("[WebRTC] ontrack received remote track:", event.track.kind);
      // Ask for the smallest playout buffer the network allows (the browser
      // still grows it when packets arrive unevenly).
      try {
        if (event.receiver) {
          if ("jitterBufferTarget" in event.receiver) {
            event.receiver.jitterBufferTarget = 0;
          } else if ("playoutDelayHint" in event.receiver) {
            event.receiver.playoutDelayHint = 0;
          }
        }
      } catch {}

      const existing = remoteStreamRef.current || new MediaStream();
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((t) => {
          if (!existing.getTracks().includes(t)) {
            existing.addTrack(t);
          }
        });
      } else if (event.track) {
        if (!existing.getTracks().includes(event.track)) {
          existing.addTrack(event.track);
        }
      }
      const updatedStream = new MediaStream(existing.getTracks());
      remoteStreamRef.current = updatedStream;
      setRemoteStream(updatedStream);

      // The audio element gets its own audio-only stream, set once, so a video
      // track arriving later does not restart the sound.
      if (event.track.kind === "audio") {
        attachRemoteAudio(new MediaStream([event.track]));
      }
      if (event.track.kind === "video") {
        const t = event.track;
        // unmute = RTP flowing again: show at once, the stats confirm or undo it.
        t.onunmute = () => {
          lastFramesChangeAtRef.current = Date.now();
          if (!remoteVideoActiveRef.current) {
            remoteVideoActiveRef.current = true;
            setRemoteVideoActive(true);
          }
        };
        t.onmute = () => {
          remoteVideoActiveRef.current = false;
          setRemoteVideoActive(false);
        };
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === "connected" || st === "completed") {
        setIsReconnecting(false);
        return;
      }
      if (st === "disconnected") {
        setIsReconnecting(true);
        return;
      }
      if (st !== "failed") return;
      setIsReconnecting(true);
      // ICE restart before the audio-chunk relay. Only the caller (the original
      // offerer) restarts, so both sides never offer at once.
      const cur = activeCallRef.current;
      const amCaller =
        !!cur &&
        String(cur.caller?.id ?? cur.caller_id) === String(currentUserIdRef.current);
      if (!amCaller || iceRestartCountRef.current >= 2) return;
      iceRestartCountRef.current += 1;
      iceRestartAtRef.current = Date.now();
      console.warn("[WebRTC] ICE failed, restart", iceRestartCountRef.current);
      try {
        if (typeof pc.restartIce === "function") pc.restartIce();
      } catch {}
      negotiateRef.current?.({ iceRestart: true });
    };

    pc.onsignalingstatechange = () => {
      if (pc.signalingState === "stable" && needsNegotiationRef.current) {
        negotiateRef.current?.();
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("[WebRTC] connectionState changed:", pc.connectionState);
      if (pc.connectionState === "connected") {
        transportConnectedRef.current = true;
        transportDownSecondsRef.current = 0;
        webrtcAudioReceivingRef.current = true;
        stopAllSounds();
        playConnectedTone();
        // Tell the peer our camera state once the media path is up (no camera:
        // show our avatar; camera on: never keep an old "camera off").
        if (
          !videoStateAnnouncedRef.current &&
          callTypeRef.current === "video" &&
          activeCallRef.current?.id
        ) {
          videoStateAnnouncedRef.current = true;
          const cam = localStreamRef.current?.getVideoTracks()[0];
          sendCallSignalApi(activeCallRef.current.id, "video_state", {
            enabled:
              !cameraUnavailableRef.current &&
              !!cam &&
              cam.readyState === "live" &&
              cam.enabled,
          }).catch(() => {});
        }
      } else if (pc.connectionState === "failed") {
        transportConnectedRef.current = false;
        webrtcAudioReceivingRef.current = false;
        console.warn("[WebRTC] Connection failed");
      } else if (pc.connectionState === "disconnected") {
        // Often a short network blip that recovers by itself: the 1s check
        // below switches to the relay only if it lasts.
        transportConnectedRef.current = false;
        console.warn("[WebRTC] Connection interrupted");
      }
    };

    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
    }
    lastInboundBytesRef.current = 0;
    transportDownSecondsRef.current = 0;
    transportConnectedRef.current = false;
    // Assume the direct connection works. The HTTP relay (8 kHz, a quarter of a
    // second per chunk, noticeably delayed) is only used once the connection
    // has been down for 3 seconds in a row - not during every call start.
    webrtcAudioReceivingRef.current = true;
    statsIntervalRef.current = setInterval(() => {
      const curPc = peerConnectionRef.current;
      if (!curPc) return;
      if (
        persistentAudioRef.current &&
        persistentAudioRef.current.paused &&
        persistentAudioRef.current.srcObject
      ) {
        try {
          persistentAudioRef.current.play().catch(() => {});
        } catch {}
      }

      const applyTransportState = (packetsFlowing) => {
        const connected =
          curPc.connectionState === "connected" ||
          curPc.iceConnectionState === "connected" ||
          curPc.iceConnectionState === "completed";
        transportConnectedRef.current = connected;
        if (connected || packetsFlowing) {
          transportDownSecondsRef.current = 0;
        } else {
          transportDownSecondsRef.current += 1;
        }
        // While an ICE restart is in flight give it a few seconds before the relay.
        const restarting = Date.now() - iceRestartAtRef.current < 6000;
        const useRelay = transportDownSecondsRef.current >= (restarting ? 9 : 3);
        webrtcAudioReceivingRef.current = !useRelay;

        // The microphone tap for the relay runs only while the relay is in use.
        if (useRelay) {
          ensureCallAudioContext();
          if (!captureProcessorRef.current && localStreamRef.current) {
            startAudioFallbackCapture(localStreamRef.current, callId);
          }
        } else if (captureProcessorRef.current) {
          stopAudioFallbackCapture();
        }
      };

      if (typeof curPc.getStats === "function") {
        curPc
          .getStats(null)
          .then((stats) => {
            let currentBytes = 0;
            stats.forEach((report) => {
              if (
                report.type === "inbound-rtp" &&
                (report.kind === "audio" || report.mediaType === "audio")
              ) {
                currentBytes += report.bytesReceived || 0;
              }
            });
            logVideoStats(curPc, stats);
            let decoded = 0;
            stats.forEach((r) => {
              if (r.type === "inbound-rtp" && (r.kind || r.mediaType) === "video") {
                decoded += r.framesDecoded || 0;
              }
            });
            if (decoded > lastFramesDecodedRef.current) {
              lastFramesChangeAtRef.current = Date.now();
            }
            lastFramesDecodedRef.current = decoded;
            const active =
              decoded > 0 && Date.now() - lastFramesChangeAtRef.current < 2500;
            if (active !== remoteVideoActiveRef.current) {
              remoteVideoActiveRef.current = active;
              setRemoteVideoActive(active);
            }
            const flowing = currentBytes > lastInboundBytesRef.current;
            lastInboundBytesRef.current = currentBytes;
            applyTransportState(flowing);
          })
          .catch(() => applyTransportState(false));
      } else {
        applyTransportState(false);
      }
    }, 1000);

    peerConnectionRef.current = pc;
    return pc;
  }, [
    attachRemoteAudio,
    ensureCallAudioContext,
    startAudioFallbackCapture,
    stopAudioFallbackCapture,
  ]);

  /**
   * Get user media stream for audio and/or video.
   */
  const acquireMedia = useCallback(async (type) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error(
        "Trình duyệt hiện tại không hỗ trợ truy cập Microphone/Camera (yêu cầu kết nối HTTPS hoặc localhost)."
      );
    }

    const attempts = [
      {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video:
          type === "video"
            ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: "user",
              }
            : false,
      },
      {
        audio: true,
        video: type === "video",
      },
    ];

    let lastError = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (constraints.video) {
          navigator.mediaDevices
            .enumerateDevices()
            .then((devs) =>
              setCanSwitchCamera(devs.filter((d) => d.kind === "videoinput").length > 1)
            )
            .catch(() => {});
        }
        setLocalStream(stream);
        localStreamRef.current = stream;
        return stream;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error("Không thể truy cập Microphone.");
  }, []);

  /**
   * Acquire media with automatic fallback (video -> audio -> receive-only).
   */
  const acquireMediaWithFallback = useCallback(
    async (requestedType) => {
      try {
        const stream = await acquireMedia(requestedType);
        return { stream, effectiveType: requestedType };
      } catch (firstErr) {
        if (requestedType === "video") {
          try {
            const audioStream = await acquireMedia("audio");
            // Stay a video call: we still receive the other person's video.
            cameraUnavailableRef.current = true;
            setIsVideoOff(true);
            antdMessage.info(
              "Không mở được camera. Bạn vẫn nghe và xem được người kia."
            );
            return { stream: audioStream, effectiveType: "video" };
          } catch {}
        }
        console.warn(
          "[WebRTC] Proceeding without local microphone/camera (receive-only fallback):",
          firstErr?.message
        );
        antdMessage.warning(
          "Không truy cập được Microphone, bạn vẫn có thể nghe cuộc gọi."
        );
        return { stream: null, effectiveType: "audio" };
      }
    },
    [acquireMedia]
  );

  // AV1 is software-decoded on many phones and stutters; offer VP8/VP9/H.264.
  // Only the offerer sets preferences, and only to codecs this browser can both
  // send and receive (otherwise setCodecPreferences throws or the answer can
  // end up rejecting the video m-line).
  const preferCodecs = useCallback((pc) => {
    try {
      const send = RTCRtpSender.getCapabilities?.("video")?.codecs || [];
      const recv = RTCRtpReceiver.getCapabilities?.("video")?.codecs || [];
      if (!send.length || !recv.length) return;
      const key = (c) =>
        `${String(c.mimeType).toLowerCase()}|${c.clockRate}|${c.sdpFmtpLine || ""}`;
      const sendKeys = new Set(send.map(key));
      const codecs = recv.filter(
        (c) =>
          sendKeys.has(key(c)) && String(c.mimeType).toLowerCase() !== "video/av1"
      );
      if (!codecs.some((c) => String(c.mimeType).toLowerCase() === "video/vp8")) return;
      pc.getTransceivers().forEach((t) => {
        const kind = t.sender?.track?.kind || t.receiver?.track?.kind;
        if (kind === "video" && typeof t.setCodecPreferences === "function") {
          t.setCodecPreferences(codecs);
        }
      });
    } catch {}
  }, []);

  /**
   * Answering side, after setRemoteDescription: a video call keeps a video
   * m-line that can receive, with the same codec preferences as the offerer.
   */
  const prepareAnswerTransceivers = useCallback((pc) => {
    try {
      if (callTypeRef.current === "video") {
        const vids = pc
          .getTransceivers()
          .filter((t) => !t.stopped && t.receiver?.track?.kind === "video");
        if (!vids.length) {
          // The offer had no video m-line: add one and offer it once stable.
          pc.addTransceiver("video", { direction: "recvonly" });
          needsNegotiationRef.current = true;
        } else {
          vids.forEach((t) => {
            if (t.direction === "inactive") t.direction = "recvonly";
            else if (t.direction === "sendonly") t.direction = "sendrecv";
          });
        }
      }
    } catch {}
    preferCodecs(pc);
  }, [preferCodecs]);

  // isOfferer=false on the answering side: the offer creates its m-lines, and
  // receive-only transceivers added beforehand would dangle as extra m-lines.
  const attachLocalTracksOrTransceivers = useCallback((pc, stream, type, isOfferer = true) => {
    if (stream && stream.getTracks().length > 0) {
      const existingTracks = pc
        .getSenders()
        .map((s) => s.track)
        .filter(Boolean);
      stream.getTracks().forEach((track) => {
        if (track.kind === "audio") {
          track.enabled = !isMutedRef.current;
        }
        if (!existingTracks.includes(track)) {
          pc.addTrack(track, stream);
        }
      });
      try {
        pc.getTransceivers().forEach((t) => {
          if (t.sender && t.sender.track && t.direction !== "sendrecv") {
            t.direction = "sendrecv";
          }
        });
      } catch {}
    }
    if (!isOfferer) return;
    // Every kind the call needs gets an m-line even without a local track (mic
    // or camera missing): without a video m-line we could not RECEIVE video.
    const kinds = type === "video" ? ["audio", "video"] : ["audio"];
    kinds.forEach((kind) => {
      const has = pc
        .getTransceivers()
        .some((t) => (t.sender?.track?.kind || t.receiver?.track?.kind) === kind);
      if (!has) {
        try {
          pc.addTransceiver(kind, { direction: "recvonly" });
        } catch {}
      }
    });
    preferCodecs(pc);
  }, [preferCodecs]);

  /**
   * Keep the camera from using the whole uplink: on a weak connection an
   * uncapped 720p stream delays the audio packets queued behind it.
   */
  const limitVideoBitrate = useCallback((pc) => {
    try {
      pc.getSenders().forEach((sender) => {
        if (!sender.track || sender.track.kind !== "video") return;
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) return;
        params.encodings[0].maxBitrate = 900000;
        sender.setParameters(params).catch(() => {});
      });
    } catch {}
  }, []);

  const drainIceCandidates = useCallback(async (pc) => {
    while (iceCandidatesQueueRef.current.length > 0) {
      const candidate = iceCandidatesQueueRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn("[WebRTC] addIceCandidate error:", err?.message);
      }
    }
  }, []);

  /** New offer from our side (camera added mid-call); waits for a stable state. */
  const negotiate = useCallback(async (opts = {}) => {
    const pc = peerConnectionRef.current;
    const cid = activeCallRef.current?.id;
    if (!pc || !cid) return;
    if (pc.signalingState !== "stable") {
      needsNegotiationRef.current = true;
      return;
    }
    needsNegotiationRef.current = false;
    try {
      preferCodecs(pc);
      const offer = await pc.createOffer(opts.iceRestart ? { iceRestart: true } : undefined);
      offer.sdp = enhanceSdpOpus(offer.sdp);
      await pc.setLocalDescription(offer);
      limitVideoBitrate(pc);
      await sendCallSignalApi(cid, "offer", serializeSdp(pc.localDescription));
    } catch (err) {
      console.warn("[WebRTC] renegotiation failed:", err?.message);
    }
  }, [preferCodecs, limitVideoBitrate]);
  negotiateRef.current = negotiate;

  const startOutgoingRingingPhase = useCallback(() => {
    clearConnectingTimeout();
    if (callStatusRef.current === "calling") {
      callStatusRef.current = "ringingOutward";
      setCallStatus("ringingOutward");
      playOutgoingRing();

      clearRingingTimeout();
      ringingTimeoutRef.current = setTimeout(async () => {
        if (
          callStatusRef.current === "calling" ||
          callStatusRef.current === "ringingOutward"
        ) {
          console.log(
            "[WebRTC] Outgoing call timed out after 60s without answer."
          );
          antdMessage.info("Người nhận không trả lời.");
          const cur = activeCallRef.current;
          if (cur?.id) {
            try {
              await endCallApi(cur.id);
            } catch {}
          }
          cleanupCall();
        }
      }, 60000);
    }
  }, [clearConnectingTimeout, clearRingingTimeout, cleanupCall]);

  /**
   * Start an outgoing call (called from ChatHeader).
   */
  const startCall = useCallback(
    async (conversationId, type = "audio", initialConversation = null) => {
      if (!conversationId) {
        antdMessage.error("Không tìm thấy thông tin cuộc trò chuyện.");
        return;
      }

      // If running inside React Native WebView, trigger native mobile call flow
      if (typeof window !== "undefined" && window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "START_CALL",
            callType: type,
            conversationId,
          })
        );
        return;
      }

      if (callStatusRef.current !== "idle") {
        antdMessage.warning("Bạn đang có một cuộc gọi khác.");
        return;
      }

      ringingAckReceivedRef.current = false;
      processedSignalSeqRef.current = 0;

      // Immediate visual feedback so the modal opens right away with receiver name & avatar
      const receiver =
        initialConversation?.participants?.find(
          (p) => String(p.id) !== String(currentUser?.id)
        ) || initialConversation?.participants?.[0];

      const tempCall = {
        conversation_id: conversationId,
        type,
        status: "calling",
        caller: currentUser
          ? {
              id: currentUser.id,
              username: currentUser.username,
              profile_name: currentUser.profile_name || currentUser.username,
              avatar_url: currentUser.avatar_url,
            }
          : null,
        receiver: receiver
          ? {
              id: receiver.id,
              username: receiver.username,
              profile_name: receiver.profile_name || receiver.username,
              avatar_url: receiver.avatar_url,
              profile_theme: receiver.profile_theme,
            }
          : null,
      };

      activeCallRef.current = tempCall;
      setActiveCall(tempCall);
      callTypeRef.current = type;
      setCallType(type);
      callStatusRef.current = "calling";
      setCallStatus("calling");

      try {
        // Stays the requested type even without a camera/mic: we still receive
        // the other side's video and can turn our camera on later.
        await acquireMediaWithFallback(type);

        // 10s connection timeout: If callee does not acknowledge ringing within 10s
        clearConnectingTimeout();
        clearRingingTimeout();
        connectingTimeoutRef.current = setTimeout(async () => {
          if (callStatusRef.current === "calling") {
            console.log(
              "[WebRTC] Callee unreachable / connect timeout after 10s."
            );
            antdMessage.warning("Không thể kết nối đến người kia.");
            const cur = activeCallRef.current;
            if (cur?.id) {
              try {
                await endCallApi(cur.id);
              } catch {}
            }
            cleanupCall();
          }
        }, 10000);

        // Call backend API to initiate call session
        const res = await initiateCallApi(conversationId, type);
        const callData = res?.data?.call;
        // TURN logins fetched at page load may have expired: use this call's.
        if (Array.isArray(res?.data?.ice_servers) && res.data.ice_servers.length) {
          iceServersRef.current = filterDeadIceServers(res.data.ice_servers);
        }

        if (!callData) {
          throw new Error("Không nhận được dữ liệu cuộc gọi từ máy chủ.");
        }

        activeCallRef.current = callData;
        setActiveCall(callData);

        if (ringingAckReceivedRef.current) {
          startOutgoingRingingPhase();
        }
      } catch (err) {
        console.error("[startCall] error:", err);
        const errMsg =
          err?.response?.data?.message ||
          err?.message ||
          "Không thể thực hiện cuộc gọi. Vui lòng thử lại.";
        antdMessage.error(errMsg);
        cleanupCall();
      }
    },
    [
      currentUser,
      acquireMediaWithFallback,
      clearConnectingTimeout,
      clearRingingTimeout,
      startOutgoingRingingPhase,
      cleanupCall,
    ]
  );

  /**
   * Accept an incoming call.
   */
  const answerCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || callStatusRef.current !== "ringing") return;

    try {
      clearRingingTimeout();
      clearRingingRetryTimers();
      stopAllSounds();
      const requestedType = current.type || "audio";

      // 1. Acquire local media (with graceful fallback)
      ensureCallAudioContext();
      const { stream, effectiveType } =
        await acquireMediaWithFallback(requestedType);

      // 2. Create peer connection & attach tracks BEFORE calling answerCallApi
      // so we are ready the exact millisecond Caller sends the SDP offer!
      const pc = createPeerConnection(current.id);
      attachLocalTracksOrTransceivers(pc, stream, effectiveType, false);

      callStatusRef.current = "connected";
      setCallStatus("connected");
      startTimer();

      // 3. If an offer already arrived early, answer it immediately
      if (pendingOfferRef.current) {
        const earlyOffer = pendingOfferRef.current;
        pendingOfferRef.current = null;
        offerProcessedForCallRef.current = String(current.id);
        lastRemoteOfferSdpRef.current = earlyOffer?.sdp || null;
        await pc.setRemoteDescription(new RTCSessionDescription(cleanRemoteSdp(earlyOffer)));
        prepareAnswerTransceivers(pc);
        await drainIceCandidates(pc);
        const answer = await pc.createAnswer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: effectiveType === "video",
        });
        answer.sdp = enhanceSdpOpus(answer.sdp);
        await pc.setLocalDescription(answer);
        limitVideoBitrate(pc);
        await sendCallSignalApi(
          current.id,
          "answer",
          serializeSdp(pc.localDescription)
        );
      }

      // 4. Inform API that we answered (triggers .call.answered on Caller)
      const answerRes = await answerCallApi(current.id);
      if (Array.isArray(answerRes?.data?.ice_servers) && answerRes.data.ice_servers.length) {
        iceServersRef.current = filterDeadIceServers(answerRes.data.ice_servers);
      }
    } catch (err) {
      console.error("[answerCall] error:", err);
      cleanupCall();
    }
  }, [
    ensureCallAudioContext,
    acquireMediaWithFallback,
    createPeerConnection,
    attachLocalTracksOrTransceivers,
    drainIceCandidates,
    prepareAnswerTransceivers,
    limitVideoBitrate,
    clearRingingTimeout,
    clearRingingRetryTimers,
    startTimer,
    cleanupCall,
  ]);

  /**
   * Reject an incoming call.
   */
  const rejectCall = useCallback(
    async (reason = "rejected") => {
      const current = activeCallRef.current;
      if (!current) return;

      try {
        clearRingingRetryTimers();
        await rejectCallApi(current.id, reason);
      } catch (err) {
        console.warn("[rejectCall] error:", err?.message);
      } finally {
        cleanupCall();
      }
    },
    [clearRingingRetryTimers, cleanupCall]
  );

  /**
   * End an ongoing call.
   */
  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) {
      cleanupCall();
      return;
    }

    try {
      playEndTone();
      if (current.id) {
        await endCallApi(current.id);
      }
    } catch (err) {
      console.warn("[endCall] error:", err?.message);
    } finally {
      cleanupCall();
    }
  }, [cleanupCall]);

  /**
   * Toggle microphone mute.
   */
  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const audioTrack = localStreamRef.current.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMuted(!audioTrack.enabled);
    }
  }, []);

  /** A voice call becomes a video call (camera or screen added): tell the peer. */
  const markCallAsVideo = useCallback(() => {
    if (callTypeRef.current === "video") return;
    callTypeRef.current = "video";
    setCallType("video");
    const cur = activeCallRef.current;
    if (cur) {
      const updated = { ...cur, type: "video" };
      activeCallRef.current = updated;
      setActiveCall(updated);
      if (cur.id) {
        sendCallSignalApi(cur.id, "call_type", { type: "video" }).catch(() => {});
      }
    }
  }, []);

  /** Puts a new video track on the call (re-using a receive-only m-line) and renegotiates. */
  const sendNewVideoTrack = useCallback(
    async (track, stream) => {
      const pc = peerConnectionRef.current;
      if (!pc) return;
      const free = pc
        .getTransceivers()
        .find(
          (t) =>
            !t.stopped &&
            !t.sender?.track &&
            t.receiver?.track?.kind === "video" &&
            t.direction !== "stopped"
        );
      if (free) {
        await free.sender.replaceTrack(track);
        try {
          free.direction = "sendrecv";
        } catch {}
        try {
          if (stream) free.sender.setStreams?.(stream);
        } catch {}
      } else {
        pc.addTrack(track, stream || new MediaStream([track]));
      }
      await negotiate();
    },
    [negotiate]
  );

  /** Opens the camera mid-call (voice -> video, or the camera failed at the start). */
  const enableCamera = useCallback(async () => {
    let camStream;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      });
    } catch (err) {
      console.warn("[WebRTC] camera failed:", err?.name, err?.message);
      antdMessage.info(
        err?.name === "NotAllowedError"
          ? "Trình duyệt đang chặn camera. Hãy cho phép camera cho trang này rồi thử lại."
          : err?.name === "NotReadableError"
          ? "Camera đang được ứng dụng khác sử dụng."
          : "Không mở được camera."
      );
      return false;
    }
    const track = camStream.getVideoTracks()[0];
    if (!track) return false;
    const local = localStreamRef.current || new MediaStream();
    local.getVideoTracks().forEach((t) => {
      if (t.readyState === "ended") local.removeTrack(t);
    });
    local.addTrack(track);
    localStreamRef.current = local;
    setLocalStream(new MediaStream(local.getTracks()));
    cameraFacingRef.current = "user";
    cameraUnavailableRef.current = false;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devs) =>
        setCanSwitchCamera(devs.filter((d) => d.kind === "videoinput").length > 1)
      )
      .catch(() => {});
    // While sharing the screen the camera waits; it goes on air when sharing stops.
    if (screenTrackRef.current) {
      originalVideoTrackRef.current = track;
    } else {
      await sendNewVideoTrack(track, local);
    }
    return true;
  }, [sendNewVideoTrack]);

  /**
   * Toggle camera video on/off (turns a voice call into a video call).
   */
  const toggleVideo = useCallback(async () => {
    const cid = activeCallRef.current?.id;
    const camTrack = screenTrackRef.current
      ? originalVideoTrackRef.current
      : localStreamRef.current?.getVideoTracks()[0];
    if (!camTrack || camTrack.readyState === "ended") {
      markCallAsVideo();
      const ok = await enableCamera();
      if (ok) {
        setIsVideoOff(false);
        if (cid && !screenTrackRef.current) {
          sendCallSignalApi(cid, "video_state", { enabled: true }).catch(() => {});
        }
      }
      return;
    }
    camTrack.enabled = !camTrack.enabled;
    setIsVideoOff(!camTrack.enabled);
    // Camera off = no frames at all (replaceTrack(null), no renegotiation): a
    // disabled track would still send black frames the peer counts as video.
    if (!screenTrackRef.current) {
      const pc = peerConnectionRef.current;
      const sender = pc
        ?.getTransceivers()
        .find(
          (t) =>
            !t.stopped &&
            t.receiver?.track?.kind === "video" &&
            (t.sender.track === camTrack || (!t.sender.track && t.direction === "sendrecv"))
        )?.sender;
      if (sender) {
        sender.replaceTrack(camTrack.enabled ? camTrack : null).catch(() => {});
      }
    }
    // While sharing, the peer sees the screen: the camera state counts again after.
    if (cid && !screenTrackRef.current) {
      sendCallSignalApi(cid, "video_state", { enabled: camTrack.enabled }).catch(() => {});
    }
  }, [markCallAsVideo, enableCamera]);

  /**
   * Toggle screen sharing.
   */
  const stopScreenShare = useCallback(() => {
    const pc = peerConnectionRef.current;
    const screenTrack = screenTrackRef.current;
    screenTrackRef.current = null;
    if (screenTrack) {
      screenTrack.onended = null;
      try {
        screenTrack.stop(); // turns the browser's "sharing" indicator off
      } catch {}
    }
    const camera = originalVideoTrackRef.current;
    const sender = pc?.getSenders().find((s) => s.track === screenTrack);
    if (sender) {
      // Back to the camera (or to nothing when the call has no camera).
      sender.replaceTrack(camera || null).catch(() => {});
    }
    originalVideoTrackRef.current = null;
    setIsScreenSharing(false);
    setScreenStream(null);
    const cid = activeCallRef.current?.id;
    if (cid) {
      sendCallSignalApi(cid, "video_state", {
        enabled: !!camera && camera.readyState === "live" && camera.enabled,
      }).catch(() => {});
    }
  }, []);

  const toggleScreenShare = useCallback(async () => {
    const pc = peerConnectionRef.current;
    if (!pc) return;

    if (screenTrackRef.current) {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      antdMessage.info("Trình duyệt này không hỗ trợ chia sẻ màn hình.");
      return;
    }
    const sender = pc
      .getSenders()
      .find((s) => s.track && s.track.kind === "video");

    try {
      const shared = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" },
        audio: false,
      });
      const screenTrack = shared.getVideoTracks()[0];
      if (sender) {
        originalVideoTrackRef.current = sender.track;
        await sender.replaceTrack(screenTrack);
      } else {
        // No camera on the call (voice call, or camera failed): add the
        // screen as a new video track and renegotiate.
        originalVideoTrackRef.current = null;
        markCallAsVideo();
        await sendNewVideoTrack(screenTrack, localStreamRef.current);
      }
      screenTrackRef.current = screenTrack;
      // The browser's own "Stop sharing" button ends the track.
      screenTrack.onended = () => stopScreenShare();
      setIsScreenSharing(true);
      setScreenStream(new MediaStream([screenTrack]));
      const cid = activeCallRef.current?.id;
      if (cid) {
        sendCallSignalApi(cid, "video_state", { enabled: true }).catch(() => {});
      }
    } catch (err) {
      console.warn("[WebRTC] Screen share cancelled or failed:", err);
    }
  }, [stopScreenShare, markCallAsVideo, sendNewVideoTrack]);

  /**
   * Toggle minimizing the active call window to Picture-in-Picture.
   */
  /** Swap front/back camera without renegotiating: replaceTrack on the video sender. */
  const switchCamera = useCallback(async () => {
    const pc = peerConnectionRef.current;
    const local = localStreamRef.current;
    const oldTrack = local?.getVideoTracks()[0];
    if (!pc || !oldTrack || screenTrackRef.current) return;
    const next = cameraFacingRef.current === "user" ? "environment" : "user";
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: next },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      const newTrack = s.getVideoTracks()[0];
      newTrack.enabled = oldTrack.enabled;
      const sender = pc.getSenders().find((x) => x.track === oldTrack);
      if (sender) await sender.replaceTrack(newTrack);
      local.removeTrack(oldTrack);
      oldTrack.stop();
      local.addTrack(newTrack);
      cameraFacingRef.current = next;
      setLocalStream(new MediaStream(local.getTracks()));
    } catch (err) {
      console.warn("[WebRTC] switch camera failed:", err);
      antdMessage.info("Không đổi được camera.");
    }
  }, []);

  const toggleMinimize = useCallback(() => {
    setIsMinimized((prev) => !prev);
  }, []);

  // --- Realtime WebSocket Event Handlers ---

  /**
   * When caller receives '.call.answered':
   * Caller initiates the WebRTC offer.
   */
  const handleCallAnswered = useCallback(
    async (data) => {
      const callData = data?.call;
      if (!callData) return;

      const current = activeCallRef.current;
      if (
        !current ||
        (current.id && String(current.id) !== String(callData.id))
      ) {
        return;
      }

      // If we are the callee (already answered), ignore our own answered broadcast
      if (String(callData.caller?.id) !== String(currentUser?.id)) {
        return;
      }

      // Deduplicate in case received on both userChannel, conversationChannel, and HTTP sync
      if (offerCreatedForCallRef.current === String(callData.id)) {
        return;
      }
      offerCreatedForCallRef.current = String(callData.id);

      console.log("[WebRTC] Callee answered the call. Creating offer...");
      clearConnectingTimeout();
      clearRingingTimeout();
      stopAllSounds();

      try {
        ensureCallAudioContext();
        const pc = createPeerConnection(callData.id);

        attachLocalTracksOrTransceivers(
          pc,
          localStreamRef.current,
          callTypeRef.current
        );

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: callTypeRef.current === "video",
        });
        offer.sdp = enhanceSdpOpus(offer.sdp);
        await pc.setLocalDescription(offer);
        limitVideoBitrate(pc);

        await sendCallSignalApi(
          callData.id,
          "offer",
          serializeSdp(pc.localDescription)
        );

        callStatusRef.current = "connected";
        setCallStatus("connected");
        startTimer();
      } catch (err) {
        console.error("[WebRTC] Error creating offer:", err);
        cleanupCall();
      }
    },
    [
      currentUser?.id,
      clearConnectingTimeout,
      clearRingingTimeout,
      ensureCallAudioContext,
      createPeerConnection,
      attachLocalTracksOrTransceivers,
      limitVideoBitrate,
      startTimer,
      cleanupCall,
    ]
  );

  /**
   * When someone rejects or declines a call.
   */
  const handleCallRejected = useCallback(
    (data) => {
      const current = activeCallRef.current;
      if (
        !current ||
        (current.id && String(current.id) !== String(data?.call_id))
      ) {
        return;
      }

      stopAllSounds();
      playEndTone();

      if (data?.reason === "busy") {
        antdMessage.info("Người nhận hiện đang bận.");
      } else {
        antdMessage.info("Cuộc gọi đã bị từ chối.");
      }
      cleanupCall();
    },
    [cleanupCall]
  );

  /**
   * When a call ends.
   */
  const handleCallEnded = useCallback(
    (data) => {
      const callData = data?.call;
      const current = activeCallRef.current;
      if (
        !current ||
        (current.id && callData && String(current.id) !== String(callData.id))
      ) {
        return;
      }

      stopAllSounds();
      playEndTone();
      antdMessage.info("Cuộc gọi đã kết thúc.");
      cleanupCall();
    },
    [cleanupCall]
  );

  /** The other side turned the call into a video call: switch our screen to video. */
  const applyRemoteVideoUpgrade = useCallback(() => {
    if (callTypeRef.current === "video") return;
    const cur = activeCallRef.current;
    if (!cur) return;
    callTypeRef.current = "video";
    setCallType("video");
    const updated = { ...cur, type: "video" };
    activeCallRef.current = updated;
    setActiveCall(updated);
    const cam = localStreamRef.current?.getVideoTracks()[0];
    if (!cam || cam.readyState !== "live") setIsVideoOff(true);
  }, []);

  /**
   * Process WebRTC signaling packets (Offer, Answer, ICE Candidates, Chunked SDP).
   */
  const handleCallSignaled = useCallback(
    async (data) => {
      const current = activeCallRef.current;
      if (!current) return;
      if (
        current.id &&
        data?.call_id &&
        String(current.id) !== String(data.call_id)
      ) {
        return;
      }
      if (
        data?.conversation_id &&
        current.conversation_id &&
        String(data.conversation_id) !== String(current.conversation_id)
      ) {
        return;
      }
      if (String(data?.sender_id) === String(currentUser?.id)) return;

      const pc = peerConnectionRef.current;
      let { type, payload } = data;
      const callIdKey = String(data?.call_id || current.id || "");

      try {
        if (type === "sdp_chunk" && payload) {
          const {
            chunk_group_id,
            chunk_index,
            total_chunks,
            original_type,
            chunk,
          } = payload;
          if (!chunk_group_id || typeof chunk_index !== "number") return;
          if (!sdpChunksBufferRef.current[chunk_group_id]) {
            sdpChunksBufferRef.current[chunk_group_id] = {
              total: total_chunks,
              parts: {},
            };
          }
          sdpChunksBufferRef.current[chunk_group_id].parts[chunk_index] = chunk;
          const group = sdpChunksBufferRef.current[chunk_group_id];
          if (Object.keys(group.parts).length < group.total) {
            return;
          }
          let fullJson = "";
          for (let i = 0; i < group.total; i++) {
            fullJson += group.parts[i] || "";
          }
          delete sdpChunksBufferRef.current[chunk_group_id];
          type = original_type;
          payload = JSON.parse(fullJson);
        }

        if (type === "video_state") {
          const seq = Number(data?.seq || 0);
          if (seq && seq <= lastVideoStateSeqRef.current) return;
          if (seq) lastVideoStateSeqRef.current = seq;
          setRemoteVideoOff(payload?.enabled === false);
          return;
        }
        if (type === "call_type") {
          if (payload?.type === "video") applyRemoteVideoUpgrade();
          return;
        }
        if (type === "ringing") {
          console.log("[WebRTC] Callee received call and started ringing.");
          ringingAckReceivedRef.current = true;
          if (callStatusRef.current === "calling") {
            startOutgoingRingingPhase();
          }
          return;
        } else if (type === "offer") {
          if (payload?.sdp && lastRemoteOfferSdpRef.current === payload.sdp) {
            return;
          }
          console.log("[WebRTC] Received remote offer.");
          if (!pc) {
            pendingOfferRef.current = payload;
            return;
          }
          if (pc.signalingState === "have-local-offer") {
            // Both sides offered at once: the caller wins, the callee rolls
            // back its own offer and offers again once this one is answered.
            const amCaller =
              String(current.caller?.id ?? current.caller_id) === String(currentUser?.id);
            if (amCaller) return;
            try {
              await pc.setLocalDescription({ type: "rollback" });
              needsNegotiationRef.current = true;
            } catch {
              return;
            }
          }

          lastRemoteOfferSdpRef.current = payload?.sdp || null;
          offerProcessedForCallRef.current = callIdKey;
          await pc.setRemoteDescription(new RTCSessionDescription(cleanRemoteSdp(payload)));
          prepareAnswerTransceivers(pc);
          await drainIceCandidates(pc);

          const answer = await pc.createAnswer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: callTypeRef.current === "video",
          });
          answer.sdp = enhanceSdpOpus(answer.sdp);
          await pc.setLocalDescription(answer);
          limitVideoBitrate(pc);

          await sendCallSignalApi(
            current.id || data.call_id,
            "answer",
            serializeSdp(pc.localDescription)
          );
        } else if (type === "answer") {
          if (payload?.sdp && lastRemoteAnswerSdpRef.current === payload.sdp) {
            return;
          }
          if (!pc) return;
          if (pc.signalingState !== "have-local-offer") return;

          lastRemoteAnswerSdpRef.current = payload?.sdp || null;
          answerProcessedForCallRef.current = callIdKey;
          console.log(
            "[WebRTC] Received remote answer. Setting remote description..."
          );

          await pc.setRemoteDescription(new RTCSessionDescription(cleanRemoteSdp(payload)));
          await drainIceCandidates(pc);
        } else if (type === "candidate") {
          const normCand = serializeCandidate(payload);
          if (!normCand || !normCand.candidate) return;
          const candKey = normCand.candidate;
          if (processedCandidatesSetRef.current.has(candKey)) return;
          processedCandidatesSetRef.current.add(candKey);

          if (pc && pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(normCand));
            } catch {}
          } else {
            iceCandidatesQueueRef.current.push(normCand);
          }
        } else if (type === "audio_chunk" && payload) {
          playIncomingAudioChunk(payload);
        }
      } catch (err) {
        console.error("[WebRTC] Signaling handling error:", err);
      }
    },
    [
      currentUser?.id,
      startOutgoingRingingPhase,
      drainIceCandidates,
      prepareAnswerTransceivers,
      limitVideoBitrate,
      playIncomingAudioChunk,
      applyRemoteVideoUpgrade,
    ]
  );

  /**
   * Handle incoming call notification from user's private channel.
   */
  const handleIncomingCall = useCallback(
    (data) => {
      const callData = data?.call;
      if (!callData) return;

      // Don't ring if we are the caller
      if (String(callData?.caller?.id) === String(currentUser?.id)) return;

      // If running inside React Native WebView, let native mobile CallContext handle incoming calls
      if (typeof window !== "undefined" && window.ReactNativeWebView) {
        return;
      }

      if (callStatusRef.current !== "idle") {
        if (String(activeCallRef.current?.id) !== String(callData.id)) {
          rejectCallApi(callData.id, "busy").catch(() => {});
        }
        return;
      }

      console.log("[WebRTC] Incoming call received:", callData);
      processedSignalSeqRef.current = 0;
      activeCallRef.current = callData;
      setActiveCall(callData);
      callTypeRef.current = callData.type || "audio";
      setCallType(callData.type || "audio");
      callStatusRef.current = "ringing";
      setCallStatus("ringing");

      // Acknowledge to caller immediately + retry at 1.5s & 3.5s so Caller never misses it
      sendCallSignalApi(callData.id, "ringing", {}).catch(() => {});
      clearRingingRetryTimers();
      ringingRetryTimersRef.current = [
        setTimeout(() => {
          if (
            callStatusRef.current === "ringing" &&
            String(activeCallRef.current?.id) === String(callData.id)
          ) {
            sendCallSignalApi(callData.id, "ringing", {}).catch(() => {});
          }
        }, 1500),
        setTimeout(() => {
          if (
            callStatusRef.current === "ringing" &&
            String(activeCallRef.current?.id) === String(callData.id)
          ) {
            sendCallSignalApi(callData.id, "ringing", {}).catch(() => {});
          }
        }, 3500),
      ];

      // Start incoming ringtone
      playIncomingRing();

      // Auto-disconnect callee after 60s if not answered
      clearRingingTimeout();
      ringingTimeoutRef.current = setTimeout(async () => {
        if (activeCallRef.current && callStatusRef.current === "ringing") {
          console.log("[WebRTC] Incoming call ringing timed out after 60s.");
          try {
            await rejectCallApi(callData.id, "missed");
          } catch {}
          cleanupCall();
        }
      }, 60000);
    },
    [
      currentUser?.id,
      clearRingingRetryTimers,
      clearRingingTimeout,
      cleanupCall,
    ]
  );

  // Continuous HTTP signal & call state sync while a call is active
  // (guarantees 100% signal delivery even if WebSocket drops or SDP exceeds Reverb limits)
  useEffect(() => {
    if (!loggedIn || callStatus === "idle") return;

    let cancelled = false;
    const syncCallSignals = async () => {
      const cur = activeCallRef.current;
      if (!cur?.id || cancelled) return;

      try {
        const res = await getActiveCall(cur.id, processedSignalSeqRef.current);
        if (cancelled) return;
        const remoteCall = res?.data?.call;
        const signals = res?.data?.signals;
        const audioChunks = res?.data?.audio_chunks;

        if (Array.isArray(signals)) {
          for (const sig of signals) {
            if (sig.seq && sig.seq > processedSignalSeqRef.current) {
              processedSignalSeqRef.current = sig.seq;
            }
            if (String(sig.sender_id) !== String(currentUser?.id)) {
              await handleCallSignaled(sig);
            }
          }
        }

        if (Array.isArray(audioChunks)) {
          for (const chunk of audioChunks) {
            if (chunk.aseq && chunk.aseq <= processedAudioSeqRef.current) {
              continue;
            }
            if (chunk.aseq) {
              processedAudioSeqRef.current = chunk.aseq;
            }
            if (
              String(chunk.sender_id) !== String(currentUser?.id) &&
              chunk.payload
            ) {
              playIncomingAudioChunk(chunk.payload, chunk.aseq);
            }
          }
        }

        if (remoteCall && String(remoteCall.id) === String(cur.id)) {
          if (remoteCall.type === "video" && callStatusRef.current === "connected") {
            applyRemoteVideoUpgrade();
          }
          if (
            remoteCall.status === "accepted" &&
            String(remoteCall.caller?.id) === String(currentUser?.id)
          ) {
            await handleCallAnswered({ call: remoteCall });
          } else if (
            remoteCall.status === "rejected" ||
            remoteCall.status === "busy"
          ) {
            handleCallRejected({
              call_id: remoteCall.id,
              reason: remoteCall.end_reason || remoteCall.status,
            });
          } else if (
            remoteCall.status === "ended" ||
            remoteCall.status === "cancelled" ||
            remoteCall.status === "missed"
          ) {
            handleCallEnded({ call: remoteCall });
          }
        }
      } catch {}
    };

    // Poll fast while the call is being set up or runs on the relay; once the
    // direct connection is up the poll only watches for the call ending, so it
    // slows down and stops competing with the audio for the connection.
    let timer = null;
    const loop = async () => {
      await syncCallSignals();
      if (cancelled) return;
      const settled =
        callStatusRef.current === "connected" && transportConnectedRef.current;
      timer = setTimeout(loop, settled ? 5000 : 1200);
    };
    loop();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    loggedIn,
    callStatus,
    activeCall?.id,
    currentUser?.id,
    handleCallSignaled,
    playIncomingAudioChunk,
    handleCallAnswered,
    handleCallRejected,
    handleCallEnded,
    applyRemoteVideoUpgrade,
  ]);

  const checkActiveCalls = useCallback(async () => {
    if (!loggedIn || callStatusRef.current !== "idle") return;
    try {
      const res = await getActiveCall();
      const call = res?.data?.call;
      if (
        call &&
        call.status === "ringing" &&
        String(call.caller?.id) !== String(currentUser?.id)
      ) {
        handleIncomingCall({ call });
      }
    } catch {}
  }, [loggedIn, currentUser?.id, handleIncomingCall]);

  // Hook Echo reconnection and window online/visibility to recover incoming calls
  useEffect(() => {
    if (!loggedIn) return;

    checkActiveCalls();

    const echo = getEcho();
    const handleConnected = () => {
      checkActiveCalls();
    };

    if (echo?.connector?.pusher?.connection) {
      echo.connector.pusher.connection.bind("connected", handleConnected);
    }

    const handleOnline = () => checkActiveCalls();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkActiveCalls();
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (echo?.connector?.pusher?.connection) {
        echo.connector.pusher.connection.unbind("connected", handleConnected);
      }
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loggedIn, checkActiveCalls]);

  // Subscribe to user's personal private channel for incoming calls & direct signaling
  useEffect(() => {
    if (!loggedIn || !currentUser?.id) return;

    const echo = getEcho();
    if (!echo) return;

    const userChannel = echo.private(`App.Models.User.${currentUser.id}`);
    userChannel
      .listen(".call.initiated", handleIncomingCall)
      .listen(".call.answered", handleCallAnswered)
      .listen(".call.rejected", handleCallRejected)
      .listen(".call.ended", handleCallEnded)
      .listen(".call.signaled", handleCallSignaled);

    return () => {
      userChannel
        .stopListening(".call.initiated")
        .stopListening(".call.answered")
        .stopListening(".call.rejected")
        .stopListening(".call.ended")
        .stopListening(".call.signaled");
    };
  }, [
    loggedIn,
    currentUser?.id,
    handleIncomingCall,
    handleCallAnswered,
    handleCallRejected,
    handleCallEnded,
    handleCallSignaled,
  ]);

  // Subscribe to active call's conversation presence channel for call signaling and lifecycle
  useEffect(() => {
    if (!loggedIn || !activeCall?.conversation_id) return;

    const echo = getEcho();
    if (!echo) return;

    const conversationChannel = echo.join(`chat.${activeCall.conversation_id}`);

    conversationChannel
      .listen(".call.answered", handleCallAnswered)
      .listen(".call.rejected", handleCallRejected)
      .listen(".call.ended", handleCallEnded)
      .listen(".call.signaled", handleCallSignaled);

    return () => {
      conversationChannel
        .stopListening(".call.answered")
        .stopListening(".call.rejected")
        .stopListening(".call.ended")
        .stopListening(".call.signaled");
    };
  }, [
    loggedIn,
    activeCall?.conversation_id,
    handleCallAnswered,
    handleCallRejected,
    handleCallEnded,
    handleCallSignaled,
  ]);

  // Cleanup on unmount or logout
  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  const value = {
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
    startCall,
    answerCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleVideo,
    toggleScreenShare,
    switchCamera,
    canSwitchCamera,
    toggleMinimize,
  };

  return (
    <CallContext.Provider value={value}>
      {children}
      <audio
        ref={persistentAudioRef}
        autoPlay
        playsInline
        style={{
          position: "fixed",
          top: -9999,
          left: -9999,
          width: 1,
          height: 1,
          opacity: 0.01,
          pointerEvents: "none",
        }}
      />
    </CallContext.Provider>
  );
};

export default CallProvider;
