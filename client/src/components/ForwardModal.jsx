import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Search, Forward, Check, Users } from 'lucide-react';
import { useChat } from '../context/ChatContext';

const ForwardModal = ({ message, onClose, onForward }) => {
  const { chats } = useChat();
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((chat) => {
      const name = chat.isGroup
        ? (chat.groupName || '')
        : (chat.otherParticipant?.username || chat.otherParticipant?.phone || '');
      return !q || name.toLowerCase().includes(q);
    });
  }, [chats, query]);

  if (!message) return null;

  const toggleSelect = (chatId) => {
    setSelectedIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId]
    );
  };

  const handleSend = async () => {
    if (selectedIds.length === 0 || sending) return;
    setSending(true);
    try {
      const targets = chats.filter((c) => selectedIds.includes(c._id));
      await onForward(message, targets);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/75 backdrop-blur-md"
        />

        <motion.div
          initial={{ scale: 0.92, opacity: 0, y: 12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 12 }}
          className="relative w-full max-w-md rounded-[32px] bg-neo-surface border border-neo-border p-6 shadow-2xl space-y-4 z-10 flex flex-col max-h-[82vh]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-neo-primary/15 text-neo-primary">
                <Forward size={18} />
              </div>
              <h3 className="text-lg font-black uppercase italic tracking-tight text-neo-text">
                Forward To
              </h3>
            </div>
            <button type="button" onClick={onClose} className="neo-btn-icon !p-1.5">
              <X size={18} />
            </button>
          </div>

          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-neo-bg border border-neo-border">
            <Search size={15} className="text-neo-text-dim" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats or groups..."
              className="flex-1 bg-transparent outline-none text-sm text-neo-text placeholder:text-neo-text-dim"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 custom-scrollbar pr-1 min-h-[160px]">
            {filteredChats.length > 0 ? (
              filteredChats.map((chat) => {
                const isSelected = selectedIds.includes(chat._id);
                const name = chat.isGroup
                  ? chat.groupName
                  : (chat.otherParticipant?.username || chat.otherParticipant?.phone || 'User');
                const avatar = chat.isGroup
                  ? (chat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${chat.groupSeed || chat._id}`)
                  : (chat.otherParticipant?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`);

                return (
                  <button
                    key={chat._id}
                    type="button"
                    onClick={() => toggleSelect(chat._id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border transition-all text-left ${
                      isSelected
                        ? 'bg-neo-primary/15 border-neo-primary/50'
                        : 'bg-neo-bg/40 border-transparent hover:bg-neo-bg/80'
                    }`}
                  >
                    <img src={avatar} alt="" className="w-10 h-10 rounded-full object-cover border border-neo-border flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-neo-text truncate flex items-center gap-1.5">
                        {chat.isGroup && <Users size={12} className="text-neo-primary flex-shrink-0" />}
                        <span className="truncate">{name}</span>
                      </p>
                      <p className="text-[11px] text-neo-text-dim truncate">
                        {chat.isGroup ? `${chat.participantIds?.length || 0} members` : (chat.otherParticipant?.phone || '')}
                      </p>
                    </div>
                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-neo-primary border-neo-primary text-black' : 'border-neo-border'
                    }`}>
                      {isSelected && <Check size={13} />}
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="text-center text-xs text-neo-text-dim py-8">No matching chats</p>
            )}
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0 || sending}
            onClick={handleSend}
            className="w-full py-3.5 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-[0.2em] hover:opacity-90 disabled:opacity-35 transition-opacity flex items-center justify-center gap-2"
          >
            <Forward size={14} />
            {sending ? 'Forwarding...' : `Forward (${selectedIds.length})`}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ForwardModal;
