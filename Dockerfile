FROM android/android-ndk:latest

# تثبيت الحزم المطلوبة
RUN apt-get update && apt-get install -y \
    openjdk-17-jdk \
    git \
    maven \
    && rm -rf /var/lib/apt/lists/*

# تعيين متغيرات البيئة
ENV ANDROID_HOME=/opt/android-sdk-linux
ENV PATH=${ANDROID_HOME}/tools:${ANDROID_HOME}/tools/bin:${ANDROID_HOME}/platform-tools:${ANDROID_HOME}/cmdline-tools/latest/bin:$PATH
ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64

# نسخ المشروع
WORKDIR /workspaces
COPY . .

# تثبيت النقاط
RUN npm ci

# بناء التطبيق
RUN npm run build

# المزامنة مع Android
RUN npx cap sync android

# بناء APK
WORKDIR /workspaces/android
RUN ./gradlew assembleDebug

# حفظ APK
RUN cp app/build/outputs/apk/debug/app-debug.apk /workspaces/Jojo14-debug.apk

CMD ["bash"]
