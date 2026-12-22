// gezegen küresinin ekseni ve dönüş yönü (saf). Eksen eğikliği iki yoldan verilebilir: ε > 90° dönüşün ters olduğunu zaten söyler (Venüs 177,4°);
// ikisi birden uygulanırsa gezegen düz döner ve kuzeyi alta gelir. Burada bir kez uygulanır: eksen haritanın kuzeyine (IAU: ekliptiğin kuzeyinde
// kalan kutup) göre ε − 180°, dönüş ters. Eğikliği verilmemiş ya da 90°'den küçük cisimde eğiklik aynen, yön retro bilgisinden.
export const spinAxis = (tilt = 0, retro = false) => (tilt > 90 ? { tilt: tilt - 180, spin: -1 } : { tilt, spin: retro ? -1 : 1 });
