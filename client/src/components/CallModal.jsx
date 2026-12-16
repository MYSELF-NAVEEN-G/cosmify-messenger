import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { useCall } from '../context/CallContext';

const formatDuration = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
};

const CallModal = () => {
  const {
    activeCall,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    callDuration,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    toggleCamera
  } = useCall();

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  if (!activeCall) return null;

  const isVideo = activeCall.callType === 'video';
  const isIncomingRinging = activeCall.direction === 'incoming' && activeCall.status === 'ringing';
  const isConnected = activeCall.status === 'connected';

  const statusText =
    activeCall.error ||
    (activeCall.status === 'calling'
      ? 'Connecting...'
      : activeCall.status === 'ringing'
      ? (activeCall.direction === 'incoming' ? `Incoming ${isVideo ? 'Video' : 'Voice'} Call` : 'Ringing...')
      : activeCall.status === 'connected'
      ? formatDuration(callDuration)
      : activeCall.status === 'declined'
      ? 'Call Declined'
      : activeCall.status === 'missed'
      ? 'No Answer'
      : activeCall.status === 'failed'
      ? 'Call Failed'
      : 'Call Ended');

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-xl flex items-center justify-center p-4"
      >
        {/* Hidden audio element for voice calls or audio track playback */}
        <audio ref={remoteAudioRef} autoPlay className="hidden" />

        <motion.div
          initial={{ scale: 0.92, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.92, y: 20 }}
          className={`relative w-full ${isVideo ? 'max-w-3xl h-[82vh]' : 'max-w-sm'} rounded-[36px] bg-neo-surface border border-neo-border shadow-2xl overflow-hidden flex flex-col justify-between`}
        >
          {/* Remote Video Stream (if video call & connected) */}
          {isVideo && (
            <div className="absolute inset-0 bg-black">
              {remoteStream && isConnected ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-black/60 to-neo-bg" />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80 pointer-events-none" />
            </div>
          )}

          {/* Local PiP Video */}
          {isVideo && localStream && (
            <div className="absolute top-5 right-5 z-20 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl bg-black">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${isCameraOff ? 'opacity-0' : ''}`}
              />
              {isCameraOff && (
                <div className="absolute inset-0 flex items-center justify-center bg-neo-surface text-neo-text-dim">
                  <VideoOff size={22} />
                </div>
              )}
            </div>
          )}

          {/* Caller / Peer Header */}
          <div className="relative z-10 flex flex-col items-center text-center pt-10 pb-6 px-6">
            {(!isVideo || !isConnected) && (
              <div className="relative mb-5">
                {activeCall.status === 'ringing' && (
                  <span className="absolute inset-0 rounded-full bg-neo-primary/30 animate-ping" />
                )}
                <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-neo-primary shadow-xl relative z-10 bg-neo-bg">
                  <img
                    src={activeCall.peer?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${activeCall.peer?.username || 'user'}`}
                    alt={activeCall.peer?.username}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            <h3 className={`text-2xl font-black tracking-tight ${isVideo ? 'text-white' : 'text-neo-text'}`}>
              {activeCall.peer?.username || 'Cosmify User'}
            </h3>
            <p className={`mt-1.5 text-xs font-bold uppercase tracking-[0.2em] ${
              activeCall.status === 'failed' || activeCall.status === 'declined'
                ? 'text-neo-pink'
                : isConnected
                ? 'text-neo-primary font-mono text-sm'
                : isVideo
                ? 'text-white/75'
                : 'text-neo-text-dim'
            }`}>
              {statusText}
            </p>
          </div>

          {/* Controls */}
          <div className="relative z-10 p-8 flex items-center justify-center gap-5">
            {isIncomingRinging ? (
              <>
                <button
                  type="button"
                  onClick={declineCall}
                  className="w-16 h-16 rounded-full bg-neo-pink text-white flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform"
                  title="Decline"
                >
                  <PhoneOff size={26} />
                </button>
                <button
                  type="button"
                  onClick={acceptCall}
                  className="w-16 h-16 rounded-full bg-neo-primary text-black flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform animate-bounce"
                  title="Accept"
                >
                  {isVideo ? <Video size={26} /> : <Phone size={26} />}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all ${
                    isMuted
                      ? 'bg-white text-black border-white'
                      : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                  }`}
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
                </button>

                {isVideo && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all ${
                      isCameraOff
                        ? 'bg-white text-black border-white'
                        : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                    }`}
                    title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
                  >
                    {isCameraOff ? <VideoOff size={22} /> : <Video size={22} />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={endCall}
                  className="w-16 h-16 rounded-full bg-neo-pink text-white flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform"
                  title="End Call"
                >
                  <PhoneOff size={26} />
                </button>
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default CallModal;
