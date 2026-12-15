// حلالي: خادم التنبيهات (Cloudflare Worker)
//
// - POST /notify  {type: 'answered' | 'nudge'}  مع Authorization: Bearer <Firebase ID token>
//     answered: المستخدم جاوب سؤال اليوم، نبلّغ شريكه
//     nudge:    المستخدم جاوب وشريكه لا، يذكّره (مرة باليوم)
// - cron: تذكير المساء لكل واحد مرتبط وعنده توكن وما جاوب سؤال اليوم
//
// يقرأ ويكتب قاعدة البيانات ويرسل عبر FCM بمفتاح حساب الخدمة (السر FIREBASE_SERVICE_ACCOUNT).
// توكنات الأجهزة في pushTokens/{uid}/{dev} = {token, platform, lang, at}، يكتبها التطبيق.
// سجل الإرسال (لمنع التكرار) في pushLog/{اليوم}/{مفتاح}، ما يقدر أحد يقرأه أو يكتبه إلا هذا الخادم.

const PROJECT_ID = 'couple-game-95ed7';
const DB_URL = 'https://couple-game-95ed7-default-rtdb.firebaseio.com';
const SCOPES = [
  'https://www.googleapis.com/auth/firebase.messaging',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
// خطة Workers المجانية تسمح بـ 50 طلب خارجي لكل تشغيل، نخلي مجال لكتابة السجل ومسح القديم
const SUBREQUEST_BUDGET = 45;

const enc = new TextEncoder();

// اليوم بتوقيت الرياض (نفس dailyDay في التطبيق)
function riyadhDay(ms = Date.now()) {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
}

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlJson(obj) {
  return b64url(enc.encode(JSON.stringify(obj)));
}
function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/* ---------------- مفتاح Google (OAuth) من حساب الخدمة ---------------- */
let cachedToken = null; // {value, exp}

async function accessToken(env) {
  if (cachedToken && cachedToken.exp - 60 > Date.now() / 1000) return cachedToken.value;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64urlJson({ alg: 'RS256', typ: 'JWT' }) + '.' + b64urlJson({
    iss: sa.client_email,
    scope: SCOPES,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey(
    'pkcs8', b64urlDecode(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + unsigned + '.' + b64url(sig),
  });
  if (!res.ok) throw new Error('google token ' + res.status + ' ' + (await res.text()));
  const body = await res.json();
  cachedToken = { value: body.access_token, exp: now + (body.expires_in || 3600) };
  return cachedToken.value;
}

/* ---------------- قاعدة البيانات (REST، صلاحية كاملة) ---------------- */
async function db(env, method, path, value, query = '') {
  const token = await accessToken(env);
  const res = await fetch(`${DB_URL}/${path}.json?access_token=${encodeURIComponent(token)}${query}`, {
    method,
    headers: value === undefined ? {} : { 'Content-Type': 'application/json' },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`db ${method} ${path} ${res.status}`);
  return method === 'GET' ? res.json() : null;
}

/* ---------------- التحقق من هوية المستخدم (Firebase ID token) ---------------- */
let cachedJwks = null; // {keys, exp}

async function googleKeys() {
  if (cachedJwks && cachedJwks.exp > Date.now()) return cachedJwks.keys;
  const res = await fetch(JWK_URL);
  if (!res.ok) throw new Error('jwks ' + res.status);
  const maxAge = Number((/max-age=(\d+)/.exec(res.headers.get('cache-control') || '') || [])[1] || 3600);
  cachedJwks = { keys: (await res.json()).keys, exp: Date.now() + maxAge * 1000 };
  return cachedJwks.keys;
}

async function verifyIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  } catch (e) {
    return null;
  }
  if (header.alg !== 'RS256') return null;
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), enc.encode(parts[0] + '.' + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!ok) return null;
  if (claims.aud !== PROJECT_ID || claims.iss !== 'https://securetoken.google.com/' + PROJECT_ID) return null;
  if (!claims.sub || claims.exp < now || claims.iat > now + 300) return null;
  return claims;
}

/* ---------------- الرسائل ---------------- */
function message(kind, lang, name) {
  const en = lang === 'en';
  switch (kind) {
    case 'answered':
      return en
        ? { title: 'Halalii 💌', body: `${name} answered today's question. Answer to unlock it 🔒` }
        : { title: 'حلالي 💌', body: `وصلت إجابة ${name} على سؤال اليوم، أرسل إجابتك عشان تنفتح 🔒` };
    case 'both':
      return en
        ? { title: 'Halalii 💞', body: `${name} answered too. Your answers are open, take a look` }
        : { title: 'حلالي 💞', body: `اكتملت إجاباتكم أنت و${name}، شوفوها الحين` };
    case 'nudge':
      return en
        ? { title: 'Halalii 💌', body: `${name} is waiting for your answer to today's question` }
        : { title: 'حلالي 💌', body: `${name} بانتظار إجابتك على سؤال اليوم` };
    case 'reminderPartner':
      return en
        ? { title: 'Halalii 🔒', body: `${name} already answered. Only your answer is left` }
        : { title: 'حلالي 🔒', body: `وصلت إجابة ${name} على سؤال اليوم، باقي إجابتك أنت` };
    default:
      return en
        ? { title: 'Halalii 💌', body: "Today's question is waiting for you two" }
        : { title: 'حلالي 💌', body: 'سؤال اليوم بانتظاركم، أرسل إجابتك وشوف وش قال شريكك' };
  }
}

// يرسل لكل أجهزة المستخدم، ويحذف التوكنات اللي انتهت. يرجع عدد اللي وصلت
async function sendToDevices(env, uid, devices, kind, name) {
  let sent = 0;
  const token = await accessToken(env);
  for (const [dev, d] of Object.entries(devices || {})) {
    if (!d || !d.token) continue;
    const msg = message(kind, d.lang, name);
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: d.token,
          notification: msg,
          data: { open: 'daily' },
          android: { priority: 'high', notification: { sound: 'default' } },
          apns: { payload: { aps: { sound: 'default' } } },
        },
      }),
    });
    if (res.ok) {
      sent++;
      continue;
    }
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)) {
      await db(env, 'DELETE', `pushTokens/${uid}/${dev}`).catch(() => {});
    } else {
      console.warn('fcm failed', res.status, text.slice(0, 300));
    }
  }
  return sent;
}

