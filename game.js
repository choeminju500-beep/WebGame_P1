// ===== 설정 =====
const GAME_DURATION = 30; // 게임 시간(초)
const MAX_SAME_IN_A_ROW = 2; // 같은 방향키가 연속으로 나올 수 있는 최대 횟수
const RANK_SIZE = 10; // 랭킹에 남길 인원
const RANK_STORAGE_KEY = 'arrowRushRanking';

const DIRECTIONS = ['up', 'down', 'left', 'right'];
const KEY_TO_DIR = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
const ROTATION = { up: 0, right: 90, down: 180, left: 270 }; // 화살표 회전 각도

// ===== 화면 요소 =====
const $ = (id) => document.getElementById(id);
const gameEl = $('game');
const timerEl = $('timer');
const timebarEl = $('timebar');
const timebarFill = $('timebar-fill');
const scoreEl = $('score');
const arrowEl = $('arrow');
const arrowSvg = arrowEl.querySelector('svg');
const flashEl = $('flash');

const startScreen = $('start-screen');
const endScreen = $('end-screen');
const rankScreen = $('rank-screen');

const finalScoreEl = $('final-score');
const top10Msg = $('top10-msg');
const recordBtn = $('record-btn');
const recordForm = $('record-form');
const nameInput = $('name-input');
const rankList = $('rank-list');
const rankEmpty = $('rank-empty');

// ===== 게임 상태 =====
let playing = false;
let score = 0;
let currentDir = null;
let sameCount = 0; // 현재 방향이 몇 번 연속으로 나왔는지
let startTime = 0;

// ===== 공통 도우미 =====
// 같은 CSS 애니메이션을 연속으로 다시 재생하기 위한 함수
function replayAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // 브라우저가 변경을 인식하도록 강제(리플로우)
  el.classList.add(className);
}

// 지정한 오버레이 화면 하나만 보이게 (null이면 모두 숨김)
function showScreen(screen) {
  [startScreen, endScreen, rankScreen].forEach((s) => {
    s.classList.toggle('hidden', s !== screen);
  });
}

