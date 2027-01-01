import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// 태스크가 페이지를 추가할 때마다 여기에 줄을 더한다.
export const PAGES = [
  'index.html',
  'squad/index.html',
  'lineup/index.html',
  'teams/index.html',
  'matches/index.html',
  'matches/new/index.html',
  'matches/scenes/index.html',
  'matches/potm/index.html',
  'squad/9/index.html',
  'squad/99/index.html',
  'rules/index.html',
  'record/index.html',
  'record/fines/index.html',
  'record/duty/index.html',
  'tactics/index.html',
  'kit/index.html',
  'guide/index.html',
  'tier/index.html',
  'stats/index.html',
  'squad/place/index.html',
  'about/index.html',
  'game/index.html',
  'game3d/index.html',
  'games/index.html',
  'games/3d/index.html',
];
export const INDEXABLE = [];
// 넘김 페이지(Redirect.astro)는 셸을 안 쓴다.
const REDIRECTS = ['matches/potm/index.html', 'teams/index.html', 'rules/index.html', 'record/index.html', 'record/fines/index.html', 'record/duty/index.html', 'about/index.html',
  'kit/index.html', 'game/index.html', 'game3d/index.html', 'games/index.html', 'games/3d/index.html'];   // 게임은 2026-12-30 에 뺐다. 퍼진 링크만 홈으로 넘긴다
export const SHELL_PAGES = PAGES.filter((p) => !REDIRECTS.includes(p));
const read = (p) => readFileSync(`dist/${p}`, 'utf8');

