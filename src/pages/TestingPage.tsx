import React, { useState } from 'react';
import { ChevronRight, Play, AlertCircle, CheckCircle } from 'lucide-react';

/**
 * صفحة اختبار الأصوات والإشعارات والمكالمات
 * متوفرة فقط في بيئة التطوير
 */
export function TestingPage() {
  const [results, setResults] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);

  const addResult = (key: string, data: any) => {
    setResults(prev => ({ ...prev, [key]: data }));
  };

  const testSound = async (soundName: string, soundPath: string) => {
    try {
      // تجربة مع Android
      if (window.Android?.playSound) {
        window.Android.playSound(soundName);
        addResult(`sound_${soundName}`, { status: '✓', message: 'تشغيل صوت Android' });
      } else {
        // تجربة مع Web Audio API
        const audio = new Audio(soundPath);
        await audio.play();
        setTimeout(() => audio.pause(), 1000);
        addResult(`sound_${soundName}`, { status: '✓', message: 'تشغيل صوت الويب' });
      }
    } catch (e: any) {
      addResult(`sound_${soundName}`, { status: '✗', message: e.message });
    }
  };

  const testFCMToken = () => {
    try {
      if (window.Android?.getFCMToken) {
        const token = window.Android.getFCMToken();
        if (token) {
          addResult('fcm_token', { status: '✓', token: token.substring(0, 30) + '...' });
        } else {
          addResult('fcm_token', { status: '⚠', message: 'Token فارغ - تأكد من Firebase' });
        }
      } else {
        addResult('fcm_token', { status: 'ℹ', message: 'متصفح عادي (بدون Android Bridge)' });
      }
    } catch (e: any) {
      addResult('fcm_token', { status: '✗', message: e.message });
    }
  };

  const testNotification = () => {
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          new Notification('Jojo14 اختبار', {
            body: 'وصل الإشعار بنجاح! 🎉',
            icon: '/logo.svg'
          });
          addResult('notification', { status: '✓', message: 'إشعار تجريبي تم إرساله' });
        } else if (Notification.permission === 'default') {
          Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
              addResult('notification', { status: '✓', message: 'تم منح الصلاحية' });
            }
          });
        } else {
          addResult('notification', { status: '⚠', message: 'تم رفض صلاحية الإشعارات' });
        }
      } else {
        addResult('notification', { status: 'ℹ', message: 'الإشعارات غير مدعومة' });
      }
    } catch (e: any) {
      addResult('notification', { status: '✗', message: e.message });
    }
  };

  const testVibration = () => {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(100);
        addResult('vibration', { status: '✓', message: 'اهتزاز Web API' });
      } else if (window.Android?.vibrate) {
        window.Android.vibrate(100);
        addResult('vibration', { status: '✓', message: 'اهتزاز Android' });
      } else {
        addResult('vibration', { status: 'ℹ', message: 'الاهتزاز غير مدعوم' });
      }
    } catch (e: any) {
      addResult('vibration', { status: '✗', message: e.message });
    }
  };

  const testCallStart = () => {
    try {
      if (window.Android?.startNativeCall) {
        window.Android.startNativeCall(
          'test-room',
          'test-user',
          'اختبار',
          '',
          'audio'
        );
        addResult('call', { status: '✓', message: 'تم بدء المكالمة الأصلية' });
      } else {
        addResult('call', { status: 'ℹ', message: 'بدون Android Bridge (متصفح عادي)' });
      }
    } catch (e: any) {
      addResult('call', { status: '✗', message: e.message });
    }
  };

  const testAll = async () => {
    setLoading(true);
    setResults({});
    
    await testFCMToken();
    await testNotification();
    await testVibration();
    await testSound('incoming', '/sounds/incoming.mp3');
    await testSound('message', '/sounds/message.mp3');
    await testCallStart();
    
    setLoading(false);
  };

  const TestResult = ({ name, result }: any) => {
    const isSuccess = result.status === '✓';
    const isInfo = result.status === 'ℹ';
    const isWarning = result.status === '⚠';
    
    return (
      <div className="p-4 border border-slate-700 rounded-lg">
        <div className="flex items-start gap-3">
          {isSuccess && <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />}
          {isInfo && <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />}
          {isWarning && <AlertCircle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />}
          {!isSuccess && !isInfo && !isWarning && <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />}
          
          <div>
            <p className="font-semibold text-white capitalize">{name}</p>
            <p className="text-sm text-slate-400">
              {result.message || result.token || JSON.stringify(result)}
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 p-6 bg-slate-950" dir="rtl">
      <div className="max-w-2xl mx-auto">
        {/* العنوان */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">🧪 صفحة الاختبار</h1>
          <p className="text-slate-400">اختبر الأصوات والإشعارات والمكالمات</p>
        </div>

        {/* أزرار الاختبار */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <button
            onClick={() => testSound('incoming', '/sounds/incoming.mp3')}
            className="flex items-center gap-2 p-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
          >
            <Play className="w-4 h-4" />
            صوت مكالمة واردة
          </button>

          <button
            onClick={() => testSound('message', '/sounds/message.mp3')}
            className="flex items-center gap-2 p-3 bg-green-600 hover:bg-green-700 text-white rounded-lg transition"
          >
            <Play className="w-4 h-4" />
            صوت الرسالة
          </button>

          <button
            onClick={testFCMToken}
            className="flex items-center gap-2 p-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition"
          >
            <ChevronRight className="w-4 h-4" />
            اختبار FCM Token
          </button>

          <button
            onClick={testNotification}
            className="flex items-center gap-2 p-3 bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition"
          >
            <ChevronRight className="w-4 h-4" />
            اختبار الإشعارات
          </button>

          <button
            onClick={testVibration}
            className="flex items-center gap-2 p-3 bg-pink-600 hover:bg-pink-700 text-white rounded-lg transition"
          >
            <ChevronRight className="w-4 h-4" />
            اختبار الاهتزاز
          </button>

          <button
            onClick={testCallStart}
            className="flex items-center gap-2 p-3 bg-red-600 hover:bg-red-700 text-white rounded-lg transition"
          >
            <ChevronRight className="w-4 h-4" />
            اختبار المكالمة
          </button>
        </div>

        {/* زر الاختبار الشامل */}
        <button
          onClick={testAll}
          disabled={loading}
          className="w-full mb-8 p-4 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 disabled:opacity-50 text-white font-bold rounded-lg transition flex items-center justify-center gap-2"
        >
          {loading ? 'جاري الاختبار...' : '🚀 اختبار جميع الميزات'}
        </button>

        {/* النتائج */}
        {Object.keys(results).length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-white">📋 النتائج:</h2>
            {Object.entries(results).map(([key, result]) => (
              <TestResult key={key} name={key} result={result} />
            ))}
          </div>
        )}

        {/* معلومات النظام */}
        <div className="mt-8 p-4 bg-slate-900 rounded-lg border border-slate-700">
          <h3 className="text-lg font-bold text-white mb-4">📊 معلومات النظام</h3>
          <div className="space-y-2 text-sm text-slate-400">
            <p>Platform: {navigator.platform}</p>
            <p>User Agent: {navigator.userAgent.substring(0, 50)}...</p>
            <p>Language: {navigator.language}</p>
            <p>Online: {navigator.onLine ? '✓ نعم' : '✗ لا'}</p>
            <p>Android Bridge: {window.Android ? '✓ متاح' : '✗ غير متاح'}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TestingPage;
