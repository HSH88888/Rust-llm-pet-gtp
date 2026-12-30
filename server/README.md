# 🌐 러스트 펫 GTP 멀티 서버 (v5.13.2 · 순수 러스트)

접속자 한 명이 로봇 한 기가 되어 같은 마을에서 노는 서버입니다. 위치와 대화는 전달만 하고 저장하지 않습니다(이어하기 번호를 만든 사람의 로봇 기록만 저장).

```
rules/          방 하나의 규칙 — 정원 50 · 속도 제한 · 글자 다듬기 · 마을지기 정하기 (cargo test)
src/lib.rs      Cloudflare Worker + Durable Object — 소켓만 붙든다
dist/           미리 지어 둔 배포본. 고친 뒤에는 ./build.sh 로 다시 지어 함께 커밋한다
test/smoke.mjs  진짜 WebSocket 접속 시험
```

- 배포: main 에 올리면 Cloudflare(Workers Builds, 폴더 `/server`)가 `npx wrangler deploy` 를 실행합니다.
- 주소: `wss://rust-pet-gtp-multi.saecheonguk.workers.dev/ws` · 인원 `/count` · 상태 `/health`
- 로컬 시험: `npx wrangler@4 dev --port 8787` → `node test/smoke.mjs`
  화면까지 보려면 `python3 -m http.server 8000 -d ../docs` 후 `http://localhost:8000/?ws=ws://127.0.0.1:8787/ws`

이어하기 번호: `POST /save {code?, data}` · `POST /load {code}` — 규칙은 `rules/src/save.rs`, 저장은 `SaveDO`(번호마다 하나)

앱 → 서버: `hello` `pose` `chat` `emote` `level` `ping` `bye`, 바이너리 = 마을 소식(마을지기만)
서버 → 앱: `welcome` `join` `leave` `state` `chat` `emote` `level` `host` `pong` `error`, 바이너리 = 마을 소식
