// قاعدة البيانات (SQLite المدمجة في Node — من غير أي تثبيت)
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const db = new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'data.sqlite'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', wallet INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS items(
  id INTEGER PRIMARY KEY, section TEXT NOT NULL, category TEXT NOT NULL,
  name_ar TEXT NOT NULL, name_en TEXT NOT NULL, desc_ar TEXT DEFAULT '', desc_en TEXT DEFAULT '',
  price INTEGER NOT NULL, rating REAL DEFAULT 0, image TEXT DEFAULT '', duration TEXT DEFAULT '',
  stars INTEGER DEFAULT 0, discount INTEGER DEFAULT 0, offer_ends INTEGER DEFAULT 0, featured INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS favorites(user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, item_id INTEGER REFERENCES items(id) ON DELETE CASCADE, PRIMARY KEY(user_id,item_id));
CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, item_id INTEGER NOT NULL REFERENCES items(id),
  date TEXT NOT NULL, end_date TEXT, guests INTEGER NOT NULL, phone TEXT NOT NULL, notes TEXT DEFAULT '',
  total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_items ON items(section, category);
CREATE INDEX IF NOT EXISTS ix_book ON bookings(user_id);
`);

// بيانات تجريبية أول مرة بس — غيّرها من لوحة الأدمن
if (!db.prepare('SELECT 1 FROM items LIMIT 1').get()) {
  const ins = db.prepare(`INSERT INTO items(section,category,name_ar,name_en,desc_ar,desc_en,price,rating,image,duration,stars,discount,offer_ends,featured)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const add = (section, category, ar, en, price, rating, image, o = {}) =>
    ins.run(section, category, ar, en, o.d || '', o.de || '', price, rating, image, o.dur || '', o.stars || 0, o.off || 0, o.off ? Date.now() + 3 * 864e5 : 0, o.f || 0);

  add('trips','sea','رحلة رأس محمد','Ras Mohammed',350,4.9,'ras',{dur:'day',f:1,d:'يوم كامل في محمية رأس محمد مع سنوركلينج وغداء على المركب.',de:'Full day in Ras Mohammed reserve with snorkeling and lunch on board.'});
  add('trips','sea','جزيرة تيران','Tiran Island',300,4.8,'tiran',{dur:'day',f:1,d:'رحلة بحرية حول جزيرة تيران ووقفات سباحة وسط الشعاب.',de:'Boat trip around Tiran with reef swimming stops.'});
  add('trips','safari','سفاري الصحراء','Desert Safari',400,4.7,'safari',{dur:'half',f:1,d:'بيتش باجي وعشاء بدوي وقت الغروب.',de:'Quad bikes and a Bedouin dinner at sunset.'});
  add('trips','daily','رحلة دهب','Dahab Trip',250,4.8,'dahab',{dur:'day',f:1,d:'يوم في دهب: البلو هول والكانيون.',de:'A day in Dahab: Blue Hole and the Canyon.'});
  add('trips','sea','الوايت آيلاند','White Island',350,4.9,'white',{dur:'day',d:'رمال بيضا ومياه صافية.',de:'White sand and clear water.'});
  add('trips','religious','رحلة سانت كاترين','Saint Catherine',450,4.9,'catherine',{dur:'long',d:'زيارة دير سانت كاترين وجبل موسى.',de:'St. Catherine Monastery and Mount Sinai.'});
  add('trips','private','يخت خاص','Private Yacht',2500,4.9,'blue',{dur:'half',d:'يخت خاص ليك ولأصحابك.',de:'A private yacht for your group.'});

  add('hotels','resort','فندق ريكسوس سيجيت','Rixos Seagate',800,4.9,'h1',{stars:5,d:'السعر لليلة للفرد.',de:'Price per person per night.'});
  add('hotels','resort','فندق بارونيل','Baron Hotel',700,4.8,'h2',{stars:4,d:'السعر لليلة للفرد.',de:'Price per person per night.'});
  add('hotels','resort','فندق صن رايز','Sunrise Hotel',650,4.3,'h3',{stars:3,d:'السعر لليلة للفرد.',de:'Price per person per night.'});

  add('restaurants','oriental','مطعم فرشة','Farsha',300,4.8,'farsha',{d:'قعدة على الصخر وإطلالة على البحر.',de:'Cliffside seating with sea views.'});
  add('restaurants','international','مطعم بلو ستون','Blue Stone',250,4.7,'bluestone');
  add('restaurants','italian','مطعم لا لونا','La Luna',350,4.9,'laluna');

  add('activities','sea','الغوص','Diving',600,4.9,'dive',{off:30,d:'غطسة مع مدرب ومعدات كاملة.',de:'Guided dive with full gear.'});
  add('activities','sea','السنوركلينج','Snorkeling',350,4.8,'snorkel');
  add('activities','adventure','الباراشوت','Parasailing',450,4.8,'para');
  add('activities','adventure','الجيت سكي','Jet Ski',400,4.7,'jetski');

  add('transport','airport','سيارة خاصة','Private Car',300,4.9,'car',{d:'استقبال من المطار. السعر للرحلة.',de:'Airport pickup. Price per ride.'});
  add('transport','hotel','ميكروباص','Microbus',150,4.7,'micro',{d:'انتقالات الفنادق. السعر للفرد.',de:'Hotel transfers. Price per person.'});
  add('transport','private','باص سياحي','Tour Bus',500,4.9,'bus');
}

module.exports = db;
