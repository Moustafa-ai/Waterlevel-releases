# العِدّة — ميزان، مسطرة، معايرة، كشاف

الإصدار 1.03v

## التشغيل
1. فك الضغط، وافتح فولدر `Waterlevel` في Android Studio (File > Open).
2. استنى الـ Gradle Sync يخلص (أول مرة محتاج إنترنت).
3. وصّل الموبايل (USB debugging) واضغط Run.
4. للـ APK: Build > Build App Bundle(s) / APK(s) > Build APK(s).

## التعديلات
- الألوان: أول `:root` في `app/src/main/assets/style.css`
  (ولون خلفية النظام في `res/values/styles.xml` و`MainActivity.java`).
- الشاشات: `assets/index.html` ، والمنطق: `assets/app.js`.
- اسم البرنامج: `res/values/strings.xml`.

## النشر من GitHub (Moustafa-ai/Waterlevel-releases ، Public)
الـ Secrets المطلوبة: KEYSTORE_BASE64 , KEYSTORE_PASSWORD , KEY_ALIAS , KEY_PASSWORD

مع كل تحديث: عدّل الكود، وزوّد `versionCode` و`versionName` في `app/build.gradle`،
واكتب الجديد في `release/notes.txt`، وارفع (push). الباقي تلقائي.
