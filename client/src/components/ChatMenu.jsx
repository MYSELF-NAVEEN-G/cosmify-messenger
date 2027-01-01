import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Users, Palette, Trash2, ShieldOff, MoreVertical, Search, LogOut, Pin, BellOff, Bell, Archive, FolderOpen, Lock } from 'lucide-react';

const ChatMenu = ({
  isGroup,
  onViewProfile,
  onOpenSearch,
  onOpenSharedMedia,
  onOpenTheme,
  isPinned,
  onTogglePin,
  isMuted,
  onToggleMute,
  isArchived,
  onToggleArchive,
  isLocked,
  onToggleLock,
  onClearChat,
  onDeleteChat,
  onBlockUser,
  onLeaveGroup,
  isBlocked
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems = [
    {
      icon: isGroup ? <Users size={18} /> : <User size={18} />,
      label: isGroup ? 'Group Info' : 'View Profile',
      onClick: onViewProfile,
      color: 'text-neo-text'
    },
    {
      icon: <Search size={18} />,
      label: 'Search Messages',
      onClick: onOpenSearch,
      color: 'text-neo-text'
    },
    {
      icon: <FolderOpen size={18} />,
      label: 'Media, Links & Starred',
      onClick: onOpenSharedMedia,
      color: 'text-neo-text'
    },
    {
      icon: <Palette size={18} />,
      label: 'Chat Theme',
      onClick: onOpenTheme,
      color: 'text-neo-text'
    },
    {
      icon: <Pin size={18} />,
      label: isPinned ? 'Unpin Chat' : 'Pin Chat',
      onClick: onTogglePin,
      color: 'text-neo-text'
    },
    {
      icon: isMuted ? <Bell size={18} /> : <BellOff size={18} />,
      label: isMuted ? 'Unmute Notifications' : 'Mute Notifications',
      onClick: onToggleMute,
      color: 'text-neo-text'
    },
    {
      icon: <Archive size={18} />,
      label: isArchived ? 'Unarchive Chat' : 'Archive Chat',
      onClick: onToggleArchive,
      color: 'text-neo-text'
    },
    ...(onToggleLock
      ? [
          {
            icon: <Lock size={18} />,
            label: isLocked ? 'Remove Chat PIN' : 'Lock Chat with PIN',
            onClick: onToggleLock,
            color: isLocked ? 'text-amber-400' : 'text-neo-text'
          }
        ]
      : []),
    {
      icon: <Trash2 size={18} />,
      label: 'Clear Chat',
      onClick: onClearChat,
      color: 'text-neo-text'
    },
    ...(onDeleteChat
      ? [
          {
            icon: <Trash2 size={18} />,
            label: isGroup ? 'Delete Group' : 'Delete Chat',
            onClick: onDeleteChat,
            color: 'text-rose-400'
          }
        ]
      : []),
    isGroup
      ? {
          icon: <LogOut size={18} />,
          label: 'Leave Group',
          onClick: onLeaveGroup,
          color: 'text-neo-pink'
        }
      : {
          icon: <ShieldOff size={18} />,
          label: isBlocked ? 'Unblock User' : 'Block User',
          onClick: onBlockUser,
          color: isBlocked ? 'text-neo-primary' : 'text-neo-pink'
        }
  ];

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="neo-btn-icon !p-1.5 md:!p-2"
        title="Chat Options"
      >
        <MoreVertical size={18} className="md:w-[22px] md:h-[22px] opacity-80" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -10, x: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -10, x: 10 }}
            transition={{ type: 'spring', damping: 20, stiffness: 300 }}
            className="absolute right-0 top-full mt-2 w-52 py-2 bg-neo-surface rounded-2xl z-50 overflow-hidden border border-neo-border shadow-2xl"
          >
            {menuItems.map((item, index) => (
              <button
                key={index}
                type="button"
                onClick={() => {
                  item.onClick?.();
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-neo-text/5 transition-colors text-left ${item.color}`}
              >
                <span className="opacity-75">{item.icon}</span>
                <span className="text-sm font-medium tracking-tight whitespace-nowrap">{item.label}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatMenu;
