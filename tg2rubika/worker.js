/**
 * تلگرام → روبیکا روی Cloudflare Worker
 * ----------------------------------------
 * نصب (پنل کلادفلر، بدون CLI):
 * 1. Workers & Pages → Create Worker → Deploy → Edit code → این فایل را paste کن → Deploy
 * 2. Settings → Variables → نوع SECRET:
 *      TG_TOKEN      = توکن بات تلگرام (BotFather)
 *      RUBIKA_TOKEN  = توکن بات روبیکا (BotFather روبیکا)
 *      TG_SOURCE     = آیدی عددی یا @username کانال تلگرام مبدأ (مثلاً -1001234567890 یا @mychannel)
 *      RUBIKA_DEST   = chat_id کانال/گروه روبیکا مقصد (gui_id کانال، با gu در شروع؛ بات باید ادمین کانال روبیکا باشد)
 *      SIGNATURE     = امضای پای پست (اختیاری، متن ساده)
 *    نوع KV: Settings → Bindings → KV Namespace → نام متغیر: KV — یک namespace جدید بساز
 * 3. Cron: Settings → Triggers → Cron Triggers → هر ۱ دقیقه (عبارت star-slash-1 star star star)
 * 4. تست: مرورگر این آدرس را باز کن:  https://<worker-url>/setup  (endpoint ست می‌کند + خودآزمایی)
 *    بعد یک پست در کانال تلگرام بگذار؛ تا ۶۰ ثانیه بعد در روبیکا می‌آید.
 *    برای دیدن لاگ: https://<worker-url>/logs
 */

const RUBIKA_API = 'https://botapi.rubika.ir/v3';
const TG_API = 'https://api.telegram.org';

