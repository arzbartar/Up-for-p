# Arena Live — Full Ecosystem Audit Pack (2026-12-04)

این پک برای **بررسی عمیق مصرف Supabase (egress)** ساخته شده. Claude باید تمام مسیرهای خواندن/نوشتن دیتابیس را پیدا کند، یافته‌های قبلی ما را تأیید/رد کند و موارد باقی‌مانده را گزارش دهد.

## 1) اجزای اکوسیستم و ارتباط‌ها

```
[Android/Windows App (Flutter)]  --/api/app/feed-->  [Site Next.js (CF/OpenNext)]  --ServiceRole-->  [Supabase Postgres]
        |                                                  |                                   
        +-- /api/app/match/<id>, auth, premium ------------+                                   
                                                           |
[Site SSR pages: /, /matches, /results, /teams, /competitions, /embeds, /admin] ----> Supabase
        |
        +-- /api/cron/autocreate, autostream, ai-recap, archive, predictions  (CF Cron → site endpoints)
        |
        +-- [Data Worker (CF)]  ← FotMob API (x-mas) → داده‌ها را در KV خودش می‌گذارد؛ سایت از KV ورکر می‌خواند. صفر تماس با Supabase.
        +-- [App Worker (CF)]   ← فید اپ (فلتر/کش)
        +-- [Embed Worker (CF)] ← امبد استودیو؛ همه‌چیز در KV خودش (EMBED_KV)؛ صفر تماس با Supabase.
```

### مصرف‌کنندگان Supabase (تنها کد سایت Next.js)
- SSR/API routes سایت مستقیماً با service role به PostgREST می‌زنند.
- کرون‌های داخل سایت: `autocreate` (ساخت خودکار بازی از فوت‌موب)، `autostream` (ست کردن امبد)، `ai-recap` (متن خلاصه AI)، `archive`, `predictions`.

## 2) ربات‌ها/سرویس‌هایی که قطع کردیم (دیگر وجود ندارند — اگر در لاگ‌ها دیده شدند، منبع جدید است!)
- **discord-bot (CF Worker `arena-discord-bot`)**: هر ۲ دقیقه کل جدول `arena_live_discord_log` را بدون فیلتر می‌خواند (~3GB/ماه). حذف کامل: worker + cron + بات تلگرام-مشابه + جدول drop شد.
- **social-bot (CF Worker)**: یادآوری تلگرام ۳۰ دقیقه قبل بازی؛ کانال ۳۵ نفره بی‌تعامل؛ worker + بات + جدول `arena_live_social_log` drop شد (ایندکس posted_at قبلاً اضافه شده بود).
- Discord OAuth login + admin Discord tab + DiscordBotPanel از سایت حذف شد (v55).

## 3) فیکس‌های egress انجام‌شده (برای تأیید، نه دوباره‌کاری)
- v54: `/api/matches/[id]` کش in-memory 60s؛ `/api/matches` هدر CDN s-maxage=60; `/api/channels/[id]` کش 5min؛ `/api/settings` کش 60s.
- v55: حذف Discord کامل از سایت.
- v57: پنل ادمین: بدون cap برای live/upcoming؛ سرچ/فیلتر.
- v58-v64: باکس عمومی امبد (public_embed + public_embed_backup/backup2/iran تیک‌ها) — باکس زیر پلیر، همگام با سوییچ سرور.
- v63 (مهم): `src/lib/data/taxonomy.ts` — اسکن 5000تایی با ستون recap (هر اسکن ~2-3MB، 16 بار/ساعت = ~1GB/روز!) → ستون recap حذف + کش 10min.
- ایندکس‌های `created_at`/`posted_at` روی جداول لاگ قبلاً اعمال شد (جدول‌ها الان drop شده‌اند).

## 4) پرسش‌های کلیدی برای Claude
1. آیا مسیر خواندنی باقی‌مانده‌ای هست که بدون کش، ردیف‌های سنگین (recap/meta_description/embed_cols) را per-request بخواند؟
2. کرون‌های سایت (`autocreate/autostream/ai-recap/archive/predictions`) هر کدام چند بار در روز چه select/insert می‌زنند؟ کدام بدون کش است؟
3. `match_presence` (HEAD count) و `page_views`/`track` — نوشتن‌های مکرر؛ آیا می‌شود batch/کش کرد؟
4. app feed (`/api/app/feed`) — فیلد `recap/meta_description` برای کل لیست می‌کشد؛ آیا می‌شود سبک‌تر کرد؟
5. هر select بدون `limit` یا با limit بزرگ (>500) را فهرست کن.
6. AI-Recap کرون (کاربر مشکوک است همین عامل سوختن فعلی است؛ غیرفعالش کرده) — مسیرش را در `src/app/api/cron/ai-recap/route.ts` بررسی و الگوی خواندن/نوشتنش را گزارش کن.

## 5) نقشه فایل‌ها در این پک
- `site-src/` — کل سورس سایت Next.js (شامل api routes، SSR pages، lib). نقطه‌های داغ: `src/app/api/**`, `src/lib/data/**`, `src/app/api/cron/**`.
- `app-src/` — سورس اپ Flutter (lib/) — فقط مصرف‌کننده API است؛ مستقیم به Supabase نمی‌زند (بررسی کن که واقعاً همین‌طور باشد!).
- `workers/` — ورکرهای CF (data/embed/app/freeshot). فقط تأیید کن هیچ‌کدام به Supabase نمی‌زنند.
- `database/` — اسکیما و migration های SQL (برای فهم جدول‌ها).
- `docs/AUDIT.md` — همین فایل.

## 6) محیط
- Supabase free tier، egress quota 5GB/mo (قبلاً 10GB مصرف شده بود).
- DB کوچک: matches ~1300 rows, channels ~93, users ~567.
- ترافیک: سایت ورزشی زنده؛ اپ اندروید/ویندوز؛ مصرف اکثراً GET روی matches.
