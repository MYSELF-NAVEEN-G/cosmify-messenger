import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChat } from '../context/ChatContext';
import { auth, googleProvider, appleProvider } from '../firebase';
import {
    signInWithPopup,
    signInWithRedirect,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendEmailVerification,
    sendSignInLinkToEmail,
    isSignInWithEmailLink,
    signInWithEmailLink,
    sendPasswordResetEmail
} from 'firebase/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { Smartphone, Laptop, Monitor, Zap, Palette, Users, User, Globe, ChevronDown, MailCheck, RefreshCw, LogOut } from 'lucide-react';
import Logo from '../components/Logo';

const EMAIL_LINK_STORAGE_KEY = 'cosmify_email_for_signin';

const Login = () => {
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(false);
    const [authMode, setAuthMode] = useState('social'); // 'social' | 'email'
    const [emailMethod, setEmailMethod] = useState('password'); // 'password' | 'link'
    const [isSignup, setIsSignup] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [linkSentTo, setLinkSentTo] = useState('');
    const [resendCooldown, setResendCooldown] = useState(0);

    const { user, authError, setAuthError, refreshAuthUser, logout } = useChat();
    const navigate = useNavigate();

    useEffect(() => {
        if (authError) {
            setError(authError);
            setAuthError('');
        }
    }, [authError, setAuthError]);

    // Countdown timer for resend verification button
    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setInterval(() => {
            setResendCooldown(prev => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(timer);
    }, [resendCooldown]);

    // Complete passwordless email-link sign-in if the user clicked the link in their inbox
    useEffect(() => {
        if (!auth || !isSignInWithEmailLink(auth, window.location.href)) return;

        let storedEmail = '';
        try {
            storedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
        } catch {
            storedEmail = '';
        }

        const emailToUse = storedEmail || window.prompt('Confirm your email address to complete verification:');
        if (!emailToUse) return;

        setLoading(true);
        signInWithEmailLink(auth, emailToUse.trim(), window.location.href)
            .then(() => {
                try {
                    window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
                } catch {
                    // ignore storage errors
                }
                window.history.replaceState({}, document.title, '/login');
            })
            .catch((err) => {
                console.error('Email link sign-in failed:', err);
                setError(
                    err?.code === 'auth/invalid-action-code'
                        ? 'This verification link is invalid or has already expired. Please request a new one.'
                        : `Email verification failed (${err?.code || err?.message}).`
                );
            })
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        if (user && !user.needsEmailVerification) {
            if (user.profileComplete) navigate('/chat');
            else navigate('/profile-setup');
        }
    }, [user, navigate]);

    const formatSocialAuthError = (err, provider) => {
        const providerName = provider === appleProvider ? 'Apple' : 'Google';
        switch (err?.code) {
            case 'auth/operation-not-allowed':
                return `${providerName} Sign-In is not enabled in Firebase Console (Authentication → Sign-in method).`;
            case 'auth/unauthorized-domain':
                return `${providerName} Sign-In is blocked on this host (${window.location.hostname}). Use localhost, HTTPS, or Email login.`;
            case 'auth/account-exists-with-different-credential':
                return 'An account already exists with this email using a different sign-in method (try Email login).';
            case 'auth/popup-closed-by-user':
                return 'Sign-in popup was closed. Please try again.';
            case 'auth/network-request-failed':
                return 'Network error while contacting Firebase Auth. Check your internet connection.';
            case 'auth/invalid-credential':
                return `${providerName} credentials could not be verified. Check Firebase ${providerName} provider settings.`;
            default:
                return `${providerName} Sign-In failed (${err?.code || err?.message || 'unknown error'}).`;
        }
    };

    const handleSocialLogin = async (provider) => {
        setError('');
        setLoading(true);
        try {
            await signInWithPopup(auth, provider);
        } catch (err) {
            if (['auth/popup-blocked', 'auth/cancelled-popup-request'].includes(err.code)) {
                try {
                    await signInWithRedirect(auth, provider);
                } catch (redirErr) {
                    console.error("Redirect failed:", redirErr);
                    setError(formatSocialAuthError(redirErr, provider));
                    setLoading(false);
                }
            } else {
                console.error("Authentication error:", err);
                setError(formatSocialAuthError(err, provider));
                setLoading(false);
            }
        }
    };

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        setError('');
        setNotice('');

        const cleanEmail = email.trim();
        if (!cleanEmail) return setError('Please enter your email address.');

        if (emailMethod === 'link') {
            setLoading(true);
            try {
                await sendSignInLinkToEmail(auth, cleanEmail, {
                    url: `${window.location.origin}/login`,
                    handleCodeInApp: true
                });
                try {
                    window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
                } catch {
                    // ignore storage errors
                }
                setLinkSentTo(cleanEmail);
                setResendCooldown(60);
                setNotice(`Verification sign-in link sent to ${cleanEmail}. Check your inbox & spam folder.`);
            } catch (err) {
                console.error('Send email link failed:', err);
                if (err?.code === 'auth/operation-not-allowed') {
                    setError("Enable 'Email link (passwordless sign-in)' in Firebase Console → Authentication → Sign-in method → Email/Password, or use the Password tab.");
                } else if (err?.code === 'auth/invalid-email') {
                    setError('Please enter a valid email address.');
                } else {
                    setError(`Could not send link (${err?.code || err?.message}).`);
                }
            } finally {
                setLoading(false);
            }
            return;
        }

        if (password.length < 6) {
            return setError('Password must be at least 6 characters.');
        }

        setLoading(true);
        try {
            if (isSignup) {
                const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
                try {
                    await sendEmailVerification(cred.user);
                    setResendCooldown(60);
                    setNotice(`Verification link sent to ${cleanEmail}. Click it in your inbox to activate your account.`);
                } catch (verErr) {
                    console.error('Verification email send error:', verErr);
                }
            } else {
                const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
                if (!cred.user.emailVerified) {
                    setNotice(`Please verify ${cleanEmail} using the link sent to your inbox.`);
                }
            }
        } catch (err) {
            console.error("Email auth error:", err);
            let msg = 'Authentication failed.';
            if (err.code === 'auth/user-not-found') msg = 'Account not found. Please sign up.';
            if (err.code === 'auth/wrong-password') msg = 'Incorrect password.';
            if (err.code === 'auth/invalid-credential') msg = 'Invalid email or password.';
            if (err.code === 'auth/invalid-email') msg = 'Please enter a valid email address.';
            if (err.code === 'auth/email-already-in-use') msg = 'Email already in use. Please login.';
            if (err.code === 'auth/weak-password') msg = 'Password should be at least 6 characters.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleResendVerification = async () => {
        if (!auth.currentUser || resendCooldown > 0) return;
        setError('');
        setNotice('');
        setLoading(true);
        try {
            await sendEmailVerification(auth.currentUser);
            setResendCooldown(60);
            setNotice(`Verification link resent to ${auth.currentUser.email}. Check your inbox and spam folder.`);
        } catch (err) {
            console.error('Resend verification error:', err);
            setError(err?.code === 'auth/too-many-requests'
                ? 'Too many requests. Please wait a minute before resending.'
                : 'Could not resend verification email.');
        } finally {
            setLoading(false);
        }
    };

    const handleCheckVerified = async () => {
        setError('');
        setNotice('');
        setLoading(true);
        try {
            const verified = await refreshAuthUser();
            if (!verified) {
                setError('Email is not verified yet. Please click the verification link in your inbox first.');
            }
        } catch (err) {
            console.error('Verification check failed:', err);
            setError('Could not verify status. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async () => {
        setError('');
        setNotice('');
        const cleanEmail = email.trim();
        if (!cleanEmail) {
            return setError('Enter your email address first to reset your password.');
        }
        setLoading(true);
        try {
            await sendPasswordResetEmail(auth, cleanEmail);
            setNotice(`Password reset email sent to ${cleanEmail}.`);
        } catch (err) {
            console.error('Password reset error:', err);
            setError(err?.code === 'auth/invalid-email' ? 'Enter a valid email address.' : 'Could not send reset email.');
        } finally {
            setLoading(false);
        }
    };

    const fadeInUp = {
        initial: { opacity: 0, y: 30 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true },
        transition: { duration: 0.8, ease: "easeOut" }
    };

    return (
        <div className="h-screen overflow-y-auto bg-[#0b0f17] text-white selection:bg-neo-primary/30 overflow-x-hidden custom-scrollbar">
            {/* HERO & LOGIN SECTION */}
            <section className="min-h-screen flex flex-col items-center justify-center relative px-6 py-16">
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className="w-full max-w-[440px] p-8 md:p-10 relative z-10 flex flex-col items-center bg-[#121826] border border-white/10 rounded-2xl shadow-xl"
                >
                    <motion.div
                        layoutId="logo"
                        className="relative w-16 h-16 mb-5"
                    >
                        <div className="w-full h-full rounded-2xl border border-white/10 flex items-center justify-center bg-[#0d121d]">
                            <Logo className="w-9 h-9 text-neo-primary" />
                        </div>
                    </motion.div>

                    <h1 className="text-2xl font-semibold text-white tracking-tight mb-1.5">
                        Cosmify
                    </h1>
                    <p className="text-sm text-slate-400 text-center mb-8 max-w-xs leading-relaxed">
                        Sign in to chat with friends by 10-digit ID, customize themes, and join World Chat.
                    </p>

                    {error && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="w-full bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl mb-5 text-xs font-medium text-center"
                        >
                            {error}
                        </motion.div>
                    )}

                    {notice && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="w-full bg-neo-primary/10 border border-neo-primary/30 text-neo-primary px-4 py-3 rounded-xl mb-5 text-xs font-medium text-center"
                        >
                            {notice}
                        </motion.div>
                    )}

                    <AnimatePresence mode="wait">
                        {user?.needsEmailVerification ? (
                            <motion.div
                                key="verify-gate"
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className="w-full space-y-5 text-center"
                            >
                                <div className="w-14 h-14 mx-auto rounded-2xl bg-neo-primary/15 border border-neo-primary/30 flex items-center justify-center text-neo-primary">
                                    <MailCheck size={26} />
                                </div>
                                <div className="space-y-2">
                                    <h2 className="text-lg font-semibold text-white">Verify your email</h2>
                                    <p className="text-sm text-slate-400 leading-relaxed">
                                        We sent a verification link to{' '}
                                        <span className="text-neo-primary font-medium">{user.email}</span>.
                                        Open your inbox or spam folder and click the link to continue.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleCheckVerified}
                                    disabled={loading}
                                    className="w-full py-3.5 bg-neo-primary text-black font-semibold text-sm rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50"
                                >
                                    {loading ? 'Checking...' : "I've verified — Continue"}
                                </button>

                                <div className="flex items-center justify-between gap-3 pt-1">
                                    <button
                                        type="button"
                                        onClick={handleResendVerification}
                                        disabled={loading || resendCooldown > 0}
                                        className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
                                    >
                                        <RefreshCw size={13} />
                                        {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend email'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            setNotice('');
                                            setError('');
                                            await logout();
                                        }}
                                        className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-rose-300 hover:text-rose-200 text-xs font-medium flex items-center justify-center gap-1.5"
                                    >
                                        <LogOut size={13} /> Change email
                                    </button>
                                </div>
                            </motion.div>
                        ) : authMode === 'social' ? (
                            <motion.div
                                key="social"
                                initial={{ opacity: 0, x: -16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 16 }}
                                className="w-full space-y-3"
                            >
                                <button
                                    onClick={() => handleSocialLogin(googleProvider)}
                                    disabled={loading}
                                    className="w-full py-3.5 bg-white/5 border border-white/10 hover:border-white/25 hover:bg-white/[0.08] text-white rounded-xl flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
                                >
                                    <svg className="w-5 h-5" viewBox="0 0 48 48">
                                        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                                        <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                                        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                                        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                                    </svg>
                                    <span className="font-medium text-sm">Continue with Google</span>
                                </button>

                                <button
                                    onClick={() => handleSocialLogin(appleProvider)}
                                    disabled={loading}
                                    className="w-full py-3.5 bg-white/5 border border-white/10 hover:border-white/25 hover:bg-white/[0.08] text-white rounded-xl flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
                                >
                                    <svg className="w-5 h-5 fill-current" viewBox="0 0 384 512">
                                        <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 21.8-88.5 21.8-11.4 0-43.8-18.2-72.9-17.5C44 144.1 7.1 190.6 7.1 274.6c0 51.5 20.1 114.7 67.9 164 22.8 23.5 54.3 54.4 87 52.8 33.1-1.6 44.4-23.7 86.6-23.7 41.6 0 52.1 23.7 86.6 23.1 33.1-.6 62-28.7 84.7-52.8 19.3-19.1 31.9-39.2 39.1-59.5-81.1-33.8-134.4-110.6-133.4-210.8zM273 83.2c18.5-23.5 31.2-56 27.8-87.8-29.2 1.1-64.8 19.4-85.7 44.5-17.8 21.3-33.3 54.7-29.7 85.5 32.7 2.6 66.8-16.7 87.6-42.2z"/>
                                    </svg>
                                    <span className="font-medium text-sm">Continue with Apple</span>
                                </button>

                                <div className="flex items-center gap-3 py-3">
                                    <div className="h-px flex-1 bg-white/10" />
                                    <span className="text-xs text-slate-500">or</span>
                                    <div className="h-px flex-1 bg-white/10" />
                                </div>

                                <button
                                    onClick={() => { setError(''); setNotice(''); setAuthMode('email'); }}
                                    className="w-full py-3 rounded-xl border border-white/10 hover:border-white/25 text-slate-300 hover:text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
                                >
                                    <Globe size={15} />
                                    Continue with email
                                </button>
                            </motion.div>
                        ) : (
                            <motion.form
                                key="email"
                                initial={{ opacity: 0, x: 16 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -16 }}
                                onSubmit={handleEmailAuth}
                                className="w-full space-y-4"
                            >
                                {/* Email Method Switcher */}
                                <div className="grid grid-cols-2 p-1 rounded-xl bg-white/5 border border-white/10">
                                    <button
                                        type="button"
                                        onClick={() => { setError(''); setNotice(''); setEmailMethod('password'); }}
                                        className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                                            emailMethod === 'password' ? 'bg-neo-primary text-black font-semibold' : 'text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        Password
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setError(''); setNotice(''); setEmailMethod('link'); }}
                                        className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                                            emailMethod === 'link' ? 'bg-neo-primary text-black font-semibold' : 'text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        Email link
                                    </button>
                                </div>

                                <div className="space-y-3">
                                    <input
                                        type="email"
                                        placeholder="Email address"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                        className="w-full bg-[#0d121d] border border-white/10 focus:border-neo-primary rounded-xl px-4 py-3 text-white text-sm outline-none transition-colors placeholder:text-slate-500"
                                    />
                                    {emailMethod === 'password' && (
                                        <input
                                            type="password"
                                            placeholder="Password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            required
                                            className="w-full bg-[#0d121d] border border-white/10 focus:border-neo-primary rounded-xl px-4 py-3 text-white text-sm outline-none transition-colors placeholder:text-slate-500"
                                        />
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || (emailMethod === 'link' && resendCooldown > 0 && linkSentTo === email.trim())}
                                    className="w-full py-3.5 bg-neo-primary text-black font-semibold text-sm rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50"
                                >
                                    {loading
                                        ? 'Signing in...'
                                        : emailMethod === 'link'
                                        ? (resendCooldown > 0 && linkSentTo === email.trim() ? `Link sent (${resendCooldown}s)` : 'Send sign-in link')
                                        : (isSignup ? 'Create account & verify email' : 'Sign in')}
                                </button>

                                <div className="flex flex-col items-center gap-2.5 pt-2">
                                    {emailMethod === 'password' && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => { setError(''); setNotice(''); setIsSignup(!isSignup); }}
                                                className="text-slate-400 hover:text-white text-xs font-medium transition-colors"
                                            >
                                                {isSignup ? 'Already have an account? Sign in' : 'New to Cosmify? Create an account'}
                                            </button>
                                            {!isSignup && (
                                                <button
                                                    type="button"
                                                    onClick={handleForgotPassword}
                                                    className="text-slate-500 hover:text-neo-primary text-xs transition-colors"
                                                >
                                                    Forgot password?
                                                </button>
                                            )}
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => { setError(''); setNotice(''); setAuthMode('social'); }}
                                        className="text-neo-primary hover:underline text-xs font-medium flex items-center gap-1.5 pt-1"
                                    >
                                        <ChevronDown size={14} className="rotate-90" /> Back to Google & Apple
                                    </button>
                                </div>
                            </motion.form>
                        )}
                    </AnimatePresence>
                </motion.div>

                {/* Scroll Indicator */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.8, duration: 0.6 }}
                    className="mt-10 flex flex-col items-center gap-1.5 text-slate-500 text-xs"
                >
                    <span>Explore features</span>
                    <ChevronDown size={15} />
                </motion.div>
            </section>

            {/* COMPATIBILITY SECTION */}
            <section className="py-24 px-6 bg-white/[0.02] border-y border-white/[0.06]">
                <div className="max-w-5xl mx-auto">
                    <motion.div {...fadeInUp} className="text-center mb-14 space-y-3">
                        <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-white">Works on every device</h2>
                        <p className="text-slate-400 text-sm max-w-lg mx-auto leading-relaxed">
                            Keep your conversations, themes, and contacts synced seamlessly across phones, tablets, and desktops.
                        </p>
                    </motion.div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[
                            { name: "iOS & iPadOS", icon: Smartphone, desc: "Install directly to your Home Screen from Safari for quick access and full-screen chats.", sub: "PWA Ready" },
                            { name: "Android", icon: Monitor, desc: "Responsive mobile layout with touch replies, voice notes, and system notifications.", sub: "Mobile Web & App" },
                            { name: "Desktop", icon: Laptop, desc: "Wide split-pane view on Windows, macOS, and Linux with keyboard shortcuts.", sub: "Any Browser" }
                        ].map((dev, i) => (
                            <motion.div
                                key={dev.name}
                                {...fadeInUp}
                                transition={{ delay: i * 0.08 }}
                                className="bg-[#121826] border border-white/10 p-7 rounded-2xl hover:border-white/20 transition-colors flex flex-col items-start text-left"
                            >
                                <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-5 text-neo-primary">
                                    <dev.icon size={22} />
                                </div>
                                <h3 className="text-lg font-semibold text-white mb-2">{dev.name}</h3>
                                <p className="text-sm leading-relaxed text-slate-400 mb-4">
                                    {dev.desc}
                                </p>
                                <span className="mt-auto text-xs font-medium text-neo-primary">{dev.sub}</span>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* FEATURES GRID */}
            <section className="py-24 px-6">
                <div className="max-w-5xl mx-auto">
                    <motion.div {...fadeInUp} className="text-center mb-14 space-y-3">
                        <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-white">Built for how you chat</h2>
                        <p className="text-slate-400 text-sm max-w-lg mx-auto">
                            Simple tools for everyday messaging, creative customization, and privacy control.
                        </p>
                    </motion.div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {[
                            { title: "Instant messaging", icon: Zap, desc: "Real-time text, photos, voice notes, polls, reactions, and threaded replies." },
                            { title: "Custom themes", icon: Palette, desc: "Apply curated wallpapers and color palettes, or publish your own creator theme." },
                            { title: "Groups & World Chat", icon: Users, desc: "Private group rooms plus moderated World Chat with 3-day message history." },
                            { title: "10-digit ID & PIN Lock", icon: User, desc: "Connect by ID without exposing your real phone number and lock chats with a PIN." }
                        ].map((feat, i) => (
                            <motion.div
                                key={feat.title}
                                {...fadeInUp}
                                transition={{ delay: i * 0.08 }}
                                className="p-6 bg-[#121826] border border-white/10 rounded-2xl hover:border-white/20 transition-colors"
                            >
                                <feat.icon size={20} className="text-neo-primary mb-4" />
                                <h4 className="text-base font-semibold mb-2 text-white">{feat.title}</h4>
                                <p className="text-sm leading-relaxed text-slate-400">
                                    {feat.desc}
                                </p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ABOUT SECTION */}
            <section className="py-24 px-6 border-t border-white/[0.06] bg-white/[0.015]">
                <div className="max-w-3xl mx-auto text-center">
                    <motion.div {...fadeInUp} className="space-y-6">
                        <Logo className="w-10 h-10 text-neo-primary mx-auto opacity-80" />
                        <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-white">Messaging that fits your style</h2>
                        <p className="text-sm md:text-base text-slate-400 leading-relaxed max-w-2xl mx-auto">
                            Cosmify gives you fast private messaging, creator-made chat themes, in-chat mini games, and strict privacy controls—including 4-digit PIN locks and a unique 10-digit ID you can share safely.
                        </p>
                        <div className="flex flex-wrap justify-center gap-10 pt-6">
                            {[
                                { val: "10-Digit", label: "Private Cosmify ID" },
                                { val: "4-Digit", label: "App & Chat PIN Lock" },
                                { val: "3-Day", label: "World Chat History" }
                            ].map((stat) => (
                                <div key={stat.label} className="text-center">
                                    <div className="text-xl font-semibold text-white">{stat.val}</div>
                                    <div className="text-xs text-slate-400 mt-0.5">{stat.label}</div>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* FOOTER */}
            <footer className="py-8 border-t border-white/10 px-6">
                <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-slate-500">
                     <div className="flex items-center gap-2.5">
                        <Logo className="w-5 h-5" />
                        <span className="font-semibold text-sm text-slate-300">Cosmify</span>
                     </div>
                     <span className="text-xs">&copy; 2026 Cosmify</span>
                </div>
            </footer>
        </div>
    );
};

export default Login;