/* ---------------- POST /notify ---------------- */
async function handleNotify(request, env) {
  const claims = await verifyIdToken((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!claims) return json({ error: 'unauthorized' }, 401);
  let body = {};
  try {
    body = await request.json();
  } catch (e) {}
  const type = body.type;
  if (type !== 'answered' && type !== 'nudge') return json({ error: 'bad type' }, 400);

  const uid = claims.sub;
  const coupleId = await db(env, 'GET', `coupleOf/${uid}`);
  if (typeof coupleId !== 'string' || !/^[2-9A-HJ-NP-Z]{8}$/.test(coupleId)) return json({ sent: 0, reason: 'not linked' });
  const couple = await db(env, 'GET', `couples/${coupleId}`);
  if (!couple || !couple.b || (couple.a !== uid && couple.b !== uid)) return json({ sent: 0, reason: 'not linked' });
  const partner = couple.a === uid ? couple.b : couple.a;
  const day = riyadhDay();
  const answers = (await db(env, 'GET', `coupleDays/${coupleId}/${day}`)) || {};
  if (answers[uid] !== true) return json({ sent: 0, reason: 'not answered' });
  if (type === 'nudge' && answers[partner] === true) return json({ sent: 0, reason: 'partner answered' });

  // مرة وحدة لكل نوع في اليوم
  const logKey = `${coupleId}_${uid}_${type}`;
  const log = (await db(env, 'GET', `pushLog/${day}`, undefined, '&shallow=true')) || {};
  // نسجّل إن هذا الشخص جاوب اليوم، عشان تذكير المساء ما يوصله
  const marks = { [`${uid}_answered`]: true };
  if (log[logKey]) {
    await db(env, 'PATCH', `pushLog/${day}`, marks);
    return json({ sent: 0, reason: 'already sent' });
  }
  marks[logKey] = Date.now();
  await db(env, 'PATCH', `pushLog/${day}`, marks);

  const name = (couple.names && couple.names[uid]) || (claims.name || '').slice(0, 30) || '💞';
  const devices = await db(env, 'GET', `pushTokens/${partner}`);
  const kind = type === 'nudge' ? 'nudge' : answers[partner] === true ? 'both' : 'answered';
  const sent = await sendToDevices(env, partner, devices, kind, name);
  return json({ sent });
}

/* ---------------- تذكير المساء ----------------
   يشتغل كل عشر دقايق من 9 لين 11 بالليل (الرياض)، وكل مرة يرسل لدفعة،
   لأن الخطة المجانية تحدد عدد الطلبات في كل تشغيل */
async function eveningReminder(env) {
  const day = riyadhDay();
  let calls = 1; // مفتاح Google
  const [tokens, couples, log] = await Promise.all([
    db(env, 'GET', 'pushTokens', undefined, ''),
    db(env, 'GET', 'couples'),
    db(env, 'GET', `pushLog/${day}`, undefined, '&shallow=true'),
  ]);
  calls += 3;
  if (!tokens || !couples) return;
  const done = log || {};
  const marks = {};
  for (const [id, c] of Object.entries(couples)) {
    if (!c || !c.a || !c.b) continue;
    // اللي جاوب، أو وصله تذكير، أو ذكّره شريكه اليوم، ما نرسل له
    const todo = [c.a, c.b].filter((u) => tokens[u] && !done[`${u}_answered`] && !done[`${u}_reminded`]
      && !done[`${id}_${u === c.a ? c.b : c.a}_nudge`]);
    if (!todo.length) continue;
    const need = 1 + todo.reduce((n, u) => n + Object.keys(tokens[u]).length, 0);
    if (calls + need > SUBREQUEST_BUDGET) continue;
    calls += need;
    // نتأكد من قاعدة البيانات مين جاوب فعلاً
    const answers = (await db(env, 'GET', `coupleDays/${id}/${day}`)) || {};
    for (const me of todo) {
      const partner = me === c.a ? c.b : c.a;
      marks[`${me}_reminded`] = Date.now();
      if (answers[me] === true) continue;
      const partnerName = (c.names && c.names[partner]) || '';
      const kind = answers[partner] === true && partnerName ? 'reminderPartner' : 'reminder';
      await sendToDevices(env, me, tokens[me], kind, partnerName);
    }
  }
  if (Object.keys(marks).length) await db(env, 'PATCH', `pushLog/${day}`, marks);
  // نمسح سجلات الأيام القديمة
  const days = (await db(env, 'GET', 'pushLog', undefined, '&shallow=true')) || {};
  const old = Object.keys(days).filter((d) => d < riyadhDay(Date.now() - 2 * 86400000));
  if (old.length) await db(env, 'PATCH', 'pushLog', Object.fromEntries(old.map((d) => [d, null])));
}

/* ---------------- HTTP ---------------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === '/health') return json({ ok: true, configured: !!env.FIREBASE_SERVICE_ACCOUNT });
    if (url.pathname === '/notify' && request.method === 'POST') {
      try {
        return await handleNotify(request, env);
      } catch (e) {
        console.error('notify failed', String(e));
        return json({ error: 'failed' }, 500);
      }
    }
    return json({ error: 'not found' }, 404);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(eveningReminder(env).catch((e) => console.error('reminder failed', String(e))));
  },
};
