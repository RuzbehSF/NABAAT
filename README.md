# نبات (Nabaat) — دیوان و فال حافظ (کاملاً آفلاین)

اپلیکیشن موبایل اندروید **نبات (Nabaat)** یک اپ **۱۰۰٪ آفلاین و بدون تبلیغات** برای دیوان کامل حافظ شیرازی (**۴۹۵ غزل** مطابق نسخهٔ زندهٔ گنجور / قزوینی-غنی، **۴٬۱۹۳ بیت**) همراه با تعبیر جامع ۶بخشی، جستجوی فوری تمام‌متن فارسی (`SQLite FTS5`) و ساخت کارت استوری تصویری (`1080×1920`) است.

این مخزن شامل دو بخش اصلی است:
1. **پایپ‌لاین داده و خزنده (`/`):** استخراج، راستی‌آزمایی بیت‌به‌بیت با گنجور، نرمال‌سازی متن فارسی و تولید دیتابیس `data/hafez.db` و `data/hafez.json`.
2. **اپلیکیشن اندروید (`/app`):** ساخته‌شده با **Rust + Tauri v2 + React + TypeScript + Vite + Tailwind CSS v4** و فونت محلی `Vazirmatn`.

---

## ویژگی‌های کلیدی اپلیکیشن (`Nabaat`)

- **کاملاً آفلاین:** دیتابیس `hafez.db` داخل باینری Rust با `include_bytes!` تعبیه شده و در اولین اجرا به‌صورت اتمی در `app_local_data_dir()` استخراج و به‌حالت `SQLITE_OPEN_READ_ONLY` باز می‌شود.
- **معماری دودیتابیسه:**
  - `hafez_v1.db` (فقط‌خواندنی): ۴۹۵ غزل، ۴٬۱۹۳ بیت، وزن عروضی (`metre`)، قافیه (`rhyme`)، تعبیر ۶بخشی، `search_text` و ایندکس `FTS5`.
  - `user_data.db` (خواندنی/نوشتنی با `WAL`): نشان‌شده‌ها (`bookmarks`)، تاریخچه تفأل (`fal_history`) و تنظیمات کاربر (`preferences`).
- **جستجوی فوری فارسی (`FTS5`):** پشتیبانی از نیم‌فاصله (`می‌آورد` = `می اورد`)، یکسان‌سازی `ي/ك/ة/أ/إ`، جستجو با شمارهٔ غزل با ارقام فارسی و انگلیسی (`۱۴۷` / `147`)، فیلتر حرف قافیه (۲۳ حرف) و نشان‌شده‌ها.
- **دو تم طراحی‌شده:**
  - **تاریک (Obsidian & Champagne Gold):** `#0E0E11` / `#C9A45C`
  - **روشن (Alabaster & Brushed Gold):** `#F7F4EE` / `#BC964B`
- **تنظیم هوشمند نوار سیستم اندروید:** هم‌گام‌سازی خودکار رنگ و کنتراست آیکون‌های Status Bar و Navigation Bar بین حالت تاریک و روشن از طریق `MainActivity.kt` (`WindowInsetsControllerCompat`).
- **اشتراک‌گذاری بومی کارت استوری (`1080×1920`):** رندر کاملاً آفلاین روی `<canvas>` با لوگوی برداری نبات و اشتراک‌گذاری مستقیم از طریق `FileProvider` + `Intent.ACTION_SEND` در اندروید (با fallback دانلود PNG در مرورگر).
- **تایپوگرافی ۱۰۰٪ آفلاین:** باندل کامل `@fontsource/vazirmatn` (اوزان 400 تا 700) بدون هیچ درخواست CDN یا Google Fonts.
- **ناوبری RTL اندروید:** پشتیبانی کامل از دکمه/ژست Back اندروید، `android:supportsRtl="true"` و `safe-area-inset`.

---

## ساختار پروژه

