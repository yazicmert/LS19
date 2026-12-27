// Kalkış canlandırması (ascentplay.js): rampadan yörüngeye girişe; bitince görev girişten sürer.
import * as E from './engine.js';
import { S } from './appstate.js';
import { AscentPlayer } from './ascentplay.js';
import { $ } from './uiutil.js';
import { pushLayer, dropLayer } from './appadres.js';
import { setVehReady } from './apparac.js';
import { world } from './appekran.js';
import { playCine, cinema } from './appfilm.js';
import { ui, send } from './appfizik.js';
import { setPlay } from './appkumanda.js';

export let ascent;
let insState = null;                                                                 // yörüngeye giriş durumu (kalkış canlandırmasının varış noktası)
let ascentThenPlay = false;                                                          // brifingden "Rampadan fırlat": kalkıştan sonra görev sürer
export function girisSil() { insState = null; }                                      // yeni görev: giriş durumu ilk durum iletisinden yeniden alınır
export function girisKaydet(d) { if (!insState && Math.abs(d.t - ui.t0) < 1) insState = { t: d.t, r: d.r.slice(), v: d.v.slice() }; }

const hazirDegil = () => { ui.designMsg && ui.designMsg('Kalkış canlandırması başlatılamadı (görev henüz hazır değil).'); };
async function kalkisaBas() {
  const btn = $('#btnAscent');
  if (S.designing || ascent.active || btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true');                      // model ve gökyüzü yüklenirken düğme kapalı: yeniden basılınca ikinci kez başlamaz
  setVehReady();                                                                    // kalkış aracı görünür yapar: yoksa ("Kaldığım yerden devam" ile, görev kurmadan) Laboratuvar'ın
                                                                                    // her karede gizlediği araç gizli kalıyor, kalkış sahnesinde roket görünmüyordu
  pushLayer('asc');                                                                 // geri düğmesi kalkışı kapatır (kayıt tıklama anında)
  try {
    if (!insState) { send({ cmd: 'seek', t: ui.t0 }); await new Promise((r) => setTimeout(r, 400)); }
    if (S.running) setPlay(false);
    const ok = await ascent.start();                                                // null: yüklenirken vazgeçildi (geri tuşu ya da fragman)
    if (!ok) dropLayer('asc');
    if (ok === false) hazirDegil();
  } catch (e) { console.error(e); dropLayer('asc'); hazirDegil(); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}
const missionReady = () => new Promise((r) => { const f = () => (S.latest && !S.designing ? r() : setTimeout(f, 200)); f(); });
// brifingin sonundaki seçim: rampadan, yörüngeden ya da fragmanla
export async function gorevBaslat(how) {
  await missionReady();
  if (how === 'pad') { ascentThenPlay = true; $('#btnAscent').click(); }
  else if (how === 'orbit') setPlay(true);
  else if (how === 'cine') playCine();
}
function kalkisBitti({ quiet }) {
  if (quiet && !cinema.on) return;
  send({ cmd: 'seek', t: ui.t0 }); dropLayer('asc');
  if (ascentThenPlay) { ascentThenPlay = false; setTimeout(() => setPlay(true), 300); }
}
export function kurKalkis() {
  ascent = new AscentPlayer({ world, E, send, getDesign: () => S.DESIGN, getIns: () => insState, getState: () => S.latest, onEnd: kalkisBitti });
  $('#btnAscent').addEventListener('click', kalkisaBas);
}
