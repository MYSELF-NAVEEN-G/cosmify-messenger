import { useState, useMemo, useEffect } from 'react';
import ChatList from '../components/ChatList';
import ChatBox from '../components/ChatBox';
import SettingsDrawer from '../components/SettingsDrawer';
import ThemeSelector from '../components/ThemeSelector';
import { ArcadeHub, FindPeopleHub } from '../components/HubViews';
import WorldChatHub from '../components/WorldChatHub';
import AdminControlHub from '../components/AdminControlHub';
import { useChat } from '../context/ChatContext';
import { themes, getThemeSettingsPatch } from '../utils/themes';
import { getBlueIdStatus, getVerificationBadge } from '../utils/chatActions';
import { getAccountBanState, isSuperAdmin } from '../utils/worldModeration';
import {
  Settings,
  UserPlus,
  X,
  Palette,
  MessageSquare,
  Globe,
  Gamepad2,
  UserSearch,
  Shield,
  Ban,
  Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Logo from '../components/Logo';
import CreateGroupDrawer from '../components/CreateGroupDrawer';
import PinLockModal from '../components/PinLockModal';

const ChatPage = () => {
  const {
    selectedChat,
    setSelectedChat,
    chats,
    notification,
    dismissNotification,
    user,
    updateSettings,
    allThemes = themes,
    allUsers = [],
    bannedWorldUsers = [],
    openChatWith606,
    unlockedChatIds = new Set(),
    unlockChatSession
  } = useChat();
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'find' | 'world' | 'arcade' | 'admin'
  const [showSettings, setShowSettings] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showQuickThemes, setShowQuickThemes] = useState(false);
  const [showStagePinModal, setShowStagePinModal] = useState(false);

  const selectedIsLocked = Boolean(
    selectedChat?._id &&
    user?.pinLockHash &&
    Array.isArray(user?.lockedChats) &&
    user.lockedChats.includes(selectedChat._id) &&
    !unlockedChatIds.has(selectedChat._id)
  );

  const accountBan = user && !isSuperAdmin(user) ? getAccountBanState(user) : { banned: false };

  useEffect(() => {
    if (accountBan.banned && activeTab !== 'chats') {
      setActiveTab('chats');
    }
  }, [accountBan.banned, activeTab]);

  const pendingRequestCount = useMemo(
    () => allUsers.filter((u) => getVerificationBadge(u) === 'none' && getBlueIdStatus(u) === 'pending').length,
    [allUsers]
  );

  const activeThemeId = selectedChat?.theme || user?.defaultTheme || 'default';
  const activeThemeObj = useMemo(
    () => allThemes.find((t) => t.id === activeThemeId),
    [activeThemeId, allThemes]
  );
  const sidebarBgImage = (!user?.chatWallpaper || user?.chatWallpaper === 'auto') ? activeThemeObj?.bgImage : '';

  const unreadChatCount = useMemo(
    () => chats.filter((c) => (c.unreadCounts?.[user?._id] || 0) > 0).length,
    [chats, user?._id]
  );

  const navTabs = [
    {
      id: 'chats',
      label: 'Chats',
      icon: MessageSquare,
      badge: unreadChatCount
    },
    {
      id: 'find',
      label: 'Find',
      icon: UserSearch,
      badge: 0
    },
    {
      id: 'world',
      label: 'World',
      icon: Globe,
      badge: 0
    },
    {
      id: 'arcade',
      label: 'Arcade',
      icon: Gamepad2,
      badge: 0
    },
    ...(isSuperAdmin(user)
      ? [
          {
            id: 'admin',
            label: '606',
            icon: Shield,
            badge: bannedWorldUsers.length + pendingRequestCount
          }
        ]
      : [])
  ];

  const tabTitle =
    activeTab === 'find'
      ? 'Find People'
      : activeTab === 'world'
      ? 'World Chat'
      : activeTab === 'arcade'
      ? 'Arcade'
      : activeTab === 'admin'
      ? '606 Admin'
      : 'Cosmify';

  return (
    <div className="h-full w-full flex relative overflow-hidden bg-neo-bg md:p-3 md:gap-3 transition-colors duration-300">
      {/* Desktop Left Navigation Rail */}
      <nav className="hidden md:flex flex-none w-[68px] h-full bg-neo-surface z-20 flex-col items-center justify-between py-4 border border-neo-border rounded-2xl shadow-lg">
        <div className="flex flex-col items-center gap-4 w-full px-2">
          <div
            className="w-11 h-11 rounded-2xl bg-neo-primary/15 border border-neo-primary/40 flex items-center justify-center p-2"
            title="Cosmify"
          >
            <Logo className="w-full h-full text-neo-primary" />
          </div>

          <div className="w-8 h-px bg-neo-border" />

          {navTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isLocked = accountBan.banned && item.id !== 'chats';
            return (
              <motion.button
                key={item.id}
                type="button"
                disabled={isLocked}
                whileTap={isLocked ? undefined : { scale: 0.94 }}
                onClick={() => {
                  if (isLocked) return;
                  setActiveTab(item.id);
                  setShowSettings(false);
                  setShowCreateGroup(false);
                }}
                title={isLocked ? 'Account banned — only ID 606 chat is available' : item.label}
                className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                  isLocked
                    ? 'opacity-30 cursor-not-allowed text-neo-text-dim'
                    : isActive
                      ? 'text-black'
                      : 'text-neo-text-dim hover:text-neo-text hover:bg-neo-text/10'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="railActivePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="absolute inset-0 rounded-2xl bg-neo-primary"
                  />
                )}
                <Icon size={20} className="relative z-10" />
                {item.badge > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -top-1 -right-1 z-20 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-neo-surface"
                  >
                    {item.badge > 9 ? '9+' : item.badge}
                  </motion.span>
                )}
              </motion.button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowQuickThemes(true)}
            title="Themes & Artwork"
            className="w-11 h-11 rounded-2xl flex items-center justify-center bg-neo-bg border border-neo-border text-neo-text-dim hover:text-neo-primary hover:border-neo-primary/40 transition-colors"
          >
            <Palette size={20} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3 w-full px-2">
          {!user?.groupChatBanned && !accountBan.banned && (
            <button
              type="button"
              onClick={() => setShowCreateGroup(true)}
              title="Create Group"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-neo-text-dim hover:text-neo-primary hover:bg-neo-text/10 transition-colors"
            >
              <UserPlus size={19} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Settings & Profile"
            className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-neo-border hover:border-neo-primary transition-colors"
          >
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username || 'me'}`}
              alt="Me"
              className="w-full h-full object-cover bg-neo-surface"
            />
          </button>
        </div>
      </nav>

      {/* Workspace Panel */}
      <aside
        className={`${selectedChat ? 'hidden md:flex' : 'flex'} flex-none w-full md:w-[320px] lg:w-[360px] h-full ${sidebarBgImage ? 'bg-neo-surface/90' : 'bg-neo-surface'} z-20 flex-col md:border border-neo-border md:rounded-2xl md:shadow-lg overflow-hidden relative`}
      >
        {sidebarBgImage && (
          <div
            className="pointer-events-none absolute inset-0 z-0 bg-cover bg-top"
            style={{ backgroundImage: `url("${sidebarBgImage}")` }}
          >
            <div className="w-full h-full bg-black/55" />
          </div>
        )}
        {/* Header */}
        <div className={`relative z-10 h-[64px] md:h-[72px] px-4 md:px-5 flex items-center justify-between border-b border-neo-border ${sidebarBgImage ? 'bg-neo-surface/85 backdrop-blur-md' : 'bg-neo-surface'} flex-shrink-0`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-neo-primary/15 border border-neo-primary/40 flex items-center justify-center p-1.5 flex-shrink-0 md:hidden">
              <Logo className="w-full h-full text-neo-primary" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-base font-semibold text-neo-text tracking-tight truncate leading-tight">
                {tabTitle}
              </span>
              <span className="text-xs text-neo-text-dim">
                {activeTab === 'find'
                  ? 'Directory & chat search'
                  : activeTab === 'world'
                  ? 'Moderated public room'
                  : activeTab === 'arcade'
                  ? 'In-chat mini games'
                  : activeTab === 'admin'
                  ? 'Moderation & badges'
                  : 'Messages'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              className="neo-btn-icon md:hidden"
              title="Browse Themes"
              onClick={() => setShowQuickThemes(true)}
            >
              <Palette size={19} />
            </button>
            {!user?.groupChatBanned && !accountBan.banned && (
              <button
                type="button"
                className="neo-btn-icon hover:!text-neo-primary"
                title="New Group"
                onClick={() => setShowCreateGroup(true)}
              >
                <UserPlus size={19} />
              </button>
            )}
            <button
              type="button"
              className="neo-btn-icon hover:!text-neo-primary"
              title="Settings"
              onClick={() => setShowSettings(true)}
            >
              <Settings size={19} />
            </button>
          </div>
        </div>

        {/* Settings & Create Group Overlays */}
        <SettingsDrawer isOpen={showSettings} onClose={() => setShowSettings(false)} />
        <CreateGroupDrawer isOpen={showCreateGroup} onClose={() => setShowCreateGroup(false)} />

        {/* Account Banned Notice — Can Only Message ID 606 */}
        {accountBan.banned && (
          <div className="relative z-10 px-3.5 py-2.5 bg-rose-500/20 border-b border-rose-500/45 flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-start gap-2 min-w-0">
              <Ban size={15} className="text-rose-300 mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-rose-200">
                  {accountBan.type === 'temporary' ? 'Account Temporarily Banned' : 'Account Permanently Banned'}
                </p>
                <p className="text-[10px] text-rose-100/90 leading-snug">
                  You can only chat with ID 606. Explain what you did &amp; your ban reason.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openChatWith606}
              className="px-2.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider flex-shrink-0 shadow"
            >
              Chat 606
            </button>
          </div>
        )}

        {/* Active Hub View with Smooth Page Transition */}
        <div className="relative z-10 flex-1 overflow-hidden flex flex-col min-h-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className="flex-1 flex flex-col min-h-0"
            >
              {activeTab === 'find' ? (
                <FindPeopleHub onSwitchToChat={() => setActiveTab('chats')} />
              ) : activeTab === 'world' ? (
                <WorldChatHub onSwitchToChat={() => setActiveTab('chats')} />
              ) : activeTab === 'arcade' ? (
                <ArcadeHub onSwitchToChat={() => setActiveTab('chats')} />
              ) : activeTab === 'admin' && isSuperAdmin(user) ? (
                <AdminControlHub onSwitchToChat={() => setActiveTab('chats')} />
              ) : (
                <ChatList onOpenFindPeople={() => setActiveTab('find')} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Mobile Bottom Floating Pill Dock (only when browsing sidebar on phone) */}
        <div className={`relative z-10 md:hidden px-2 py-2 border-t border-neo-border ${sidebarBgImage ? 'bg-neo-surface/85' : 'bg-neo-surface/95'} backdrop-blur-xl flex items-center justify-around gap-1 flex-shrink-0`}>
          {navTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isLocked = accountBan.banned && item.id !== 'chats';
            return (
              <motion.button
                key={`mob-${item.id}`}
                type="button"
                disabled={isLocked}
                whileTap={isLocked ? undefined : { scale: 0.92 }}
                onClick={() => { if (!isLocked) setActiveTab(item.id); }}
                className={`relative flex-1 py-2 px-1 rounded-xl flex items-center justify-center gap-1 text-[11px] font-semibold transition-colors min-w-0 ${
                  isLocked
                    ? 'opacity-30 cursor-not-allowed text-neo-text-dim'
                    : isActive
                      ? 'text-black'
                      : 'text-neo-text-dim hover:text-neo-text'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobActivePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="absolute inset-0 rounded-xl bg-neo-primary"
                  />
                )}
                <Icon size={14} className="flex-shrink-0 relative z-10" />
                <span className="truncate relative z-10">{item.label}</span>
                {item.badge > 0 && (
                  <span className="relative z-10 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                    {item.badge}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </aside>

      {/* Main Chat Stage */}
      <main className={`${!selectedChat ? 'hidden md:flex' : 'flex'} flex-1 w-full min-w-0 h-full relative z-10 flex-col overflow-hidden bg-neo-bg md:rounded-2xl md:border md:border-neo-border md:shadow-lg`}>
        {selectedIsLocked ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
            <div className="w-16 h-16 rounded-3xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-lg shadow-amber-500/15">
              <Lock size={28} />
            </div>
            <div className="space-y-1 max-w-xs">
              <h3 className="text-lg font-black text-neo-text">
                {selectedChat?.isGroup
                  ? selectedChat.groupName
                  : (selectedChat?.otherParticipant?.username || 'Locked Chat')}
              </h3>
              <p className="text-xs text-neo-text-dim">
                This conversation is protected with your 4-digit PIN.
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSelectedChat(null)}
                className="px-4 py-2.5 rounded-2xl bg-neo-surface border border-neo-border text-xs font-bold text-neo-text hover:border-neo-primary/50"
              >
                Back to Chats
              </button>
              <button
                type="button"
                onClick={() => setShowStagePinModal(true)}
                className="px-5 py-2.5 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-wider shadow-lg"
              >
                Unlock with PIN
              </button>
            </div>
          </div>
        ) : (
          <ChatBox />
        )}
      </main>

      <PinLockModal
        isOpen={showStagePinModal && selectedIsLocked}
        mode="enter"
        title={selectedChat?.isGroup ? selectedChat.groupName : (selectedChat?.otherParticipant?.username || 'Locked Chat')}
        subtitle="Enter your 4-digit PIN to view messages"
        storedHash={user?.pinLockHash || ''}
        userId={user?._id || ''}
        onClose={() => setShowStagePinModal(false)}
        onVerified={() => {
          if (selectedChat?._id) {
            unlockChatSession?.(selectedChat._id);
          }
          setShowStagePinModal(false);
        }}
      />

      <ThemeSelector
        isOpen={showQuickThemes}
        onClose={() => setShowQuickThemes(false)}
        currentTheme={user?.defaultTheme || 'default'}
        onSelectTheme={(id, mode = 'full') => {
          updateSettings(getThemeSettingsPatch(id, mode, allThemes));
          setShowQuickThemes(false);
        }}
      />

      {/* WhatsApp-Style Floating Head-Up Notifications */}
      <div className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-[350px] z-[150] flex flex-col gap-2 pointer-events-none">
        <AnimatePresence>
          {notification.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              onClick={() => {
                setSelectedChat(item.chat);
                setActiveTab('chats');
                dismissNotification(item.id);
              }}
              className="pointer-events-auto cursor-pointer flex items-center gap-3 p-3 rounded-2xl bg-neo-surface/95 backdrop-blur-xl border-2 border-emerald-400/50 shadow-2xl hover:border-emerald-400 transition-colors"
            >
              <div className="relative flex-shrink-0">
                <img
                  src={item.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${item.title}`}
                  alt=""
                  className="w-11 h-11 rounded-full object-cover border-2 border-emerald-400/60"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-neo-surface" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black text-neo-text truncate">{item.title}</p>
                  <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 flex-shrink-0">
                    Now
                  </span>
                </div>
                <p className="text-[11px] text-neo-text-dim line-clamp-2 leading-snug mt-0.5">{item.text}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissNotification(item.id);
                }}
                className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-text hover:bg-neo-text/10 flex-shrink-0"
              >
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ChatPage;
