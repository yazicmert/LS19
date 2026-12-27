// Görev otopilotu: Ay yörüngesine giriş (mission.js'ten ayrıldı; Mission'a karıştırılır): LOI-1 (kapalı döngü), LOI-2, öngörüleri.
import * as E from './engine.js';
import { ATT_LEAD } from './missionatt.js';
import { LOI_TRIM } from './missiondata.js';
import { TWO_PI, burnTime, closeGap, cosNu, periTime, dot2 } from './missionmath.js';
import { fmt } from './format.js';
const { add, sub, scale, dot, cross, norm, unit } = E;

const nuBefore = (el, r) => -Math.acos(cosNu(el, r));                        // periselenden önce r yarıçapındaki gerçek anomali

export class MissionLoi {
  // Ay'a göre (hiperbol/elips) periselene kalan süre, yaklaşan dalda; uzaklaşırken null
  timeToPeriapsis() {
    const [rs, vs] = this.P.s.seleno();
    if (dot(rs, vs) >= 0) return null;
    const el = E.elements(rs, vs, E.MU_M);
    return -periTime(el, nuBefore(el, norm(rs)));
  }
  periAlt() { const [rs, vs] = this.P.s.seleno(); return E.elements(rs, vs, E.MU_M).rp - E.R_M; }
  // hedef LLO'nun yarıçapı (km) ve dönemi (s)
  llo() { const r = E.R_M + this.hLlo; return { r, T: TWO_PI * Math.sqrt(r ** 3 / E.MU_M) }; }

