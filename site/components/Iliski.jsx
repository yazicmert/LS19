// ilişkili sayfaya bağlantı: hedef biliniyorsa bağlantı, bilinmiyorsa düz metin (lib/iliski.js). Yalnız sunucuda
import Link from 'next/link';
import { orgText } from '@/lib/kurum';
import { companyOfCode, companyOfLL2, companyOfName, siteOfLL2 } from '@/lib/iliski';
import { orgOfCode } from '@/lib/gorevler';

export const Bag = ({ href, children, className }) => (href ? <Link className={className} href={href} prefetch={false}>{children}</Link> : <>{children}</>);
export const Sirket = ({ lang, slug, children, className }) => <Bag className={className} href={slug ? `/${lang}/companies/${slug}` : null}>{children}</Bag>;
export const Us = ({ lang, slug, children, className }) => <Bag className={className} href={slug ? `/${lang}/launches/sites/${slug}` : null}>{children}</Bag>;
const dizi = (list, sep, cel) => list.map((x, i) => <span key={x + i}>{i ? sep : ''}{cel(x)}</span>);
// GCAT adları ("SpaceX") ve kodları ("SPX", "SPX/NASA"); LL2 kurum adı; LL2 fırlatma yeri
export const Kurumlar = ({ lang, names, sep = ' / ' }) => dizi(names, sep, (n) => <Sirket lang={lang} slug={companyOfName(n)}>{orgText(lang, n)}</Sirket>);
export const Kodlar = ({ lang, codes, sep = ' / ' }) => dizi(codes, sep, (k) => <Sirket lang={lang} slug={companyOfCode(k) || companyOfLL2(k)}>{orgText(lang, orgOfCode(k) || k)}</Sirket>);
export const Ll2Kurum = ({ lang, name, className }) => <Sirket lang={lang} slug={companyOfLL2(name)} className={className}>{name}</Sirket>;
export const Ll2Us = ({ lang, pad, children, className }) => <Us lang={lang} slug={siteOfLL2(pad.location, pad.name)} className={className}>{children}</Us>;
