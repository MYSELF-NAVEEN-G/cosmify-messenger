import { useState, useEffect } from 'react';
import ChatList from '../components/ChatList';
import ChatBox from '../components/ChatBox';
import SettingsDrawer from '../components/SettingsDrawer';
import ThemeSelector from '../components/ThemeSelector';
import { useChat } from '../context/ChatContext';
import { themes } from '../utils/themes';
import { Settings, UserPlus, X, Palette } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Logo from '../components/Logo';
import CreateGroupDrawer from '../components/CreateGroupDrawer';

const ChatPage = () => {
  const { selectedChat, setSelectedChat, notification, dismissNotification, user, updateSettings } = useChat();
  const [showSettings, setShowSettings] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showQuickThemes, setShowQuickThemes] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="h-full w-full flex relative overflow-hidden bg-neo-bg md:p-3 md:gap-3 transition-colors duration-500">
      {/* Ambient Cosmic Backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(0,229,255,0.09),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(168,85,247,0.1),transparent_50%)]" />

      {/* Sidebar Panel */}
      <AnimatePresence mode="wait">
        {(!selectedChat || !isMobile) && (
          <motion.aside
            initial={{ x: -100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -100, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className={`flex-none w-full md:w-[340px] lg:w-[390px] h-full bg-neo-surface/90 backdrop-blur-xl z-20 flex flex-col border-r md:border border-neo-border md:rounded-[28px] md:shadow-2xl overflow-hidden relative ${selectedChat && isMobile ? 'hidden' : 'flex'}`}
          >
            {/* Sidebar Header */}
            <div className="h-[72px] md:h-[78px] px-5 md:px-6 flex items-center justify-between border-b border-neo-border bg-neo-surface/60">
              <div className="flex items-center gap-3 group">
                <div className="w-10 h-10 rounded-2xl bg-neo-primary/10 border border-neo-primary/30 flex items-center justify-center p-1.5">
                  <Logo className="w-full h-full text-neo-primary" />
                </div>
                <div className="flex flex-col">
                  <span className="text-lg font-black text-neo-text tracking-widest uppercase italic truncate leading-none">Cosmify</span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-neo-primary mt-0.5">Cosmic Space</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="neo-btn-icon"
                  title="Browse Themes"
                  onClick={() => setShowQuickThemes(true)}
                >
                  <Palette size={19} />
                </button>
                <button
                  type="button"
                  className="neo-btn-icon"
                  title="New Group"
                  onClick={() => setShowCreateGroup(true)}
                >
                  <UserPlus size={19} />
                </button>
                <button
                  type="button"
                  className="neo-btn-icon"
                  title="Settings"
                  onClick={() => setShowSettings(true)}
                >
                  <Settings size={19} />
                </button>
              </div>
            </div>

            {/* Settings & Profile Drawer Overlay */}
            <SettingsDrawer isOpen={showSettings} onClose={() => setShowSettings(false)} />

            {/* Create Group Drawer Overlay */}
            <CreateGroupDrawer isOpen={showCreateGroup} onClose={() => setShowCreateGroup(false)} />

            {/* Chat List Search & Items */}
            <div className="flex-1 overflow-hidden flex flex-col">
              <ChatList />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Chat Hub Panel */}
      <main className={`flex-1 w-full min-w-0 h-full relative z-10 flex flex-col overflow-hidden md:rounded-[28px] md:border md:border-neo-border md:shadow-2xl ${!selectedChat ? 'hidden md:flex' : 'flex'}`}>
        <ChatBox />
      </main>

      <ThemeSelector
        isOpen={showQuickThemes}
        onClose={() => setShowQuickThemes(false)}
        currentTheme={user?.defaultTheme || 'default'}
        onSelectTheme={(id) => {
          const picked = themes.find((t) => t.id === id);
          updateSettings({
            defaultTheme: id,
            ...(picked?.category === 'anime' && (!user?.chatWallpaper || user?.chatWallpaper === 'doodle')
              ? { chatWallpaper: 'auto' }
              : {})
          });
          setShowQuickThemes(false);
        }}
      />

      {/* Floating In-App Message Notifications */}
      <div className="fixed top-4 right-4 z-[150] flex flex-col gap-2 max-w-[320px] pointer-events-none">
        <AnimatePresence>
          {notification.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              onClick={() => {
                setSelectedChat(item.chat);
                dismissNotification(item.id);
              }}
              className="pointer-events-auto cursor-pointer flex items-center gap-3 p-3 rounded-2xl bg-neo-surface/95 backdrop-blur-xl border border-neo-primary/40 shadow-2xl hover:border-neo-primary transition-colors"
            >
              <img
                src={item.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${item.title}`}
                alt=""
                className="w-10 h-10 rounded-full object-cover border border-neo-border flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-neo-text truncate">{item.title}</p>
                <p className="text-[11px] text-neo-text-dim truncate">{item.text}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissNotification(item.id);
                }}
                className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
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