  // planeN: istenen yörünge düzleminin normali (halo); verilmezse varış düzlemi
  *loi(planeN = null) {
    const P = this.P, nm = this.halo ? 'LLO girişi' : 'LOI', plane = (s) => unit(planeN || cross(...s.seleno()));
    // dairesel hıza ulaştıran Δv'nin yönü; ateşlemeden önce yönelim bu yöne çevrilir
    const dir = (Pp) => { const [rs, vs] = Pp.s.seleno(); return unit(sub(scale(unit(cross(plane(Pp.s), rs)), Math.sqrt(E.MU_M / norm(rs))), vs)); };
    P.phase = this.halo ? 'TRANSFER' : 'SUZULME';
    yield* this.loiWait(dir);
    let lp = null;
    if (!this.compat) {
      lp = yield* this.compute('LOI hedefleniyor…', () => this.loiPlan(P.s, plane(P.s)));
      this.tNext = lp.tIgn;
      yield* this.approach(lp.tIgn, dir, Math.min(ATT_LEAD, Math.max(0, lp.tIgn - P.s.t - 1)));
    }
    P.phase = 'LOI'; P.hMaxBurn = 0.5;
    const hdir = plane(P.s);
    this.log(`${nm} ateşleme (periselen irtifası ~${fmt(this.periAlt(), 1)} km)`, 'LOI');
    const met = this.compat ? yield* this.loiCompat(hdir) : yield* this.loiBurns(hdir, lp.rpT, nm);          // yakış hedefine ulaştı mı (yakıt yettiyse)
    const [rp, ra] = this.compat ? this.oscRange() : this.rRange(P.s, 1.2 * this.llo().T);
    this.log(met ? `${nm} tamam: periselen ${fmt(rp, 1)} km, aposelen ${fmt(ra, 1)} km` : `${nm} yarım kaldı: periselen ${fmt(rp, 1)} km, aposelen ${fmt(ra, 1)} km`, 'LOI_END');
    P.phase = 'AY_YORUNGESI'; P.hMaxCoast = 60.0;
  }
  oscRange() { const el = E.elements(...this.P.s.seleno(), E.MU_M); return [el.rp - E.R_M, el.ra - E.R_M]; }
  // varışı bekle: ateşlemeye ATT_LEAD + 120 s kala biter (ateşleme anı ve hedef sonra öngörüyle, loiPlan ile seçilir); Python uyumunda ateşleme anında
  *loiWait(dir) {
    const P = this.P, tArr = this.halo ? this.D.LLO.tP : this.D.ARRIVAL.t_P;
    for (;;) {
      if (P.s.inMoonFrame()) {
        const [rs, vs] = P.s.seleno(), rn = norm(rs), geliyor = dot(rs, vs) < 0;
        const tb = burnTime(this.veh, Math.max(rn < 3000 ? norm(vs) - Math.sqrt(E.MU_M / rn) : 0.9, 0.5));
        const rem = -dot(rs, vs) / dot(vs, vs) - tb / 2;                      // ateşlemeye kalan süre (doğrusal yaklaşım)
        // Python sürümünde ateşleme anı adım boyuna (20 s) kuantalanıyordu; burada 0.05 s'ye inceltilir
        if (rn < 20000) P.hMaxCoast = geliyor && !this.compat ? Math.max(0.05, Math.min(20.0, rem * 0.5)) : 20.0;
        const tp = this.timeToPeriapsis();
        if (tp !== null) this.tNext = P.s.t + tp - tb / 2;
        if (geliyor && !this.compat && rem < ATT_LEAD + 120) return;
        if (geliyor && this.attitude && !this.attMode && rem < ATT_LEAD) this.attMode = dir;
        if (geliyor && rem <= 0) return;
      } else this.tNext = tArr - 90;
      yield* this.stepOnce();
    }
  }
  // Python sürümü: tek yakış, bittiği yarıçapta dairesel (hedef irtifadan 2–5 km yüksek biter)
  *loiCompat(hdir) {
    const P = this.P, gap = (Pp) => { const [rs, vs] = Pp.s.seleno(); return sub(scale(unit(cross(hdir, rs)), Math.sqrt(E.MU_M / norm(rs))), vs); };
    P.hMaxBurn = 0.2;
    yield* this.until(P.s.t + 2000, (Pp) => closeGap(gap(Pp), this.veh), (Pp) => norm(gap(Pp)) < 0.0004);
    this.attMode = null;
    return true;
  }
  // LOI-1 ve gerekiyorsa LOI-2 → LOI-1 hedefine ulaştı mı.
  // Ay'ın J2/C22 alanında osküle periselen/aposelen tur boyunca ~1,5 km oynar (110 km'de gerçekten dairesel bir yörüngenin osküle aposeleni 0,5–1,5 km yüksek okunur):
  // hedef, aracın GERÇEK uzaklığıdır (yayınımla öngörülen bir turdaki en yakın/en uzak yükseklik). Eski yasa "bulunduğu yarıçapta dairesel" hedefliyordu; yakış periselenden
  // tb/2 önce (~7 km yukarıda) başlayıp radyal hızı erken söndürdüğü için yörünge hedefin 2–6 km üstünde bitiyordu (Apollo 114,7 × 116,5, NRHO 102,0 × 103,7 km).
  *loiBurns(hdir, rpT, nm) {
    const P = this.P, { r: rT, T: Tp } = this.llo(), L = this.loiLaw(hdir, rpT, rT, this.veh);
    // LOI-1 (kapalı döngü): periselen hedefte, aposelen olabildiğince alçak. Osküle periselen hedefi, kopya üzerinde uçulan yakıştan sonraki GERÇEK en yakın yükseklik hedefe eşit olana dek düzeltilir.
    P.hMaxBurn = 0.05;
    const met = yield* this.burn(nm, P.s.t + 2000, L.ctrl, L.stop);
    this.attMode = null;
    const [p1, a1] = this.rRange(P.s, 1.2 * Tp), sapti = (h) => Math.abs(h - this.hLlo) > LOI_TRIM.TOL;
    this.tLlo = P.s.t;                                // Ay yörüngesinin başlangıcı: DOI zamanlaması buna göre (LOI-2 araya girse de iniş zamanı değişmez)
    this.log(met ? `${nm} 1. yakış tamam: periselen ${fmt(p1, 1)} km, aposelen ${fmt(a1, 1)} km` : `${nm} 1. yakış yarım kaldı: periselen ${fmt(p1, 1)} km, aposelen ${fmt(a1, 1)} km`, 'LOI-1_END');
    P.phase = 'AY_YORUNGESI'; P.hMaxCoast = 60.0;
    // LOI-2 (Apollo 11'de LOI-1'den iki tur sonra periselende daireselleştirme): en yakın noktada kısa düzeltme yakışı; yörünge hedefe zaten yakınsa yakılmaz.
    // Tek turluk LLO'da (DOI yarım turdan sonra) yer yoktur.
    // Yakıtı LOI-1'de biten araç LOI-2'yi beklemez: yakılacak bir şey yoktur, bekleyiş dönüş adımlarıyla (0,05 s) hesaplanır ve uzun yörüngede dakikalar sürerdi.
    if (!met && this.veh.active.prop <= 0) this.log('LOI-2 yapılamaz: yakıt bitti', 'LOI-2_SKIP');
    else if (!sapti(p1) && !sapti(a1)) this.loi2Skip();
    else if (this.nLlo >= 2) yield* this.loi2(rT, Tp);
    else this.log(`LOI-2 atlandı: tek turluk Ay yörüngesinde zaman yok (periselen ${fmt(p1, 1)} km, aposelen ${fmt(a1, 1)} km)`, 'LOI-2_SKIP');
    return met;
  }
  loi2Skip() { this.log(`LOI-2 gerekmedi: yörünge hedeften en çok ${LOI_TRIM.TOL} km sapıyor`, 'LOI-2_SKIP'); }

