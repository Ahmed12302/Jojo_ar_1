/**
 * يحتوي على مسارات الأصوات ودوال تشغيلها.
 * التعديل: تم تصحيح أسماء الأصوات لتطابق ما يستخدمه MainActivity.java
 * (incoming, outgoing, message, ended, offline) بدلاً من الأسماء السابقة.
 */
export const SOUNDS = {
  incomingCall: '/sounds/incoming.mp3',
  outgoingCall: '/sounds/outgoing.mp3',
  offlineCall: '/sounds/offline.mp3',
  callEnded: '/sounds/ended.mp3',
  newMessage: '/sounds/message.mp3'
};

const activeAudios: HTMLAudioElement[] = [];

export const playSound = (soundUrl: string, loop = false, sinkId?: string) => {
  // إذا كان التطبيق يعمل على أندرويد، استخدم نظام الصوت الأصلي
  if (window.Android && window.Android.playSound) {
    // نطابق الرابط مع اسم الصوت المستخدم في MainActivity.initSounds
    let soundName = '';
    if (soundUrl === SOUNDS.incomingCall) soundName = 'incoming';
    else if (soundUrl === SOUNDS.outgoingCall) soundName = 'outgoing';
    else if (soundUrl === SOUNDS.newMessage) soundName = 'message';
    else if (soundUrl === SOUNDS.callEnded) soundName = 'ended';
    else if (soundUrl === SOUNDS.offlineCall) soundName = 'offline';
    
    if (soundName) {
      try {
        window.Android.playSound(soundName);
        console.log(`Playing native sound: ${soundName}`);
      } catch (e) {
        console.warn('Native sound failed, falling back to web audio', e);
        return playWebAudio(soundUrl, loop, sinkId);
      }
      // نعيد كائنًا وهميًا للتوافق
      return { 
        pause: () => window.Android?.stopSound(soundName),
        stop: () => window.Android?.stopSound(soundName),
        currentTime: 0,
        src: ""
      } as any;
    }
  }
  // الرجوع إلى صوت الويب
  return playWebAudio(soundUrl, loop, sinkId);
};

const playWebAudio = (soundUrl: string, loop: boolean, sinkId?: string) => {
  const audio = new Audio(soundUrl);
  audio.loop = loop;
  
  if (sinkId && (audio as any).setSinkId) {
    (audio as any).setSinkId(sinkId).catch((err: any) => {
      console.warn('Failed to set sinkId for audio:', err);
    });
  }
  
  activeAudios.push(audio);
  audio.play().catch(e => console.log('Audio play failed:', e));
  
  audio.onended = () => {
    const index = activeAudios.indexOf(audio);
    if (index > -1) activeAudios.splice(index, 1);
  };
  return audio;
};

export const stopAllSounds = () => {
  // إيقاف جميع أصوات الويب
  activeAudios.forEach(audio => {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.src = "";
      audio.removeAttribute('src');
      audio.load();
    } catch (e) {}
  });
  activeAudios.length = 0;

  // إيقاف جميع أصوات أندرويد
  if (window.Android) {
    if (window.Android.stopAllSounds) {
      window.Android.stopAllSounds();
    }
    // إيقاف محدد للأمان
    window.Android.stopSound?.('incoming');
    window.Android.stopSound?.('outgoing');
    window.Android.stopSound?.('offline');
    window.Android.stopSound?.('message');
    window.Android.stopSound?.('ended');
  }
};
