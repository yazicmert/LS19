#!/bin/bash
# LS19 (Look Star 19) sitesini yerel sunucuda açar (çift tıkla).
# sunucu.py: sitenin dosyaları + canlı veri vekili (CelesTrak, JPL Horizons, JPL SBDB/Sentry) + önbellek + 10 dk güncelleme
cd "$(dirname "$0")"
PORT=${LS19_PORT:-8765}
export LS19_PORT=$PORT
# kapıyı DİNLEYEN süreç (bağlı istemciler, ör. sayfası açık tarayıcı, sayılmaz): LS19'un eski sunucusuysa kapatılır, başka bir programsa dokunulmaz
for pid in $(lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null); do
  cmd=$(ps -o command= -p "$pid" 2>/dev/null)
  case "$cmd" in
    *sunucu.py*|*http.server*) echo "Kapı $PORT'daki eski sunucu kapatılıyor ($pid)"; kill "$pid" 2>/dev/null; sleep 1 ;;
    *) echo "Kapı $PORT başka bir programda: ${cmd:-süreç $pid}"; echo "Onu kapatın ya da başka bir kapı seçin: LS19_PORT=8766 bash baslat.command"; exit 1 ;;
  esac
done
echo "LS19: http://localhost:$PORT  (kapatmak için bu pencerede Ctrl+C)"
# macOS: open · Linux: xdg-open (Linux'ta: bash baslat.command)
if [ "$(uname)" = Darwin ]; then OPENER=open; else OPENER=xdg-open; fi
( sleep 1; "$OPENER" "http://localhost:$PORT/index.html" >/dev/null 2>&1 ) &
exec python3 sunucu.py
