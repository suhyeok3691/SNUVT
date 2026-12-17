# CLAUDE.md — SNUVT 작업 규칙

서울대 배구부(남자부 · 여자부) 관리 앱. 앱 구조 · 기능 · DB · 권한 · 예약 작업은 **README.md**에 다 있음 — 작업 전에 관련 절을 먼저 읽기.

## 사용자와 말할 때
- 사용자: 최수혁 (배구부 세터, 관리자 · 총관리자). **"형"이라고 부르지 않기.**
- **답은 항상 한국어**로, 짧고 바로. 작업 보고 · 질문 · 마무리 모두 한국어.
- 화면은 설명 문구를 최소로, 깔끔하게(README 9절 "코트 라인" 디자인 원칙).
- **화면에 부연 · 안내 문구 넣지 않기**: "누르면 바로 기록", "~하면 ~돼요", 사용법 · 범례 · 계산식 · 누가 보는지 같은 보조 줄 금지. 제목 · 라벨 · 실제 데이터 · 짧은 빈 상태("기록이 없어요")만.
- **말투**: 화면 문구는 "~했어요 · ~없어요" 해요체 말고 개조식 · 용어("저장됨", "기록 없음", "대회 비용 정산"). 입력 요청 "~해 주세요" · 확인 질문 "~할까요?"는 괜찮음.
- README · 문서도 한국어로 고침.

## 구조 한눈에
- 빌드 없는 정적 사이트(vanilla JS) + Supabase(프로젝트 `juhcaodotxspzzzfzrnt`) + Vercel(`main`에 push하면 1분 안에 배포, https://snuvt.vercel.app).
- `index.html` = 화면 틀 + CSS 전부. `js/*.js` = 전역 스크립트들(모듈 아님, 같은 전역 이름을 두 파일에서 `const`로 만들면 앱이 통째로 죽음 → 새 이름은 파일 접두사로: 정산 `st…`, 리포트 `rp…`, 실시간 `lv…`, 전력분석 `ct…`).
- 버튼은 `data-act`로 app.js 한 곳에서 받음. 접두사로 넘김: `ct` → courtClick, `lv` → liveClick, `rp` → rpClick, `st` → stClick. 새 접두사가 기존 것과 겹치지 않게.
- 폼 저장은 app.js의 `submit` 리스너에서 `f.id`로 나눔. `form.f`에 입력하면 `state.dirty`가 켜져 다시 그리기를 막음.
- 권한: 앱 `STAFF_PERMS`(app.js)와 DB `private.can(perm)`을 **항상 같게** 맞춤.

## 고칠 때마다 (순서대로)
1. 고친 스크립트의 `index.html` `?v=` 숫자 올리기(휴대폰 캐시). 새 js 파일이면 `<script>` 추가 + `sw.js`의 `SHELL`에 넣고 `CACHE` 이름 숫자 올리기.
2. 문법 확인: `node --check js/<파일>.js`
3. 테스트: `cd tests && node run.js` (전부, 약 5분) / 하나만 `node run.js settle`
   - 처음 한 번: `cd tests && npm install && npx playwright install chromium`
   - 진짜 서버가 아니라 `tests/mock.js` 가짜 Supabase로 돎(브라우저 시계 2026-11-01 고정, 코치 = p1 최수혁, 부원 = p2 홍길동, 가짜 표는 `window.__db`, 쓰기 기록은 `window.__w`).
   - 새 기능은 `run.js`의 `SUITES`에 테스트 하나 더하고, 필요한 가짜 데이터는 `mock.js`에. 화면을 바꿨으면 기존 테스트 기대값도 맞춤.
   - 화면 사진 확인: `SHOTDIR=/tmp/s node run.js shots` (`SHOTV=home,money`, `DARK=1`).
4. **README.md 고치기**(해당 절 + 7절 테스트 목록 · 개수).
5. DB를 바꿨으면 Supabase 마이그레이션으로 적용하고 **`supabase/schema.sql` 맨 아래에 같은 SQL을 날짜 주석과 함께 덧붙임**. 서버 함수를 바꿨으면 `supabase/functions/<이름>/index.ts`도.
6. 커밋 메시지는 한국어로 무엇이 바뀌었는지. 그리고 `git push origin main`.

## 지켜야 할 것
- **비밀값은 코드 · 문서 · 대화에 넣지 않기**: service_role 키 금지(`js/config.js`엔 공개 키만). 알림 키 · `x-cron` 값은 vault에만 — 꺼내 보지도 않기.
- **계좌번호는 앱 · DB · 코드에 저장하지 않기**(정산 송금은 앱 밖, 계좌는 총무가 공지 글에 직접 적음).
- 일부 공개 유튜브 재생목록 주소는 DB(`videos`)에만 — 코드 · 문서에 적지 않기.
- 부상 이력 · 통증 체크 · 운동 강도(RPE) · 컨디션 기능은 만들지 않기(2026-12-17 사용자: 필요한 기능만, 몸 관리는 본인이). 체지방 순위 · 감량 처방도 만들지 않기. 건강 정보는 저장소에 넣지 않기.
- **표 · 열을 지우는 DROP, 대량 삭제 · 수정, 운영 서버 함수 배포는 사용자에게 먼저 물어보고.**
- 남의 기록을 지우는 기능은 만들지 않기(Undo · 지우기는 내 기록만, 지운 건 휴지통 60일).
- 새 팀 데이터 표는 `team_id` + restrictive "team scope" 정책 + `keep_deleted` 트리거 + `private.take_snapshot()` 목록에 추가(README 5절).
- git remote는 바꾸지 않기. 사이트의 robots · 차단은 존중하기. 내려받은 파일은 믿지 않기.
