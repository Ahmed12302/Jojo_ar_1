import React, { useState, useEffect } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, deleteDoc, orderBy } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { 
  Shield, 
  UserCheck, 
  UserX, 
  Search, 
  Filter, 
  Trash2, 
  Crown, 
  LogOut, 
  Users, 
  Clock, 
  CheckCircle2, 
  MoreVertical,
  ChevronLeft,
  ArrowRight,
  TrendingUp,
  Activity
} from 'lucide-react';
import { toast } from '../utils/toast';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { notificationService } from '../services/notificationService';

export default function AdminDashboard() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'approved'>('all');
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let unsubscribeData: (() => void) | undefined;

    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      if (user) {
        const checkAdmin = async () => {
          const { getDoc, doc } = await import('firebase/firestore');
          const docSnap = await getDoc(doc(db, 'users', user.uid));
          if (docSnap.exists() && docSnap.data().role === 'admin') {
            setIsAdmin(true);
          }
        };
        checkAdmin();

        const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
        unsubscribeData = onSnapshot(q, (snapshot) => {
          const usersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setUsers(usersData);
          setLoading(false);
        }, (error) => {
          console.error('Firestore error:', error);
          setLoading(false);
        });
      } else {
        navigate('/login');
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeData) unsubscribeData();
    };
  }, [navigate]);

  const handleApprove = async (userId: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { approved: true });
      toast.success('تم تفعيل الحساب بنجاح');
      setSelectedUser(null);
      // Notify the user
      notificationService.sendGenericNotification(
        userId, 
        '🎉 تم تفعيل حسابك', 
        'مرحباً بك في التطبيق! يمكنك الآن استخدام كافة الميزات بحرية.',
        { type: 'account_approved' }
      );
    } catch (error) {
      toast.error('حدث خطأ أثناء التفعيل');
    }
  };

  const handleDelete = async (userId: string) => {
    try {
      await deleteDoc(doc(db, 'users', userId));
      toast.success('تم حذف الحساب نهائياً');
      setSelectedUser(null);
    } catch (error) {
      toast.error('حدث خطأ أثناء الحذف');
    }
  };

  const handleBlockUser = async (userId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'blocked' ? 'active' : 'blocked';
    try {
      await updateDoc(doc(db, 'users', userId), { status: newStatus });
      toast.success(newStatus === 'blocked' ? 'تم حظر المستخدم بنجاح' : 'تم رفع الحظر عن المستخدم');
      setSelectedUser(null);
      // Let Notification fire if we unblocked
      if (newStatus === 'active') {
          notificationService.sendGenericNotification(
              userId,
              'تنبيه الحساب',
              'لقد تم رفع الحظر عن حسابك، يمكنك الآن العودة للتطبيق مجدداً.',
              { type: 'account_unblocked' }
          );
      }
    } catch (error) {
      toast.error('حدث خطأ أثناء تغيير حالة الحظر');
    }
  };

  const handleToggleRole = async (userId: string, currentRole: string) => {
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      toast.success(newRole === 'admin' ? 'تم منح صلاحيات المسؤول' : 'تم سحب صلاحيات المسؤول');
      setSelectedUser(null);
      
      const title = newRole === 'admin' ? 'ترقية للإدارة 👑' : 'تغيير صلاحيات الحساب';
      const body = newRole === 'admin' ? 'تمت ترقية حسابك إلى مسؤول النظام.' : 'تم تعديل صلاحيات حسابك إلى مستخدم عادي.';
      notificationService.sendGenericNotification(userId, title, body, { type: 'role_changed' });
    } catch (error) {
      toast.error('حدث خطأ أثناء تغيير الرتبة');
    }
  };

  const filteredUsers = users.filter(user => {
    const matchesSearch = 
      user.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) || 
      user.jojoId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (activeTab === 'pending') return matchesSearch && !user.approved;
    if (activeTab === 'approved') return matchesSearch && user.approved;
    return matchesSearch;
  });

  const stats = {
    total: users.length,
    pending: users.filter(u => !u.approved).length,
    active: users.filter(u => u.approved).length
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin mb-4" />
        <p className="text-slate-400 font-bold animate-pulse">جاري تحميل البيانات...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col pb-24" dir="rtl">
      {/* Dynamic Background */}
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(14,165,233,0.15),transparent_70%)] pointer-events-none" />
      
      {/* Android Style Top App Bar */}
      <header className="sticky top-0 z-50 bg-slate-950/80 backdrop-blur-2xl border-b border-white/5 pt-safe mt-4 pb-4">
        <div className="px-6 flex items-center justify-between">
          {!showSearch ? (
            <>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => navigate('/')}
                  className="p-2 -mr-2 text-slate-400 hover:text-white transition-colors"
                >
                  <ArrowRight className="w-6 h-6" />
                </button>
                <div className="flex flex-col">
                  <h1 className="text-lg font-black tracking-tight leading-none">لوحة التحكم</h1>
                  <span className="text-[10px] font-bold text-brand-500 uppercase tracking-widest mt-0.5">ADMIN MODE</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setShowSearch(true)}
                  className="p-2.5 bg-white/5 rounded-xl text-slate-400"
                >
                  <Search className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => {
                    sessionStorage.removeItem('admin_access');
                    localStorage.removeItem('admin_access');
                    auth.signOut();
                    navigate('/login');
                  }}
                  className="p-2.5 bg-rose-500/10 rounded-xl text-rose-500"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </>
          ) : (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex-1 flex items-center gap-3"
            >
              <button onClick={() => setShowSearch(false)} className="text-slate-400">
                <ArrowRight className="w-6 h-6" />
              </button>
              <input 
                autoFocus
                type="text"
                placeholder="ابحث بالاسم أو المعرف..."
                className="flex-1 bg-transparent border-none outline-none text-white font-bold"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="text-slate-400 text-xs font-black">
                  مسح
                </button>
              )}
            </motion.div>
          )}
        </div>

        {/* Dynamic Tabs */}
        <div className="flex px-4 py-2 gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'الكل', icon: Users, count: stats.total },
            { id: 'pending', label: 'بانتظار المراجعة', icon: Clock, count: stats.pending, color: 'text-amber-500' },
            { id: 'approved', label: 'المعتمدين', icon: CheckCircle2, count: stats.active, color: 'text-emerald-500' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl whitespace-nowrap transition-all border ${
                activeTab === tab.id 
                ? 'bg-brand-500 text-slate-950 border-brand-500 shadow-lg shadow-brand-500/20 scale-95' 
                : 'bg-white/5 text-slate-400 border-white/5'
              }`}
            >
              <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? '' : tab.color}`} />
              <span className="text-xs font-black">{tab.label}</span>
              {tab.count > 0 && (
                <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                  activeTab === tab.id ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-2xl mx-auto w-full z-10">
        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-brand-500/10 border border-brand-500/20 p-4 rounded-[24px] relative overflow-hidden group">
            <TrendingUp className="absolute -right-2 -bottom-2 w-16 h-16 text-brand-500/10 group-hover:scale-110 transition-transform" />
            <span className="text-[10px] font-black text-brand-400 uppercase tracking-tighter">إجمالي طلبات الانضمام</span>
            <p className="text-3xl font-black text-white mt-1">{stats.total}</p>
          </div>
          <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-[24px] relative overflow-hidden group">
            <Activity className="absolute -right-2 -bottom-2 w-16 h-16 text-emerald-500/10 group-hover:scale-110 transition-transform" />
            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-tighter">الحسابات النشطة</span>
            <p className="text-3xl font-black text-white mt-1">{stats.active}</p>
          </div>
        </div>

        {/* User Cards List */}
        <div className="space-y-3">
          <AnimatePresence mode="popLayout">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((user, index) => (
                <motion.div
                  key={user.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => setSelectedUser(user)}
                  className="bg-slate-900/40 backdrop-blur-xl border border-white/5 p-4 rounded-[28px] flex items-center gap-4 active:scale-95 transition-transform cursor-pointer hover:bg-white/[0.04]"
                >
                  <div className="relative">
                    <img 
                      src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName)}&background=random`} 
                      alt="" 
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-white/10"
                    />
                    {user.approved && (
                      <div className="absolute -bottom-1 -right-1 bg-emerald-500 p-1 rounded-full border-2 border-slate-900">
                        <UserCheck className="w-2.5 h-2.5 text-white" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <h3 className="text-sm font-black text-white truncate">{user.displayName}</h3>
                      {user.role === 'admin' && <Crown className="w-3.5 h-3.5 text-indigo-400" />}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate font-mono">{user.jojoId} • {user.email}</p>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                       {user.status === 'blocked' ? (
                         <span className="bg-rose-500/10 text-rose-500 text-[9px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 border border-rose-500/20">
                           <Shield className="w-2.5 h-2.5" /> محظور
                         </span>
                       ) : !user.approved ? (
                         <span className="bg-amber-500/10 text-amber-500 text-[9px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 border border-amber-500/20">
                           <Clock className="w-2.5 h-2.5" /> بانتظار المراجعة
                         </span>
                       ) : (
                         <span className="bg-emerald-500/10 text-emerald-500 text-[9px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 border border-emerald-500/20">
                           <Activity className="w-2.5 h-2.5" /> حساب نشط
                         </span>
                       )}
                    </div>
                  </div>

                  <button className="p-2 text-slate-600">
                    <MoreVertical className="w-5 h-5" />
                  </button>
                </motion.div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-slate-600">
                <Users className="w-16 h-16 mb-4 opacity-10" />
                <p className="font-bold">لا يوجد مستخدمين لعرضهم</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* User Actions Bottom Sheet (Simulated) */}
      <AnimatePresence>
        {selectedUser && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedUser(null)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 20 }}
              className="fixed bottom-0 left-0 right-0 bg-slate-900 rounded-t-[40px] border-t border-white/10 z-[70] p-8 pb-12 shadow-2xl overflow-hidden"
            >
               {/* Backdrop decoration */}
               <div className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-1.5 bg-white/20 rounded-full mt-4" />
               
               <div className="flex flex-col items-center mb-10 text-center">
                  <img 
                    src={selectedUser.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(selectedUser.displayName)}&background=random`} 
                    alt="" 
                    className="w-20 h-20 rounded-[32px] border-4 border-white/5 shadow-2xl mb-4"
                  />
                  <h2 className="text-xl font-black text-white">{selectedUser.displayName}</h2>
                  <p className="text-slate-400 text-xs font-mono mt-1">{selectedUser.jojoId}</p>
               </div>

               <div className="grid grid-cols-2 gap-4">
                  {!selectedUser.approved ? (
                    <button 
                      onClick={() => handleApprove(selectedUser.id)}
                      className="flex flex-col items-center justify-center p-6 bg-emerald-500 text-slate-950 rounded-[32px] gap-2 active:scale-95 transition-transform"
                    >
                      <UserCheck className="w-6 h-6" />
                      <span className="text-sm font-black">موافقة وتفعيل</span>
                    </button>
                  ) : (
                    <button 
                      disabled
                      className="flex flex-col items-center justify-center p-6 bg-slate-800 text-slate-500 rounded-[32px] gap-2 opacity-50 cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-6 h-6" />
                      <span className="text-sm font-black">مفعل مسبقاً</span>
                    </button>
                  )}

                  <button 
                    onClick={() => handleToggleRole(selectedUser.id, selectedUser.role)}
                    className={`flex flex-col items-center justify-center p-6 rounded-[32px] gap-2 active:scale-95 transition-transform ${
                      selectedUser.role === 'admin' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/20' : 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                    }`}
                  >
                    <Crown className="w-6 h-6" />
                    <span className="text-sm font-black">
                      {selectedUser.role === 'admin' ? 'سحب رتبة مسؤول' : 'منح رتبة مسؤول'}
                    </span>
                  </button>

                  <button 
                    onClick={() => handleBlockUser(selectedUser.id, selectedUser.status)}
                    className={`col-span-2 flex items-center justify-center p-4 rounded-[32px] gap-3 active:scale-95 transition-transform border ${
                        selectedUser.status === 'blocked' 
                        ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' 
                        : 'bg-orange-500/10 text-orange-500 border-orange-500/20'
                    }`}
                  >
                    <Shield className="w-5 h-5" />
                    <span className="text-sm font-black">
                        {selectedUser.status === 'blocked' ? 'رفع الحظر عن الحساب' : 'حظر هذا الحساب'}
                    </span>
                  </button>

                  <button 
                    onClick={() => handleDelete(selectedUser.id)}
                    className="col-span-2 flex items-center justify-center p-4 bg-rose-500/10 text-rose-500 rounded-[32px] gap-3 active:scale-95 transition-transform border border-rose-500/20"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span className="text-sm font-black">حذف هذا الحساب نهائياً</span>
                  </button>
               </div>

               <button 
                 onClick={() => setSelectedUser(null)}
                 className="w-full mt-6 py-4 text-slate-500 font-black text-sm"
               >
                 إغلاق القائمة
               </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