test('모든 페이지가 dist에 있다', () => {
  for (const p of PAGES) assert.ok(existsSync(`dist/${p}`), p);
});
test('모든 페이지는 noindex', () => {
  for (const p of PAGES) {
    const html = read(p);
    const should = !INDEXABLE.includes(p);
    assert.equal(html.includes('name="robots" content="noindex"'), should, p);
  }
});
test('내부 링크는 전부 /weeklyfc/ 로 시작한다', () => {
  for (const p of PAGES) {
    const hrefs = [...read(p).matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]);
    for (const h of hrefs) assert.ok(h.startsWith('/weeklyfc/'), `${p}: ${h}`);
  }
});
const nav = (html, cls) => html.match(new RegExp(`<nav class="${cls}"[\\s\\S]*?</nav>`))?.[0] ?? '';
const labels = (html) => [...html.matchAll(/<a [^>]*>(?:<svg[\s\S]*?<\/svg>)?(?:<span>)?([^<]+)/g)].map((m) => m[1]);
test('메뉴는 홈·경기·선수·안내 넷이고, 폰 하단 탭과 넓은 화면 상단 메뉴가 같다', () => {
  for (const p of SHELL_PAGES) {
    const html = read(p);
    for (const c of ['topnav', 'tabbar']) assert.deepEqual(labels(nav(html, c)), ['홈', '경기', '선수', '안내'], `${p} ${c}`);
  }
});
test('탭 줄은 제목 바로 아래 하나, 가장 왼쪽이 그 메뉴의 기본 화면', () => {
  const match = ['지난 경기', '팀 짜기', '라인업'], guide = ['가이드', '전술', '공지'], squad = ['명단', '티어'];
  const want = { 'matches/index.html': match, 'matches/new/index.html': match, 'lineup/index.html': match,
    'guide/index.html': guide, 'tactics/index.html': guide, 'posts/index.html': guide, 'squad/index.html': squad, 'tier/index.html': squad };
  for (const [p, l] of Object.entries(want)) {
    const html = read(p);
    assert.equal((html.match(/class="subnav"/g) ?? []).length, 1, p);
    assert.deepEqual(labels(nav(html, 'subnav')), l, p);
    assert.ok(html.indexOf('class="subnav"') > html.indexOf('class="page-title"'), `${p}: 탭 줄이 제목 위에 있다`);
  }
  for (const p of ['index.html', 'squad/9/index.html', 'matches/scenes/index.html']) assert.ok(!read(p).includes('class="subnav"'), p);
});
test('푸터 — 셸 페이지마다 인스타·오픈카톡·유튜브 링크(2026-09-30)', () => {
  for (const p of SHELL_PAGES) {
    const html = read(p);
    const foot = html.slice(html.indexOf('<footer class="site-foot"'));
    assert.ok(foot.startsWith('<footer'), `${p}: 푸터 없음`);
    for (const u of ['instagram.com/weeklyfootballclub', 'open.kakao.com/o/gQLPdm5f', 'youtube.com/@WEEKLYFC2020']) assert.ok(foot.includes(u), `${p}: ${u}`);
  }
});
test('옛 /teams/ 는 /matches/new/ 로 넘긴다(카톡에 남은 링크)', () => {
  assert.ok(read('teams/index.html').includes('url=/weeklyfc/matches/new/'));
  // [팀 짜기] 버튼은 React 섬이 브라우저에서 그리므로 정적 HTML 엔 없다 — 페이지 존재는 PAGES 가 본다.
});
test('검색 허용 페이지가 없으니 sitemap 도 없다', () => {
  assert.ok(!existsSync('dist/sitemap-index.xml'), 'sitemap-index.xml 이 남아 있다');
  assert.ok(!existsSync('dist/sitemap-0.xml'), 'sitemap-0.xml 이 남아 있다');
  assert.ok(!readFileSync('dist/robots.txt', 'utf8').includes('Sitemap:'), 'robots.txt 에 Sitemap 줄이 남아 있다');
});
test('옛 주소는 새 주소로 넘긴다', () => {
  const cases = {
    'about/index.html': '/weeklyfc/guide/',
    'rules/index.html': '/weeklyfc/guide/',
    'record/index.html': '/weeklyfc/guide/#fees',
    'record/fines/index.html': '/weeklyfc/guide/#fees',
    'record/duty/index.html': '/weeklyfc/guide/#duty',
  };
  for (const [p, to] of Object.entries(cases)) assert.ok(read(p).includes(`url=${to}"`), `${p} → ${to}`);
});
const walkAll = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkAll(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
test('걷어낸 것(antd·도트 글꼴·three.js·게임 묶음)이 빌드에 남지 않는다', () => {
  assert.ok(!existsSync('dist/antd.css'));
  const bad = /ant-btn|Galmuri|WebGLRenderer|GameApp/;
  for (const f of walkAll('dist').filter((x) => /\.(html|js|css)$/.test(x))) assert.ok(!bad.test(readFileSync(f, 'utf8')), f);
});
test('테마 표시는 html 태그에 있다 — 섬이 붙기 전에도 색 토큰이 먹는다', () => {
  for (const p of SHELL_PAGES) assert.match(read(p), /<html[^>]*data-astryx-theme="neutral"/, p);
});
test('상단바 로그인 버튼은 React 섬으로 그려지고, 관리자 버튼은 빌드 때 없다(관리자 계정일 때만), 옛 모달·토스트는 없다', () => {
  for (const p of SHELL_PAGES) {
    const html = read(p);
    const island = html.match(/<astro-island[^>]*component-url="\/weeklyfc\/_astro\/TopbarActions\.[^"]+\.js"[^>]*>/);
    assert.ok(island, `${p}: TopbarActions 섬 없음`);
    assert.ok(island[0].includes('client="load"'), `${p}: client:load 아님`);
    assert.ok(html.includes('id="me-btn"'), `${p}: 로그인 버튼이 빌드 때 안 그려짐`);
    // 2026-09-24 본인인증: 관리자 버튼은 서버가 관리자라고 답한 계정에만 뜬다 — 빌드 결과엔 없어야 한다.
    assert.ok(!html.includes('id="admin-btn"'), `${p}: 관리자 버튼이 빌드 때 그려짐`);
    for (const old of ['id="pin-modal"', 'id="me-modal"', 'id="toast"', 'id="pin-input"']) assert.ok(!html.includes(old), `${p}: ${old} 가 남음`);
  }
});
test('자료는 내렸다(2026-12-30) — 주소는 안내로 넘기고 로고 파일은 남긴다', () => {
  assert.ok(read('kit/index.html').includes('url=/weeklyfc/guide/"'));
  assert.ok(existsSync('dist/brand/weeklyfc-logo-word.png'));
});
test('운영 탭 봉사 — 봉사표는 DutyLive 섬, 이 페이지엔 옛 페이지 스크립트·Web Awesome 대화상자가 없다', () => {
  const html = read('guide/index.html');
  const duty = html.slice(html.indexOf('<section class="panel" id="duty"'), html.indexOf('<section class="panel" id="manner"'));
  const island = duty.match(/<astro-island[^>]*component-url="\/weeklyfc\/_astro\/DutyLive\.[^"]+\.js"[^>]*>/);
  assert.ok(island, 'DutyLive 섬 없음');
  assert.ok(island[0].includes('client="load"'), 'DutyLive 가 client:load 아님');
  assert.ok(!html.includes('<wa-dialog'), 'wa-dialog 가 남음');
  assert.ok(!/rules\.astro_astro_type_script/.test(html), '옛 페이지 스크립트가 남음');
});
test('선수 상세는 PlayerDetail 섬 하나, 옛 페이지 스크립트·편집 모달 없음', () => {
  for (const p of ['squad/9/index.html', 'squad/99/index.html']) {
    const html = read(p);
    const island = html.match(/<astro-island[^>]*component-url="\/weeklyfc\/_astro\/PlayerDetail\.[^"]+\.js"[^>]*>/);
    assert.ok(island, `${p}: PlayerDetail 섬 없음`);
    assert.ok(island[0].includes('client="load"'), `${p}: client:load 아님`);
    assert.ok(!html.includes('id="edit-modal"'), `${p}: 옛 편집 모달이 남음`);
    assert.ok(!/\[num\]\.astro_astro_type_script/.test(html), `${p}: 옛 페이지 스크립트가 남음`);
  }
});
test('홈 — HomeApp 섬 하나, client:load, 옛 페이지 스크립트 없음', () => {
  const html = read('index.html');
  const island = html.match(/<astro-island[^>]*component-url="\/weeklyfc\/_astro\/HomeApp\.[^"]+\.js"[^>]*>/);
  assert.ok(island, 'HomeApp 섬 없음');
  assert.ok(island[0].includes('client="load"'), 'client:load 아님');
  assert.ok(!/index\.astro_astro_type_script/.test(html), '옛 페이지 스크립트가 남음');
});
test('스쿼드 — SquadApp 섬 하나, client:load, 옛 페이지 스크립트·wa-dialog 없음', () => {
  const html = read('squad/index.html');
  const island = html.match(/<astro-island[^>]*component-url="\/weeklyfc\/_astro\/SquadApp\.[^"]+\.js"[^>]*>/);
  assert.ok(island, 'SquadApp 섬 없음');
  assert.ok(island[0].includes('client="load"'), 'client:load 아님');
  assert.ok(!html.includes('<wa-dialog'), 'wa-dialog 가 남음');
  assert.ok(!/squad\/index\.astro_astro_type_script/.test(html), '옛 페이지 스크립트가 남음');
});
test('4단계 뒤 dist 전체에 webawesome 문자열이 없다(스펙 §7.3)', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
  const files = walk('dist').filter((f) => /\.(html|js|css)$/.test(f));
  const hit = files.find((f) => readFileSync(f, 'utf8').includes('webawesome'));
  assert.ok(!hit, `webawesome 문자열이 남음: ${hit}`);
});
// 2026-09-25 의 새 '매치' 탭(/matches/, 팀 구성·POTM)은 다른 것이다 — 옛 영상 목록(/match/, MatchApp)만 없는지 본다.
test('옛 영상 목록 매치 탭이 완전히 삭제됐다(스펙 §7 · 2026-09-21 리프레시)', () => {
  assert.ok(!existsSync('dist/match'), 'dist/match 디렉터리가 남음');
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
  const files = walk('dist').filter((f) => /\.(html|js|css)$/.test(f));
  const hit = files.find((f) => readFileSync(f, 'utf8').includes('MatchApp'));
  assert.ok(!hit, `MatchApp 흔적이 남음: ${hit}`);
});
test('전술 페이지 — 법칙 34개가 빌드 때 그려지고(JS 섬 없음), 사람 이름이 없다', () => {
  const html = read('tactics/index.html');
  assert.equal((html.match(/class="tl-card"/g) ?? []).length, 34);
  assert.ok(html.includes('<svg'), '보드 SVG 가 정적으로 들어 있다');
  for (const n of ['현서', '동훈', '준영', '효종', '찬우']) assert.ok(!html.includes(n), `이름 ${n}`);
});

