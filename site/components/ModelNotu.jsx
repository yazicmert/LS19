// 3B modelin yerine ya da altına yazılanlar: kendi çizimimiz (TypeModel: /sat ve görev sayfası) ve kullanılabilir modeli olmayan araç (NoModel: görev ve araç sayfası)
import ModelViewer from './ModelViewer';
import { ArrowOut } from './Icon';
import { t } from '@/lib/i18n';
import { MODELSIZ } from '@/lib/teleskopmodel';

const Dis = ({ to, children }) => <a href={to} rel="noopener">{children}<ArrowOut size={11} /></a>;
// lookstar19'un Blender çizimi (T: lib/sattype.js satType); altındaki ölçü çizimin kendi boyudur
export function TypeModel({ lang, name, T }) {
  const L = t(lang), A = L.ast, M = L.satcat.tip;
  return (
    <>
      <ModelViewer src={`/models/tip/${T.key}.glb`} label={M.viewer(name, T.title[lang])} loading={A.viewerLoading} error={A.viewerError} hint={A.viewerHint}
        scaleLabel={M.extent} olcu={{ lang: lang === 'tr' ? 'tr-TR' : 'en-GB', unit: L.sat.meter }} keepMaterials fill yaw={0.9} />
      <p className="mv__made"><strong>{M.made}</strong> {(T.drawn ? (T.approx ? M.photoPart : M.photo) : M[T.kind])(T.title[lang])}
        {T.img ? <> {M.img} <Dis to={T.img[1]}>{T.img[0]}</Dis></> : null}{T.see ? <> {M.see} <Dis to={T.see[1]}>{T.see[0]}</Dis></> : null}{T.ref && !(T.img && T.img[1] === T.ref[1]) ? <> {M.ref} <Dis to={T.ref[1]}>{T.ref[0]}</Dis></> : null}</p>
    </>
  );
}
export function NoModel({ lang, id }) {
  const C = t(lang).cr, esa = Object.entries(MODELSIZ[id]?.esa || {});
  return <p className="note cr__nomodel">{esa.length ? <>{C.esaModel} {esa.map(([ad, k], i) => <span key={k}>{i ? ' · ' : null}<Dis to={`https://scifleet.esa.int/model/${k}/`}>{ad}</Dis></span>)}</> : C.noModel}</p>;
}
