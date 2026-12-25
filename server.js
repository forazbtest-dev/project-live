// Visit Sharm — سيرفر Node خالص من غير مكتبات. التشغيل: node server.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const db = require('./db');
const { plan, cost, MOODS } = require('./planner');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const SECURE = process.env.NODE_ENV === 'production';
const SECTIONS = ['trips', 'hotels', 'restaurants', 'activities', 'transport'];
const STATUSES = ['pending', 'confirmed', 'cancelled'];

/* ---------- الحسابات ---------- */
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) =>
  salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex');
const verify = (p, stored) =>
  crypto.timingSafeEqual(Buffer.from(hash(p, stored.split(':')[0])), Buffer.from(stored));

// حساب الأدمن من متغيرات البيئة
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  if (ADMIN_PASSWORD.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  db.prepare(`INSERT INTO users(name,email,pass,role) VALUES('Admin',?,?,'admin')
    ON CONFLICT(email) DO UPDATE SET pass=excluded.pass, role='admin'`)
    .run(ADMIN_EMAIL.toLowerCase(), hash(ADMIN_PASSWORD));
}

const cookie = (req, name) => (req.headers.cookie || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);
const currentUser = req => {
  const t = cookie(req, 'sid');
  return t ? db.prepare(`SELECT u.id,u.name,u.email,u.role,u.wallet FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token=? AND s.expires>?`).get(t, Date.now()) : undefined;
};
const setSession = (res, userId) => {
  const t = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(t, userId, Date.now() + 30 * 864e5);
  res.setHeader('Set-Cookie', `sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${SECURE ? '; Secure' : ''}`);
};

// حماية من تخمين كلمة السر
const hits = new Map();
const limited = key => {
  const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < 6e5);
  h.push(now); hits.set(key, h);
  return h.length > 20;
};

/* ---------- أدوات ---------- */
class Fail extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const must = (cond, msg, code = 400) => { if (!cond) throw new Fail(code, msg); };
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const discountOf = i => (i.discount > 0 && i.offer_ends > Date.now() ? i.discount : 0);
const shape = i => ({ ...i, discount: discountOf(i), final_price: Math.round(i.price * (100 - discountOf(i)) / 100) });

async function body(req) {
  must((req.headers['content-type'] || '').startsWith('application/json'), 'bad_request', 415);
  let raw = '';
  for await (const chunk of req) { raw += chunk; must(raw.length < 2e4, 'too_large', 413); }
  try { const v = JSON.parse(raw || '{}'); must(v && typeof v === 'object', 'bad_request'); return v; }
  catch { throw new Fail(400, 'bad_request'); }
}

