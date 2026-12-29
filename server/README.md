# 🌐 Rust Pet GTP 웹 멀티플레이 서버 (v5.9.20)

`https://rust-llm-pet-gtp.pages.dev` 를 여는 **누구든 마을에 들어와 로봇 한 기**가 되어 노는 멀티플레이 백엔드입니다.
`HSH88888/bird-heaven` 의 가벼운 **Cloudflare Durable Object WebSocket 허브** 방식을 그대로 본떴습니다.
(새천국의 새 게임은 섞지 않았습니다 — 이 저장소의 마을·400마리 AI 로봇은 그대로입니다.)

```
server/
  src/room.js        방 하나의 규칙(순수 JS · 외부 의존성 0) — DO 와 로컬 릴레이가 같이 쓴다
  src/worker.js      Cloudflare Worker + Durable Object(RoomDO) · /ws · /count · /health · CORS/Origin
  wrangler.toml      배포 설정 (RoomDO 바인딩 + new_sqlite_classes 마이그레이션)
  local-server.mjs   같은 규칙을 이 컴퓨터에서 돌려 보는 로컬 Node 릴레이 (RFC 6455 최소 구현 · 패키지 0)
  test/smoke.mjs     규칙 단위시험 + **진짜 WebSocket 클라이언트 3명** 통합시험 (25개)
  package.json       type=module · npm test / npm run local / npm run deploy
```

## 접속자 한 명 = 로봇 한 기

| 모드 | 뜻 | `hello` |
|---|---|---|
| `new` | 닉네임·색으로 **새 로봇**을 만들어 마을에 세운다 | `{t:"hello", mode:"new", name, color, x, y, z, yaw}` |
| `possess` | 마을의 **기존 AI 로봇 하나를 빌려 타 조종**한다 (`pilotId` = pets 번호 0..399, `pilotName` = 그 로봇 이름) | `{t:"hello", mode:"possess", pilotId:0, pilotName:"모모", name, color, ...}` |

같은 로봇을 두 사람이 동시에 조종할 수 없습니다 — 뒤에 온 사람에게
`{t:"error", code:"pilot_taken", pilotId, by, message:"다른 유저 조종 중"}` 을 보내고 소켓을 닫습니다(4003).
조종자가 나가면(`leave`) 그 로봇은 곧바로 풀려 다음 사람이 조종할 수 있습니다.

## 전선 위의 말 (JSON 글자 · 최대 1024 B)

앱 → 서버 : `hello` · `pose {x,y,z,yaw,speed}`(≈12Hz) · `chat {text}`(80자) · `emote {emote:"wave"|"jump"}` · `ping` · `bye`
서버 → 앱 : `welcome {id, players[]}` · `join {player}` · `leave {id, mode, pilotId}` · `state {p:{id,x,y,z,yaw,speed}}` · `chat {id,name,text,chatAt}` · `emote {id,emote,at}` · `pong` · `error {code,...}`

* 위치 소식은 서버가 `POSE_MIN_MS = 60ms`(≈16Hz 상한)보다 자주 오면 버립니다. 앱은 85ms(≈12Hz)로 보냅니다.
* 채팅 250ms · 몸짓 220ms 쿨다운, 45초 조용한 소켓은 DO `alarm()` 이 정리(4002).
* 이름 12자 · 채팅 80자 · 제어문자/방향문자 제거(`tidy`) · 색은 `#rrggbb` 만.
* 방 정원 50명 · 한 방 이름은 `?room=main`(기본 `main`).

## 배포 (한 번만 · Cloudflare 계정 필요)

```bash
cd server
npx wrangler login          # 또는 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID 환경변수
npx wrangler deploy
```

배포하면 나오는 주소가 `https://rust-pet-gtp-multi.<계정>.workers.dev` 이고,
웹소켓 주소는 그 앞에 `wss://` · 뒤에 `/ws` 를 붙인 `wss://rust-pet-gtp-multi.<계정>.workers.dev/ws` 입니다.
이 주소를 **셋 중 하나**로 넣으면 즉시 함께 놀 수 있습니다.

1. **사이트 전체 기본값** — `web/site/index.html` 의 상수 한 줄:
   ```html
   <script>window.MULTI_WS_URL = 'wss://rust-pet-gtp-multi.<계정>.workers.dev/ws';</script>
   ```
   → `./web/publish.sh` 로 `docs/` 갱신 후 push (Cloudflare Pages 가 자동 배포).
2. **방문자 한 명** — 웹의 🌐 패널 → `서버 주소 (멀티 서버)` 에 붙여 넣기 (그 브라우저 `localStorage` 에 저장).
3. **시험용 링크** — `https://rust-llm-pet-gtp.pages.dev/?ws=wss://rust-pet-gtp-multi.<계정>.workers.dev/ws`

`/count`(지금 몇 명 접속) · `/health` 는 CORS 가 열려 있어 사이트 배지(`🟢 N명 접속`)가 입장 전에도 인원을 보여 줍니다.
허용 출처(Origin)는 `https://rust-llm-pet-gtp.pages.dev` · `*.rust-llm-pet-gtp.pages.dev` · `localhost/127.0.0.1` ·
사설 LAN · 앱 WebView(`null`) 이며 `wrangler.toml` 의 `ALLOWED_ORIGINS`(쉼표 구분)로 더할 수 있습니다.
Cloudflare Pages 정적 사이트(`docs/`)는 지금처럼 Pages 가 그대로 서빙합니다 — 이 Worker 는 `/ws` 만 맡습니다.

> ⚠️ 이 저장소 작업 환경에는 Cloudflare 자격 증명이 없어 **Worker 배포는 수행하지 못했습니다**
> (로컬 릴레이로 프로토콜·클라이언트 전부 검증). 위 `npx wrangler deploy` 한 번이면 됩니다.

## 로컬에서 시험 (Cloudflare 계정 없이)

```bash
# 1) 릴레이 (저장소 루트에서)
node server/local-server.mjs --port 8787       # → ws://127.0.0.1:8787/ws?room=main

# 2) 정적 페이지 (docs/)
python3 -m http.server 8000 -d docs
#    브라우저 둘(또는 시크릿 창 + 일반 창):
#    http://localhost:8000/index.html?ws=ws://127.0.0.1:8787/ws&room=main

# 3) 시험
node server/test/smoke.mjs
```

서버 주소를 비워 두면 사이트는 **솔로 체험 모드**로 그대로 동작합니다(로봇 생성·걷기·점프·채팅 말풍선 모두 로컬 · 콘솔 오류 0).
서버 주소가 있는데 닿지 않으면 조용히 오프라인 배지로 바뀌고 솔로로 계속 놀 수 있습니다(재연결 4회 제한 · 지수 백오프).
