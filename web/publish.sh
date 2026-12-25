#!/usr/bin/env bash
# 러스트 펫 GTP 웹 페이지 게시 — web/dist 를 docs/ 로 복사해 main 에 push 하면
# GitHub Pages(main /docs) 가 곧바로 새 페이지를 올린다(워크플로 파일 없이 무료 자동 배포).
#
#   ./web/publish.sh              → wasm 다시 빌드 + web/dist + docs/ 갱신
#   SKIP_WASM=1 ./web/publish.sh  → 이미 빌드한 wasm 재사용
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/web/build.sh"
mkdir -p "$ROOT/docs"
cp -a "$ROOT/web/dist/." "$ROOT/docs/"
echo "docs/ 갱신 완료 — git add docs && git commit && git push"
