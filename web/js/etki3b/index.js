// Işık saçan ve uçuşan her şey: motor alevi ve ışıması, parçacıklar (Ay tozu, ayrılma pufları), kalkış dumanı, Dünya ve Ay'dan yansıyan ışığın haritası (docs/modeller.md).
// Dışarıdan yalnız bu dosya içe aktarılır; tek istisna film.js: sinematik son işlem, ilk filmde iner (dinamik import).
// Hepsi kameraya göre çizime ve logaritmik derinliğe uyar; alev ve ışıma toplamalı harmanlanır (HDR: bloom'u besler).
export { makePlume, plumeGeometry, setPlume, plumeTick, makeGlow, motorAlevi, alevAyarla } from './alev.js';
export { Particles } from './parcacik.js';
export { LaunchSmoke } from './duman.js';
export { makeSpaceEnv, ENV_HALF_DEG } from './ortam.js';