// ===== 방향키 =====
// 같은 방향이 이미 MAX_SAME_IN_A_ROW번 연속이면 그 방향은 후보에서 뺌
function pickDirection() {
  const candidates =
    sameCount >= MAX_SAME_IN_A_ROW
      ? DIRECTIONS.filter((d) => d !== currentDir)
      : DIRECTIONS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function showNextArrow() {
  const next = pickDirection();
  sameCount = next === currentDir ? sameCount + 1 : 1;
  currentDir = next;
  arrowSvg.style.setProperty('--rot', ROTATION[currentDir] + 'deg');
  // 같은 방향이 연속으로 나와도 바뀐 걸 알 수 있게 튀어나오는 효과
  replayAnimation(arrowEl, 'pop');
}

// ===== 타이머 =====
function updateTimerDisplay(remaining) {
  timerEl.textContent = remaining.toFixed(2);
  timebarFill.style.width = (remaining / GAME_DURATION) * 100 + '%';
  const warning = remaining <= 5;
  timerEl.classList.toggle('warning', warning);
  timebarEl.classList.toggle('warning', warning);
}

// 매 프레임마다 실행되어 시간을 갱신
function tick(now) {
  if (!playing) return;
  const elapsed = (now - startTime) / 1000;
  const remaining = Math.max(0, GAME_DURATION - elapsed);
  updateTimerDisplay(remaining);

  if (remaining <= 0) {
    endGame();
  } else {
    requestAnimationFrame(tick);
  }
}

// ===== 게임 흐름 =====
function resetBoard() {
  playing = false;
  score = 0;
  scoreEl.textContent = score;
  currentDir = null;
  sameCount = 0;
  updateTimerDisplay(GAME_DURATION);
  arrowEl.classList.add('hidden');
}

function startGame() {
  resetBoard();
  showScreen(null);
  arrowEl.classList.remove('hidden');
  document.activeElement.blur(); // 버튼 포커스 해제

  showNextArrow();
  playing = true;
  startTime = performance.now();
  requestAnimationFrame(tick);
}

function endGame() {
  playing = false;
  arrowEl.classList.add('hidden');
  finalScoreEl.textContent = score;

  // TOP 10 안에 들 때만 기록 버튼 표시
  const canRecord = qualifiesForRanking(score);
  top10Msg.classList.toggle('hidden', !canRecord);
  recordBtn.classList.toggle('hidden', !canRecord);
  recordForm.classList.add('hidden');
  nameInput.value = '';

  showScreen(endScreen);
}

function goToMain() {
  resetBoard();
  showScreen(startScreen);
  document.activeElement.blur();
}

// ===== 랭킹 (이 브라우저의 localStorage에 저장) =====
function loadRanking() {
  try {
    const data = JSON.parse(localStorage.getItem(RANK_STORAGE_KEY));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveRanking(list) {
  try {
    localStorage.setItem(RANK_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 저장 불가(사생활 보호 모드 등) → 조용히 무시
  }
}

// 점수 높은 순, 같은 점수면 먼저 세운 기록이 위
function sortRanking(list) {
  return list.sort((a, b) => b.score - a.score || a.time - b.time);
}

function qualifiesForRanking(s) {
  if (s <= 0) return false;
  const list = loadRanking();
  if (list.length < RANK_SIZE) return true;
  return s > list[list.length - 1].score; // 10위보다 높아야 진입
}

function addRecord(name, s) {
  const entry = { name, score: s, time: Date.now() };
  const list = sortRanking([...loadRanking(), entry]).slice(0, RANK_SIZE);
  saveRanking(list);
  return entry.time; // 방금 등록한 기록을 강조 표시하기 위한 값
}

function showRanking(highlightTime) {
  const list = loadRanking();
  rankList.innerHTML = '';
  list.forEach((entry, i) => {
    const li = document.createElement('li');
    if (entry.time === highlightTime) li.classList.add('me');

    const rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = i + 1;

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = entry.name; // textContent → 이름에 태그를 넣어도 안전

    const pts = document.createElement('span');
    pts.className = 'pts';
    pts.textContent = entry.score;

    li.append(rank, name, pts);
    rankList.appendChild(li);
  });
  rankEmpty.classList.toggle('hidden', list.length > 0);
  showScreen(rankScreen);
  document.activeElement.blur();
}

// ===== 입력 =====
document.addEventListener('keydown', (e) => {
  if (!playing) return; // 게임 중이 아닐 땐 방향키를 막지 않음(이름 입력칸 커서 이동 등)
  const dir = KEY_TO_DIR[e.key];
  if (!dir) return;
  e.preventDefault(); // 방향키로 페이지가 스크롤되지 않게
  if (e.repeat) return; // 키를 꾹 누르고 있는 자동 반복은 무시

  if (dir === currentDir) {
    score++;
    scoreEl.textContent = score;
    showNextArrow();
  } else {
    // 방향키는 그대로 두고 충격 효과만
    replayAnimation(gameEl, 'shake');
    replayAnimation(flashEl, 'on');
    replayAnimation(arrowSvg, 'wrong');
  }
});

$('start-btn').addEventListener('click', startGame);
$('restart-btn').addEventListener('click', startGame);
$('quit-btn').addEventListener('click', goToMain);
$('end-main-btn').addEventListener('click', goToMain);
$('rank-main-btn').addEventListener('click', goToMain);
$('rank-btn').addEventListener('click', () => showRanking(null));

recordBtn.addEventListener('click', () => {
  recordBtn.classList.add('hidden');
  recordForm.classList.remove('hidden');
  nameInput.focus();
});

recordForm.addEventListener('submit', (e) => {
  e.preventDefault(); // 페이지 새로고침 방지
  const name = nameInput.value.trim();
  if (!name) {
    nameInput.focus();
    replayAnimation(nameInput, 'shake-input');
    return;
  }
  const time = addRecord(name, score);
  showRanking(time);
});