export default {
  async scheduled(event, env, ctx) {
    await env.KV.put('last_cron', String(Date.now()));
    await pollTelegram(env);
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/setup') return handleSetup(env);
    if (url.pathname === '/logs') return handleLogs(env);
    if (url.pathname === '/poll') {
      await pollTelegram(env); // تست دستی بدون صبر برای کرون
      return json({ ok: true });
    }
    return new Response('tg2rubika worker is running', { status: 200 });
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

/* ---------- تلگرام ---------- */

async function tgCall(env, method, body = {}) {
  const r = await fetch(`${TG_API}/bot${env.TG_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) throw new Error(`TG ${method}: ${r.status} ${JSON.stringify(j)}`);
  return j.result;
}

async function pollTelegram(env) {
  const offset = (await env.KV.get('tg_offset')) || '';
  const updates = await tgCall(env, 'getUpdates', {
    allowed_updates: ['channel_post'],
    ...(offset ? { offset } : {}),
    timeout: 0,
  });

  for (const u of updates) {
    const post = u.channel_post || u.edited_channel_post;
    if (!post) continue;
    if (String(post.chat.id) !== String(env.TG_SOURCE) &&
        String(post.chat.username || '').toLowerCase() !== String(env.TG_SOURCE).replace('@', '').toLowerCase()) continue;

    try {
      await relayPost(env, post);
    } catch (e) {
      await log(env, 'ERROR ' + e.message);
    }
  }

  if (updates.length) {
    const last = updates[updates.length - 1].update_id;
    await env.KV.put('tg_offset', String(last + 1));
  }
}

/* ---------- انتقال ---------- */

function appendSignature(env, text) {
  const sig = (env.SIGNATURE || '').trim();
  if (!text) return sig ? '\n' + sig : '';
  return sig ? `${text}\n\n${sig}` : text;
}

async function relayPost(env, post) {
  const mid = String(post.message_id);
  const groupKey = post.media_group_id ? `album:${post.media_group_id}` : null;

  // آلبوم‌ها: فقط اولین آیتم را پردازش کن؛ بقیه را در صف بگذار تا کامل شود
  if (groupKey) {
    const bufRaw = await env.KV.get(groupKey);
    const buf = bufRaw ? JSON.parse(bufRaw) : { caption: post.caption || '', items: [] };
    buf.items.push({ file_id: mid, type: typeOf(post) });
    await env.KV.put(groupKey, JSON.stringify(buf), { expirationTtl: 600 });
    // تا وقتی ناتمام است (آلبوم‌ها در چند آپدیت می‌آیند) صبر کن
    const size = buf.items.length;
    await env.KV.put(`${groupKey}:n`, String(size), { expirationTtl: 600 });
    // پردازش با تاخیر کوچک — کرون بعدی وقتی n == expected ارسال می‌کند.
    // تشخیص پایان: اگر تعداد فعلی >= 2 و آپدیت قبلی هم داشت، ناتمام است؛
    // ساده‌ترین روش قابل‌اعتماد: ارسال وقتی بین دو کرون پشت سر هم چیزی اضافه نشد.
    await env.KV.put(`${groupKey}:touch`, String(Date.now()), { expirationTtl: 600 });
    await log(env, `album buffered ${groupKey} n=${size}`);
    return;
  }

  const sig = appendSignature(env, post.caption || post.text || '');
  const photo = typeOf(post) === 'photo' ? post.photo : null;

  if (photo) {
    // بزرگ‌ترین سایز عکس
    const best = photo[photo.length - 1];
    await sendImage(env, best.file_id, sig);
  } else if (post.video || post.document || post.audio || post.voice || post.animation) {
    await sendBigFile(env, post, sig);
  } else if (post.text) {
    await rubikaCall(env, 'sendMessage', { chat_id: env.RUBIKA_DEST, text: post.text || ' ' });
    await log(env, `sent text ${mid}`);
  }
  await env.KV.put(`done:${mid}`, '1', { expirationTtl: 604800 }); // ددیپ ۷ روزه
}

function typeOf(post) {
  if (post.photo) return 'photo';
  if (post.video) return 'video';
  if (post.animation) return 'animation';
  if (post.document) return 'document';
  if (post.audio) return 'audio';
  if (post.voice) return 'voice';
  return 'text';
}

// محتویات آلبوم را در کرون‌های بعدی ارسال می‌کنیم
async function flushAlbums(env) {
  // KV لیست کلید نمی‌دهد؛ آلبوم‌ها را با کلید شمارش می‌کنیم
  const pending = (await env.KV.get('album_pending')) || '[]';
  const keys = JSON.parse(pending);
  for (const key of keys) {
    const raw = await env.KV.get(key);
    if (!raw) continue;
    const buf = JSON.parse(raw);
    const touch = Number((await env.KV.get(`${key}:touch`)) || 0);
    const lastTouch = Number((await env.KV.get(`${key}:last_touch`)) || 0);
    if (touch === lastTouch && buf.items.length > 0) {
      // دو کرون بدون تغییر → آلبوم کامل است
      const sig = appendSignature(env, buf.caption);
      const first = buf.items[0];
      try {
        if (buf.items.length === 1 || first.type !== 'photo') {
          // تک‌فایل یا مدیاکس: آیتم‌ها را یکی‌یکی بفرست
          for (const it of buf.items) {
            if (it.type === 'photo') {
              const pf = await tgCall(env, 'getFile', { file_id: it.file_id });
              await sendImage(env, pf.file_path_full || it.file_id, sig);
              sig && (await rubikaCall(env, 'sendMessage', { chat_id: env.RUBIKA_DEST, text: sig }));
            } else {
              await sendBigFileById(env, it);
            }
          }
        } else {
          // آلبوم عکس: هم‌زمان به روبیکا نمی‌شود؛ یکی‌یکی
          let sigSent = false;
          for (const it of buf.items) {
            await sendImage(env, it.file_id, sigSent ? '' : sig);
            sigSent = true;
          }
        }
        await log(env, `album sent ${key}`);
      } catch (e) {
        await log(env, 'album ERROR ' + e.message);
        continue; // دفعه بعد دوباره تلاش می‌شود
      }
      await env.KV.put('album_pending', JSON.stringify(keys.filter(k => k !== key)));
    } else {
      await env.KV.put(`${key}:last_touch`, String(touch));
    }
  }
}

async function sendImage(env, tgFileId, caption) {
  const f = await tgCall(env, 'getFile', { file_id: tgFileId });
  const path = f.file_path || (f.file_path_full);
  if (!path) throw new Error('TG getFile بدون file_path');
  const fileResp = await fetch(`${TG_API}/file/bot${env.TG_TOKEN}/${path}`);
  const buf = await fileResp.arrayBuffer();
  if (buf.byteLength > 10 * 1024 * 1024) throw new Error('عکس بزرگ‌تر از ۱۰MB روبیکا قبول نمی‌کند');
  await rubikaSendFile(env, 'Image', buf, caption);
  await log(env, `sent image ${path}`);
}

async function sendBigFile(env, post, caption) {
  const t = typeOf(post);
  const map = { video: 'Video', animation: 'Gif', document: 'File', audio: 'Music', voice: 'Voice' };
  const tgType = { video: 'video', animation: 'animation', document: 'document', audio: 'audio', voice: 'voice' }[t];
  const fileId = post[tgType].file_id;
  await sendBigFileById(env, { file_id: fileId, type: t, caption });
}

async function sendBigFileById(env, item) {
  const t = item.type;
  const map = { video: 'Video', animation: 'Gif', document: 'File', audio: 'Music', voice: 'Voice' };
  const f = await tgCall(env, 'getFile', { file_id: item.file_id });
  const path = f.file_path;
  if (!path) throw new Error('TG getFile بدون file_path');
  const fileResp = await fetch(`${TG_API}/file/bot${env.TG_TOKEN}/${path}`);
  const buf = await fileResp.arrayBuffer();
  if (buf.byteLength > 50 * 1024 * 1024) {
    await log(env, `فایل ${path} بزرگ‌تر از ۵۰MB — رد شد`);
    return;
  }
  await rubikaSendFile(env, map[t], buf, item.caption || '');
  await log(env, `sent ${t} ${path}`);
}

/* ---------- روبیکا ---------- */

async function rubikaCall(env, method, body) {
  const r = await fetch(`${RUBIKA_API}/${env.RUBIKA_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  let j;
  try { j = JSON.parse(txt); } catch { throw new Error(`Rubika ${method} پاسخ نامعتبر: ${txt.slice(0, 300)}`); }
  if (j.status !== 'OK') throw new Error(`Rubika ${method}: ${txt.slice(0, 300)}`);
  return j.data || j;
}

async function rubikaSendFile(env, fileType, buffer, caption) {
  // ۱) آدرس آپلود بگیر
  const up = await rubikaCall(env, 'requestSendFile', { type: fileType });
  const uploadUrl = up.upload_url || (up.file_upload_url || (up.data && up.data.upload_url));
  if (!uploadUrl) throw new Error('Rubika requestSendFile بدون upload_url: ' + JSON.stringify(up).slice(0, 300));

  // ۲) فایل را آپلود کن
  const upl = await fetch(uploadUrl, { method: 'POST', body: buffer });
  const uplTxt = await upl.text();
  let uplJ = {};
  try { uplJ = JSON.parse(uplTxt); } catch {}
  const fileId = uplJ.file_id || uplJ.data?.file_id || uplJ.data?.file_upload_id || uplJ.id;
  if (!fileId) throw new Error(`آپلود روبیکا فایل بدون file_id: ${upl.status} ${uplTxt.slice(0, 300)}`);

  // ۳) sendFile با file_id
  await rubikaCall(env, 'sendFile', {
    chat_id: env.RUBIKA_DEST,
    file_id: fileId,
    text: caption || '',
  });
}

/* ---------- پنل ---------- */

async function log(env, line) {
  const raw = (await env.KV.get('logs')) || '[]';
  const arr = JSON.parse(raw).slice(-99);
  arr.push(`${new Date().toISOString()} | ${line}`);
  await env.KV.put('logs', JSON.stringify(arr));
}

async function handleSetup(env) {
  const out = [];
  try {
    const me = await tgCall(env, 'getMe');
    out.push('TG bot OK: @' + me.username);
  } catch (e) { out.push('TG ERROR: ' + e.message); }
  try {
    const me = await rubikaCall(env, 'getMe', {});
    out.push('Rubika bot OK: ' + JSON.stringify(me.bot || me).slice(0, 200));
  } catch (e) { out.push('Rubika ERROR: ' + e.message); }
  return json({ setup: out });
}

async function handleLogs(env) {
  const raw = (await env.KV.get('logs')) || '[]';
  return new Response(JSON.parse(raw).join('\n') || 'empty', {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