test('링크 미리보기 — 셸 페이지마다 og:image 가 절대 주소로 있고, 그 파일이 dist 에 있다(2026-09-26)', () => {
  for (const p of SHELL_PAGES) {
    const html = read(p);
    const m = /property="og:image" content="(https:\/\/byjunyoung\.github\.io\/weeklyfc\/[^"]+)"/.exec(html);
    assert.ok(m, `${p}: og:image 절대 주소`);
    assert.ok(existsSync(`dist/${m[1].replace('https://byjunyoung.github.io/weeklyfc/', '')}`), `${p}: ${m[1]} 파일`);
    assert.ok(html.includes('property="og:title"') && html.includes('name="twitter:card"'), `${p}: og:title/twitter:card`);
  }
  assert.ok(read('tactics/index.html').includes('/weeklyfc/preview-tactics.png'), '전술은 자기 그림');
  assert.ok(read('teams/index.html').includes('property="og:image"'), '넘김 페이지도 미리보기');
  for (const f of ['og.png', 'og-tactics.png']) assert.ok(!existsSync(`dist/${f}`), `${f}: 카톡이 옛 도트 그림을 저장해 둔 주소라 되살리지 않는다`);
});

// cwd 를 저장소 루트로 못 박는다 — 다른 디렉터리에서 돌려도 src 를 못 찾아 조용히 통과하는 일이 없게.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// grep 은 못 찾으면 1, 오류면 2 로 끝난다 — 1 만 "없음"으로 치고 나머지는 그대로 던져 테스트가 헛통과하지 않게.
const grepSrc = (re) => {
  try { return execSync(`grep -rilE "${re}" src`, { encoding: 'utf8', cwd: ROOT }).trim().split('\n').filter(Boolean); }
  catch (e) { if (e.status === 1) return []; throw e; }
};
test('방명록은 화면·코드에서 뺐다(2026-11-06) — src 어디에도 남지 않는다', () => {
  assert.deepEqual(grepSrc('guestbook|방명록'), []);
});

