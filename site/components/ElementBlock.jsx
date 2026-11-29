import VarTip from './VarTip';
import { ElIcon } from './Icon';

// element bloğu: sirkülerdeki gibi hizalı anahtar / değer / birim satırları (sabit genişlikli rakamlar).
// Satır: [simge, etiket, değer, birim, tür, alt]. tür 'text': değer ölçü değil metindir (yöntem, kaynak): düz yazıyla, satır kırarak.
// alt: değerin altında küçük ikinci satır (ör. ± 1σ belirsizlik). viz: { node, text } — etiket düğme olur; üzerine gelince ya da
// dokununca değerin ölçekli şeması ve açıklaması açılır (VarTip).
// Simge: ölçülerde harf gösterimi (m, ε, Δv), metin satırlarında "i:<ad>" ile ikon (Icon.jsx ElIcon: üretici, ülke, tarih, yer…).
// Simge sütunu yalnız en az bir satırın simgesi varsa çizilir. Hiçbirinde yoksa (el--nosym) boş, ikon yeri gibi duran 4,5ch'lik
// sütun açılmaz, etiketler sola yaslanır. Simgeli blokta simgesiz satır da boş hücre almaz: etiketi sola yaslı başlar, simge beklenmez
export default function ElementBlock({ rows, caption = null, className = '' }) {
  const shown = rows.filter((r) => r);
  const hasSym = shown.some((r) => r[0]);
  return (
    <div className={['el', hasSym ? '' : 'el--nosym', className].filter(Boolean).join(' ')}>
      {caption ? <p className="el__cap">{caption}</p> : null}
      <dl>
        {shown.map(([sym, label, value, unit, kind, sub, viz]) => (
          <div className={kind === 'text' ? 'el__row el__row--text' : 'el__row'} key={label}>
            <dt>{hasSym && sym ? <span className="el__sym">{typeof sym === 'string' && sym.startsWith('i:') ? <ElIcon name={sym.slice(2)} /> : sym}</span> : null}<span className="el__label">{viz && value != null ? <VarTip label={label} text={viz.text}>{viz.node}</VarTip> : label}</span></dt>
            <dd>
              <span className="el__val">{value ?? '—'}</span>{unit && value != null ? <span className="el__unit">{unit}</span> : null}
              {sub && value != null ? <span className="el__sub">{sub}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
