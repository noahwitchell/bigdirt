// What the lumber money buys. Owned things live in `stats` as has_<id>: 1, so saves carry them.
export const SHOP = [
  { id: 'grader', kind: 'Machine', name: 'Grader', price: 240, tip: 'Makes roads flat, so the log truck drives much faster.' },
  { id: 'blade', kind: 'Upgrade', name: 'Bigger Bulldozer Blade', price: 320, tip: 'Wider, and carries twice as much dirt.' },
  { id: 'rack', kind: 'Upgrade', name: 'Taller Log Rack', price: 360, tip: 'The log truck carries 9 logs instead of 6.' },
  { id: 'tune', kind: 'Upgrade', name: 'Faster Dirt Bike', price: 300, tip: 'More speed and bigger jumps.' },
  { id: 'paver', kind: 'Machine', name: 'Paver', price: 480, tip: 'Lays asphalt on graded roads. The fastest road there is.' },
  { id: 'painter', kind: 'Machine', name: 'Road Painter', price: 300, needs: 'paver', tip: 'Paints yellow and white lines on asphalt, right down the middle of where you drive.' },
  { id: 'trailer', kind: 'Upgrade', name: 'Log Trailer', price: 650, tip: 'Hooks on behind the log truck and carries just as many logs again.' },
  { id: 'wide', kind: 'Upgrade', name: 'Wider Grader Blade', price: 480, needs: 'grader', tip: 'Smooths a third more road on every pass.' },
  { id: 'excavator', kind: 'Machine', name: 'Excavator', price: 800, tip: 'Digs deep holes, finds buried minerals and picks up rocks.' },
  { id: 'loader', kind: 'Machine', name: 'Wheel Loader', price: 750, tip: 'Scoops up dirt, rubble and rocks, and dumps them in the dump truck or anywhere you like.' },
  { id: 'hauler', kind: 'Machine', name: 'Dump Truck', price: 640, needs: 'excavator', tip: 'Carries dirt and minerals. The refinery pays for minerals.' },
  { id: 'skid', kind: 'Machine', name: 'Skid Steer', price: 500, tip: 'A small, quick loader on tracks. Spins on the spot and fits on the flatbed.' },
  { id: 'pickup', kind: 'Machine', name: 'Pickup Truck', price: 400, tip: 'The fastest way around the map on four wheels.' },
  { id: 'caller', kind: 'Upgrade', name: 'Workshop Trailer', price: 550, needs: 'pickup', tip: 'The pickup pulls it anywhere, and it calls any of your machines to come to you.' },
  { id: 'hook', kind: 'Machine', name: 'Hook Truck', price: 900, tip: 'Sets its flatbed on the ground, then lifts it back up with a machine on it.' },
  { id: 'bucket', kind: 'Upgrade', name: 'Bigger Excavator Bucket', price: 600, needs: 'excavator', tip: 'Every scoop takes twice as much.' },
  { id: 'hammer', kind: 'Upgrade', name: 'Jackhammer', price: 700, needs: 'excavator', tip: 'Fits on the excavator. Breaks solid rock into rubble you can dig.' },
  { id: 'claw', kind: 'Upgrade', name: 'Rock Claw', price: 400, needs: 'excavator', tip: 'Fits on the excavator. Grabs four rock pieces at a time to load the dump truck.' },
  { id: 'engine', kind: 'Upgrade', name: 'Stronger Truck Engine', price: 560, tip: 'Faster, and heavy loads hardly slow it down.' },
  { id: 'valley', kind: 'Land', land: 2, name: 'Pine Valley', price: 900, tip: 'New land past the lumber yard. Rolling hills packed with trees to sell.' },
  { id: 'ridge', kind: 'Land', land: 1, name: 'Gold Ridge', price: 1500, tip: 'New land along the cliff. Big dirt hills with lots of gold inside.' },
  { id: 'crater', kind: 'Land', land: 3, name: 'Crystal Crater', price: 2200, needs: 'ridge', tip: 'A giant bowl for the dirt bike, full of blue crystals.' }];
export const has = (stats, id) => !SHOP.some(o => o.id === id) || !!stats['has_' + id];
export const blank = () => Object.fromEntries([...SHOP.map(o => ['has_' + o.id, 0]), ['ref_x', 0], ['ref_z', 0], ['house_x', 0], ['house_z', 0], ['hour', 9], ['sky', 0], ['skyLeft', 150], ['snow', 0], ['minerals', 0], ['broken', 0]]);
// Maps saved before there was a shop keep whatever had already been put to work.
export function inherit(stats, saved) { if (!('has_grader' in saved)) { if (saved.graded > 0) stats.has_grader = 1; if (saved.paved > 0) stats.has_grader = stats.has_paver = 1; } }
export const state = (stats, o) => has(stats, o.id) ? 'owned' : o.needs && !has(stats, o.needs) ? 'needs' : stats.money < o.price ? 'short' : 'buy';
export function buy(stats, o) { if (state(stats, o) !== 'buy') return false; stats.money -= o.price; stats['has_' + o.id] = 1; return true; }
// Put every upgrade's effect on the machines. Safe to call again at any time.
export function fit(stats, ms) {
  const on = id => has(stats, id), { dozer, grader, truck, bike, excavator, hauler } = ms;
  dozer.w = on('blade') ? 5.2 : 4; dozer.cap = on('blade') ? 40 : 20; dozer.model.face.scale.x = dozer.w / 4;
  grader.w = on('wide') ? 5.4 : 4; grader.model.blade.scale.x = grader.w / 4;
  truck.setRack(on('rack')); truck.top = on('engine') ? 22 : 17; truck.drag = on('engine') ? .012 : .035; bike.tune = on('tune') ? 1.18 : 1;
  excavator.bite = on('bucket') ? 1.8 : 1.45; excavator.deep = on('bucket') ? 1.15 : .85; excavator.model.bucket.scale.setScalar(on('bucket') ? 1.25 : 1); hauler.owned = on('hauler'); truck.setTrailer(on('trailer')); ms.pickup.setTrailer(on('caller'));
}
