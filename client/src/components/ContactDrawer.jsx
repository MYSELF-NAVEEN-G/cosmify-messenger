import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, User, Phone, Info, CheckCircle2, UserX, ShieldOff, Trash2, Copy, Check } from 'lucide-react';
import { useState } from 'react';

import { BLOCKED_AVATAR_URL, hasBlueId } from '../utils/chatActions';

const ContactDrawer = ({ isOpen, onClose, contact, isBlocked, hideContactDetails = false, onToggleBlock, onClearChat, onDeleteChat }) => {
  const [copiedPhone, setCopiedPhone] = useState(false);

  if (!contact) return null;

  const handleCopyPhone = () => {
    if (!contact.phone) return;
    navigator.clipboard.writeText(contact.phone);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1800);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 z-40 backdrop-blur-sm lg:hidden"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute top-0 right-0 bottom-0 w-full md:w-[400px] z-50 bg-neo-bg flex flex-col shadow-2xl border-l border-neo-border"
          >
            {/* Header */}
            <div className="h-[72px] md:h-[84px] bg-neo-surface flex items-center px-6 border-b border-neo-border flex-shrink-0">
              <div className="flex items-center gap-5 text-neo-text">
                <button type="button" onClick={onClose} className="hover:bg-neo-text/10 p-2 rounded-full transition-colors text-neo-purple">
                  <ArrowLeft size={24} />
                </button>
                <h2 className="text-[18px] font-black uppercase italic tracking-tighter text-neo-text">Contact Info</h2>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center custom-scrollbar">
              {/* Avatar Section */}
              <div className="relative mb-6 flex flex-col items-center">
                <div className="w-40 h-40 rounded-full overflow-hidden border-4 border-neo-purple shadow-[0_0_30px_rgba(157,80,187,0.3)] mb-4">
                  <img
                    src={
                      hideContactDetails
                        ? BLOCKED_AVATAR_URL
                        : (contact.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${contact.username}`)
                    }
                    alt="Identity"
                    className="w-full h-full object-cover"
                  />
                </div>

                {contact.isBanned ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 px-4 py-1.5 rounded-full"
                  >
                    <UserX size={14} className="text-red-500" />
                    <span className="text-[10px] font-black text-red-500 uppercase tracking-widest">Banned User</span>
                  </motion.div>
                ) : hasBlueId(contact) && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 px-4 py-1.5 rounded-full"
                  >
                    <CheckCircle2 size={14} className="text-blue-500" />
                    <span className="text-[10px] font-black text-blue-500 uppercase tracking-widest">Verified User</span>
                  </motion.div>
                )}
              </div>

              {/* Name Section */}
              <div className="w-full space-y-2 mb-7">
                <label className="text-[10px] text-neo-text-dim font-black uppercase tracking-[0.2em] ml-1">Name</label>
                <div className="flex items-center border-b border-neo-border pb-3">
                  <User size={18} className="text-neo-text-dim/50 mr-4" />
                  <span className="text-[18px] text-neo-text font-light tracking-tight">{contact.username}</span>
                </div>
              </div>

              {/* Bio Section */}
              <div className="w-full space-y-2 mb-7">
                <label className="text-[10px] text-neo-text-dim font-black uppercase tracking-[0.2em] ml-1">Bio</label>
                <div className="flex items-start border-b border-neo-border pb-3">
                  <Info size={18} className="text-neo-text-dim/50 mr-4 mt-1 flex-shrink-0" />
                  <p className="text-[15px] text-neo-text font-light leading-relaxed">
                    {hideContactDetails ? 'Hidden' : (contact.bio || "Neural link active. No status broadcasted.")}
                  </p>
                </div>
              </div>

              {/* ID Section */}
              <div className="w-full space-y-2 mb-8">
                <label className="text-[10px] text-neo-text-dim font-black uppercase tracking-[0.2em] ml-1">Cosmify ID</label>
                <div className="flex items-center justify-between border-b border-neo-border pb-3">
                  <div className="flex items-center">
                    <Phone size={18} className="text-neo-text-dim/50 mr-4" />
                    <span className="text-[18px] text-neo-text font-mono tracking-[0.25em]">
                      {hideContactDetails ? '••••••••••' : contact.phone}
                    </span>
                  </div>
                  {!hideContactDetails && (
                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      className="p-1.5 rounded-lg hover:bg-neo-text/10 text-neo-text-dim hover:text-neo-primary transition-colors"
                      title="Copy ID"
                    >
                      {copiedPhone ? <Check size={16} className="text-neo-primary" /> : <Copy size={16} />}
                    </button>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="w-full space-y-3 mb-6">
                {onToggleBlock && (
                  <button
                    type="button"
                    onClick={onToggleBlock}
                    className={`w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl border text-xs font-bold uppercase tracking-widest transition-colors ${
                      isBlocked
                        ? 'bg-neo-primary/10 border-neo-primary/30 text-neo-primary hover:bg-neo-primary/20'
                        : 'bg-neo-pink/10 border-neo-pink/30 text-neo-pink hover:bg-neo-pink/20'
                    }`}
                  >
                    <ShieldOff size={15} />
                    {isBlocked ? 'Unblock Contact' : 'Block Contact'}
                  </button>
                )}
                {onClearChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onClearChat();
                    }}
                    className="w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl bg-neo-surface border border-neo-border text-neo-text-dim hover:text-amber-300 text-xs font-bold uppercase tracking-widest transition-colors"
                  >
                    <Trash2 size={15} />
                    Clear Conversation
                  </button>
                )}
                {onDeleteChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDeleteChat();
                    }}
                    className="w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 hover:bg-rose-500/25 text-xs font-bold uppercase tracking-widest transition-colors"
                  >
                    <Trash2 size={15} />
                    Delete Chat
                  </button>
                )}
                {(onClearChat || onDeleteChat) && (
                  <p className="text-[11px] text-rose-300/80 text-center leading-snug px-2">
                    Note: Clearing or deleting permanently removes messages on both ends.
                  </p>
                )}
              </div>

              {/* Security Banner */}
              <div className="mt-auto w-full p-5 bg-neo-purple/5 rounded-3xl border border-neo-purple/15 text-center">
                <p className="text-[9px] text-neo-text font-bold uppercase tracking-[0.2em] leading-relaxed">
                  Biometric verification complete.<br />Transmission encrypted.
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default ContactDrawer;