  // LOI-1 öngörüsü (kopya üzerinde uçulan kapalı döngü yakış): ateşleme anı ve osküle periselen hedefi, yakıştan sonraki bir turda GERÇEK en yakın yükseklik hedefe eşit olacak
  // biçimde düzeltilir: varış periseleni hedefteyse periselende ortalı yakışın osküle periselen hedefi, hedefin altındaysa (halo → LLO transferi hedef noktayı eğik keser)
  // "bulunduğu yarıçapta dairesel" yakışın ateşleme anı. Döner { tIgn, rpT }.
  loiPlan(s0, hdir) {
    const { r: rT, T: Tp } = this.llo(), [rs, vs] = s0.seleno(), el = E.elements(rs, vs, E.MU_M), { e, rp } = el, a = Math.abs(el.a);
    const nuS = rp >= rT ? 0 : nuBefore(el, rT), vS = Math.sqrt(E.MU_M * (2 / Math.max(rp, rT) - (e < 1 ? 1 / a : -1 / a)));           // yakışın ortası ve oradaki hız
    const tb = burnTime(this.veh, Math.max(0.05, vS - Math.sqrt(E.MU_M / rT))), tMin = s0.t + 30;
    const tIgn = Math.max(tMin, s0.t + periTime(el, nuS) - periTime(el, nuBefore(el, norm(rs))) - tb / 2);
    // t'de ateşlenen yakıştan sonraki bir turda en yakın yüksekliğin hedeften farkı (km)
    const sim = (t, rpT) => {
      const Q = this.prop(this.coastCopy(s0, t), this.veh.clone(), 60.0, 0.05), L = this.loiLaw(hdir, rpT, rT, Q.veh);
      Q.runUntil(Q.s.t + 2000, L.ctrl, L.stop);
      return this.rRange(Q.s, 1.2 * Tp)[0] - this.hLlo;
    };
    if (rp >= rT - 3) {                                 // varış periseleni hedefte (Apollo, NRHO): periselende ortalı, osküle periselen hedefi düzeltilir
      let rpT = rT;
      for (let it = 0; it < 4; it++) { const f = sim(tIgn, rpT); if (Math.abs(f) < 0.02) break; rpT -= f; }
      return { tIgn, rpT };
    }
    // hedefin altından geçen varış (L1/L2 halo → LLO): bulunduğu yarıçapta dairesel; ateşleme anı (kiriş yöntemi) yakış hedef yükseklikte bitsin diye
    const rpT = Infinity;
    let t0 = tIgn, f0 = sim(t0, rpT), t1 = Math.max(tMin, t0 - 20), f1 = sim(t1, rpT);
    for (let it = 0; it < 8 && Math.abs(f1) > 0.02 && Math.abs(f1 - f0) > 1e-6; it++) {
      const t2 = Math.max(tMin, Math.min(t0 + 120, t1 - f1 * (t1 - t0) / (f1 - f0)));
      t0 = t1; f0 = f1; t1 = t2; f1 = sim(t1, rpT);
    }
    return { tIgn: t1, rpT };
  }
  // s durumundan T boyunca itkisiz yayınımda Ay yüzeyine (R_M) göre en küçük ve en büyük GERÇEK yükseklik (km)
  rRange(s, T) {
    const Q = this.prop(s.copy(), E.dummyVehicle(), 30.0), t1 = s.t + T;
    let lo = Infinity, hi = -Infinity;
    while (Q.s.t < t1 - 1e-9) {
      Q.step(Math.min(30.0, t1 - Q.s.t));
      const h = norm(Q.s.seleno()[0]) - E.R_M;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return [lo, hi];
  }
  // Kapalı döngü yörünge hedefleme (kazanılacak hız güdümü): her adımda, bulunulan noktadan geçen ve osküle periselen/aposeleni (rpT, raT) olan yörüngenin (hdir düzleminde) hızı istenir;
  // itki farka doğru, bitişe yaklaştıkça kısılır; fark LOI_TRIM.DV_STOP'un altına inince (ya da en küçük değerinden artmaya başlayınca) kesilir.
  // Nokta hedef periselenin altındaysa periselen orada, aposelen hedefinin üstündeyse aposelen orada alınır (yörünge bulunulan noktadan geçmek zorundadır).
  loiLaw(hdir, rpT, raT, veh) {
    const vReq = (rs, vs) => {
      const r = norm(rs), rh = scale(rs, 1 / r), th = unit(cross(hdir, rh)), rp = Math.min(rpT, r), ra = Math.max(raT, r), a = 0.5 * (rp + ra);
      const vt = Math.sqrt(E.MU_M * 2 * rp * ra / (rp + ra)) / r, vr2 = E.MU_M * (2 / r - 1 / a) - vt * vt;
      return add(scale(th, vt), scale(rh, Math.sqrt(Math.max(0, vr2)) * Math.sign(dot(rs, vs) || 1)));
    };
    const gap = (Pp) => { const [rs, vs] = Pp.s.seleno(); return sub(vReq(rs, vs), vs); };
    let best = Infinity;
    return {
      ctrl: (Pp) => closeGap(gap(Pp), veh),
      stop: (Pp) => {
        const g = norm(gap(Pp));
        if (g < LOI_TRIM.DV_STOP || (best < 0.002 && g > best + 1e-4)) return true;
        best = Math.min(best, g);
        return false;
      },
    };
  }
  // LOI-2: LOI-1'den 0,3–0,8 tur sonraki en yakın noktada (yayınımla bulunur; planda yarım tur) hız doğrultusunda anlık Δv Gauss–Newton ile çözülür: sonraki turda
  // gerçek yükseklik 24 örnekte hedefe en yakın olsun (en küçük kareler). Yakış o noktada ortalanır. Pencere tam tur değil: GRAIL alanında maskonlar yarıçapı tur
  // boyunca dalgalandırır, en alçak nokta bir sonraki tura kayıp Ay yörüngesini bir tur kısaltabilirdi (en küçük kareler yakış yerine duyarsız).
  *loi2(rT, Tp) {
    const P = this.P, tMin = this.nearestTime(P.s, 0.3 * Tp, 0.8 * Tp);
    // yalnız hız doğrultusunda (en yakın noktada radyal hız ~0): araç zaten hıza ters hizalı süzüldüğünden yakış için dönmez
    const s2 = this.coastCopy(P.s, tMin), [rs2, vs2] = s2.seleno(), x = this.loi2Dv(s2, unit(vs2), rT, Tp), dvm = norm(scale(unit(vs2), x));
    if (dvm < 1e-7) { this.loi2Skip(); return; }
    const tb = burnTime(this.veh, dvm), u = (Pp) => scale(this.prograde(Pp), Math.sign(x));         // hız doğrultusunu izler (sabit eylemsiz yön ATT_LEAD s'de yörüngeyle ~9° kayardı)
    this.tNext = tMin - tb / 2;
    yield* this.approach(tMin - tb / 2, u);
    P.phase = 'LOI-2'; P.hMaxBurn = 0.05;
    this.log(`LOI-2 ateşleme: Δv=${fmt(dvm * 1000, 2)} m/s (en yakın nokta ${fmt(norm(rs2) - E.R_M, 1)} km → ${fmt(this.hLlo, 1)} km dairesel)`, 'LOI-2', { dvm: dvm * 1000 });
    yield* this.burn('LOI-2', P.s.t + tb, (Pp) => [1.0, u(Pp)], null, dvm);
    this.attMode = null;
  }
  // s'den itkisiz süzülürken dt0–dt1 arasında Ay'a en yakın an
  nearestTime(s, dt0, dt1) {
    const Q = this.prop(s.copy(), E.dummyVehicle(), 30.0), t1 = s.t + dt1;
    let lo = Infinity, tMin = null;
    while (Q.s.t < t1 - 1e-9) {
      Q.step(Math.min(30.0, t1 - Q.s.t));
      const r = norm(Q.s.seleno()[0]);
      if (Q.s.t > s.t + dt0 && r < lo) { lo = r; tMin = Q.s.t; }
    }
    return tMin;
  }
  // s2'de vh doğrultusunda gereken Δv (km/s): tek bilinmeyenli Gauss–Newton (en küçük kareler), sonraki turun 24 örneğinde yarıçap rT'ye en yakın
  loi2Dv(s2, vh, rT, Tp) {
    const resid = (x) => {
      const s0 = s2.copy(); s0.v = add(s0.v, scale(vh, x));
      const Q = this.prop(s0, E.dummyVehicle(), 30.0), out = [];
      for (let k = 1; k <= 24; k++) { Q.runUntil(s2.t + k * Tp / 24); out.push(norm(Q.s.seleno()[0]) - rT); }
      return out;
    };
    let x = 0;
    for (let it = 0; it < 5; it++) {
      const F = resid(x), hh = 1e-6, J = resid(x + hh).map((f, i) => (f - F[i]) / hh), jj = dot2(J, J);
      if (!(jj > 0)) break;
      const d = -dot2(J, F) / jj; x += d;
      if (Math.abs(d) < 2e-7) break;
    }
    return x;
  }
}