```text
Faal Haafez/
├── src/
│   ├── main.rs                  # خزنده Rust (Taktemp + SQLite + FTS5)
│   └── normalize.rs             # تابع نرمال‌ساز فارسی (مشترک با اپ اندروید)
├── tafsir_tool.py               # ابزار CLI مدیریت، اعتبارسنجی و finalize تعبیرها
├── Cargo.toml                   # تنظیمات Cargo خزنده
├── data/
│   ├── hafez.db                 # دیتابیس نهایی ۴۹۵ غزل (۵.۴۵ مگابایت)
│   ├── hafez.json               # خروجی UTF-8 کامل ۴۹۵ غزل
│   ├── ganjoor_audit_report.json# گزارش ممیزی بیت‌به‌بیت با گنجور زنده
│   └── tafsir_batches/          # دسته‌های تعبیر JSON (۳۰۱..۴۹۵ و اصلاحات)
├── public/logo/
│   ├── Nabaat Logo.png          # لوگوی اصلی
│   └── svg/                     # ۱۱ واریانت رنگی SVG (IoU = 0.9723)
└── app/                         # پروژه اصلی اپلیکیشن اندروید (Tauri v2)
    ├── index.html
    ├── package.json
    ├── public/favicon.svg
    ├── src/
    │   ├── App.tsx              # مسیریابی، تاریخچه Back و هم‌گام‌سازی تم
    │   ├── api.ts               # فراخوانی دستورات IPC تاوری
    │   ├── types.ts             # تایپ‌های TypeScript + پل NabaatAndroid
    │   ├── index.css            # توکن‌های دو تم، safe-area و انیمیشن‌ها
    │   ├── components/          # NabaatLogo، CornerOrnament، BottomNav
    │   ├── screens/             # HomeScreen، GhazalReaderScreen، TafsirScreen، DivanScreen
    │   └── utils/               # persian.ts و storyCard.ts
    └── src-tauri/
        ├── Cargo.toml           # با rusqlite bundled و [profile.release] بهینه
        ├── tauri.conf.json      # productName: Nabaat | identifier: com.hafez.fal
        ├── assets/hafez.db      # نسخه embed شده داخل باینری
        ├── icons/               # آیکون‌های دسکتاپ/باندل
        ├── src/                 # lib.rs، main.rs، db.rs، commands.rs، normalize.rs
        └── gen/android/         # پروژه Android Studio تولیدشده (شامل MainActivity.kt)
```

---

## واریانت‌های SVG لوگو (`public/logo/svg/`)

| فایل | توضیح |
| --- | --- |
| `nabaat-gold.svg` | طلایی اصلی (`#C8A157`) |
| `nabaat-gold-gradient.svg` | گرادیانت متالیک طلایی |
| `nabaat-gold-obsidian.svg` | طلایی روی مربع گرد ابسیدین (`#0E0E11`) |
| `nabaat-gold-alabaster.svg` | طلایی روی مربع گرد آلاباستر (`#F7F4EE`) |
| `nabaat-black.svg` | مشکی مونوکروم (`#14120E`) |
| `nabaat-white.svg` | سفید مونوکروم (`#FFFFFF`) |
| `nabaat-alabaster.svg` | عاجی روشن (`#F2EFE9`) |
| `nabaat-emerald.svg` | زمردی/فیروزه‌ای ایرانی (`#1F6F66`) |
| `nabaat-lapis.svg` | لاجوردی ایرانی (`#1F4E79`) |
| `nabaat-crimson.svg` | عنابی/یاقوتی (`#8E2A36`) |
| `nabaat-current.svg` | با `fill="currentColor"` برای استفاده مستقیم در CSS/React |

---

## پیش‌نیازهای توسعه و بیلد اندروید

- **Node.js** `>= 20` و **npm**
- **Rust** (`rustup`) با تارگت‌های اندروید:
  ```powershell
  rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
  ```
- **Android Studio** / **SDK** / **NDK** و تنظیم متغیرهای محیطی:
  - `JAVA_HOME` (مثلاً `C:\Program Files\Android\Android Studio\jbr`)
  - `ANDROID_HOME` (مثلاً `C:\Users\<USER>\AppData\Local\Android\Sdk`)
  - `NDK_HOME` (مثلاً `C:\Users\<USER>\AppData\Local\Android\Sdk\ndk\<VERSION>`)

