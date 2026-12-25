/* Visit Sharm — واجهة SPA خفيفة بدون أي framework */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} };

let lang = store('lang') || 'ar', me = null, favs = new Set(), timer, config = { whatsapp: '' };

const ICONS = {
  trips: 'M3 17q3 3 6 0t6 0 6 0M5 14l-1-4h16l-2 4M8 10V6h7l2 4M11 6V3',
  hotels: 'M3 21V5l9-2 9 4v14M3 21h18M7 9h2M7 13h2M15 10h2M15 14h2M10 21v-4h4v4',
  activities: 'M3 12a5 4 0 0 1 9 0 5 4 0 0 1 9 0v2a4 3 0 0 1-7 1l-2-2-2 2a4 3 0 0 1-7-1zM21 12V4',
  restaurants: 'M6 3v6a3 3 0 0 0 6 0V3M9 3v18M18 21V3c-3 2-4 6-3 11h3',
  transport: 'M3 16V8q0-2 2-2h10l4 5q2 .5 2 2v3h-3M15 16H9M3 16h2M3 11h16M7 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  guide: 'M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.500 7 12 7 12zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  offers: 'M3 12V3h9l9 9-9 9zM8 8h.01',
  home: 'M3 11l9-8 9 8M5 10v11h14V10', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 7 0 0 1 16 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', heart: 'M12 21C-6 9 6-2 12 6c6-8 18 3 0 15z',
  check: 'M4 12l5 5L20 6', moon: 'M20 14A8.500 8.500 0 0 1 10 4a8.500 8.500 0 1 0 10 10z',
  chat: 'M4 20l1.500-5A8 8 0 1 1 9 18.500zM9 10h6M9 13h4', menu: 'M4 7h16M4 12h16M4 17h10',
};
const icon = k => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;
const star = '<span class="gold" aria-hidden="true">★</span>';
const t = (ar, en) => (lang === 'ar' ? ar : en);
const name = i => esc(t(i.name_ar, i.name_en));
const money = n => `${Number(n).toLocaleString('en')} ${t('ج.م', 'EGP')}`;
// صور حقيقية من Wikimedia Commons (القائمة في photos.json). لو مفيش نت أو الصورة مش متاحة بترجع الرسمة
let photos = {};
async function loadPhotos(local = []) {
  const wanted = Object.entries(await (await fetch('/photos.json')).json()).filter(([k]) => !local.includes(k));
  if (!wanted.length) return;
  const q = new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1920',
    titles: wanted.map(([, title]) => 'File:' + title).join('|') });
  const j = await (await fetch('https://commons.wikimedia.org/w/api.php?' + q, { signal: AbortSignal.timeout(5000) })).json();
  const renamed = Object.fromEntries((j.query.normalized || []).map(n => [n.from, n.to]));
  const pages = Object.fromEntries(Object.values(j.query.pages).map(p => [p.title, p.imageinfo?.[0]]));
  const clean = s => String(s || '').replace(/<[^>]*>/g, '').trim();
  for (const [key, title] of wanted) {
    const info = pages[renamed['File:' + title] || 'File:' + title], meta = info?.extmetadata, license = clean(meta?.LicenseShortName?.value);
    if (!info?.thumburl?.startsWith('https://') || !/^(cc0|cc by|public domain|attribution)/i.test(license)) continue;
    photos[key] = { url: info.thumburl, title, artist: clean(meta.Artist?.value), license, licenseUrl: meta.LicenseUrl?.value || '', source: info.descriptionurl };
  }
}
const img = v => (v?.startsWith('https://') ? esc(v) : esc(photos[v]?.url || `/img/${v || 'blue'}.svg`));
const bg = v => `background-image:url('${img(v)}'),url('/img/${esc(v)}.svg')`;

const SECTIONS = {
  trips: { t: ['الرحلات السياحية', 'Tours'], s: ['اكتشف أجمل الرحلات في شرم الشيخ', 'The best trips in Sharm El Sheikh'], side: ['فئات الرحلات', 'Trip types'],
    cats: { sea: ['رحلات بحرية', 'Sea trips'], safari: ['سفاري وصحراء', 'Safari'], religious: ['رحلات دينية', 'Religious'], private: ['رحلات خاصة', 'Private'], daily: ['رحلات يومية', 'Day trips'] } },
  hotels: { t: ['الفنادق والإقامة', 'Hotels'], s: ['إقامة مريحة في أجمل فنادق شرم الشيخ', 'Comfortable stays in Sharm'], side: ['تصنيف الفندق', 'Rating'], cats: { resort: ['منتجعات', 'Resorts'] } },
  activities: { t: ['الأنشطة الترفيهية', 'Activities'], s: ['مغامرات وتجارب لا تُنسى', 'Unforgettable adventures'], side: ['فئات الأنشطة', 'Categories'],
    cats: { sea: ['بحرية', 'Sea'], land: ['برية', 'Land'], family: ['عائلية', 'Family'], adventure: ['مغامرات', 'Adventure'] } },
  restaurants: { t: ['المطاعم والكافيهات', 'Restaurants'], s: ['تجربة طعام استثنائية في شرم الشيخ', 'Exceptional dining in Sharm'], side: ['أنواع المطاعم', 'Cuisine'],
    cats: { egyptian: ['مصرية', 'Egyptian'], seafood: ['بحرية', 'Seafood'], italian: ['إيطالية', 'Italian'], oriental: ['شرقية', 'Oriental'], international: ['عالمية', 'International'] } },
  transport: { t: ['المواصلات', 'Transport'], s: ['تنقل بكل راحة في شرم الشيخ', 'Get around Sharm comfortably'], side: ['خدمات النقل', 'Services'],
    cats: { airport: ['استقبال المطار', 'Airport pickup'], hotel: ['انتقالات الفنادق', 'Hotel transfers'], rental: ['تأجير السيارات', 'Car rental'], private: ['رحلات خاصة', 'Private rides'] } },
};
const NAV = [['', 'الرئيسية', 'Home'], ['plan', 'صمّم رحلتك', 'Trip designer'], ['trips', 'الرحلات', 'Tours'], ['hotels', 'الفنادق', 'Hotels'], ['activities', 'الأنشطة', 'Activities'], ['restaurants', 'المطاعم', 'Dining'], ['transport', 'المواصلات', 'Transport'], ['guide', 'دليل المدينة', 'City guide'], ['offers', 'العروض', 'Offers']];
const ERRORS = {
  login_required: ['سجّل دخولك الأول', 'Please sign in'], wrong_login: ['الإيميل أو كلمة السر غلط', 'Wrong email or password'], email_taken: ['الإيميل مسجل قبل كده', 'Email already registered'],
  weak_password: ['كلمة السر لازم 8 حروف على الأقل', 'Password needs 8+ characters'], bad_date: ['راجع التاريخ', 'Check the date'], bad_phone: ['رقم الموبايل مش صحيح', 'Invalid phone number'],
  bad_guests: ['عدد الأفراد من 1 لـ 30', 'Guests must be 1–30'], too_many: ['محاولات كتير، استنى شوية', 'Too many attempts'], bad_input: ['راجع البيانات', 'Check your input'],
};

