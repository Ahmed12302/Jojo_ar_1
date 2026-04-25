import { useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { MessageSquare, Users, UserCircle, LogOut, Image as ImageIcon, UserPlus, Phone, CircleDashed, Plus } from 'lucide-react';
import { JojoLogo } from './JojoLogo';
import { useTheme } from '../ThemeContext';

interface LayoutProps {
  user: User;
}

export default function Layout({ user }: LayoutProps) {
  const location = useLocation();
  const isChatDetail = location.pathname.startsWith('/chats/');
  const isViewingStory = location.pathname === '/stories' && location.search.includes('view=');
  const hideBottomNav = isChatDetail || isViewingStory;
  const [totalUnread, setTotalUnread] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [profile, setProfile] = useState<any>(null);
  const { theme, uiPrefs } = useTheme();

  useEffect(() => {
    // Current user profile
    const unsubscribeUser = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setProfile(doc.data());
      }
    });

    // Unread messages
    const qChats = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubscribeChats = onSnapshot(qChats, (snapshot) => {
      let count = 0;
      snapshot.docs.forEach(doc => {
        const data = doc.data();
        count += (data[`unreadCount_${user.uid}`] || 0);
      });
      setTotalUnread(count);
    }, (error) => {
      console.error('Layout Chats error:', error);
    });

    // Pending friend requests
    const qRequests = query(
      collection(db, 'friendRequests'),
      where('toUserId', '==', user.uid)
    );

    const unsubscribeRequests = onSnapshot(qRequests, (snapshot) => {
      const count = snapshot.docs.filter(doc => doc.data().status === 'pending').length;
      setPendingRequests(count);
    }, (error) => {
      console.error('Layout Requests error:', error);
    });

    return () => {
      unsubscribeUser();
      unsubscribeChats();
      unsubscribeRequests();
    };
  }, [user.uid]);

  const handleLogout = () => {
    auth.signOut();
  };

  const navItems = [
    { path: '/', icon: MessageSquare, label: 'الدردشات', badge: totalUnread },
    { path: '/calls', icon: Phone, label: 'المكالمات' },
    { path: '/stories', icon: CircleDashed, label: 'الحالات' },
    { path: '/groups', icon: Users, label: 'المجموعات' },
    { path: '/profile', icon: UserCircle, label: 'الإعدادات' },
  ];

  const isNeumorphic = theme?.startsWith('neumorphic');
  const isDelta = theme?.includes('delta') || uiPrefs?.homeStyle === 'delta-old' || uiPrefs?.homeStyle === 'delta-new' || uiPrefs?.homeStyle === 'delta-ultra';
  
  const isDeltaUltra = uiPrefs?.homeStyle === 'delta-ultra' || theme === 'delta-ultra';

  return (
    <div className="flex h-full w-full bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-hidden" dir="rtl">
      {/* Professional Background Pattern */}
      {!isNeumorphic && !isDelta && (
        <div className="absolute inset-0 pointer-events-none z-0 opacity-20" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%239C92AC' fill-opacity='0.15'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
        }} />
      )}

      {isNeumorphic && (
        <div className="hidden md:block">
          {/* Vertical Text */}
          <div className="absolute top-1/2 -mr-32 right-0 -translate-y-1/2 rotate-90 pointer-events-none text-transparent opacity-40 mix-blend-overlay z-0"
            style={{ 
              WebkitTextStroke: '2px var(--text-secondary)',
              fontSize: '12vh', 
              fontWeight: 900, 
              fontFamily: 'Syne, sans-serif',
              letterSpacing: '0.1em'
            }}>
            {profile?.neumorphicText1 || 'MORPHISM'}
          </div>

          {/* Horizontal Text */}
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 pointer-events-none text-transparent opacity-20 mix-blend-overlay z-0 w-full text-center"
            style={{ 
              WebkitTextStroke: '2px var(--text-secondary)',
              fontSize: '10vw', 
              fontWeight: 900, 
              fontFamily: 'Righteous, sans-serif',
              letterSpacing: '0.05em'
            }}>
            {profile?.neumorphicText2 || 'DesigN'}
          </div>
        </div>
      )}

      {/* Delta Background Decoration */}
      {isDelta && (
        <div className="hidden" />
      )}

      {/* Sidebar for Desktop */}
      <aside className={`hidden md:flex flex-col w-72 border-e border-[var(--border-color)] z-20 pt-safe pb-safe ${isNeumorphic ? 'bg-transparent' : isDelta ? 'glass bg-[var(--bg-primary)]' : 'glass bg-[var(--bg-secondary)]'}`}>
        <div className="p-8 flex items-center gap-4">
          <div className={`rounded-2xl p-2 ${isDelta ? 'bg-[var(--brand-500)] text-white shadow-xl shadow-[var(--brand-500)]/30' : 'shadow-[0_0_20px_rgba(14,165,233,0.2)] bg-brand-500/10'}`}>
            <JojoLogo className={`w-10 h-10 ${isDelta ? 'text-white' : ''}`} />
          </div>
          <span className="text-3xl font-logo text-[var(--text-primary)] tracking-tight">jojo</span>
        </div>

        <nav className="flex-1 px-4 space-y-2 mt-4">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-4 px-5 py-4 rounded-2xl transition-all duration-300 ${
                  isActive
                    ? isDelta 
                      ? 'bg-[var(--bg-secondary)] text-[var(--brand-500)] border border-[var(--border-color)] shadow-sm'
                      : 'bg-brand-500/10 text-brand-500 border border-brand-500/20 shadow-[inset_0_0_10px_rgba(14,165,233,0.05)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <item.icon className={`w-5 h-5 ${isActive ? (isDelta ? 'fill-[var(--brand-500)]/10' : 'fill-brand-500/10') : ''}`} />
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className={`absolute -top-2 -right-2 text-[var(--bg-primary)] text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-[var(--bg-primary)] shadow-lg ${isDelta ? 'bg-red-500' : 'bg-brand-500'}`}>
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </div>
                  <span className="font-bold text-base">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-6 border-t border-[var(--border-color)]">
          <div className={`flex items-center gap-3 p-4 rounded-2xl border ${isNeumorphic ? 'neu-pressed' : 'bg-[var(--bg-tertiary)] border-[var(--border-color)]'}`}>
            <img
              src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}&background=0ea5e9&color=fff`}
              alt={user.displayName || 'User'}
              className="w-10 h-10 rounded-full bg-slate-800 border-2 border-[var(--border-color)]"
              referrerPolicy="no-referrer"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                {user.displayName}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-400/10 rounded-xl transition-colors"
              title="تسجيل الخروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 flex flex-col min-w-0 overflow-hidden relative z-10 ${isNeumorphic || isDelta ? 'bg-transparent' : 'bg-[var(--bg-primary)]'} ${!isChatDetail ? '' : ''}`}>
        <Outlet />
      </main>

      {/* Normal / Neumorphic Bottom Nav for Mobile */}
      {!hideBottomNav && !isDelta && uiPrefs?.homeStyle !== 'delta-new' && (
        <div className={`md:hidden fixed z-[90] pb-safe pointer-events-none ${isNeumorphic ? 'bottom-4 inset-x-0 w-full px-6' : 'bottom-6 inset-x-0 w-full px-4'}`}>
          <nav className={`pointer-events-auto ${isNeumorphic ? 'neu-flat h-16 w-full items-center flex justify-around px-1 relative' : 'glass bg-[var(--bg-secondary)] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] w-full flex justify-around p-1.5'} rounded-[2rem]`}>
            {navItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  isNeumorphic 
                    ? `flex flex-col flex-1 justify-center items-center h-full transition-all`
                    : `flex flex-col items-center justify-center p-2 rounded-2xl transition-all flex-1 ${isActive ? 'text-brand-500 bg-brand-500/10' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`
                }
              >
                {({ isActive }) => (
                  <div className={isNeumorphic ? `flex items-center justify-center transition-all w-12 h-12 rounded-[1.2rem] shrink-0 ${isActive ? 'neu-pressed text-[var(--color-brand-400)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}` : 'flex flex-col items-center justify-center w-full'}>
                    <>
                      <div className="relative flex justify-center">
                        <item.icon className={isNeumorphic ? `w-6 h-6` : `w-5 h-5 ${isActive ? 'fill-brand-500/10' : ''}`} />
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className={`absolute -top-1.5 -right-1.5 flex items-center justify-center font-black ${isNeumorphic ? 'bg-rose-500 text-white text-[8px] w-4 h-4 rounded-full shadow-lg' : 'bg-brand-500 text-[var(--bg-primary)] text-[9px] w-4 h-4 rounded-full border-2 border-[var(--bg-primary)] shadow-lg'}`}>
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </div>
                      {!isNeumorphic && <span className="text-[9px] mt-1 font-bold tracking-tight text-center">{item.label}</span>}
                    </>
                  </div>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      )}

      {/* Delta Bottom Nav for Mobile - Custom Floating Tab Bar Layout */}
      {!hideBottomNav && (isDelta || uiPrefs?.homeStyle === 'delta-new' || isDeltaUltra) && (
        <div className={`md:hidden fixed z-50 ${isDeltaUltra ? 'bottom-2 inset-x-0 w-full px-4' : 'bottom-0 inset-x-0 w-full'} pointer-events-none pb-safe`}>
          <div className={`pointer-events-auto ${isDeltaUltra ? 'bg-gradient-to-r from-purple-900/90 to-rose-900/90 backdrop-blur-xl rounded-[2rem] px-2 py-3 border border-white/10 shadow-[0_20px_40px_rgba(225,29,72,0.2)] w-full' : 'bg-[var(--bg-secondary)] border-t border-[var(--border-color)] px-2 pt-2 pb-1 w-full'} flex items-center justify-between relative overflow-visible`}>
            
            {/* Left Nav Items */}
            <div className={`flex flex-1 justify-around ${isDeltaUltra ? '' : 'pb-2'}`}>
              {[navItems[0], navItems[1]].map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95 ${isActive ? (isDeltaUltra ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]' : 'text-[var(--brand-500)]') : (isDeltaUltra ? 'text-white/60 hover:text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`
                  }
                >
                  {({ isActive }) => (
                    <div className="flex flex-col items-center justify-center w-full">
                      <div className="relative mb-1 flex items-center justify-center">
                        <item.icon className={`w-6 h-6 outline-none ${isActive ? (isDeltaUltra ? '' : 'fill-[var(--brand-500)]/20 shadow-[0_0_15px_var(--brand-500)] shadow-opacity-20 rounded-full') : ''}`} strokeWidth={isActive ? 2.5 : 2} />
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center shadow-sm">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </div>
                      {!isDeltaUltra && <span className="text-[10px] font-semibold text-center mt-0.5">{item.label}</span>}
                    </div>
                  )}
                </NavLink>
              ))}
            </div>

            {/* Custom Floating Action Button Area (Delta feature) */}
            <div className={`w-16 flex justify-center ${isDeltaUltra ? '-mt-14 mb-2' : 'pb-8'} z-50`}>
               <NavLink to="/network" className={`w-14 h-14 ${isDeltaUltra ? 'bg-gradient-to-tr from-rose-500 to-purple-600 shadow-[0_10px_25px_rgba(225,29,72,0.4)] border border-white/20' : 'bg-[var(--brand-500)] shadow-[0_8px_20px_var(--brand-500)] border-4 border-[var(--bg-secondary)]'} rounded-full flex items-center justify-center shadow-opacity-40 text-white hover:scale-105 active:scale-90 transition-all outline-none`}>
                 <Plus className="w-6 h-6" strokeWidth={3} />
               </NavLink>
            </div>

            {/* Right Nav Items */}
            <div className={`flex flex-1 justify-around ${isDeltaUltra ? '' : 'pb-2'}`}>
              {[navItems[2], navItems[3], navItems[4]].map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center p-2 rounded-xl transition-all active:scale-95 ${isActive ? (isDeltaUltra ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]' : 'text-[var(--brand-500)]') : (isDeltaUltra ? 'text-white/60 hover:text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')}`
                  }
                >
                  {({ isActive }) => (
                    <div className="flex flex-col items-center justify-center w-full">
                      <div className="relative mb-1 flex items-center justify-center">
                        <item.icon className={`w-6 h-6 outline-none ${isActive ? (isDeltaUltra ? '' : 'fill-[var(--brand-500)]/20 shadow-[0_0_15px_var(--brand-500)] shadow-opacity-20 rounded-full') : ''}`} strokeWidth={isActive ? 2.5 : 2} />
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center shadow-sm">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </div>
                      {!isDeltaUltra && <span className="text-[10px] font-semibold text-center mt-0.5">{item.label}</span>}
                    </div>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
