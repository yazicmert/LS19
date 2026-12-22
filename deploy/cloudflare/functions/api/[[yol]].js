// Cloudflare Pages Functions: /api/* (yalnız bu yollar işlev çalıştırır; _routes.json). Mantık: ../../src/yonlendir.js
import { yonlendir } from '../../src/yonlendir.js';
export const onRequest = (context) => yonlendir(context);
