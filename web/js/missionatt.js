// Görev otopilotu: yönelim (mission.js'ten ayrıldı; Mission'a karıştırılır; modeller attitude.js, attctl.js).
import * as E from './engine.js';
import { Attitude } from './attitude.js';
import { Dyn6 } from './attctl.js';
const { sub, scale, dot, cross, norm, unit } = E;

// Ateşlemeden bu kadar önce (s) itki yönüne dönmeye başlanır; iniş aracı sınıfı 15°/s ile 180° ≈ 13 s, 2°/s'lik TLI yığını küçük açılar döner
export const ATT_LEAD = 180.0;
const ATT_H_APPROACH = 5.0;                                // hizalanırken en uzun süzülme adımı (s)

export class MissionAtt {
  // Yönelim fizik durumudur: itki, komuta hız sınırlı dönen GERÇEK eksen boyunca uygulanır; görüntü aynı yönelimi çizer. Süzülürken komut:
  // attMode (yakış öncesi hizalama, ya da inişte sürdürülen ters yön) yoksa ileri yön (merkez cisme göre hız yönü).
  initAttitude() {
    const P = this.P, [r] = P.s.geo();
    P.att = this.attModel === 'dyn6' ? new Dyn6(this.prograde(P), unit(r)) : new Attitude(this.prograde(P), unit(r));       // gövde x: yerel dikey; yuvarlanma sonra sürekli (en kısa yay) taşınır
    this.coastSign = 1; this.attMode = null;
    P.attCmd = (Pp) => (this.attMode ? this.attMode(Pp) : scale(this.prograde(Pp), this.coastSign));
  }
  // attMode (yakış öncesi hizalama komutu): atanınca fizik motoruna 'itki vektörünü hedefle' bayrağı da verilir (Propagator.attAim).
  // Yakış bitince (attMode = null) araç bakmakta olduğu tarafta kalır: hız yönünde (ileri) ya da hıza ters (geri) hizalı süzülür (coastSign); ters yönlü bir yakıştan (LOI, NRI…) sonra
  // gereksiz bir 180° "takla" atıp ileri yöne dönmez, sıradaki ters yönlü yakışa (DOI) hazır kalır.
  get attMode() { return this._attMode || null; }
  set attMode(v) {
    if (!v && this._attMode && this.P && this.P.att) { const a = this.P.att.axis(); this.coastSign = dot(a, this.prograde(this.P)) < 0 ? -1 : 1; }
    this._attMode = v; if (this.P) this.P.attAim = !!v;
  }
  prograde(Pp) { const t = Pp.s.t, [r, v] = Pp.s.geo(), rm = E.moonPos(t); return unit(norm(sub(r, rm)) < E.MOON_ZONE ? sub(v, E.moonVel(t)) : v); }
  retro(Pp) { return scale(this.prograde(Pp), -1); }
  // ateşlemeden ATT_LEAD s önce yönelimi dirFn'e çevirmeye başla ve tIgn'e kadar süzül (yönelim dönerken adımlar ≤ H_SLEW); yakıştan sonra attMode = null yapılır
  *approach(tIgn, dirFn, lead = ATT_LEAD) {
    const P = this.P;
    yield* this.until(tIgn - lead);
    if (!this.attitude) { yield* this.until(tIgn); return; }
    this.attMode = dirFn;
    const h0 = P.hMaxCoast; P.hMaxCoast = Math.min(h0, ATT_H_APPROACH);        // kayan bir yöne (TLI) kalıcı gecikmesiz otursun
    yield* this.until(tIgn);
    P.hMaxCoast = h0;
  }
  // itkisiz öngörü (ateşlemedeki durum)
  coastCopy(s, t) { const Q = this.prop(s.copy(), this.veh.clone(), 600.0); Q.runUntil(t); return Q.s; }

  // 'sabit' yönün başlangıcı: aracın o an baktığı yön (yönelim izlenmiyorsa son komut)
  holdDir() { const P = this.P; return P.att ? P.att.axis() : P.lastCmd || (norm(P.lastU) > 0 ? unit(P.lastU) : this.manualDir('PRO')); }
  // elle yönelim modları (merkez cisme göre)
  manualDir(mode, hold) {
    const P = this.P, moon = P.s.inMoonFrame(), [r, v] = moon ? P.s.seleno() : P.s.geo();      // merkez cisme göre (Ay'ın çevresinde Ay'a göre)
    const vh = unit(v), rh = unit(r), nh = unit(cross(r, v));
    switch (mode) {
      case 'PRO': return vh; case 'RETRO': return scale(vh, -1);
      case 'NML': return nh; case 'ANML': return scale(nh, -1);
      case 'RADOUT': return rh; case 'RADIN': return scale(rh, -1);
      case 'SRFRETRO': {                               // Ay yüzeyine göre geri yön
        if (!moon) return scale(vh, -1);
        const vr = sub(v, cross(E.omegaMoon(P.s.t), r)); return scale(unit(vr), -1);
      }
      case 'HOLD': return hold || vh;
      default: return vh;
    }
  }
}