async function api(path, method = 'GET', data) {
  const r = await fetch('/api/' + path, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data && JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(t(...(ERRORS[j.error] || ['حصلت مشكلة، حاول تاني', 'Something went wrong']))), { code: j.error });
  return j;
}
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(el.t); el.t = setTimeout(() => el.classList.remove('show'), 2600);
}
async function loadMe() { const r = await api('me'); me = r.user; favs = new Set(r.favorites); }

/* ---------- الهيكل ---------- */
const palm = '<svg viewBox="0 0 48 48" fill="currentColor"><path d="M23 18c-6-6-13-5-17 0 6-2 10-1 14 2-7 0-11 4-12 10 4-5 8-7 14-7-1 6-1 13-2 19h6c1-8 0-14-1-19 5 0 9 3 12 8 0-7-4-11-10-12 4-3 9-3 14 0-3-6-11-7-15-2 0-5 3-8 8-9-6-2-11 2-11 10z"/><path d="M6 45c10-4 26-4 36 0-12-2-24-2-36 0z"/></svg>';
function chrome(page) {
  document.documentElement.lang = lang; document.documentElement.dir = t('rtl', 'ltr');
  document.body.dataset.page = page || 'home';
  $('#header').innerHTML = `<div class="wrap nav">
    <a class="logo" href="#/">${palm}<span>Visit Sharm<small>SINAI · RED SEA</small></span></a>
    <nav class="menu">${NAV.map(([k, ar, en]) => `<a href="#/${k}" class="${k === page ? 'on' : ''}">${t(ar, en)}</a>`).join('')}</nav>
    <div class="tools">
      <button class="round" data-act="theme" aria-label="${t('تغيير المظهر', 'Toggle theme')}">${icon('moon')}</button>
      <button class="round" data-act="lang">${t('EN', 'ع')}</button>
      ${me ? `<a class="btn ghost sm" href="#/account">${esc(me.name.split(' ')[0])}</a>` : `<button class="btn sm" data-act="login">${t('دخول', 'Sign in')}</button>`}
      <button class="round" id="burger" data-act="menu" aria-label="${t('القائمة', 'Menu')}">${icon('menu')}</button>
    </div></div>`;
  $('#footer').innerHTML = `<div class="wrap cols">
      <div><a class="logo" href="#/">${palm}<span>Visit Sharm<small>SINAI · RED SEA</small></span></a><p>${t('دليلك لحجز أجمل تجارب شرم الشيخ في مكان واحد.', 'Book the best of Sharm El Sheikh in one place.')}</p></div>
      <div><h4>${t('استكشف', 'Explore')}</h4>${NAV.slice(1, 6).map(([k, ar, en]) => `<a href="#/${k}">${t(ar, en)}</a>`).join('')}</div>
      <div><h4>${t('خدماتنا', 'Services')}</h4>${NAV.slice(6).map(([k, ar, en]) => `<a href="#/${k}">${t(ar, en)}</a>`).join('')}<a href="#/account">${t('حجوزاتي', 'My bookings')}</a></div>
    </div><div class="wrap copy">© Visit Sharm — ${t('الأسعار والتقييمات المعروضة بيانات تجريبية', 'Prices and ratings shown are sample data')} · <a href="#/credits">${t('مصادر الصور', 'Photo credits')}</a></div>`;
  $('#dock').innerHTML = [['', 'home', 'الرئيسية', 'Home'], ['trips', 'trips', 'الرحلات', 'Tours'], ['plan', 'guide', 'صمّم', 'Design'], ['offers', 'offers', 'العروض', 'Offers'], ['account', 'user', 'حسابي', 'Account']]
    .map(([k, i, ar, en]) => `<a href="#/${k}" class="${k === page ? 'on' : ''}">${icon(i)}<span>${t(ar, en)}</span></a>`).join('');
  $('#wa').innerHTML = config.whatsapp ? `<a href="https://wa.me/${config.whatsapp}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('chat')}</a>` : '';
}

const card = i => `<article class="card reveal">
  <a class="shot" href="#/item/${i.id}"><img data-art="${esc(i.image)}" src="${img(i.image)}" alt="${name(i)}" loading="lazy" width="800" height="600">
    <span class="tag">${t(...(SECTIONS[i.section].cats[i.category] || SECTIONS[i.section].t))}</span></a>
  <button class="fav ${favs.has(i.id) ? 'on' : ''}" data-act="fav" data-id="${i.id}" aria-label="${t('المفضلة', 'Favorite')}" aria-pressed="${favs.has(i.id)}">${icon('heart')}</button>
  ${i.discount ? `<span class="off">−${i.discount}%</span>` : ''}
  <div class="in">
    <div class="meta">${i.stars ? `<span class="gold">${'★'.repeat(i.stars)}</span>` : ''}${i.rating ? `<span>${star} ${i.rating}</span>` : ''}</div>
    <h3><a href="#/item/${i.id}">${name(i)}</a></h3>
    <div class="row"><span class="price">${t('من', 'from')} <b>${money(i.final_price)}</b>${i.discount ? ` <s>${i.price}</s>` : ''}</span>
    <button class="btn ghost sm" data-act="book" data-id="${i.id}">${t('احجز', 'Book')}</button></div>
  </div></article>`;
