// Gezegenlerin ve Ay'ın yarıçapları, km: [ortalama (aynı hacimli küre), ekvator, kutup]. IAU Çalışma Grubu 2015 (Archinal ve diğerleri 2018); kutup basıklığı ölçülmemiş ya da
// ölçülemeyecek kadar küçük olanlar küre: Venüs, Ay, Plüton. Mars'ın kutbu kuzey ve güney ortalaması. Merkür'ün ortalaması 2009 raporundandır (2015'te 2439,4).
// web/js/gezegen3b/ ve site/lib/gezegen3b/ içinde birebir aynı dosya (test_gezegen3b.js). Simülatör ortalama yarıçaplı küre, site basık küre çizer; Dünya sitede (hesap.js), simülatör onu WGS84'le çizer.
export const YARICAP = {
  mercury: [2439.7, 2440.53, 2438.26], venus: [6051.8, 6051.8, 6051.8], moon: [1737.4, 1737.4, 1737.4], mars: [3389.5, 3396.19, 3376.2],
  jupiter: [69911, 71492, 66854], saturn: [58232, 60268, 54364], uranus: [25362, 25559, 24973], neptune: [24622, 24764, 24341], pluto: [1188.3, 1188.3, 1188.3],
};
