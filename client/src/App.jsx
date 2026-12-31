import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import ChatPage from './pages/ChatPage';
import ProfileSetup from './pages/ProfileSetup';
import SplashScreen from './components/SplashScreen';
import CallModal from './components/CallModal';
import { useChat } from './context/ChatContext';
import { isFirebaseConfigured } from './firebase';
import { getAccountBanState, isSuperAdmin } from './utils/worldModeration';
import { Ban, LogOut, Clock } from 'lucide-react';

const App = () => {
  const { user, loading, logout } = useChat();

  if (!isFirebaseConfigured) {
    return (
      <div className="h-screen w-screen bg-[#0b141a] text-[#e9edef] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111b21] border border-white/10 rounded-3xl p-8 space-y-4 shadow-2xl">
          <h1 className="text-xl font-black uppercase tracking-wider text-[#00a884]">
            Firebase Configuration Required
          </h1>
          <p className="text-sm text-[#8696a0] leading-relaxed">
            Cosmify could not find Firebase environment variables. Copy{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/40 text-white">client/.env.example</code>{' '}
            to{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/40 text-white">client/.env</code>{' '}
            and fill in your Firebase project credentials, then restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  if (loading) return <SplashScreen />;

  const accountBan = user && !isSuperAdmin(user) ? getAccountBanState(user) : { banned: false };
  if (accountBan.banned) {
    return (
      <div className="h-[100dvh] w-full bg-[#070a14] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#11172a] border border-rose-500/40 rounded-3xl p-7 space-y-5 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/50 text-rose-400 flex items-center justify-center mx-auto">
            <Ban size={32} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black uppercase tracking-wider text-rose-400">
              {accountBan.type === 'temporary' ? 'Account Temporarily Suspended' : 'Account Permanently Banned'}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {accountBan.reason || 'Your Cosmify account was suspended by Admin (ID 606 / 1234567890).'}
            </p>
          </div>
          {accountBan.type === 'temporary' && accountBan.expiresAtMs && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-bold">
              <Clock size={14} />
              <span>Unlocks: {new Date(accountBan.expiresAtMs).toLocaleString()}</span>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            className="w-full py-3 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg transition-colors"
          >
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-neo-bg text-neo-text overflow-hidden relative selection:bg-neo-primary/30">
      <div className="absolute inset-0 z-0 pointer-events-none bg-neo-bg" />

      <div className="relative z-10 h-full w-full">
        <CallModal />
        <Routes>
          <Route
            path="/login"
            element={
              !user || user.needsEmailVerification
                ? <Login />
                : (user.profileComplete ? <Navigate to="/chat" /> : <Navigate to="/profile-setup" />)
            }
          />
          <Route path="/signup" element={<Navigate to="/login" />} />

          <Route
            path="/profile-setup"
            element={
              !user || user.needsEmailVerification
                ? <Navigate to="/login" />
                : (user.profileComplete ? <Navigate to="/chat" /> : <ProfileSetup />)
            }
          />

          <Route
            path="/chat"
            element={
              !user || user.needsEmailVerification
                ? <Navigate to="/login" />
                : (user.profileComplete ? <ChatPage /> : <Navigate to="/profile-setup" />)
            }
          />

          <Route
            path="*"
            element={
              <Navigate
                to={
                  !user || user.needsEmailVerification
                    ? "/login"
                    : (user.profileComplete ? "/chat" : "/profile-setup")
                }
              />
            }
          />
        </Routes>
      </div>
    </div>
  );
};

export default App;