let shown = new Map();
const cards = list => { list.forEach(i => shown.set(i.id, i)); return list.map(card).join('') || `<p class="empty">${t('مفيش نتائج', 'No results')}</p>`; };
const hero = (pic, title, sub, extra = '', cls = '') => `<section class="hero ${cls}"><div class="bg" style="${bg(pic)}"></div><div class="wrap"><p class="kicker">${t('شرم الشيخ · البحر الأحمر', 'Sharm El Sheikh · Red Sea')}</p><h1>${title}</h1><p class="sub">${sub}</p>${extra}</div></section>`;
const searchBar = (q = '') => `<form class="bar" data-form="search">${icon('search')}<input name="q" value="${esc(q)}" placeholder="${t('ابحث عن رحلة، فندق، مطعم…', 'Search trips, hotels, dining…')}" aria-label="${t('بحث', 'Search')}"><button class="btn">${t('بحث', 'Search')}</button></form>`;
const heading = (kicker, title, href) => `<div class="title reveal"><div><p class="kicker">${kicker}</p><h2>${title}</h2></div>${href ? `<a href="${href}">${t('عرض الكل ←', 'View all →')}</a>` : ''}</div>`;

/* ---------- الصفحات ---------- */
const pages = {
  async ''() {
    const [top, hotels, offers] = await Promise.all([api('items?section=trips'), api('items?section=hotels'), api('items?offers=1')]);
    offers.forEach(i => shown.set(i.id, i));
    const o = offers[0];
    const moods = [['sea', 'dive', 'البحر', 'The sea', 'غوص وسنوركلينج وشعاب', 'Reefs and diving'], ['adventure', 'safari', 'المغامرة', 'Adventure', 'سفاري وسرعة', 'Desert and speed'],
      ['culture', 'catherine', 'التاريخ', 'Heritage', 'سانت كاترين ودهب', 'Sinai and Dahab'], ['relax', 'white', 'الروقان', 'Slow days', 'رمل أبيض ويخت', 'White sand and yachts']];
    const places = ['رأس محمد|Ras Mohammed', 'تيران|Tiran', 'خليج نعمة|Naama Bay', 'دهب|Dahab', 'سانت كاترين|Saint Catherine', 'سوهو سكوير|SOHO Square'].map(p => t(...p.split('|')));
    const strip = `<span>${places.join('<i>✦</i>')}<i>✦</i></span>`;
    return `<section class="stage">
        <div class="slides">${['hero', 'tiran', 'safari'].map((p, n) => `<div style="${bg(p)};animation-delay:${n * 7}s"></div>`).join('')}</div>
        <div class="wrap"><p class="kicker">${t('جنوب سيناء · البحر الأحمر', 'South Sinai · Red Sea')}</p>
          <h1>${t('شرم،<br><em>على مزاجك</em>', 'Sharm,<br><em>your way</em>')}</h1>
          <p class="sub">${t('قول لنا عندك كام يوم وبتحب إيه، ونركّبلك البرنامج بسعره.', 'Tell us your days and your taste. We build the itinerary and price it.')}</p>
          ${planForm(new URLSearchParams(), true)}</div></section>
      <div class="ticker" aria-hidden="true"><div>${strip}${strip}</div></div>
      <div class="wrap">${heading(t('اختار مزاجك', 'Pick a mood'), t('إنت جاي تعمل إيه؟', 'What brings you here?'))}
        <div class="bento">${moods.map(([k, p, ar, en, dar, den]) => `<a class="reveal" href="#/plan?moods=${k}"><img src="${img(p)}" data-art="${p}" alt="" loading="lazy"><span><b>${t(ar, en)}</b><small>${t(dar, den)}</small></span></a>`).join('')}</div>
        <div class="title reveal"><div><p class="kicker">${t('الأكثر طلباً', 'Signature')}</p><h2>${t('رحلات ما تتفوّتش', 'Unmissable trips')}</h2></div>
          <div class="arrows"><button class="round" data-act="rail" data-d="-1" aria-label="${t('السابق', 'Previous')}">${t('→', '←')}</button><button class="round" data-act="rail" data-d="1" aria-label="${t('التالي', 'Next')}">${t('←', '→')}</button></div></div>
        <div class="rail">${cards(top)}</div></div>
      ${o ? `<section class="feature reveal"><div class="wrap split"><img src="${img(o.image)}" alt="${name(o)}" loading="lazy"><div><p class="kicker">${t('عرض لفترة محدودة', 'Limited offer')}</p><h2>${t('خصم', 'Save')} ${o.discount}% ${t('على', 'on')} ${name(o)}</h2>
        <div class="timer" data-ends="${o.offer_ends}">--</div><p><b class="big">${money(o.final_price)}</b> <s>${money(o.price)}</s></p><button class="btn" data-act="book" data-id="${o.id}">${t('احجز العرض', 'Book this offer')}</button></div></div></section>` : ''}
      <div class="wrap">${heading(t('إقامة', 'Stay'), t('فنادق ومنتجعات مختارة', 'Selected resorts'), '#/hotels')}<div class="grid">${cards(hotels.slice(0, 3))}</div>
      <div class="banner reveal"><p class="kicker">Sharm El Sheikh</p><h2>${t('برنامجك جاهز في دقيقة', 'Your plan in a minute')}</h2><a class="btn" href="#/plan">${t('صمّم رحلتك', 'Design your trip')}</a></div></div>`;
  },

  async plan(params) {
    const qs = new URLSearchParams(params);
    const p = await api('plan?' + qs);
    current = p;
    p.picked.forEach(x => shown.set(x.item.id, x.item));
    return `<div class="wrap planner"><p class="kicker">${t('مصمم الرحلات', 'Trip designer')}</p><h1>${t('رحلتك، يوم بيوم', 'Your trip, day by day')}</h1>
      ${planForm(params)}<div id="itinerary">${itinerary()}</div></div>`;
  },

  async item(params, id) {
    const { item: i, related } = await api('items/' + encodeURIComponent(id));
    shown.set(i.id, i);
    const s = SECTIONS[i.section], dur = { half: ['نص يوم', 'Half day'], day: ['يوم كامل', 'Full day'], long: ['أكتر من يوم', 'Multi-day'] }[i.duration];
    const facts = [t(...(s.cats[i.category] || s.t)), dur && t(...dur), i.stars && `${i.stars} ${t('نجوم', 'stars')}`, i.rating && `★ ${i.rating}`].filter(Boolean);
    return `<div class="wrap detail"><nav class="crumbs"><a href="#/">${t('الرئيسية', 'Home')}</a> / <a href="#/${i.section}">${t(...s.t)}</a> / <span>${name(i)}</span></nav>
      <img class="cover" data-art="${esc(i.image)}" src="${img(i.image)}" alt="${name(i)}" width="800" height="600">
      <div class="cols2"><div><h1>${name(i)}</h1><ul class="facts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>
        <p class="lead">${esc(t(i.desc_ar, i.desc_en)) || t('للتفاصيل ابعت طلب الحجز وهنتواصل معاك.', 'Send a booking request and we will share the details.')}</p></div>
        <aside class="buy">${i.discount ? `<span class="badge">−${i.discount}%</span>` : ''}<p>${t('يبدأ من', 'Starting from')}</p><b class="big">${money(i.final_price)}</b>${i.discount ? ` <s>${money(i.price)}</s>` : ''}
          <button class="btn wide" data-act="book" data-id="${i.id}">${t('احجز دلوقتي', 'Book now')}</button>
          <button class="btn ghost wide" data-act="fav" data-id="${i.id}" aria-pressed="${favs.has(i.id)}">${t('المفضلة', 'Favorite')} ♥</button>
          <ul><li>${icon('check')} ${t('الإجمالي بيظهر بعد إرسال الطلب', 'Total shown after you request')}</li><li>${icon('check')} ${t('تقدر تلغي من حسابك', 'Cancel from your account')}</li></ul></aside></div>
      ${related.length ? heading(t('ممكن يعجبك', 'You may also like'), t('تجارب مشابهة', 'Similar picks')) + `<div class="grid">${cards(related)}</div>` : ''}</div>`;
  },

  async search(params) {
    const list = await api('items?' + params);
    return hero('tiran', t('نتائج البحث', 'Search results'), esc(params.get('q') || ''), searchBar(params.get('q') || '')) +
      `<div class="wrap"><div class="title"><h2>${list.length} ${t('نتيجة', 'results')}</h2></div><div class="grid">${cards(list)}</div></div>`;
  },

  async section(params, key) {
    const s = SECTIONS[key], qs = new URLSearchParams(params); qs.set('section', key);
    const list = await api('items?' + qs);
    const v = k => esc(params.get(k) || '');
    const link = (k, val) => { const p = new URLSearchParams(params); val ? p.set(k, val) : p.delete(k); return `#/${key}?${esc(p)}`; };
    const sideKey = key === 'hotels' ? 'stars' : 'category';
    const options = key === 'hotels' ? [5, 4, 3].map(n => [String(n), `${'★'.repeat(n)} ${n} ${t('نجوم', 'stars')}`]) : Object.entries(s.cats).map(([k, l]) => [k, t(...l)]);
    const pills = (k, list) => `<div class="seg" role="radiogroup">${list.map(([val, label]) => `<label><input type="radio" name="${k}" value="${val}" ${(params.get(k) || '') === val ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>`;
    let bar = `<div class="line">${icon('search')}<input name="q" value="${v('q')}" placeholder="${t('ابحث بالاسم…', 'Search by name…')}"><input name="min" type="number" min="0" value="${v('min')}" placeholder="${t('السعر من', 'Min price')}"><input name="max" type="number" min="0" value="${v('max')}" placeholder="${t('إلى', 'Max')}"><button class="btn">${t('بحث', 'Search')}</button></div><div class="opts">`;
    if (key === 'trips') bar += pills('duration', [['', t('كل المدد', 'Any length')], ['half', t('نص يوم', 'Half day')], ['day', t('يوم كامل', 'Full day')], ['long', t('أطول', 'Longer')]]);
    bar += pills('sort', [['', t('المقترح', 'Featured')], ['low', t('الأرخص', 'Lowest price')], ['rating', t('الأعلى تقييماً', 'Top rated')]]) + '</div>';
    if (params.get('sort') === 'low') list.sort((a, b) => a.final_price - b.final_price);
    if (params.get('sort') === 'rating') list.sort((a, b) => b.rating - a.rating);
    const keep = v(sideKey) ? `<input type="hidden" name="${sideKey}" value="${v(sideKey)}">` : '';
    return hero({ trips: 'blue', hotels: 'h2', activities: 'dive', restaurants: 'farsha', transport: 'car' }[key], t(...s.t), t(...s.s), `<form class="bar filters" data-form="filter" data-key="${key}">${bar}${keep}</form>`) +
      `<div class="wrap layout"><aside class="side"><h3>${t(...s.side)}</h3>
        <a href="${link(sideKey, '')}" class="${params.get(sideKey) ? '' : 'on'}">${t('الكل', 'All')}</a>
        ${options.map(([k, l]) => `<a href="${link(sideKey, k)}" class="${params.get(sideKey) === k ? 'on' : ''}">${l}</a>`).join('')}</aside>
        <div class="grid">${cards(list)}</div></div>`;
  },

  async offers() {
    const list = await api('items?offers=1');
    list.forEach(i => shown.set(i.id, i));
    return hero('snorkel', t('العروض والخصومات', 'Offers'), t('احجز الآن بأفضل الأسعار', 'Book now at the best prices')) +
      `<div class="wrap" style="margin-top:24px">${list.map(i => `<div class="offer"><div><p>${t('ينتهي خلال', 'Ends in')}</p>
        <div class="timer" data-ends="${i.offer_ends}">--</div>
        <h2>${t('خصم', 'Save')} ${i.discount}% — ${name(i)}</h2><p><s>${money(i.price)}</s> <b>${money(i.final_price)}</b></p>
        <button class="btn" data-act="book" data-id="${i.id}">${t('احجز الآن', 'Book now')}</button></div>
        <img src="${img(i.image)}" alt="${name(i)}"></div>`).join('') || `<p class="empty">${t('مفيش عروض دلوقتي', 'No offers right now')}</p>`}</div>`;
  },

  async guide() {
    return hero('hero', t('دليل شرم الشيخ', 'Sharm city guide'), t('اكتشف أجمل الأماكن والمعالم السياحية', 'The best places and landmarks')) +
      `<div class="wrap layout"><aside class="side"><h3>${t('أهم الأماكن', 'Top places')}</h3>${PLACES.map((p, n) => `<button data-act="place" data-id="${n}">${t(p.ar, p.en)}</button>`).join('')}</aside>
      <div><svg class="map" viewBox="0 0 600 400" role="img" aria-label="${t('خريطة توضيحية', 'Schematic map')}">
        <path d="M0 0H430C400 70 470 110 420 170S350 250 370 300S300 370 270 400H0Z" fill="#efe3c2"/>
        <path d="M430 0C400 70 470 110 420 170S350 250 370 300S300 370 270 400H600V0Z" fill="#7cc4d8"/>
        <path d="M120 0C190 90 180 170 300 190S340 260 300 290M300 190L420 120M180 170L80 320L230 370" fill="none" stroke="#fff" stroke-width="7"/>
        <text x="480" y="260">${t('البحر الأحمر', 'Red Sea')}</text>
        ${PLACES.map((p, n) => `<g class="pin" data-act="place" data-id="${n}"><circle cx="${p.x}" cy="${p.y}" r="10"/><text x="${p.x - 14}" y="${p.y - 16}" text-anchor="middle">${t(p.ar, p.en)}</text></g>`).join('')}
      </svg><div class="place" id="place"></div></div></div>`;
  },

  async credits() {
    const list = [...Object.values(photos), ...Object.values(await fetch('/credits.json').then(r => r.json()).catch(() => ({})))];
    const link = u => (/^https:\/\//.test(u) ? esc(u) : '#');
    return `<div class="wrap account"><div class="title"><h2>${t('مصادر الصور', 'Photo credits')}</h2></div><div class="list">${list.filter(c => c.source).map(c => `<div class="book"><div class="grow"><a href="${link(c.source)}" target="_blank" rel="noopener"><b>${esc(c.title)}</b></a><div>${esc(c.artist)} · <a href="${link(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a> · Wikimedia Commons (${t('تم تصغير الصورة وقصها للعرض', 'resized and cropped for display')})</div></div></div>`).join('') || `<p class="empty">${t('مفيش صور خارجية مضافة', 'No external photos added')}</p>`}</div></div>`;
  },

  async account() {
    if (!me) { setTimeout(() => authModal()); return hero('hero', t('لوحة التحكم', 'Dashboard'), t('سجّل دخولك الأول', 'Please sign in first')); }
    const [books, favorites] = await Promise.all([api('bookings'), api('favorites')]);
    let adminHtml = '';
    if (me.role === 'admin') {
      const [all, items] = await Promise.all([api('admin/bookings'), api('items')]);
      items.forEach(i => shown.set(i.id, i));
      adminHtml = `<div class="title"><h2>🛠️ ${t('كل الحجوزات', 'All bookings')}</h2></div><div class="list">${all.map(b => booking(b, true)).join('') || '—'}</div>
        <div class="title"><h2>🛠️ ${t('المحتوى', 'Listings')}</h2><button class="btn sm" data-act="edit">+ ${t('إضافة', 'Add')}</button></div>
        <div class="list">${items.map(i => `<div class="book"><img src="${img(i.image)}" alt=""><div class="grow"><b>${name(i)}</b><div>${t(...SECTIONS[i.section].t)} · ${money(i.price)}</div></div>
          <button class="btn sm" data-act="edit" data-id="${i.id}">${t('تعديل', 'Edit')}</button><button class="btn sm ghost" data-act="del" data-id="${i.id}">${t('حذف', 'Delete')}</button></div>`).join('')}</div>`;
    }
    return `<div class="wrap account"><div class="title"><h2>${t('لوحة تحكم العميل', 'Dashboard')} — ${esc(me.name)}</h2><button class="btn sm ghost" data-act="logout">${t('تسجيل الخروج', 'Sign out')}</button></div>
      <div class="stats"><div class="stat">${t('حجوزاتي', 'Bookings')}<b>${books.length}</b></div><div class="stat">${t('المفضلة', 'Favorites')}<b>${favorites.length}</b></div><div class="stat">${t('رصيد المحفظة', 'Wallet')}<b>${me.wallet}</b></div></div>
      <div class="title"><h2>${t('آخر الحجوزات', 'Recent bookings')}</h2></div><div class="list">${books.map(b => booking(b)).join('') || `<p class="empty">${t('لسه معندكش حجوزات', 'No bookings yet')}</p>`}</div>
      <div class="title"><h2>♥ ${t('المفضلة', 'Favorites')}</h2></div><div class="grid">${cards(favorites)}</div>${adminHtml}</div>`;
  },
};

/* ---------- مصمم الرحلات ---------- */
let current;
const SLOT = { arrive: ['الوصول', 'Arrival'], stay: ['الإقامة', 'Stay'], day: ['تجربة اليوم', 'Experience'], dinner: ['العشا', 'Dinner'] };
function planForm(params, compact) {
  const get = (k, d) => params.get(k) ?? d;
  const moods = get('moods', 'sea').split(',');
  const seg = (k, list, d) => `<div class="seg">${list.map(([v, l]) => `<label><input type="radio" name="${k}" value="${v}" ${get(k, d) === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const step = (k, label, d, max) => `<label class="num">${label}<span class="stepper"><button type="button" data-act="step" data-d="-1" aria-label="−">−</button><input name="${k}" type="number" min="1" max="${max}" value="${esc(get(k, d))}"><button type="button" data-act="step" data-d="1" aria-label="+">+</button></span></label>`;
  return `<form class="studio" data-form="plan">
    <div class="moods">${[['sea', 'البحر', 'Sea'], ['adventure', 'مغامرة', 'Adventure'], ['culture', 'تاريخ', 'Heritage'], ['relax', 'روقان', 'Relax']].map(([k, ar, en]) => `<label><input type="checkbox" name="mood" value="${k}" ${moods.includes(k) ? 'checked' : ''}><span>${t(ar, en)}</span></label>`).join('')}</div>
    <div class="fields">${step('days', t('الأيام', 'Days'), '3', 7)}${step('guests', t('الأفراد', 'Guests'), '2', 30)}
      <label class="num">${t('ميزانية الفرد (اختياري)', 'Budget per person (optional)')}<input name="budget" type="number" min="0" step="500" value="${esc(get('budget', ''))}" placeholder="${t('مفتوحة', 'Open')}"></label></div>
    ${compact ? '' : `<div class="fields">${seg('stars', [['0', t('من غير فندق', 'No hotel')], ['3', '3★'], ['4', '4★'], ['5', '5★']], '4')}</div>`}
    <button class="btn wide">${compact ? t('صمّم رحلتي', 'Design my trip') : t('حدّث البرنامج', 'Update plan')}</button></form>`;
}
function itinerary() {
  const p = current, total = p.picked.reduce((s, x) => s + x.price, 0);
  if (!p.picked.length) return `<p class="empty">${t('الميزانية مش مكفية. زوّدها أو قلل الأيام.', 'Nothing fits this budget. Raise it or reduce days.')}</p>`;
  const days = Array.from({ length: p.days }, (_, n) => n + 1);
  const note = { none: ['مفيش فندق يناسب الميزانية دي، البرنامج من غير إقامة.', 'No hotel fits this budget, so the plan has no stay.'], lower: ['اخترنا فندق بنجوم أقل عشان يناسب ميزانيتك.', 'We picked a lower-star hotel to fit your budget.'] }[p.hotelNote];
  return `${note ? `<p class="note">${t(...note)}</p>` : ''}<div class="cols2"><div class="timeline">${days.map(d => `<section><h2><i>${String(d).padStart(2, '0')}</i>${t('اليوم', 'Day')} ${d}</h2>
      ${p.picked.map((x, n) => (x.day !== d ? '' : `<div class="stop"><a href="#/item/${x.item.id}"><img src="${img(x.item.image)}" alt=""></a><div class="grow"><small>${t(...SLOT[x.slot])}${x.slot === 'stay' ? ` · ${p.nights} ${t('ليالي', 'nights')}` : ''}</small><b>${name(x.item)}</b></div><b>${money(x.price)}</b><button class="x" data-act="drop" data-n="${n}" aria-label="${t('شيل', 'Remove')}">×</button></div>`)).join('') || `<p class="free">${t('يوم حر على البحر', 'A free beach day')}</p>`}</section>`).join('')}</div>
    <aside class="buy"><p>${t('إجمالي البرنامج', 'Plan total')}</p><b class="big">${money(total)}</b><p>${money(Math.round(total / p.guests))} ${t('للفرد', 'per person')}</p>
      <button class="btn wide" data-act="bookplan">${t('احجز البرنامج كله', 'Book the whole plan')}</button>
      <button class="btn ghost wide" data-act="shuffle">${t('اقتراح تاني', 'Another suggestion')}</button></aside></div>`;
}
function planModal() {
  const d = new Date(Date.now() + 864e5).toLocaleDateString('en-CA');
  modal(`<h2>${t('احجز برنامجك', 'Book your plan')}</h2><p>${current.picked.length} ${t('حجوزات', 'bookings')} · ${current.guests} ${t('أفراد', 'guests')}</p>
    ${field('start', t('تاريخ أول يوم', 'First day'), `type="date" min="${d}" value="${d}"`)}
    ${field('phone', t('رقم الموبايل / واتساب', 'Phone / WhatsApp'), 'type="tel" dir="ltr" autocomplete="tel"')}
    <button class="btn">${t('تأكيد', 'Confirm')}</button>${closeBtn()}`, 'bookplan');
}

const STATUS = { pending: ['قيد المراجعة', 'Pending'], confirmed: ['مؤكد', 'Confirmed'], cancelled: ['ملغي', 'Cancelled'] };
const booking = (b, admin) => `<div class="book"><img src="${img(b.image)}" alt=""><div class="grow"><b>${name(b)}</b>
  <div>${esc(b.date)}${b.end_date ? ' → ' + esc(b.end_date) : ''} · ${b.guests} ${t('أفراد', 'guests')} · ${money(b.total)}</div>
  ${admin ? `<small>${esc(b.user_name)} · ${esc(b.email)} · ${esc(b.phone)} ${esc(b.notes)}</small>` : ''}</div>
  <span class="badge ${b.status}">${t(...STATUS[b.status])}</span>
  ${admin ? `<button class="btn sm" data-act="status" data-id="${b.id}" data-s="confirmed">${t('تأكيد', 'Confirm')}</button><button class="btn sm ghost" data-act="status" data-id="${b.id}" data-s="cancelled">${t('رفض', 'Reject')}</button>`
    : b.status !== 'cancelled' ? `<button class="btn sm ghost" data-act="cancel" data-id="${b.id}">${t('إلغاء', 'Cancel')}</button>` : ''}</div>`;

const PLACES = [
  { ar: 'خليج نعمة', en: 'Naama Bay', x: 395, y: 195, da: 'قلب شرم: ممشى وكافيهات وشواطئ.', de: 'The heart of Sharm: promenade, cafés and beaches.', q: 'Naama Bay' },
  { ar: 'سوهو سكوير', en: 'SOHO Square', x: 340, y: 110, da: 'مطاعم ونافورة راقصة وتزلج على الجليد.', de: 'Dining, dancing fountain and ice rink.', q: 'SOHO Square' },
  { ar: 'السوق القديم', en: 'Old Market', x: 300, y: 285, da: 'تسوق وتوابل ومسجد الصحابة.', de: 'Shopping, spices and Al Sahaba Mosque.', q: 'Old Market' },
  { ar: 'شاطئ الفيروز', en: 'Fayrouz Beach', x: 230, y: 215, da: 'شاطئ هادي للعائلات.', de: 'A calm family beach.', q: 'Fayrouz Beach' },
  { ar: 'رأس محمد', en: 'Ras Mohammed', x: 215, y: 370, da: 'محمية طبيعية من أشهر أماكن الغوص.', de: 'A nature reserve famous for diving.', q: 'Ras Mohammed' },
];
function showPlace(n) {
  const p = PLACES[n];
  document.querySelectorAll('.pin,.side button').forEach(e => e.classList.toggle('on', e.dataset.id == n));
  $('#place').innerHTML = `<h3>${t(p.ar, p.en)}</h3><p>${t(p.da, p.de)}</p><a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.q + ' Sharm El Sheikh')}">${t('افتح في خرائط جوجل', 'Open in Google Maps')}</a>`;
}

/* ---------- النوافذ ---------- */
function modal(html, kind, id) {
  const m = $('#modal');
  m.innerHTML = `<form class="form" data-form="${kind}" data-id="${id || ''}" novalidate>${html}<div class="err" role="alert"></div></form>`;
  if (!m.open) m.showModal();
}
const closeBtn = () => `<button type="button" class="btn ghost" data-act="close">${t('إغلاق', 'Close')}</button>`;
const field = (n, label, attrs = '') => `<label>${label}<input name="${n}" ${attrs}></label>`;
function authModal(register) {
  modal(`<h2>${register ? t('حساب جديد', 'Create account') : t('تسجيل الدخول', 'Sign in')}</h2>
    ${register ? field('name', t('الاسم', 'Name'), 'autocomplete="name"') : ''}
    ${field('email', t('الإيميل', 'Email'), 'type="email" autocomplete="email" dir="ltr"')}
    ${field('password', t('كلمة السر', 'Password'), `type="password" dir="ltr" autocomplete="${register ? 'new' : 'current'}-password"`)}
    <button class="btn">${register ? t('إنشاء الحساب', 'Create') : t('دخول', 'Sign in')}</button>
    <button type="button" class="btn ghost" data-act="${register ? 'login' : 'register'}">${register ? t('عندي حساب', 'I have an account') : t('حساب جديد', 'New account')}</button>${closeBtn()}`, register ? 'register' : 'login');
}
function bookModal(i) {
  const d = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');
  const hotel = i.section === 'hotels';
  modal(`<h2>${name(i)}</h2><p>${esc(t(i.desc_ar, i.desc_en))}</p><p class="price">${money(i.final_price)}</p>
    ${field('date', hotel ? t('تاريخ الوصول', 'Check-in') : t('التاريخ', 'Date'), `type="date" min="${d(0)}" value="${d(1)}"`)}
    ${hotel ? field('end_date', t('تاريخ المغادرة', 'Check-out'), `type="date" min="${d(1)}" value="${d(2)}"`) : ''}
    <label>${t('عدد الأفراد', 'Guests')}<span class="stepper"><button type="button" data-act="step" data-d="-1" aria-label="−">−</button><input name="guests" type="number" min="1" max="30" value="2"><button type="button" data-act="step" data-d="1" aria-label="+">+</button></span></label>
    ${field('phone', t('رقم الموبايل / واتساب', 'Phone / WhatsApp'), 'type="tel" dir="ltr" autocomplete="tel"')}
    <label>${t('ملاحظات', 'Notes')}<textarea name="notes" rows="2" maxlength="500"></textarea></label>
    <div class="total"><span>${t('الإجمالي المتوقع', 'Estimated total')}</span><b id="total"></b></div>
    <button class="btn">${t('تأكيد الحجز', 'Confirm booking')}</button>${closeBtn()}`, 'book', i.id);
  liveTotal();
}
// نفس معادلة السيرفر، للعرض بس
function liveTotal() {
  const f = $('#modal form'), i = f && shown.get(+f.dataset.id), out = $('#total');
  if (!i || !out) return;
  const nights = i.section === 'hotels' ? Math.max(1, Math.round((Date.parse(f.end_date.value) - Date.parse(f.date.value)) / 864e5) || 1) : 1;
  const perRide = i.section === 'transport' && i.category !== 'hotel';
  out.textContent = money(i.final_price * (perRide ? 1 : Math.max(1, +f.guests.value || 1)) * nights);
}
function editModal(i = {}) {
  const val = k => `value="${esc(i[k] ?? '')}"`;
  modal(`<h2>${i.id ? t('تعديل', 'Edit') : t('إضافة', 'Add')}</h2>
    <label>${t('القسم', 'Section')}<select name="section">${Object.entries(SECTIONS).map(([k, s]) => `<option value="${k}" ${i.section === k ? 'selected' : ''}>${t(...s.t)}</option>`).join('')}</select></label>
    <label>${t('الفئة', 'Category')}<input name="category" list="cl" dir="ltr" ${val('category')}></label>
    <datalist id="cl">${[...new Set(Object.values(SECTIONS).flatMap(s => Object.keys(s.cats)))].map(c => `<option>${c}</option>`).join('')}</datalist>
    ${field('name_ar', 'الاسم بالعربي', val('name_ar'))}${field('name_en', 'Name (English)', 'dir="ltr" ' + val('name_en'))}
    ${field('desc_ar', 'الوصف', val('desc_ar'))}${field('desc_en', 'Description', 'dir="ltr" ' + val('desc_en'))}
    ${field('price', t('السعر', 'Price'), 'type="number" min="1" ' + val('price'))}
    ${field('discount', t('خصم % (لمدة 3 أيام)', 'Discount % (3 days)'), 'type="number" min="0" max="90" ' + val('discount'))}
    ${field('image', t('رابط صورة https أو اسم صورة', 'Image https URL or name'), 'dir="ltr" ' + val('image'))}
    <button class="btn">${t('حفظ', 'Save')}</button>${closeBtn()}`, 'item', i.id);
}

/* ---------- التنقل ---------- */
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in-view'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -40px' });
const reveal = () => document.querySelectorAll('.reveal').forEach(e => seen.observe(e));
let seq = 0;
async function render(keepScroll) {
  const [path, query] = location.hash.slice(2).split('?');
  const page = path || '', params = new URLSearchParams(query), mine = ++seq;
  clearInterval(timer); chrome(page);
  try {
    const [root, sub] = page.split('/');
    const html = root === 'item' ? await pages.item(params, sub) : SECTIONS[page] ? await pages.section(params, page) : await (Object.hasOwn(pages, page) && !['section', 'item'].includes(page) ? pages[page] : pages[''])(params);
    if (mine !== seq) return;
    $('#app').innerHTML = html;
  } catch (e) { $('#app').innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
  if (keepScroll !== true) scrollTo(0, 0);
  else document.querySelectorAll('.reveal').forEach(e => e.classList.add('in-view'));
  if (page === 'guide') showPlace(0);
  reveal();
  if (document.querySelector('[data-ends]')) {
    const tick = () => document.querySelectorAll('[data-ends]').forEach(el => {
      const s = Math.max(0, Math.floor((el.dataset.ends - Date.now()) / 1000));
      el.textContent = [s / 3600, (s / 60) % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(' : ');
    });
    tick(); timer = setInterval(tick, 1000);
  }
}

const actions = {
  theme() { const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = n; store('theme', n); },
  lang() { lang = t('en', 'ar'); store('lang', lang); render(true); },
  menu() { $('.menu').classList.toggle('open'); },
  login() { authModal(); }, register() { authModal(true); },
  close() { $('#modal').close(); },
  async logout() { await api('logout', 'POST', {}); await loadMe(); location.hash = '#/'; },
  async fav(el) {
    if (!me) return authModal();
    const r = await api('favorites/' + el.dataset.id, 'POST', {});
    r.favorite ? favs.add(+el.dataset.id) : favs.delete(+el.dataset.id);
    el.classList.toggle('on', r.favorite); el.setAttribute('aria-pressed', r.favorite);
    if (location.hash.startsWith('#/account')) render(true);
  },
  book(el) { if (!me) return authModal(); bookModal(shown.get(+el.dataset.id)); },
  step(el) { const input = el.parentElement.querySelector('input'); input.value = Math.min(30, Math.max(1, +input.value + +el.dataset.d)); liveTotal(); },
  rail(el) { $('.rail').scrollBy({ left: +el.dataset.d * (lang === 'ar' ? -1 : 1) * 340, behavior: 'smooth' }); },
  drop(el) { current.picked.splice(+el.dataset.n, 1); $('#itinerary').innerHTML = itinerary(); },
  shuffle() { const [p, q] = location.hash.split('?'), x = new URLSearchParams(q); x.set('v', (+x.get('v') || 0) + 1); location.hash = p + '?' + x; },
  bookplan() { if (!me) return authModal(); planModal(); },
  place(el) { showPlace(+el.dataset.id); },
  async cancel(el) { if (confirm(t('تلغي الحجز؟', 'Cancel this booking?'))) { await api(`bookings/${el.dataset.id}/cancel`, 'POST', {}); render(true); } },
  async status(el) { await api('admin/bookings/' + el.dataset.id, 'PATCH', { status: el.dataset.s }); render(true); },
  edit(el) { editModal(shown.get(+el.dataset.id)); },
  async del(el) { if (confirm(t('تحذف العنصر؟', 'Delete this listing?'))) { await api('admin/items/' + el.dataset.id, 'DELETE'); render(true); } },
};
document.addEventListener('click', async e => {
  if (e.target.closest('.menu a')) $('.menu').classList.remove('open');
  const el = e.target.closest('[data-act]');
  if (!el) return;
  try { await actions[el.dataset.act](el); } catch (err) { toast(err.message); }
});
document.addEventListener('input', e => { if (e.target.closest('#modal')) liveTotal(); });
document.addEventListener('change', e => { if (e.target.closest('.seg')) e.target.form.requestSubmit(); });
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form, data = Object.fromEntries(new FormData(f));
  if (kind === 'search') return void (location.hash = '#/search?' + new URLSearchParams(data));
  if (kind === 'filter') return void (location.hash = `#/${f.dataset.key}?` + new URLSearchParams(Object.entries(data).filter(([, v]) => v)));
  if (kind === 'plan') {
    const fd = new FormData(f), x = new URLSearchParams();
    for (const k of ['days', 'guests', 'budget', 'stars']) if (fd.get(k)) x.set(k, fd.get(k));
    x.set('moods', fd.getAll('mood').join(','));
    return void (location.hash = '#/plan?' + x);
  }
  const btn = e.submitter; if (btn) btn.disabled = true;
  try {
    if (kind === 'login' || kind === 'register') { await api(kind, 'POST', data); await loadMe(); toast(t('أهلاً بيك 🌴', 'Welcome 🌴')); }
    if (kind === 'book') { const r = await api('bookings', 'POST', { ...data, item_id: +f.dataset.id }); toast(t('تم إرسال الحجز — الإجمالي ', 'Booking sent — total ') + money(r.total)); }
    if (kind === 'bookplan') {
      const r = await api('plan', 'POST', { ...data, guests: current.guests, days: current.days, items: current.picked.map(x => ({ id: x.item.id, day: x.day })) });
      toast(t('اتبعت البرنامج — الإجمالي ', 'Plan sent — total ') + money(r.total));
    }
    if (kind === 'item') { await api('admin/items' + (f.dataset.id ? '/' + f.dataset.id : ''), f.dataset.id ? 'PATCH' : 'POST', data); toast(t('اتحفظ', 'Saved')); }
    $('#modal').close(); render(true);
  } catch (err) { f.querySelector('.err').textContent = err.message; }
  finally { if (btn) btn.disabled = false; }
});

document.documentElement.dataset.theme = store('theme') || 'dark';
addEventListener('hashchange', render);
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 40), { passive: true });
addEventListener('error', e => { // صورة خارجية فشلت: ارجع للرسمة
  const el = e.target;
  if (el.tagName === 'IMG' && el.dataset.art && !el.src.endsWith('.svg')) el.src = `/img/${el.dataset.art}.svg`;
}, true);
Promise.all([loadMe(), api('config').then(c => { config = c; return loadPhotos(c.localPhotos); })]).catch(() => {}).finally(render);
