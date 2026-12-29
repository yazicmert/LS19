# Kaynak dosyayı önbelleğe indirir (kup_esdik.py, gezegen_doku.py). NASA sunucuları ara sıra bağlantıyı keser ya da 504 döner:
# altı deneme, aralarında 5, 10, 20, 40, 60 sn (arac.mjs ile aynı). Dosya ancak tam inince adını alır; 404 gibi kalıcı hatada beklenmez.
import http.client, os, time, urllib.error, urllib.request

ARA = (5, 10, 20, 40, 60)

def indir(url, p):
    if os.path.exists(p): return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for ara in (*ARA, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'ls19-model'}), timeout=300) as r, open(p + '.tmp', 'wb') as f:
                while b := r.read(1 << 22): f.write(b)
                if r.length: raise OSError(f'{r.length} bayt eksik indi')
            os.replace(p + '.tmp', p)
            return p
        except (OSError, http.client.HTTPException) as e:
            kalici = isinstance(e, urllib.error.HTTPError) and e.code < 500 and e.code not in (408, 429)
            if kalici or ara is None: raise
            print(f'{url}: {e}; {ara} sn sonra yeniden', flush=True)
            time.sleep(ara)
