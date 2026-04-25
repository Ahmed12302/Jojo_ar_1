# 📱 دليل بناء Jojo14 APK

## المتطلبات الأساسية

### 1. **Java Development Kit (JDK)**
- الحد الأدنى: Java 17
- الموصى به: Java 21 أو أحدث
```bash
# التحقق من إصدار Java
java -version
```

### 2. **Android Software Development Kit (SDK)**
- **Android SDK Platform 34+**
- **Build Tools 34.0.0+**
- **Android Emulator (اختياري)**

#### تثبيت Android SDK (عبر Android Command Line Tools)
```bash
# تحميل Command Line Tools من:
# https://developer.android.com/studio/command-line-tools

# ثم تثبيت الأدوات المطلوبة
./cmdline-tools/latest/bin/sdkmanager "platforms;android-34"
./cmdline-tools/latest/bin/sdkmanager "build-tools;34.0.0"
./cmdline-tools/latest/bin/sdkmanager "platform-tools"

# تعيين ANDROID_HOME
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/tools:$ANDROID_HOME/platform-tools
```

### 3. **Node.js و npm**
```bash
node --version  # 18.x أو أحدث
npm --version   # 9.x أو أحدث
```

### 4. **Git**
```bash
git --version
```

## خطوات البناء

### الطريقة 1️⃣: استخدام السكريبت

```bash
# منح الصلاحيات
chmod +x build-apk.sh

# تشغيل البناء
./build-apk.sh
```

### الطريقة 2️⃣: خطوات يدوية

```bash
# 1️⃣ تثبيت الحزم
npm install

# 2️⃣ بناء التطبيق
npm run build

# 3️⃣ مزامنة Android
npx cap sync android

# 4️⃣ بناء APK
cd android
./gradlew assembleDebug
cd ..

# سيكون الملف في: android/app/build/outputs/apk/debug/app-debug.apk
```

### الطريقة 3️⃣: بناء Release APK (موقّع)

```bash
# إنشاء keystore (مرة واحدة فقط)
keytool -genkey -v -keystore ~/my-release-key.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias my-key-alias

# ثم تحرير البناء
cd android
./gradlew assembleRelease
cd ..
```

## التخصيص والإعدادات

### تغيير اسم التطبيق
📝 في `android/app/src/main/res/values/strings.xml`:
```xml
<string name="app_name">Jojo14</string>
```

### تغيير معرف الحزمة
📝 في `android/app/src/main/AndroidManifest.xml` و `build.gradle`:
```gradle
applicationId "com.jojo14.app"  // ← غير هنا
```

### إضافة أيقونة التطبيق
1. ضع الأيقونات في: `android/app/src/main/res/mipmap-*`
2. الأحجام المطلوبة:
   - `ldpi`: 36x36
   - `mdpi`: 48x48
   - `hdpi`: 72x72
   - `xhdpi`: 96x96
   - `xxhdpi`: 144x144
   - `xxxhdpi`: 192x192

### شاشة Splash
📝 الملف: `android/app/src/main/res/drawable/splash_screen.xml`
- تم تعريف شاشة splash احترافية بأنيميشن
- تحديث الألوان في `colors.xml`

### الأذونات المضافة
```xml
<!-- المكالمات وجودة الصوت -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

<!-- الإشعارات -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

<!-- المكالمات الهاتفية -->
<uses-permission android:name="android.permission.CALL_PHONE" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_PHONE_CALL" />

<!-- الأجهزة الحساسة -->
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.VIBRATE" />

<!-- التخزين والملفات -->
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
```

## Firebase Setup (إلزامي للإشعارات)

### 1. إنشاء مشروع Firebase
1. اذهب إلى [Firebase Console](https://console.firebase.google.com)
2. أنشئ مشروع جديد
3. أضف تطبيق Android

### 2. تحميل `google-services.json`
1. من Firebase Console، حمّل `google-services.json`
2. ضعه في: `android/app/google-services.json`

### 3. تكوين Firebase في التطبيق
```javascript
// ملف: src/firebase.ts
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import { getMessaging } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);
export const messaging = getMessaging(app);
```

## الأصوات 🔊

تم دعم الأصوات التالية:
- `incoming.mp3` - رنين مكالمة واردة
- `outgoing.mp3` - صوت بدء مكالمة صادرة
- `message.mp3` - تنبيه رسالة جديدة
- `ended.mp3` - صوت انهاء المكالمة
- `offline.mp3` - صوت عدم توفر المستقبل

**ملاحظة**: تم نسخ الأصوات تلقائياً من `public/sounds` إلى `android/app/src/main/res/raw`

## حل المشاكل الشائعة

### ❌ خطأ: "SDK location not found"
```bash
# قم بتعيين ANDROID_HOME
export ANDROID_HOME=/path/to/android/sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools
```

### ❌ خطأ: "window.Android is not available"
- **السبب**: تطبيق JavaScript يعمل في متصفح (ليس Android WebView)
- **الحل**: تأكد من تثبيت APK على جهاز Android

### ❌ FCM Token غير موجود
- **السبب**: Google Services غير مكوّن
- **الحل**: أضف `google-services.json` إلى `android/app/`

### ❌ الإشعارات لا تعمل
1. تأكد من تفعيل `POST_NOTIFICATIONS` permission
2. تحقق من Firebase Messaging Service في `AndroidManifest.xml`
3. اختبر عبر Firebase Console

### ❌ الأصوات لا تعمل
- للتطبيقات غير Android: استخدم Web Audio API (مدعوم)
- لـ Android: استخدم النوافذ الأصلية (window.Android.playSound)

## النسخة النهائية

### APK Debug (للاختبار)
```
📦 android/app/build/outputs/apk/debug/app-debug.apk
💾 الحجم: ~50-100MB
🔓 يمكن تثبيته مباشرة على جهاز Android
```

### APK Release (للإنتاج)
```
📦 android/app/build/outputs/apk/release/app-release.apk
💾 الحجم: ~25-50MB (مضغوط)
🔐 يجب توقيعه بـ Keystore
📱 آمن للنشر على Google Play Store
```

## تثبيت على جهاز Android

### 1. استخدام ADB
```bash
# تأكد من أن الجهاز متصل
adb devices

# تثبيت APK
adb install android/app/build/outputs/apk/debug/app-debug.apk

# أو إعادة التثبيت
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

### 2. نقل يدوي
```bash
# انسخ APK إلى الجهاز
adb push android/app/build/outputs/apk/debug/app-debug.apk /sdcard/Download/

# ثم ثبت يدوياً من التطبيقات الأخرى
```

### 3. استخدام Android Studio
1. افتح المشروع في Android Studio
2. اختر `Build > Build Bundle(s) / APK(s) > Build APKs(s)`
3. اختبر على الجهاز أو المحاكي

## الخطوات التالية

- [ ] اختبار التطبيق على أجهزة متعددة
- [ ] اختبار الأصوات والإشعارات
- [ ] اختبار المكالمات
- [ ] اختبار الثيمات
- [ ] النشر على Google Play Store
- [ ] إعداد Auto Update

---

**🎉 تم بناء التطبيق بدقة عالية مع الثيمات والأصوات والإشعارات الاحترافية!**
