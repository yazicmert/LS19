// /api/surum — kaynak sürümleri (zaman kovası). Tarayıcı 10 dakikada bir sorar; kova değişince o katmanı yeniden yükler.
import { send, versionsBody } from './_lib.js';
export function GET() { return send(versionsBody(Date.now(), 'bulut'), { sMaxAge: 60, swr: 60 }); }
