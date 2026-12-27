// uzay görevinin gittiği asteroitler (data/missions.json): görev ve araç sayfaları bununla asteroit sayfasına, asteroit sayfası göreve bağlanır.
// m.ms: görev kaydının kimliği. Bir araç iki görevle anılabilir (OSIRIS-REx ve uzatması OSIRIS-APEX aynı fırlatmadır)
import DATA from '../data/missions.json';
import { OBJECTS } from './asteroids.js';
import { visitStatus } from './missions.js';
import { desToSlug } from './sbdb-live.js';

const SEKIL = new Map(OBJECTS.map((o) => [o.des, o.id]));
export const asteroidPath = (des) => (SEKIL.has(des) ? `/asteroids/${SEKIL.get(des)}` : `/sb/${desToSlug(des)}`);
export const visitsOf = (ms, today = new Date().toISOString().slice(0, 10)) => DATA.missions.filter((m) => m.ms === ms)
  .flatMap((m) => m.targets.map((tg) => ({ des: tg.des, name: tg.name, role: tg.role, status: visitStatus(tg, today), path: asteroidPath(tg.des) })));
