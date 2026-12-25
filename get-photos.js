// ينزّل صور حقيقية مرخّصة من Wikimedia Commons ويركّبها في الموقع.
//   node get-photos.js          كل الصور الناقصة
//   node get-photos.js ras 2    جرّب النتيجة التانية لصورة "ras"
const fs = require('node:fs');
const path = require('node:path');

// الفنادق والمطاعم مش هنا عن قصد: لازم صورها الأصلية من صاحب المكان
const SLOTS = {
  hero: 'Sharm el-Sheikh bay', ras: 'Ras Muhammad National Park', tiran: 'Tiran Island Red Sea', dahab: 'Dahab Egypt beach',
  safari: 'quad bike Sinai desert', catherine: "Saint Catherine's Monastery Sinai", white: 'Sharm el-Sheikh beach', blue: 'yacht Sharm el-Sheikh',
  dive: 'scuba diver Red Sea Egypt', snorkel: 'snorkeling Red Sea Egypt', para: 'parasailing Egypt', jetski: 'jet ski Red Sea',
};
const IMG = path.join(__dirname, 'public', 'img');
const CREDITS = path.join(__dirname, 'public', 'credits.json');
const HEADERS = { 'User-Agent': 'VisitSharmSite/1.0 (local photo setup script)' };
const FREE = /^(cc0|public domain|cc by(-sa)? \d)/i;
const clean = s => String(s || '').replace(/<[^>]*>/g, '').trim();

async function get(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}

async function search(query, width) {
  const p = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '40',
    gsrsearch: query + ' filetype:bitmap', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(width) });
  const j = await (await get('https://commons.wikimedia.org/w/api.php?' + p)).json();
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(x => ({ title: x.title, ...x.imageinfo[0] }))
    .filter(i => i.mime === 'image/jpeg' && i.width >= 1400 && i.width > i.height * 1.2 && FREE.test(i.extmetadata?.LicenseShortName?.value || ''));
}

(async () => {
  const [only, nth] = process.argv.slice(2);
  if (only && !SLOTS[only]) return console.log('الأسماء المتاحة:', Object.keys(SLOTS).join(', '));
  let credits = {};
  try { credits = JSON.parse(fs.readFileSync(CREDITS, 'utf8')); } catch {}
  for (const name of only ? [only] : Object.keys(SLOTS)) {
    const file = path.join(IMG, name + '.jpg');
    if (!only && fs.existsSync(file)) { console.log('•', name, 'موجودة، سيبتها'); continue; }
    try {
      const results = await search(SLOTS[name], name === 'hero' ? 2560 : 1280);
      const pick = results[(Number(nth) || 1) - 1];
      if (!pick) { console.log('✗', name, 'مفيش نتيجة مناسبة'); continue; }
      fs.writeFileSync(file, Buffer.from(await (await get(pick.thumburl)).arrayBuffer()));
      credits[name] = { title: pick.title.replace(/^File:/, ''), artist: clean(pick.extmetadata.Artist?.value), license: clean(pick.extmetadata.LicenseShortName.value),
        licenseUrl: pick.extmetadata.LicenseUrl?.value || '', source: pick.descriptionurl };
      fs.writeFileSync(CREDITS, JSON.stringify(credits, null, 2));
      console.log('✓', name, '←', credits[name].title);
    } catch (e) { console.log('✗', name, e.message); }
  }
  console.log('\nخلصنا. اعمل Refresh للموقع وراجع الصور.');
})();
