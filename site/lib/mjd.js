// Değiştirilmiş Jülyen Tarihi (MJD = JD − 2400000,5): 17 Kasım 1858 00:00 UTC'den beri geçen gün. Takvim günü ('YYYY-AA-GG') için 0h UTC, tam sayı.
export const mjd = (iso) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 864e5 + 40587;
