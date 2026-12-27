// arama motorları için yapılandırılmış veri (lib/seo.js)
import { ldJson } from '@/lib/seo';

export default function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}
