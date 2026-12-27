// Görev zamanı: UTC günü ↔ motor zamanı ve bir görevin gerektirdiği efemeris aralığı.
import * as E from './engine.js';
import { etOf } from './live.js';
import * as EO from './earth.js';
import { ephSpanDays } from './moonsite.js';

export const DEFAULT_DATE = '2026-10-13';
// UTC ms -> motor zamanı (TDB s); worker'daki ile aynı
export function tOfUtcMs(ms) { const jdU = ms / 86400000 + 2440587.5; return (jdU + EO.ttMinusUtc(jdU + 69 / 86400) / 86400 - E.jdTdb(0)) * 86400; }
// görev için gereken çekirdek aralığı (ET): canlı efemeris başlangıcı (tStart) ve Efemeris sekmesinin görev boyunca karşılaştırması (en uzun profil < 60 gün)
export const missionEtWindow = (tStart, x = null) => [etOf(tStart) - 86400, etOf(tStart) + ephSpanDays(x) * 86400];      // x: yapılandırma/tasarım (moonsite.js)
