// görev adının yanındaki etiket: adın hangi parçası kesin değil; ipucunda kaynağın yazdığı ad
import { doubtText } from '@/lib/gorevAdi';

export default function Doubt({ L, mission, className = 'flag flag--sm' }) {
  const text = doubtText(L, mission);
  return text ? <span className={`${className} lcd__doubt`} title={L.sourceName(mission.source)}>{text}</span> : null;
}