/* ---------- الحجز ---------- */
function makeBooking(user, d) {
  const item = db.prepare('SELECT * FROM items WHERE id=? AND active=1').get(+d.item_id || 0);
  must(item, 'not_found', 404);
  const date = str(d.date, 10), guests = +d.guests, phone = str(d.phone, 20);
  must(isDate(date) && date >= today(), 'bad_date');
  must(Number.isInteger(guests) && guests >= 1 && guests <= 30, 'bad_guests');
  must(/^\+?[\d\s-]{8,20}$/.test(phone), 'bad_phone');
  let end = null, nights = 1;
  if (item.section === 'hotels') {
    end = str(d.end_date, 10);
    must(isDate(end) && end > date, 'bad_date');
    nights = Math.round((Date.parse(end) - Date.parse(date)) / 864e5);
    must(nights <= 60, 'bad_date');
  }
  // السعر بيتحسب على السيرفر، مش من المتصفح
  const total = cost(shape(item), guests, nights);
  const r = db.prepare(`INSERT INTO bookings(user_id,item_id,date,end_date,guests,phone,notes,total,created)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(user.id, item.id, date, end, guests, phone, str(d.notes, 500), total, Date.now());
  return { id: Number(r.lastInsertRowid), total };
}

/* ---------- الـ API ---------- */
async function api(req, res, url) {
  const m = req.method, parts = url.pathname.slice(5).split('/'), [a, b] = parts;
  const q = url.searchParams, user = currentUser(req);
  const auth = () => must(user, 'login_required', 401);
  const admin = () => { auth(); must(user.role === 'admin', 'forbidden', 403); };

  if (a === 'config' && m === 'GET') return { whatsapp: (process.env.WHATSAPP || '').replace(/\D/g, ''),
    localPhotos: fs.readdirSync(path.join(PUB, 'img')).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)) };

  if (a === 'items' && m === 'GET' && b) {
    const item = db.prepare('SELECT * FROM items WHERE id=? AND active=1').get(+b || 0);
    must(item, 'not_found', 404);
    const related = db.prepare('SELECT * FROM items WHERE section=? AND id!=? AND active=1 ORDER BY rating DESC LIMIT 3').all(item.section, item.id);
    return { item: shape(item), related: related.map(shape) };
  }

  if (a === 'items' && m === 'GET') {
    const where = ['active=1'], args = [];
    for (const k of ['section', 'category', 'duration']) if (q.get(k)) { where.push(`${k}=?`); args.push(q.get(k)); }
    if (q.get('stars')) { where.push('stars=?'); args.push(+q.get('stars')); }
    if (+q.get('min')) { where.push('price>=?'); args.push(+q.get('min')); }
    if (+q.get('max')) { where.push('price<=?'); args.push(+q.get('max')); }
    if (q.get('featured')) where.push('featured=1');
    if (q.get('offers')) { where.push('discount>0 AND offer_ends>?'); args.push(Date.now()); }
    if (q.get('q')) {
      where.push('(name_ar LIKE ? OR name_en LIKE ? OR desc_ar LIKE ? OR desc_en LIKE ?)');
      const like = `%${str(q.get('q'), 60)}%`; args.push(like, like, like, like);
    }
    return db.prepare(`SELECT * FROM items WHERE ${where.join(' AND ')} ORDER BY id`).all(...args).map(shape);
  }

  if (a === 'plan' && m === 'GET') {
    const int = (k, min, max, def) => Math.min(max, Math.max(min, Math.trunc(+(q.get(k) ?? def)) || 0));
    return plan(db.prepare('SELECT * FROM items WHERE active=1 ORDER BY id').all().map(shape), {
      days: int('days', 1, 7, 3), guests: int('guests', 1, 30, 2), budget: int('budget', 0, 1e6, 0),
      stars: int('stars', 0, 5, 4), variant: int('v', 0, 999, 0),
      moods: str(q.get('moods') ?? 'sea', 80).split(',').filter(k => Object.hasOwn(MOODS, k)),
    });
  }
  if (a === 'plan' && m === 'POST') { // حجز البرنامج كله مرة واحدة أو ولا حاجة
    auth();
    const d = await body(req), list = Array.isArray(d.items) ? d.items : [];
    must(list.length >= 1 && list.length <= 20, 'bad_input');
    const start = str(d.start, 10), days = +d.days;
    must(isDate(start) && Number.isInteger(days) && days >= 1 && days <= 7, 'bad_date');
    const shift = n => new Date(Date.parse(start) + n * 864e5).toISOString().slice(0, 10);
    db.exec('BEGIN');
    try {
      let total = 0;
      for (const x of list) {
        const day = +x?.day;
        must(Number.isInteger(day) && day >= 1 && day <= days, 'bad_input');
        total += makeBooking(user, { item_id: x.id, date: shift(day - 1), end_date: shift(day - 1 + Math.max(1, days - 1)),
          guests: d.guests, phone: d.phone, notes: 'برنامج رحلة' }).total;
      }
      db.exec('COMMIT');
      return { total, count: list.length };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  if (a === 'register' && m === 'POST') {
    must(!limited(req.socket.remoteAddress), 'too_many', 429);
    const d = await body(req), name = str(d.name, 60), email = str(d.email, 120).toLowerCase(), pass = String(d.password || '');
    must(name && /^\S+@\S+\.\S+$/.test(email), 'bad_input');
    must(pass.length >= 8 && pass.length <= 200, 'weak_password');
    must(!db.prepare('SELECT 1 FROM users WHERE email=?').get(email), 'email_taken', 409);
    setSession(res, db.prepare('INSERT INTO users(name,email,pass) VALUES(?,?,?)').run(name, email, hash(pass)).lastInsertRowid);
    return { ok: true };
  }
  if (a === 'login' && m === 'POST') {
    must(!limited(req.socket.remoteAddress), 'too_many', 429);
    const d = await body(req);
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(str(d.email, 120).toLowerCase());
    must(u && verify(String(d.password || '').slice(0, 200), u.pass), 'wrong_login', 401);
    setSession(res, u.id);
    return { ok: true };
  }
  if (a === 'logout' && m === 'POST') {
    db.prepare('DELETE FROM sessions WHERE token=?').run(cookie(req, 'sid') || '');
    res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
    return { ok: true };
  }
  if (a === 'me' && m === 'GET') {
    return user ? { user, favorites: db.prepare('SELECT item_id FROM favorites WHERE user_id=?').all(user.id).map(r => r.item_id) } : { user: null, favorites: [] };
  }

  if (a === 'favorites') {
    auth();
    if (m === 'GET') return db.prepare('SELECT i.* FROM favorites f JOIN items i ON i.id=f.item_id WHERE f.user_id=? AND i.active=1').all(user.id).map(shape);
    if (m === 'POST') {
      const id = +b;
      must(db.prepare('SELECT 1 FROM items WHERE id=?').get(id), 'not_found', 404);
      const del = db.prepare('DELETE FROM favorites WHERE user_id=? AND item_id=?').run(user.id, id);
      if (!del.changes) db.prepare('INSERT INTO favorites VALUES(?,?)').run(user.id, id);
      return { favorite: !del.changes };
    }
  }

  if (a === 'bookings') {
    auth();
    if (m === 'GET') return db.prepare(`SELECT b.*,i.name_ar,i.name_en,i.image FROM bookings b JOIN items i ON i.id=b.item_id
      WHERE b.user_id=? ORDER BY b.id DESC`).all(user.id);
    if (m === 'POST' && !b) return makeBooking(user, await body(req));
    if (m === 'POST' && parts[2] === 'cancel') {
      const r = db.prepare("UPDATE bookings SET status='cancelled' WHERE id=? AND user_id=? AND status!='cancelled'").run(+b, user.id);
      must(r.changes, 'not_found', 404);
      return { ok: true };
    }
  }

  if (a === 'admin') {
    admin();
    const id = +parts[2] || 0;
    if (b === 'bookings' && m === 'GET') return db.prepare(`SELECT b.*,i.name_ar,i.name_en,i.image,u.name user_name,u.email FROM bookings b
      JOIN items i ON i.id=b.item_id JOIN users u ON u.id=b.user_id ORDER BY b.id DESC LIMIT 200`).all();
    if (b === 'bookings' && m === 'PATCH') {
      const { status } = await body(req);
      must(STATUSES.includes(status), 'bad_input');
      must(db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status, id).changes, 'not_found', 404);
      return { ok: true };
    }
    if (b === 'items' && (m === 'POST' || m === 'PATCH')) {
      const d = await body(req);
      const v = [str(d.section, 20), str(d.category, 20), str(d.name_ar, 80), str(d.name_en, 80), str(d.desc_ar, 500), str(d.desc_en, 500),
        Math.round(+d.price), str(d.image, 300), Math.round(+d.discount || 0)];
      must(SECTIONS.includes(v[0]) && v[1] && v[2] && v[3] && v[6] > 0 && v[8] >= 0 && v[8] <= 90, 'bad_input');
      must(!v[7] || /^([\w-]+|https:\/\/[^\s"'()<>]+)$/.test(v[7]), 'bad_input');
      const ends = v[8] ? Date.now() + 3 * 864e5 : 0;
      const cols = ['section', 'category', 'name_ar', 'name_en', 'desc_ar', 'desc_en', 'price', 'image', 'discount', 'offer_ends'];
      if (m === 'POST') db.prepare(`INSERT INTO items(${cols}) VALUES(${cols.map(() => '?')})`).run(...v, ends);
      else must(db.prepare(`UPDATE items SET ${cols.map(c => c + '=?')} WHERE id=?`).run(...v, ends, id).changes, 'not_found', 404);
      return { ok: true };
    }
    if (b === 'items' && m === 'DELETE') { // إخفاء بدل مسح عشان الحجوزات القديمة
      must(db.prepare('UPDATE items SET active=0 WHERE id=?').run(id).changes, 'not_found', 404);
      return { ok: true };
    }
  }
  throw new Fail(404, 'not_found');
}

/* ---------- الملفات الثابتة (مضغوطة ومتخزنة في الميموري) ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8' };
const cache = new Map();
function serve(req, res, pathname) {
  let file = path.join(PUB, path.normalize(pathname));
  // صورة حقيقية بنفس الاسم (مثلاً img/ras.jpg) بتحل محل الرسمة تلقائياً
  if (file.startsWith(path.join(PUB, 'img') + path.sep) && file.endsWith('.svg')) {
    const photo = file.slice(0, -4) + '.jpg';
    if (fs.existsSync(photo)) file = photo;
  }
  if (!file.startsWith(PUB + path.sep) || !TYPES[path.extname(file)] || !fs.existsSync(file)) file = path.join(PUB, 'index.html');
  const mtime = fs.statSync(file).mtimeMs;
  let c = cache.get(file);
  if (!c || c.mtime !== mtime) {
    const data = fs.readFileSync(file), type = TYPES[path.extname(file)];
    c = { mtime, data, type, br: /text|svg/.test(type) ? zlib.brotliCompressSync(data) : null, etag: `"${crypto.createHash('sha1').update(data).digest('base64url')}"` };
    cache.set(file, c);
  }
  const headers = { 'Content-Type': c.type, ETag: c.etag, Vary: 'Accept-Encoding',
    'Cache-Control': c.type === 'font/woff2' ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (req.headers['if-none-match'] === c.etag) return res.writeHead(304, headers).end();
  const br = c.br && /\bbr\b/.test(req.headers['accept-encoding'] || '');
  if (br) headers['Content-Encoding'] = 'br';
  res.writeHead(200, headers).end(br ? c.br : c.data);
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/')) return serve(req, res, url.pathname);
    const out = await api(req, res, url);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(out));
  } catch (e) {
    const code = e instanceof Fail ? e.code : 500;
    if (code === 500) console.error(e);
    if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: code === 500 ? 'server_error' : e.message }));
  }
}).listen(PORT, '0.0.0.0', () => {
    console.log(`Visit Sharm running on port ${PORT}`);
});
