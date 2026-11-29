# تطبيق الأندرويد: حلالي

مجلد `android/` هو مشروع أندرويد يغلّف نفس اللعبة (`index.html`) باستخدام Capacitor.
رقم التطبيق في المتجر (Package name): **`com.halalii.app`**، وهذا ما يتغير بعد أول رفع.

## بناء ملف المتجر (.aab)

البناء يصير على GitHub Actions، فما تحتاج كمبيوتر ولا Android Studio:

1. في GitHub افتح **Actions ← Android app ← Run workflow**.
2. اكتب رقم الإصدار (مثلاً `1.0`) واضغط **Run workflow**.
3. بعد 5 إلى 10 دقائق تلقى الملفات في **Releases**:
   - `halalii-….aab`: هذا اللي ترفعه على Google Play Console.
   - `halalii-….apk`: تقدر تنزّله على جوال أندرويد وتجرب التطبيق مباشرة.

كل تشغيل ياخذ رقم نسخة (versionCode) أكبر من اللي قبله تلقائياً، فتقدر ترفع تحديثات بدون ما تغيّر شي.

## الرفع التلقائي على Google Play

إذا كان سر **`PLAY_SERVICE_ACCOUNT_JSON`** موجود، الـ workflow يرفع البناء على المسار اللي تختاره
(افتراضياً **alpha** = الاختبار المغلق) مع ملاحظات الإصدار، ويرسله للمراجعة. وإذا اخترت `none` يبني بس.

ملاحظات الإصدار تنكتب في خانتي `notes_ar` و`notes_en` وقت التشغيل (حد أقصى 500 حرف لكل لغة).

الإعداد (مرة وحدة):
1. **Google Cloud Console** (نفس مشروع Play Console): **IAM & Admin ← Service Accounts ← Create**،
   وبعدين **Keys ← Add key ← JSON** ونزّل الملف.
2. فعّل **Google Play Android Developer API** من **APIs & Services ← Library**.
3. **Play Console ← Users and permissions ← Invite new users**: حط إيميل حساب الخدمة،
   وأعطه صلاحية تطبيق حلالي: **Release to testing tracks** و**Release apps to production** (إذا تبي)
   و**View app information**.
4. **GitHub ← Settings ← Secrets and variables ← Actions ← New secret**:
   الاسم `PLAY_SERVICE_ACCOUNT_JSON` والقيمة محتوى ملف JSON كامل.

## مفتاح التوقيع (Upload key)

- المفتاح محفوظ مشفّر في `android/upload-key.jks.enc`، وما ينفتح إلا بكلمة السر.
- كلمة السر محفوظة في GitHub كـ Secret باسم **`ANDROID_KEYSTORE_PASSWORD`**
  (**Settings ← Secrets and variables ← Actions**).
- احتفظ بنسخة من ملف المفتاح وكلمة السر عندك. لو ضاعوا، تقدر تطلب من Google
  تغيير مفتاح الرفع من Play Console (لأن Google هو اللي يوقّع النسخة النهائية).

## ملاحظات

- **تسجيل الدخول بـ Google** مخفي داخل التطبيق، لأن Google يمنعه من نوافذ التطبيقات.
  الدخول بالإيميل أو كزائر يشتغل عادي، والحساب نفسه يشتغل في الموقع والتطبيق.
- **حذف الحساب:** من صفحة الشروط والأحكام، زر "حذف حسابي وبياناتي" (شرط من Google Play).
- إذا عدّلت اللعبة، شغّل الـ workflow مرة ثانية عشان تطلع نسخة جديدة.
