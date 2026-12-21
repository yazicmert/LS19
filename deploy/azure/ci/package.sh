#!/usr/bin/env bash
# Packages a standalone Next.js build of site/ into a single, verifiable release tarball.
# Runs on the GitHub-hosted runner (never on the VM). Expects `next build` to have been run with LS19_STANDALONE=1.
#
#   deploy/azure/ci/package.sh <site-dir> <git-sha> <out-dir>
#
# Output (in <out-dir>):
#   lookstar19-site-<sha>.tar.zst     release tree: server.js, node_modules/, .next/, public/, RELEASE.json
#   lookstar19-site-<sha>.tar.zst.sha256
#   RELEASE.json                      same manifest as inside the tarball (the VM reads it before extracting)
set -Eeuo pipefail

SITE=$(cd "${1:?site dir}" && pwd)
SHA=${2:?git sha}
OUT=${3:?out dir}
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || { echo "package: not a full 40-char commit SHA: $SHA" >&2; exit 1; }
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)

SA="$SITE/.next/standalone"
die() { echo "package: $*" >&2; exit 1; }
[[ -f $SA/server.js ]]              || die "$SA/server.js missing (build with LS19_STANDALONE=1)"
[[ -f $SA/.next/BUILD_ID ]]         || die "standalone .next/BUILD_ID missing"
[[ -d $SITE/.next/static ]]         || die ".next/static missing"
[[ -d $SITE/public/models/ast ]]    || die "public/models missing (prebuild scripts/modeller.mjs did not run)"

STAGE=$(mktemp -d "${RUNNER_TEMP:-/tmp}/ls19-stage.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT
REL="$STAGE/release"

# 1) standalone server (traced node_modules + compiled server + prerendered ISR pages)
cp -a "$SA" "$REL"
# 2) Next.js does not copy these into standalone output: static client chunks and public/ (models, textures, geo, trajectories)
mkdir -p "$REL/.next"
cp -a "$SITE/.next/static" "$REL/.next/static"
cp -a "$SITE/public" "$REL/public"

# Never ship secrets: Next copies .env* files into standalone output if they exist in site/.
if find "$REL" -maxdepth 2 -name '.env*' | grep -q .; then die "refusing to package .env files"; fi
# Build caches never belong in a release.
rm -rf "$REL/.next/cache"

# 3) structural self-check (same list deploy.sh validates on the VM)
for p in server.js package.json .next/BUILD_ID .next/required-server-files.json .next/prerender-manifest.json \
         .next/routes-manifest.json .next/server/app .next/static public/models/ast public/models/sat \
         public/models/craft public/tex node_modules/next/package.json node_modules/react/package.json; do
  [[ -e $REL/$p ]] || die "release is missing $p"
done
ast=$(find "$REL/public/models/ast" -name '*.glb' | wc -l)
sat=$(find "$REL/public/models/sat" -name '*.glb' | wc -l)
(( ast > 0 && sat > 0 )) || die "no GLB models in release (ast=$ast sat=$sat)"

NODE_V=$(node -v)
NEXT_V=$(node -p "require('$REL/node_modules/next/package.json').version")
cat > "$REL/RELEASE.json" <<JSON
{
  "app": "lookstar19-site",
  "sha": "$SHA",
  "ref": "${GITHUB_REF:-local}",
  "run_id": "${GITHUB_RUN_ID:-0}",
  "run_number": "${GITHUB_RUN_NUMBER:-0}",
  "run_attempt": "${GITHUB_RUN_ATTEMPT:-0}",
  "repository": "${GITHUB_REPOSITORY:-local}",
  "built_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "build_id": "$(cat "$REL/.next/BUILD_ID")",
  "node": "$NODE_V",
  "next": "$NEXT_V",
  "models": { "asteroid_glb": $ast, "satellite_glb": $sat }
}
JSON
cp "$REL/RELEASE.json" "$OUT/RELEASE.json"

# 4) reproducible tar (sorted, numeric root ownership, fixed mtime from the commit) + zstd
NAME="lookstar19-site-$SHA.tar.zst"
MTIME=$(git -C "$SITE" log -1 --format=%cI "$SHA" 2>/dev/null || date -u +%Y-%m-%dT%H:%M:%SZ)
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime="$MTIME" \
    --pax-option=exthdr.name=%d/PaxHeaders/%f,delete=atime,delete=ctime \
    -C "$REL" -cf - . | zstd -q -T0 -${LS19_ZSTD_LEVEL:-15} -o "$OUT/$NAME"
(cd "$OUT" && sha256sum "$NAME" > "$NAME.sha256" && sha256sum -c "$NAME.sha256" >/dev/null)

# 5) round-trip check: the archive lists cleanly and contains no absolute or parent paths
if zstd -dc "$OUT/$NAME" | tar -tf - | grep -E '(^/|(^|/)\.\.(/|$))' ; then die "unsafe path in archive"; fi

echo "package: $NAME"
echo "package:   release tree $(du -sh "$REL" | cut -f1), compressed $(du -h "$OUT/$NAME" | cut -f1)"
echo "package:   models: $ast asteroid, $sat satellite; next $NEXT_V; node $NODE_V"
