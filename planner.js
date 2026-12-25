// مصمم الرحلات: بيركّب برنامج يومي من العناصر الموجودة وفي حدود الميزانية
const MOODS = {
  sea: i => i.category === 'sea',
  adventure: i => ['adventure', 'safari', 'land'].includes(i.category),
  culture: i => ['religious', 'daily'].includes(i.category),
  relax: i => ['private', 'family'].includes(i.category) || ['white', 'tiran'].includes(i.image),
};
// سعر العنصر للمجموعة كلها (نفس قاعدة الحجز)
const cost = (i, guests, nights = 1) =>
  i.final_price * (i.section === 'transport' && i.category !== 'hotel' ? 1 : guests) * (i.section === 'hotels' ? nights : 1);

function plan(items, { days, guests, budget, stars, moods, variant }) {
  const nights = Math.max(1, days - 1), limit = budget ? budget * guests : Infinity;
  const picked = [];
  let total = 0;
  const add = (item, day, slot) => {
    const price = cost(item, guests, nights);
    picked.push({ day, slot, price, item }); total += price;
  };
  const rotate = list => list.length ? list.slice(variant % list.length).concat(list.slice(0, variant % list.length)) : list;
  const fits = i => total + cost(i, guests, nights) <= limit;

  if (days > 1 && stars) {
    // الفندق مياخدش أكتر من 65% من الميزانية عشان يفضل للتجارب؛ لو غالي ننزل لمستوى أقل
    const hotels = items.filter(i => i.section === 'hotels' && i.stars <= stars).sort((a, b) => b.stars - a.stars);
    const ok = i => cost(i, guests, nights) <= limit * 0.65;
    const hotel = rotate(hotels.filter(i => i.stars === stars && ok(i)))[0] || hotels.find(ok);
    if (hotel) {
      add(hotel, 1, 'stay');
      const ride = items.find(i => i.section === 'transport' && i.category === 'airport');
      if (ride && fits(ride)) add(ride, 1, 'arrive');
    }
  }
  const match = i => moods.some(m => MOODS[m](i));
  const pool = items.filter(i => ['trips', 'activities'].includes(i.section));
  const wanted = rotate(pool.filter(match).sort((a, b) => b.rating - a.rating));
  const others = rotate(pool.filter(i => !match(i)).sort((a, b) => b.rating - a.rating));
  const queue = [...wanted, ...others];
  const used = new Set();
  for (let day = 1; day <= days; day++) {
    const next = queue.find(i => !used.has(i.id) && fits(i));
    if (next) { used.add(next.id); add(next, day, 'day'); }
  }
  const food = rotate(items.filter(i => i.section === 'restaurants'));
  for (let day = 1; day <= days && food.length; day++) {
    const dinner = food[(day - 1) % food.length];
    if (fits(dinner)) add(dinner, day, 'dinner');
  }
  const order = ['arrive', 'stay', 'day', 'dinner'];
  picked.sort((a, b) => a.day - b.day || order.indexOf(a.slot) - order.indexOf(b.slot));
  const stay = picked.find(x => x.slot === 'stay');
  const hotelNote = days > 1 && stars ? (!stay ? 'none' : stay.item.stars < stars ? 'lower' : '') : '';
  return { days, guests, nights, total, picked, hotelNote };
}
module.exports = { plan, cost, MOODS };
