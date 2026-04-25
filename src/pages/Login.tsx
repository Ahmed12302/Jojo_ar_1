import React, { useState, useEffect } from 'react';
import { signInWithPopup, signInWithRedirect, getRedirectResult, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { User as UserIcon, Mail, Lock, ShieldCheck, Zap, Globe2 } from 'lucide-react';
import { JojoLogo } from '../components/JojoLogo';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (errInfo.error.includes('Missing or insufficient permissions')) {
    throw new Error(JSON.stringify(errInfo));
  }
}

export default function Login() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'user' | 'driver' | 'merchant'>('user');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (email.trim() === '1' && password.trim() === '156245') {
      setLoading(true);
      setError('');
      try {
        const adminEmail = 'admin@jojo.app';
        const adminPass = 'admin156245';
        let user;
        try {
          const result = await signInWithEmailAndPassword(auth, adminEmail, adminPass);
          user = result.user;
        } catch (err: any) {
          if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
            const result = await createUserWithEmailAndPassword(auth, adminEmail, adminPass);
            user = result.user;
            await updateProfile(user, { displayName: 'المسؤول العام' });
          } else {
            throw err;
          }
        }
        
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
           await setDoc(userRef, {
             uid: user.uid,
             jojoId: 'ADMIN:01',
             displayName: 'المسؤول العام',
             email: adminEmail,
             photoURL: '',
             bio: 'المسؤول العام لتطبيق jojo',
             status: 'online',
             theme: 'slate',
             profileCompleted: true,
             approved: true,
             role: 'admin',
             createdAt: serverTimestamp()
           });
        }
        
        sessionStorage.setItem('admin_access', 'true');
        localStorage.setItem('admin_access', 'true');
        
        // Explicitly notify Android bridge immediately if available
        if (window.Android && auth.currentUser) {
          console.log('[AdminLogin] Notifying bridge of admin login:', auth.currentUser.uid);
          if (typeof window.Android.onUserLoggedIn === 'function') {
            window.Android.onUserLoggedIn(auth.currentUser.uid);
          }
        }

        navigate('/admin');
        return;
      } catch (error: any) {
        console.error('Admin activation error:', error);
        setError(`فشل تفعيل وضع المسؤول: ${error.message || error.code}`);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (isSignUp) {
        if (!name.trim()) {
          setError('يرجى إدخال الاسم');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('كلمة المرور يجب أن تكون 6 أحرف أو أرقام على الأقل.');
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('كلمتا المرور غير متطابقتين.');
          setLoading(false);
          return;
        }

        const result = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(result.user, { displayName: name });
        await checkAndCreateUser(result.user, name, role);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        
        // Explicitly notify Android bridge immediately if available
        if (window.Android && auth.currentUser) {
          console.log('[UserLogin] Notifying bridge of user login:', auth.currentUser.uid);
          if (typeof window.Android.onUserLoggedIn === 'function') {
            window.Android.onUserLoggedIn(auth.currentUser.uid);
          }
        }
      }
    } catch (error: any) {
      console.warn('Auth error:', error);
      if (error.code === 'auth/email-already-in-use') {
        setError('البريد الإلكتروني مستخدم بالفعل.');
      } else if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
        setError('بيانات الدخول غير صحيحة. إذا كنت مستخدماً جديداً، يرجى النقر على "سجل الآن مجاناً" بالأسفل لإنشاء حساب أولاً.');
      } else {
        setError(`حدث خطأ: ${error.message || error.code}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const checkAndCreateUser = async (user: any, fallbackName?: string, selectedRole: string = 'user') => {
    const userRef = doc(db, 'users', user.uid);
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      return;
    }
    
    if (!userSnap.exists()) {
      const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase().padEnd(6, '0');
      const jojoId = `ID:${randomPart}`;
      
      const isAdminEmail = (email: string | null | undefined) => {
        return email === 'goonow0123@gmail.com' || email === 'aar55036@gmail.com' || email === 'admin@jojo.app';
      };

      try {
        await setDoc(userRef, {
          uid: user.uid,
          jojoId,
          displayName: user.displayName || fallbackName || 'مستخدم جديد',
          email: user.email || '',
          photoURL: user.photoURL || '',
          bio: 'مرحباً! أنا أستخدم تطبيق jojo للتواصل.',
          status: 'online',
          theme: 'emerald',
          profileCompleted: false,
          approved: isAdminEmail(user.email),
          role: isAdminEmail(user.email) ? 'admin' : selectedRole,
          createdAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0D14] flex flex-col lg:flex-row overflow-hidden font-sans selection:bg-brand-500/30 selection:text-brand-200" dir="rtl">
      {/* 
        ========================================
        LEFT PANE - BRANDING (Hidden on Mobile)
        ========================================
      */}
      <div className="hidden lg:flex flex-1 relative flex-col items-center justify-center p-12 border-l border-white/5 bg-slate-950">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute inset-0 opacity-20 mix-blend-overlay" style={{backgroundImage: "url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E')"}}></div>
        </div>

        <div className="relative z-10 flex flex-col items-center w-full max-w-md">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="mb-14 text-center"
          >
            <h1 className="text-4xl lg:text-5xl font-logo uppercase tracking-widest leading-none text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-white/60 drop-shadow-[0_0_30px_rgba(255,255,255,0.1)] select-none">
              JOJO
            </h1>
            <p className="font-display text-[10px] uppercase tracking-[0.4em] font-medium text-brand-400 mt-4">Secure Communication</p>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            transition={{ delay: 0.3 }}
            className="space-y-5 text-center w-full"
          >
            <h2 className="text-2xl lg:text-3xl font-bold leading-tight text-white mb-2">تواصل بكل أمان،<br /> في كل مكان.</h2>
            <p className="text-slate-400 text-sm leading-relaxed mb-8">
              انضم إلى آلاف المستخدمين الذين يثقون في منصتنا لحماية خصوصيتهم وتواصلهم اليومي المشفر من طرف إلى طرف.
            </p>
            
            <div className="space-y-4 pt-4 text-right">
              <motion.div 
                 initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }}
                 className="flex items-start gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/5 backdrop-blur-sm rtl-grid"
              >
                 <div className="w-10 h-10 rounded-full bg-brand-500/20 flex items-center justify-center flex-shrink-0 border border-brand-500/30">
                   <ShieldCheck className="w-5 h-5 text-brand-400" />
                 </div>
                 <div>
                    <h3 className="text-white font-bold text-sm mb-1">تشفير من طرف لطرف</h3>
                    <p className="text-slate-400 text-xs leading-relaxed">رسائلك محادثاتك محمية بأحدث تقنيات التشفير، الخصوصية هي أولويتنا.</p>
                 </div>
              </motion.div>
              
              <motion.div 
                 initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 }}
                 className="flex items-start gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/5 backdrop-blur-sm rtl-grid"
              >
                 <div className="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center flex-shrink-0 border border-indigo-500/30">
                   <Zap className="w-5 h-5 text-indigo-400" />
                 </div>
                 <div>
                    <h3 className="text-white font-bold text-sm mb-1">سرعة وموثوقية</h3>
                    <p className="text-slate-400 text-xs leading-relaxed">تزامن فوري للرسائل على جميع أجهزتك دون تأخير.</p>
                 </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* 
        ========================================
        RIGHT PANE - AUTH FORM (Full page mobile)
        ========================================
      */}
      <div className="flex-1 flex flex-col relative overflow-y-auto no-scrollbar pb-safe bg-[#0A0D14] w-full lg:max-w-xl">
        {/* Mobile Background Elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none lg:hidden">
        </div>

        <div className="w-full max-w-[400px] mx-auto px-6 sm:px-10 py-12 relative z-10 flex flex-col justify-center min-h-full lg:min-h-fit">
          
          {/* Mobile Only Header Logo */}
          <div className="lg:hidden flex flex-col items-center mb-8">
            <h1 className="text-4xl font-logo font-bold uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-br from-white to-white/60 drop-shadow-md select-none mb-1">JOJO</h1>
            <div className="font-display text-[9px] uppercase tracking-[0.3em] font-bold text-slate-400 opacity-90">Secure Messaging</div>
          </div>

          <div className="mb-8 text-right">
             <h2 className="text-2xl font-bold text-white mb-2">
               {isSignUp ? 'حساب جديد.' : 'تسجيل الدخول.'}
             </h2>
             <p className="text-slate-400 text-sm font-medium leading-relaxed">
               {isSignUp ? 'انضم إلى منصة التواصل الأكثر أماناً.' : 'أدخل بياناتك للمتابعة إلى حسابك المشفر.'}
             </p>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-5">
            <AnimatePresence>
              {error && (
                <motion.div 
                  initial={{ opacity: 0, height: 0, y: -10 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -10 }}
                  className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-2xl flex items-start gap-3 overflow-hidden"
                >
                  <div className="w-6 h-6 rounded-full bg-rose-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-rose-500 text-xs font-black">!</span>
                  </div>
                  <p className="text-rose-200 text-xs font-medium leading-relaxed pt-1">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-4">
              {isSignUp && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    className="space-y-1.5 group"
                  >
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">الاسم الكامل</label>
                    <div className="relative">
                      <UserIcon className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 group-focus-within:text-brand-400 transition-colors" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="أدخل اسمك الكريم"
                        className="w-full bg-[#131824] border border-white/5 rounded-xl py-3 pr-12 pl-4 text-white placeholder-slate-600 outline-none focus:border-brand-500/50 focus:bg-[#161d2b] focus:shadow-[0_0_20px_rgba(14,165,233,0.1)] transition-all text-xs font-semibold"
                      />
                    </div>
                  </motion.div>
              )}
              
              <div className="space-y-1.5 group">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">البريد الإلكتروني</label>
                <div className="relative">
                  <Mail className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 group-focus-within:text-brand-400 transition-colors" />
                  <input
                    type="text"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="البريد الإلكتروني أو كود المسؤول"
                    className="w-full bg-[#131824] border border-white/5 rounded-xl py-3 pr-12 pl-4 text-white placeholder-slate-600 outline-none focus:border-brand-500/50 focus:bg-[#161d2b] focus:shadow-[0_0_20px_rgba(14,165,233,0.1)] transition-all text-xs font-semibold dir-ltr text-right"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="space-y-1.5 group">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">كلمة المرور</label>
                <div className="relative">
                  <Lock className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 group-focus-within:text-brand-400 transition-colors" />
                  <input
                    type="password"
                    required
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#131824] border border-white/5 rounded-xl py-3 pr-12 pl-4 text-white placeholder-slate-600 outline-none focus:border-brand-500/50 focus:bg-[#161d2b] focus:shadow-[0_0_20px_rgba(14,165,233,0.1)] transition-all text-xs font-semibold dir-ltr text-right"
                    dir="ltr"
                  />
                </div>
              </div>

              {isSignUp && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  className="space-y-1.5 group"
                >
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <Lock className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 group-focus-within:text-brand-400 transition-colors" />
                    <input
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-[#131824] border border-white/5 rounded-xl py-3 pr-12 pl-4 text-white placeholder-slate-600 outline-none focus:border-brand-500/50 focus:bg-[#161d2b] focus:shadow-[0_0_20px_rgba(14,165,233,0.1)] transition-all text-xs font-semibold dir-ltr text-right"
                      dir="ltr"
                    />
                  </div>
                </motion.div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-500 hover:bg-brand-400 text-slate-950 font-black py-4 rounded-xl shadow-lg hover:shadow-brand-500/20 active:scale-[0.98] transition-all duration-300 disabled:opacity-50 mt-6 relative overflow-hidden group border-none"
            >
              <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out"></div>
              <div className="relative flex items-center justify-center gap-2">
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                    <span className="text-sm font-bold">جاري المعالجة...</span>
                  </>
                ) : (
                  <span className="text-sm font-black tracking-wide">{isSignUp ? 'إنشاء حساب جديد' : 'الدخول إلى حسابي'}</span>
                )}
              </div>
            </button>
          </form>

          {/* Toggle Login/Signup */}
          <div className="mt-6 text-center bg-[#131824]/50 border border-white/5 rounded-xl p-4 backdrop-blur-sm">
             <p className="text-slate-400 text-xs font-medium">
               {isSignUp ? 'هل تمتلك حساباً بالفعل؟' : 'ليس لديك حساب؟'}
             </p>
             <button 
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError('');
                }}
                className="mt-2 text-brand-400 hover:text-brand-300 font-bold text-sm transition-colors py-1 px-4"
             >
                {isSignUp ? 'قم بتسجيل الدخول من هنا' : 'سجل الآن مجاناً'}
             </button>
          </div>

          <div className="mt-auto pt-10 text-center pb-4 opacity-50">
             <p className="text-slate-600 text-[9px] uppercase tracking-widest font-mono">
               © {new Date().getFullYear()} JOJO Secure Messaging
             </p>
          </div>

        </div>
      </div>
    </div>
  );
}

