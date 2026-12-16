import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { db } from '../firebase';
import {
  collection,
  doc,
  getDoc,
  updateDoc,
  addDoc,
  onSnapshot,
  query,
  where,
  arrayUnion,
  serverTimestamp
} from 'firebase/firestore';
import { useChat } from './ChatContext';

const CallContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const useCall = () => useContext(CallContext);

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

const formatCallDuration = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const CallProvider = ({ children }) => {
  const { user } = useChat();
  const [activeCall, setActiveCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const unsubCallRef = useRef(null);
  const durationTimerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const ringtoneIntervalRef = useRef(null);
  const processedIceRef = useRef(new Set());
  const activeCallRef = useRef(null);
  const durationRef = useRef(0);
  const handledCallIdsRef = useRef(new Set());

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const stopRingtone = useCallback(() => {
    if (ringtoneIntervalRef.current) {
      clearInterval(ringtoneIntervalRef.current);
      ringtoneIntervalRef.current = null;
    }
  }, []);

  const startRingtone = useCallback(() => {
    stopRingtone();
    const playBeep = () => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.46);
      } catch {
        // Ignore if audio is blocked prior to user gesture
      }
    };
    playBeep();
    ringtoneIntervalRef.current = setInterval(playBeep, 2000);
  }, [stopRingtone]);

  const cleanupCall = useCallback((clearStateDelay = 0) => {
    stopRingtone();

    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (unsubCallRef.current) {
      unsubCallRef.current();
      unsubCallRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
      localStreamRef.current = null;
    }

    processedIceRef.current = new Set();
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setCallDuration(0);
    durationRef.current = 0;

    if (clearStateDelay > 0) {
      setTimeout(() => {
        setActiveCall(null);
      }, clearStateDelay);
    } else {
      setActiveCall(null);
    }
  }, [stopRingtone]);

  const startDurationTimer = useCallback(() => {
    if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    durationRef.current = 0;
    setCallDuration(0);
    durationTimerRef.current = setInterval(() => {
      durationRef.current += 1;
      setCallDuration(durationRef.current);
    }, 1000);
  }, []);

  const logCallEvent = useCallback(async (callInfo, summaryText) => {
    if (!callInfo?.conversationId || !user?._id || !db) return;
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: callInfo.conversationId,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: summaryText,
        createdAt: serverTimestamp(),
        status: 'sent'
      });
      await updateDoc(doc(db, 'conversations', callInfo.conversationId), {
        lastMessage: {
          text: summaryText,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Failed to log call message:', err);
    }
  }, [user?._id, user?.username, user?.avatar]);

  const addIceCandidatesList = useCallback(async (pc, candidates = []) => {
    if (!pc.currentRemoteDescription) return;
    for (const c of candidates) {
      const key = `${c.candidate}|${c.sdpMid}|${c.sdpMLineIndex}`;
      if (!processedIceRef.current.has(key)) {
        processedIceRef.current.add(key);
        try {
          await pc.addIceCandidate(new RTCIceCandidate(c));
        } catch (err) {
          console.warn('ICE add error:', err);
        }
      }
    }
  }, []);

  // Listen for incoming calls via conversations the user participates in
  useEffect(() => {
    if (!user?._id || !db) return;

    const q = query(collection(db, 'conversations'), where('participantIds', 'array-contains', user._id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added' || change.type === 'modified') {
          const convData = change.doc.data();
          const call = convData?.activeCall;
          if (!call || !call.callId) return;

          const isFresh = Math.abs(Date.now() - (call.startedAtMs || 0)) < 90_000;
          if (
            call.calleeId === user._id &&
            call.status === 'ringing' &&
            isFresh &&
            !activeCallRef.current &&
            !handledCallIdsRef.current.has(call.callId)
          ) {
            handledCallIdsRef.current.add(call.callId);
            setActiveCall({
              callId: call.callId,
              conversationId: change.doc.id,
              callType: call.callType || 'audio',
              direction: 'incoming',
              status: 'ringing',
              peer: {
                _id: call.callerId,
                username: call.callerName || 'Cosmify User',
                avatar: call.callerAvatar
              }
            });
            startRingtone();

            // Watch if caller cancels before we answer
            unsubCallRef.current = onSnapshot(doc(db, 'conversations', change.doc.id), (snap) => {
              const latestCall = snap.data()?.activeCall;
              if (!latestCall || latestCall.callId !== call.callId) return;
              if (['ended', 'missed'].includes(latestCall.status)) {
                cleanupCall(0);
              }
            });
          }
        }
      });
    }, (err) => {
      console.error('Incoming call listener error:', err);
    });

    return () => unsubscribe();
  }, [user?._id, startRingtone, cleanupCall]);

  useEffect(() => {
    return () => cleanupCall(0);
  }, [cleanupCall]);

  const startCall = useCallback(async ({ conversationId, peer, callType = 'audio' }) => {
    if (!user?._id || !peer?._id || !conversationId || activeCallRef.current) return;

    const callId = `${user._id}_${peer._id}_${Date.now()}`;
    const callInfo = {
      callId,
      conversationId,
      callType,
      direction: 'outgoing',
      status: 'calling',
      peer
    };
    setActiveCall(callInfo);

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera & mic require HTTPS (or enable chrome://flags/#unsafely-treat-insecure-origin-as-secure for this IP).');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video'
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remote.addTrack(track);
        });
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      const convRef = doc(db, 'conversations', conversationId);

      const offerDescription = await pc.createOffer();
      await pc.setLocalDescription(offerDescription);

      await updateDoc(convRef, {
        activeCall: {
          callId,
          callerId: user._id,
          callerName: user.username || 'User',
          callerAvatar: user.avatar || '',
          calleeId: peer._id,
          calleeName: peer.username || 'User',
          calleeAvatar: peer.avatar || '',
          callType,
          status: 'ringing',
          offer: {
            type: offerDescription.type,
            sdp: offerDescription.sdp
          },
          offerCandidates: [],
          answerCandidates: [],
          startedAtMs: Date.now()
        }
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          updateDoc(convRef, {
            'activeCall.offerCandidates': arrayUnion(event.candidate.toJSON())
          }).catch(console.error);
        }
      };

      setActiveCall(prev => prev ? { ...prev, status: 'ringing' } : null);

      unsubCallRef.current = onSnapshot(convRef, async (snapshot) => {
        const call = snapshot.data()?.activeCall;
        if (!call || call.callId !== callId) return;

        if (call.answer && !pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(call.answer));
          await addIceCandidatesList(pc, call.answerCandidates);
          if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
          setActiveCall(prev => prev ? { ...prev, status: 'connected' } : null);
          startDurationTimer();
        } else if (pc.currentRemoteDescription && call.answerCandidates?.length) {
          await addIceCandidatesList(pc, call.answerCandidates);
        }

        if (call.status === 'declined') {
          setActiveCall(prev => prev ? { ...prev, status: 'declined' } : null);
          cleanupCall(1200);
        } else if (call.status === 'ended') {
          setActiveCall(prev => prev ? { ...prev, status: 'ended' } : null);
          cleanupCall(800);
        }
      });

      ringTimeoutRef.current = setTimeout(async () => {
        if (activeCallRef.current?.status === 'ringing') {
          await updateDoc(convRef, { 'activeCall.status': 'missed' }).catch(() => {});
          const icon = callType === 'video' ? '📹' : '📞';
          await logCallEvent(callInfo, `${icon} Missed ${callType} call`);
          setActiveCall(prev => prev ? { ...prev, status: 'missed' } : null);
          cleanupCall(1200);
        }
      }, 45_000);
    } catch (err) {
      console.error('Failed to start call:', err);
      setActiveCall(prev => prev ? {
        ...prev,
        status: 'failed',
        error: err?.name === 'NotAllowedError'
          ? 'Camera or microphone permission denied.'
          : (err?.message || 'Could not start call.')
      } : null);
      cleanupCall(2400);
    }
  }, [user?._id, user?.username, user?.avatar, addIceCandidatesList, startDurationTimer, cleanupCall, logCallEvent]);

  const acceptCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || current.direction !== 'incoming') return;

    stopRingtone();
    if (unsubCallRef.current) {
      unsubCallRef.current();
      unsubCallRef.current = null;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera & mic require HTTPS (or enable chrome://flags/#unsafely-treat-insecure-origin-as-secure for this IP).');
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: current.callType === 'video'
        });
      } catch (mediaErr) {
        // Fallback to audio-only if camera is busy (e.g. testing two tabs on the same PC)
        if (current.callType === 'video' && (mediaErr?.name === 'NotReadableError' || mediaErr?.name === 'OverconstrainedError')) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } else {
          throw mediaErr;
        }
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remote.addTrack(track);
        });
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      const convRef = doc(db, 'conversations', current.conversationId);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          updateDoc(convRef, {
            'activeCall.answerCandidates': arrayUnion(event.candidate.toJSON())
          }).catch(console.error);
        }
      };

      const convSnap = await getDoc(convRef);
      const callData = convSnap.data()?.activeCall;
      if (!callData?.offer || callData.callId !== current.callId) {
        cleanupCall(0);
        return;
      }

      await pc.setRemoteDescription(new RTCSessionDescription(callData.offer));
      await addIceCandidatesList(pc, callData.offerCandidates);

      const answerDescription = await pc.createAnswer();
      await pc.setLocalDescription(answerDescription);

      await updateDoc(convRef, {
        'activeCall.answer': {
          type: answerDescription.type,
          sdp: answerDescription.sdp
        },
        'activeCall.status': 'connected'
      });

      setActiveCall(prev => prev ? { ...prev, status: 'connected' } : null);
      startDurationTimer();

      unsubCallRef.current = onSnapshot(convRef, async (snapshot) => {
        const latestCall = snapshot.data()?.activeCall;
        if (!latestCall || latestCall.callId !== current.callId) return;

        if (latestCall.offerCandidates?.length) {
          await addIceCandidatesList(pc, latestCall.offerCandidates);
        }
        if (latestCall.status === 'ended' || latestCall.status === 'missed') {
          setActiveCall(prev => prev ? { ...prev, status: 'ended' } : null);
          cleanupCall(800);
        }
      });
    } catch (err) {
      console.error('Accept call failed:', err);
      setActiveCall(prev => prev ? {
        ...prev,
        status: 'failed',
        error: err?.name === 'NotAllowedError'
          ? 'Camera or microphone permission denied.'
          : (err?.message || 'Could not connect call.')
      } : null);
      cleanupCall(2200);
    }
  }, [stopRingtone, addIceCandidatesList, startDurationTimer, cleanupCall]);

  const declineCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    stopRingtone();
    try {
      await updateDoc(doc(db, 'conversations', current.conversationId), {
        'activeCall.status': 'declined'
      });
    } catch (err) {
      console.error('Decline error:', err);
    }
    cleanupCall(0);
  }, [stopRingtone, cleanupCall]);

  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;

    const wasConnected = current.status === 'connected';
    const secs = durationRef.current;

    try {
      await updateDoc(doc(db, 'conversations', current.conversationId), {
        'activeCall.status': wasConnected ? 'ended' : 'missed'
      });
    } catch (err) {
      console.error('End call update error:', err);
    }

    if (current.direction === 'outgoing' && current.status !== 'failed') {
      const icon = current.callType === 'video' ? '📹' : '📞';
      const label = current.callType === 'video' ? 'Video call' : 'Voice call';
      const summary = wasConnected
        ? `${icon} ${label} · ${formatCallDuration(secs)}`
        : `${icon} Cancelled ${current.callType} call`;
      await logCallEvent(current, summary);
    }

    cleanupCall(0);
  }, [cleanupCall, logCallEvent]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isMuted;
    stream.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setIsMuted(next);
  }, [isMuted]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isCameraOff;
    stream.getVideoTracks().forEach((t) => { t.enabled = !next; });
    setIsCameraOff(next);
  }, [isCameraOff]);

  return (
    <CallContext.Provider
      value={{
        activeCall,
        localStream,
        remoteStream,
        isMuted,
        isCameraOff,
        callDuration,
        startCall,
        acceptCall,
        declineCall,
        endCall,
        toggleMute,
        toggleCamera
      }}
    >
      {children}
    </CallContext.Provider>
  );
};