test('POTM 은 뺐다(2026-11-06) — 옛 투표 주소는 매치 목록으로 넘긴다, 코드엔 기록 표기 하나만 남는다', () => {
  const html = read('matches/potm/index.html');
  assert.ok(html.includes('/weeklyfc/matches/'), '넘김 목적지');
  assert.ok(!html.includes('og-potm.png'));
  assert.ok(!existsSync('dist/og-potm.png'));
  // 남는 건 둘: 능력치 기록의 「POTM 보상」 줄(why, model.ts)과 StatLogRow.via 의 'potm'(types.ts).
  assert.deepEqual(grepSrc('potm').sort(), ['src/lib/types.ts', 'src/react/player/model.ts']);
});

test('벌금은 규칙 표만 남는다 — 기록 코드는 없다', () => {
  assert.deepEqual(grepSrc('writeFine|deleteFine|normalizeFine|unpaidRows|fineSummary'), []);
  assert.ok(read('guide/index.html').includes('노쇼'), '벌금표는 그대로(가이드로 옮김)');
});

test('안내 > 가이드(2026-11-06) — 시작하기와 규칙을 한 페이지로("하나로 퉁치자"), 소제목 다섯, 가입은 필수가 아니다', () => {
  const html = read('guide/index.html');
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.match(main, /<h1[^>]*>안내<\/h1>/);
  assert.deepEqual([...main.matchAll(/<section class="panel" id="([a-z]+)"/g)].map((m) => m[1]), ['when', 'fees', 'duty', 'manner', 'more']);
  assert.ok(!main.includes('class="tabs"'), '목차 줄은 없다');
  for (const s of ['토요일 오전 10–12시', '필수는 아니고', 'youtube.com/@WEEKLYFC2020', 'instagram.com/weeklyfootballclub']) assert.ok(main.includes(s), s);
  // 벌금·음료 봉사는 새 멤버가 먼저 보게 위쪽에("벌금이랑 음료 봉사 강조해야지")
  const fees = main.slice(main.indexOf('<section class="panel" id="fees"'), main.indexOf('<section class="panel" id="duty"'));
  for (const s of ['30,000원', '50,000원', '미리 공지하면 면제', '모임 통장']) assert.ok(fees.includes(s), s);
  assert.ok(!html.includes('카카오뱅크'), '통장 번호는 서버가 팀원에게만 보낸다');
  const duty = main.slice(main.indexOf('<section class="panel" id="duty"'), main.indexOf('<section class="panel" id="manner"'));
  assert.ok(duty.includes('매월 2명'), '봉사 인원');
  assert.ok(html.includes('/weeklyfc/preview-portal.png'));
  assert.ok(!html.includes('자기소개 양식'), '양식은 봇이 보낸다');
});

test('게임은 뺐다(2026-12-30) — 퍼진 주소는 홈으로 넘기고 코드는 남지 않는다', () => {
  for (const p of ['game/index.html', 'game3d/index.html', 'games/index.html', 'games/3d/index.html']) assert.ok(read(p).includes('url=/weeklyfc/"'), p);
  assert.deepEqual(grepSrc('lib/games|from .three|antd'), []);
});
