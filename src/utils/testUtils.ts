/**
 * اختبار الأصوات والإشعارات والمكالمات
 * يمكن استخدام هذا الملف في بيئة التطوير (متصفح) للاختبار
 * ويمكن تشغيله من وحدة تحكم المتصفح
 */

// اختبار الأصوات
window.testSounds = async () => {
  console.log('🔊 اختبار الأصوات...');
  
  const sounds = {
    incoming: '/sounds/incoming.mp3',
    outgoing: '/sounds/outgoing.mp3',
    message: '/sounds/message.mp3',
    ended: '/sounds/ended.mp3',
    offline: '/sounds/offline.mp3'
  };
  
  for (const [name, url] of Object.entries(sounds)) {
    try {
      const audio = new Audio(url);
      await audio.play();
      console.log(`✓ ${name}: تشغيل الصوت...`);
      
      // إيقاف بعد ثانية
      setTimeout(() => audio.pause(), 1000);
    } catch (e) {
      console.error(`✗ ${name}: فشل - ${e.message}`);
    }
  }
};

// اختبار FCM Token محاكاة
window.testFCMToken = () => {
  console.log('🔔 اختبار FCM Token...');
  
  // إذا كان Android متوفراً
  if (window.Android && window.Android.getFCMToken) {
    try {
      const token = window.Android.getFCMToken();
      if (token) {
        console.log('✓ FCM Token:', token);
        return token;
      } else {
        console.warn('⚠ FCM Token فارغ - تأكد من تكوين Firebase');
      }
    } catch (e) {
      console.error('✗ خطأ في الحصول على Token:', e);
    }
  } else {
    console.log('ℹ تطبيق بدون Android Bridge (متصفح عادي)');
    return null;
  }
};

// اختبار الإشعارات
window.testNotifications = async () => {
  console.log('📬 اختبار الإشعارات...');
  
  try {
    if (!('Notification' in window)) {
      console.log('ℹ الإشعارات غير مدعومة في هذا المتصفح');
      return;
    }
    
    if (Notification.permission === 'denied') {
      console.warn('⚠ تم رفض صلاحية الإشعارات');
      return;
    }
    
    if (Notification.permission !== 'granted') {
      console.log('طلب صلاحية الإشعارات...');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        console.warn('⚠ تم رفض صلاحية الإشعارات');
        return;
      }
    }
    
    // إرسال إشعار تجريبي
    const notification = new Notification('Jojo14 اختبار', {
      body: 'وصل إشعار تجريبي بنجاح! 🎉',
      icon: '/logo.svg',
      tag: 'test-notification',
      requireInteraction: false
    });
    
    console.log('✓ تم إرسال الإشعار');
    
    notification.onclick = () => {
      console.log('✓ تم النقر على الإشعار');
      notification.close();
    };
  } catch (e) {
    console.error('✗ خطأ في الإشعارات:', e);
  }
};

// اختبار المكالمات
window.testCalls = () => {
  console.log('📞 اختبار المكالمات...');
  
  if (window.Android && window.Android.startNativeCall) {
    console.log('✓ window.Android.startNativeCall متاح');
    
    // بيانات تجريبية
    const callData = {
      roomId: 'test-room-123',
      targetUserId: 'test-user-456',
      callerName: 'اختبار تجريبي',
      callerAvatar: '/logo.svg',
      callType: 'audio'
    };
    
    try {
      window.Android.startNativeCall(
        callData.roomId,
        callData.targetUserId,
        callData.callerName,
        callData.callerAvatar,
        callData.callType
      );
      console.log('✓ تم بدء المكالمة الأصلية');
    } catch (e) {
      console.error('✗ خطأ:', e);
    }
  } else {
    console.log('ℹ window.Android.startNativeCall غير متاح (متصفح عادي)');
    console.log('💡 للاختبار على Android، قم بتثبيت APK على الجهاز');
  }
};

// اختبار الاهتزاز
window.testVibration = () => {
  console.log('📳 اختبار الاهتزاز...');
  
  if (navigator.vibrate) {
    console.log('✓ الاهتزاز مدعوم');
    // اهتزاز قصير 100ms
    navigator.vibrate(100);
    console.log('✓ اهتزاز قصير');
  } else if (window.Android && window.Android.vibrate) {
    console.log('✓ اهتزاز Android مدعوم');
    window.Android.vibrate(100);
  } else {
    console.log('ℹ الاهتزاز غير مدعوم');
  }
};

// اختبار شامل
window.testAll = async () => {
  console.clear();
  console.log('%c🧪 بدء جميع الاختبارات', 'color: blue; font-size: 16px; font-weight: bold;');
  console.log('═══════════════════════════════════\n');
  
  window.testFCMToken();
  console.log('');
  
  await window.testNotifications();
  console.log('');
  
  window.testSounds();
  console.log('');
  
  window.testVibration();
  console.log('');
  
  window.testCalls();
  console.log('');
  
  console.log('═══════════════════════════════════');
  console.log('%c✓ انتهت الاختبارات', 'color: green; font-size: 14px; font-weight: bold;');
  
  // معلومات النظام
  console.log('\n📊 معلومات النظام:');
  console.log('User Agent:', navigator.userAgent);
  console.log('Platform:', navigator.platform);
  console.log('Language:', navigator.language);
  console.log('Online:', navigator.onLine);
  console.log('Android Bridge:', window.Android ? 'متاح ✓' : 'غير متاح ✗');
};

// طباعة الأوامر المتاحة
console.log('%c🎯 أوامر الاختبار المتاحة:', 'color: purple; font-size: 14px; font-weight: bold;');
console.log('testAll()          - تشغيل جميع الاختبارات');
console.log('testSounds()       - اختبار الأصوات');
console.log('testFCMToken()     - اختبار FCM Token');
console.log('testNotifications()- اختبار الإشعارات والتنبيهات');
console.log('testCalls()        - اختبار المكالمات');
console.log('testVibration()    - اختبار الاهتزاز');
