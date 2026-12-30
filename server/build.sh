#!/usr/bin/env bash
# 멀티 서버를 지어 dist/ 에 담는다. dist/ 를 커밋해 main 에 올리면 Cloudflare 가 그대로 배포한다.
#   필요: rustup target add wasm32-unknown-unknown · cargo install worker-build --version "^0.10" --locked
set -euo pipefail
cd "$(dirname "$0")"
(cd rules && cargo test)
worker-build --release
rm -rf dist build/.tmp build/.gitignore build/package.json
mv build dist
echo "server/dist 완료 — node test/smoke.mjs 로 시험한 뒤 커밋하세요"
