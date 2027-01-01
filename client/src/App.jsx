import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import ChatPage from './pages/ChatPage';
import ProfileSetup from './pages/ProfileSetup';
import SplashScreen from './components/SplashScreen';
import CallModal from './components/CallModal';
import PinLockModal from './components/PinLockModal';
import { useChat } from './context/ChatContext';
import { isFirebaseConfigured } from './firebase';

const App = () => {
  const { user, loading, isAppUnlocked, unlockAppSession, logout } = useChat();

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

  const requiresAppPin = Boolean(
    user &&
    !user.needsEmailVerification &&
    user.profileComplete &&
    user.appLockEnabled &&
    user.pinLockHash &&
    !isAppUnlocked
  );

  if (requiresAppPin) {
    return (
      <div className="h-[100dvh] w-full bg-neo-bg text-neo-text overflow-hidden relative flex items-center justify-center">
        <PinLockModal
          isOpen
          mode="enter"
          title="Cosmify Locked"
          subtitle="Enter your 4-digit PIN to open Cosmify"
          storedHash={user.pinLockHash}
          userId={user._id}
          closable={false}
          onVerified={unlockAppSession}
          onLogout={logout}
        />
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