---

## دستورهای مهم و پرکاربرد

### ۱. نصب وابستگی‌ها و تست فرانت‌اند
```powershell
cd app
npm install

# اجرای سرور توسعه Vite (پیش‌نمایش مرورگر)
npm run dev

# بررسی TypeScript و بیلد تولیدی فرانت‌اند
npm run build
```

### ۲. اجرای تست‌های واحد Rust (دیتابیس، FTS5، نشان‌شده‌ها، تاریخچه)
```powershell
cd app/src-tauri
cargo test
```

### ۳. بیلد **APK دیباگ ۶۴ بیتی (`aarch64`)**
```powershell
cd app
npx tauri android build --debug --target aarch64
```
- **مسیر خروجی APK:**
  `app\src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk`
- **مسیر خروجی AAB:**
  `app\src-tauri\gen\android\app\build\outputs\bundle\universalDebug\app-universal-debug.aab`

### ۴. بیلد **APK ریلیز ۶۴ بیتی (`aarch64`)** — کم‌حجم و بهینه
پروفایل `[profile.release]` در `app/src-tauri/Cargo.toml` با `lto = true`، `opt-level = "s"`، `codegen-units = 1`، `panic = "abort"` و `strip = true` پیکربندی شده است.

```powershell
cd app
npx tauri android build --apk --target aarch64
```
- **مسیر خروجی APK ریلیز (بدون امضا یا آماده امضا):**
  `app\src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk`
- *(برای خروجی **AAB** ویژه گوگل پلی):*
  ```powershell
  cd app
  npx tauri android build --aab --target aarch64
  ```
  **مسیر خروجی AAB ریلیز:**
  `app\src-tauri\gen\android\app\build\outputs\bundle\universalRelease\app-universal-release.aab`

### ۵. امضا کردن APK ریلیز (Signing)
اگر کلید امضا ندارید، یک‌بار بسازید *(فایل `.keystore` را هرگز در گیت کامیت نکنید — در `.gitignore` اضافه شده است)*:
```powershell
keytool -genkeypair -v -keystore nabaat-release.keystore -alias nabaat -keyalg RSA -keysize 2048 -validity 10000
```
سپس APK را با `zipalign` و `apksigner` امضا کنید:
```powershell
$bt = "$env:ANDROID_HOME\build-tools\36.0.0"
$unsigned = "app\src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release-unsigned.apk"
$aligned  = "app\src-tauri\gen\android\app\build\outputs\apk\universal\release\nabaat-aligned.apk"
$signed   = "app\src-tauri\gen\android\app\build\outputs\apk\universal\release\nabaat-arm64-release.apk"

& "$bt\zipalign.exe" -f -p 4 $unsigned $aligned
& "$bt\apksigner.bat" sign --ks nabaat-release.keystore --out $signed $aligned
& "$bt\apksigner.bat" verify $signed
```

### ۶. نصب مستقیم روی گوشی متصل با `adb`
```powershell
adb install -r "app\src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk"
```

### ۷. مدیریت دیتابیس و تعبیرها (ریشهٔ پروژه)
```powershell
# مشاهده وضعیت تکمیل تعبیرها (باید 495/495 باشد)
python tafsir_tool.py status

# بازسازی FTS5، اعتبارسنجی صفر NULL، خروجی hafez.json و بهینه‌سازی VACUUM/ANALYZE
python tafsir_tool.py finalize

# اگر دیتابیس root تغییر کرد، نسخه جدید را برای اپلیکیشن کپی کنید:
Copy-Item "data\hafez.db" "app\src-tauri\assets\hafez.db" -Force
```

---

## نکات مهم
- فایل‌های صوتی محلی (`*.mp3`، `*.ogg`)، کلیدهای امضا (`*.keystore`، `*.jks`)، پوشه‌های بیلد (`target/`, `dist/`, `node_modules/`, `gen/android/app/build/`) و خروجی‌های `*.apk`/`*.aab` همگی در `.gitignore` قرار دارند.
- نام نمایشی اپ بعد از نصب روی اندروید: **`Nabaat`** (`com.hafez.fal`).
