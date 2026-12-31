#!/usr/bin/env bash
# 러스트 펫 GTP v5.9.22 — 웹 페이지 빌드
#
#   web/wasm (순수 러스트, 외부 크레이트 0개) → wasm32-unknown-unknown
#   android/app/src/main/assets 의 v5.9.16 3D 리소스를 그대로 재사용한다.
#   결과는 web/dist/ — GitHub Pages 가 이 폴더를 그대로 올린다.
#
# 쓰는 법:  ./web/build.sh            (로컬)
#           SKIP_WASM=1 ./web/build.sh  (이미 빌드된 wasm 재사용)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/web"
DIST="$WEB/dist"
ASSETS="$ROOT/android/app/src/main/assets"
TARGET_DIR="${CARGO_TARGET_DIR:-$WEB/target}"
SKIP_WASM="${SKIP_WASM:-0}"

if [ "$SKIP_WASM" != "1" ]; then
  ( cd "$WEB/wasm" && CARGO_TARGET_DIR="$TARGET_DIR" cargo build --release --target wasm32-unknown-unknown )
fi

WASM="$TARGET_DIR/wasm32-unknown-unknown/release/rust_pet_web.wasm"
if [ ! -f "$WASM" ]; then
  echo "wasm 이 없어요: $WASM" >&2
  exit 1
fi

rm -rf "$DIST"
mkdir -p "$DIST"

cp "$WASM" "$DIST/rust-pet-web.wasm"
# GitHub Pages Jekyll 처리를 건너뛴다(정적 파일 그대로 서빙)
: > "$DIST/.nojekyll"

# 3D 마을 — 안드로이드 WebView 와 **같은 파일**을 그대로 쓴다(1안 중앙공원·역 4곳 제거 도로·부드러운 별솔 포함).
for f in three.min.js core.js houses.js town.js works.js fun.js harbor.js solar.js robot.js audio.js \
         parks.js north.js ridge.js mirae.js rocket.js orbit.js heli.js hanok.js cruise.js loop.js walk.js pet3d.js multi.js; do
  cp "$ASSETS/$f" "$DIST/$f"
done
cp "$ASSETS/three.LICENSE.txt" "$DIST/three.LICENSE.txt"

# 웹 HUD · WASM 경계 · 첫 로딩 안내
cp "$WEB/site/index.html" "$WEB/site/web.css" "$WEB/site/engine.js" "$WEB/site/hud.js" "$WEB/site/landing.js" "$WEB/site/together.js" "$WEB/site/save.js" "$WEB/site/transit.js" "$WEB/site/guide.js" "$WEB/site/map.js" "$WEB/site/stops.js" "$WEB/site/fair.js" "$WEB/site/village-map.webp" "$WEB/site/space-map.webp" "$WEB/site/walk.dat" "$DIST/"
cp -r "$WEB/site/map" "$DIST/map"

echo "== web/dist =="
ls -la "$DIST" | awk '{print $5, $9}'
