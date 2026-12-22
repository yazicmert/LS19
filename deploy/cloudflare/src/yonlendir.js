// /api/* yönlendirici (Pages Functions: functions/api/[[yol]].js). Yalnız bilinen uç noktalar; başka her yol 404 (açık vekil yok).
import * as U from './uclar.js';
import * as A from './arsiv.js';
import { hata, yontemYok } from './yanit.js';

const OKUMA = { gp: U.gp, supgp: U.supgp, asteroids: U.asteroids, sentry: U.sentry, launches: U.launches, sbdb: U.sbdb, horizons: U.horizons, surum: U.surum, durum: U.durum };

export async function yonlendir(context) {
  const { request } = context, url = new URL(request.url), yol = url.pathname.replace(/^\/api\/?/, '');
  const m = request.method;
  try {
    if (yol === 'arsiv') return m === 'GET' || m === 'HEAD' ? A.durum(context) : yontemYok('GET, HEAD');
    if (yol.startsWith('arsiv/y/')) return m === 'PUT' ? A.yukle(context, yol.slice(8)) : yontemYok('PUT');
    if (yol.startsWith('arsiv/d/')) return m === 'GET' || m === 'HEAD' ? A.oku(context, yol.slice(8)) : yontemYok('GET, HEAD');
    const f = Object.hasOwn(OKUMA, yol) ? OKUMA[yol] : null;
    if (!f) return hata('bilinmeyen uç nokta', 404);
    if (m !== 'GET' && m !== 'HEAD') return yontemYok();
    return await f(U.baglam(context));
  } catch (e) {
    console.error('ls19 api:', yol, String((e && e.message) || e).slice(0, 200));       // sır değeri yazılmaz (yalnız ileti)
    return hata('iç hata', 500);
  }
}
