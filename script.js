/* ================================================================
   ADVANCED PATHFINDING VISUALIZER — script.js
   Algorithms: A*, Jump Point Search (JPS), Theta*
   ================================================================ */

'use strict';

/* ── CONFIG ── */
const COLS = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--cols').trim()) || 40;
const ROWS = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--rows').trim()) || 24;

/* ── STATE ── */
const state = {
  grid:        [],
  startNode:   null,
  endNode:     null,
  mode:        'wall',
  isMouseDown: false,
  isRunning:   false,
  animTimer:   null,
};

/* ── SPEED MAP ── */
const SPEED_MAP    = { 1: 80, 2: 30, 3: 10, 4: 2, 5: 0 };
const SPEED_LABELS = { 1: 'SLOW', 2: 'MODERATE', 3: 'MEDIUM', 4: 'FAST', 5: 'INSTANT' };

/* ── DOM REFS ── */
const gridEl       = document.getElementById('grid');
const algoSel      = document.getElementById('algo-select');
const heurSel      = document.getElementById('heuristic-select');
const speedSlider  = document.getElementById('speed-slider');
const speedLabel   = document.getElementById('speed-label');
const btnRun       = document.getElementById('btn-run');
const btnReset     = document.getElementById('btn-reset-path');
const btnClear     = document.getElementById('btn-clear');
const mAlgo        = document.getElementById('m-algo');
const mTime        = document.getElementById('m-time');
const mNodes       = document.getElementById('m-nodes');
const mPath        = document.getElementById('m-path');
const mStatus      = document.getElementById('m-status');
const modeBtns     = document.querySelectorAll('.mode-btn');

/* ================================================================
   GRID
   ================================================================ */
function createNode(row, col) {
  return {
    row, col,
    isWall:  false,
    isStart: false,
    isEnd:   false,
    g:       Infinity,
    h:       0,
    f:       Infinity,
    parent:  null,
    visited: false,
    inOpen:  false,
    el:      null,
  };
}

function initGrid() {
  state.grid = [];
  gridEl.innerHTML = '';
  gridEl.style.gridTemplateColumns = `repeat(${COLS}, var(--cell))`;
  gridEl.style.gridTemplateRows    = `repeat(${ROWS}, var(--cell))`;

  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const node = createNode(r, c);
      const el   = document.createElement('div');
      el.className = 'cell';
      el.dataset.r = r;
      el.dataset.c = c;
      node.el = el;
      el.addEventListener('mousedown',  onCellMouseDown);
      el.addEventListener('mouseenter', onCellMouseEnter);
      gridEl.appendChild(el);
      row.push(node);
    }
    state.grid.push(row);
  }

  setStart(Math.floor(ROWS / 2), Math.floor(COLS / 5));
  setEnd(Math.floor(ROWS / 2), Math.floor(COLS * 4 / 5));
}

function getNode(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
  return state.grid[r][c];
}

function isWalkable(r, c) {
  const n = getNode(r, c);
  return n !== null && !n.isWall;
}

/* ── Visual helpers ── */
function applyNodeClass(node) {
  let cls = 'cell';
  if (node.isStart)      cls += ' start';
  else if (node.isEnd)   cls += ' end';
  else if (node.isWall)  cls += ' wall';
  node.el.className = cls;
}

function setStart(r, c) {
  if (state.startNode) { state.startNode.isStart = false; applyNodeClass(state.startNode); }
  const n = getNode(r, c);
  if (!n || n.isWall) return;
  if (state.endNode === n) { state.endNode.isEnd = false; state.endNode = null; }
  n.isStart = true; n.isEnd = false;
  state.startNode = n;
  applyNodeClass(n);
}

function setEnd(r, c) {
  if (state.endNode) { state.endNode.isEnd = false; applyNodeClass(state.endNode); }
  const n = getNode(r, c);
  if (!n || n.isWall) return;
  if (state.startNode === n) { state.startNode.isStart = false; state.startNode = null; }
  n.isEnd = true; n.isStart = false;
  state.endNode = n;
  applyNodeClass(n);
}

function toggleWall(r, c) {
  const n = getNode(r, c);
  if (!n || n.isStart || n.isEnd) return;
  n.isWall = !n.isWall;
  applyNodeClass(n);
}

function paintWall(r, c) {
  const n = getNode(r, c);
  if (!n || n.isStart || n.isEnd) return;
  n.isWall = true;
  applyNodeClass(n);
}

function resetPath() {
  stopAnimation();
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const n = state.grid[r][c];
      n.g = Infinity; n.h = 0; n.f = Infinity;
      n.parent = null; n.visited = false; n.inOpen = false;
      applyNodeClass(n);
    }
  resetMetrics();
}

function clearGrid() {
  stopAnimation();
  state.startNode = null;
  state.endNode   = null;
  initGrid();
  resetMetrics();
}

function resetMetrics() {
  mAlgo.textContent   = '—';
  mTime.textContent   = '—';
  mNodes.textContent  = '—';
  mPath.textContent   = '—';
  mStatus.textContent = 'READY';
  mStatus.style.color = '';
}

/* ================================================================
   MOUSE INTERACTION
   ================================================================ */
document.addEventListener('mouseup', () => { state.isMouseDown = false; });

function onCellMouseDown(e) {
  if (state.isRunning) return;
  e.preventDefault();
  state.isMouseDown = true;
  handleCell(+e.target.dataset.r, +e.target.dataset.c);
}

function onCellMouseEnter(e) {
  if (!state.isMouseDown || state.isRunning) return;
  if (state.mode === 'wall') paintWall(+e.target.dataset.r, +e.target.dataset.c);
}

function handleCell(r, c) {
  if (state.mode === 'start')    setStart(r, c);
  else if (state.mode === 'end') setEnd(r, c);
  else                           toggleWall(r, c);
}

/* ================================================================
   HEURISTICS
   ================================================================ */
function heuristic(a, b) {
  const dr = Math.abs(a.row - b.row), dc = Math.abs(a.col - b.col);
  return heurSel.value === 'euclidean'
    ? Math.sqrt(dr * dr + dc * dc)
    : dr + dc;
}

function euclidDist(a, b) {
  const dr = a.row - b.row, dc = a.col - b.col;
  return Math.sqrt(dr * dr + dc * dc);
}

/* ================================================================
   MIN-HEAP PRIORITY QUEUE
   ================================================================ */
class MinHeap {
  constructor(cmp) { this.data = []; this.cmp = cmp; }
  push(x) { this.data.push(x); this._up(this.data.length - 1); }
  pop() {
    const top = this.data[0], last = this.data.pop();
    if (this.data.length) { this.data[0] = last; this._down(0); }
    return top;
  }
  isEmpty() { return this.data.length === 0; }
  _up(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(this.data[i], this.data[p]) < 0)
        { [this.data[i], this.data[p]] = [this.data[p], this.data[i]]; i = p; }
      else break;
    }
  }
  _down(i) {
    const n = this.data.length;
    for (;;) {
      let m = i, l = 2*i+1, r = 2*i+2;
      if (l < n && this.cmp(this.data[l], this.data[m]) < 0) m = l;
      if (r < n && this.cmp(this.data[r], this.data[m]) < 0) m = r;
      if (m === i) break;
      [this.data[i], this.data[m]] = [this.data[m], this.data[i]]; i = m;
    }
  }
}

/* ================================================================
   PATH RECONSTRUCTION  (A* and JPS)
   ================================================================ */
function reconstructPath(endNode) {
  const path = [];
  let cur = endNode;
  while (cur) { path.unshift(cur); cur = cur.parent; }
  return path;
}

/* ================================================================
   A* SEARCH
   ================================================================ */
function runAStar(start, end) {
  const visited = [];
  const open = new MinHeap((a, b) => a.f - b.f);

  start.g = 0;
  start.h = heuristic(start, end);
  start.f = start.h;
  open.push(start);
  start.inOpen = true;

  const DIRS8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];

  while (!open.isEmpty()) {
    const cur = open.pop();
    if (cur.visited) continue;
    cur.visited = true;
    visited.push(cur);

    if (cur === end) return { visited, path: reconstructPath(end) };

    for (const [dr, dc] of DIRS8) {
      const nb = getNode(cur.row + dr, cur.col + dc);
      if (!nb || nb.isWall || nb.visited) continue;
      if (dr !== 0 && dc !== 0) {
        if (!isWalkable(cur.row + dr, cur.col) || !isWalkable(cur.row, cur.col + dc)) continue;
      }
      const cost = (dr !== 0 && dc !== 0) ? Math.SQRT2 : 1;
      const tg   = cur.g + cost;
      if (tg < nb.g) {
        nb.g = tg; nb.h = heuristic(nb, end); nb.f = nb.g + nb.h; nb.parent = cur;
        open.push(nb); nb.inOpen = true;
      }
    }
  }
  return { visited, path: null };
}

/* ================================================================
   JUMP POINT SEARCH  (JPS)
   Harabor & Grastien 2011
   ================================================================ */
function runJPS(start, end) {
  const visited = [];
  const open = new MinHeap((a, b) => a.f - b.f);

  start.g = 0;
  start.h = heuristic(start, end);
  start.f = start.h;
  open.push(start);
  start.inOpen = true;

  /* jump(r,c, dr,dc) -> jump-point node | null */
  function jump(r, c, dr, dc) {
    const nr = r + dr, nc = c + dc;
    if (!isWalkable(nr, nc)) return null;

    const n = getNode(nr, nc);
    if (n === end) return n;

    /* Diagonal */
    if (dr !== 0 && dc !== 0) {
      // Forced neighbour: blocked on one axis but open diagonally
      if ((!isWalkable(nr - dr, nc) && isWalkable(nr - dr, nc + dc)) ||
          (!isWalkable(nr, nc - dc) && isWalkable(nr + dr, nc - dc))) {
        return n;
      }
      // Horizontal / vertical sub-jumps
      if (jump(nr, nc, dr, 0) !== null || jump(nr, nc, 0, dc) !== null) return n;
    }
    /* Horizontal */
    else if (dr === 0) {
      if ((!isWalkable(nr - 1, nc - dc) && isWalkable(nr - 1, nc)) ||
          (!isWalkable(nr + 1, nc - dc) && isWalkable(nr + 1, nc))) {
        return n;
      }
    }
    /* Vertical */
    else {
      if ((!isWalkable(nr - dr, nc - 1) && isWalkable(nr, nc - 1)) ||
          (!isWalkable(nr - dr, nc + 1) && isWalkable(nr, nc + 1))) {
        return n;
      }
    }

    return jump(nr, nc, dr, dc);
  }

  /* Natural + forced neighbours, pruned by parent direction */
  function getDirections(node) {
    const { row: r, col: c, parent } = node;

    if (!parent) {
      // Start node: all 8
      const dirs = [];
      for (const d of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]])
        if (isWalkable(r + d[0], c + d[1])) dirs.push(d);
      return dirs;
    }

    const dr = Math.sign(r - parent.row);
    const dc = Math.sign(c - parent.col);
    const dirs = [];

    if (dr !== 0 && dc !== 0) {
      // Diagonal case
      if (isWalkable(r + dr, c))         dirs.push([dr, 0]);
      if (isWalkable(r, c + dc))         dirs.push([0, dc]);
      if (isWalkable(r + dr, c + dc))    dirs.push([dr, dc]);
      // Forced
      if (!isWalkable(r - dr, c) && isWalkable(r - dr, c + dc)) dirs.push([-dr, dc]);
      if (!isWalkable(r, c - dc) && isWalkable(r + dr, c - dc)) dirs.push([dr, -dc]);
    } else if (dr === 0) {
      // Horizontal
      if (isWalkable(r, c + dc))         dirs.push([0, dc]);
      if (!isWalkable(r - 1, c - dc) && isWalkable(r - 1, c)) dirs.push([-1, 0]);
      if (!isWalkable(r + 1, c - dc) && isWalkable(r + 1, c)) dirs.push([1, 0]);
      if (!isWalkable(r - 1, c - dc) && isWalkable(r - 1, c + dc)) dirs.push([-1, dc]);
      if (!isWalkable(r + 1, c - dc) && isWalkable(r + 1, c + dc)) dirs.push([1, dc]);
    } else {
      // Vertical
      if (isWalkable(r + dr, c))         dirs.push([dr, 0]);
      if (!isWalkable(r - dr, c - 1) && isWalkable(r, c - 1)) dirs.push([0, -1]);
      if (!isWalkable(r - dr, c + 1) && isWalkable(r, c + 1)) dirs.push([0, 1]);
      if (!isWalkable(r - dr, c - 1) && isWalkable(r + dr, c - 1)) dirs.push([dr, -1]);
      if (!isWalkable(r - dr, c + 1) && isWalkable(r + dr, c + 1)) dirs.push([dr, 1]);
    }

    return dirs;
  }

  /* Main loop */
  while (!open.isEmpty()) {
    const cur = open.pop();
    if (cur.visited) continue;
    cur.visited = true;
    visited.push(cur);

    if (cur === end) return { visited, path: reconstructPath(end) };

    for (const [dr, dc] of getDirections(cur)) {
      // Block corner-cutting for diagonal jumps
      if (dr !== 0 && dc !== 0) {
        if (!isWalkable(cur.row + dr, cur.col) || !isWalkable(cur.row, cur.col + dc)) continue;
      }
      const jp = jump(cur.row, cur.col, dr, dc);
      if (!jp || jp.visited) continue;

      const stepDr = Math.abs(jp.row - cur.row);
      const stepDc = Math.abs(jp.col - cur.col);
      const diag   = Math.min(stepDr, stepDc);
      const straight = Math.max(stepDr, stepDc) - diag;
      const stepCost = diag * Math.SQRT2 + straight;

      const tg = cur.g + stepCost;
      if (tg < jp.g) {
        jp.g = tg; jp.h = heuristic(jp, end); jp.f = jp.g + jp.h; jp.parent = cur;
        open.push(jp); jp.inOpen = true;
      }
    }
  }
  return { visited, path: null };
}

/* ================================================================
   THETA* — ANY-ANGLE PATHFINDING
   Nash et al. 2007
   ================================================================ */
function runThetaStar(start, end) {
  const visited = [];
  const open = new MinHeap((a, b) => a.f - b.f);

  start.g = 0;
  start.h = heuristic(start, end);
  start.f = start.h;
  start.parent = null;
  open.push(start);
  start.inOpen = true;

  const DIRS8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];

  /* Line-of-sight — straightforward Bresenham cell walk.
     Every cell the line passes through must be walkable.        */
  function lineOfSight(a, b) {
    let r0 = a.row, c0 = a.col;
    const r1 = b.row, c1 = b.col;
    const dr = Math.abs(r1 - r0), dc = Math.abs(c1 - c0);
    const sr = r0 < r1 ? 1 : -1, sc = c0 < c1 ? 1 : -1;
    let err = dr - dc;

    while (r0 !== r1 || c0 !== c1) {
      if (!isWalkable(r0, c0)) return false;
      const e2 = 2 * err;
      if (e2 > -dc) { err -= dc; r0 += sr; }
      if (e2 <  dr) { err += dr; c0 += sc; }
    }
    return true;   // destination cell itself need not be re-checked here
  }

  /* updateVertex — the heart of Theta* */
  function updateVertex(cur, nb) {
    const par = cur.parent;

    if (par !== null && lineOfSight(par, nb)) {
      // Path 2: grandparent shortcut
      const tg = par.g + euclidDist(par, nb);
      if (tg < nb.g) {
        nb.g = tg; nb.h = heuristic(nb, end); nb.f = nb.g + nb.h; nb.parent = par;
        open.push(nb); nb.inOpen = true;
      }
    } else {
      // Path 1: normal A* step
      const tg = cur.g + euclidDist(cur, nb);
      if (tg < nb.g) {
        nb.g = tg; nb.h = heuristic(nb, end); nb.f = nb.g + nb.h; nb.parent = cur;
        open.push(nb); nb.inOpen = true;
      }
    }
  }

  /* Main loop */
  while (!open.isEmpty()) {
    const cur = open.pop();
    if (cur.visited) continue;
    cur.visited = true;
    visited.push(cur);

    if (cur === end) {
      const waypoints = reconstructPath(end);
      return { visited, path: expandThetaPath(waypoints) };
    }

    for (const [dr, dc] of DIRS8) {
      const nb = getNode(cur.row + dr, cur.col + dc);
      if (!nb || nb.isWall || nb.visited) continue;
      if (dr !== 0 && dc !== 0) {
        if (!isWalkable(cur.row + dr, cur.col) || !isWalkable(cur.row, cur.col + dc)) continue;
      }
      updateVertex(cur, nb);
    }
  }
  return { visited, path: null };
}

/* Theta* stores only waypoints in parent pointers (they can be far apart).
   Expand each segment into all grid cells using Bresenham so the path
   animation fills every cell between waypoints.                          */
function expandThetaPath(waypoints) {
  if (!waypoints || waypoints.length === 0) return [];
  const full = [waypoints[0]];
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1], b = waypoints[i];
    let r0 = a.row, c0 = a.col;
    const r1 = b.row, c1 = b.col;
    const dr = Math.abs(r1 - r0), dc = Math.abs(c1 - c0);
    const sr = r0 < r1 ? 1 : -1, sc = c0 < c1 ? 1 : -1;
    let err = dr - dc;
    while (r0 !== r1 || c0 !== c1) {
      const e2 = 2 * err;
      if (e2 > -dc) { err -= dc; r0 += sr; }
      if (e2 <  dr) { err += dr; c0 += sc; }
      const cell = getNode(r0, c0);
      if (cell) full.push(cell);
    }
  }
  return full;
}

/* ================================================================
   ANIMATION ENGINE
   ================================================================ */
function stopAnimation() {
  if (state.animTimer !== null) { clearTimeout(state.animTimer); state.animTimer = null; }
  state.isRunning = false;
  setUIRunning(false);
}

function setUIRunning(on) {
  btnRun.disabled      = on;
  btnReset.disabled    = on;
  btnClear.disabled    = on;
  algoSel.disabled     = on;
  heurSel.disabled     = on;
  speedSlider.disabled = on;
}

function animateResults(visited, path, t0, algoName) {
  const delay = SPEED_MAP[+speedSlider.value];

  mAlgo.textContent   = algoName;
  mStatus.textContent = 'SCANNING…';
  mStatus.style.color = 'var(--accent)';

  /* instant */
  if (delay === 0) {
    for (const n of visited)
      if (!n.isStart && !n.isEnd) n.el.classList.add('visited');
    if (!path || path.length === 0) { finishNoPath(visited.length, t0); return; }
    mStatus.textContent = 'TRACING PATH…';
    mStatus.style.color = 'var(--accent3)';
    for (const n of path)
      if (!n.isStart && !n.isEnd) { n.el.classList.remove('visited'); n.el.classList.add('path'); }
    finishPath(path, visited.length, t0);
    return;
  }

  /* stepped */
  let vi = 0;
  function stepVisited() {
    if (vi >= visited.length) {
      if (!path || path.length === 0) { finishNoPath(visited.length, t0); return; }
      mStatus.textContent = 'TRACING PATH…';
      mStatus.style.color = 'var(--accent3)';
      let pi = 0;
      function stepPath() {
        if (pi >= path.length) { finishPath(path, visited.length, t0); return; }
        const n = path[pi++];
        if (!n.isStart && !n.isEnd) { n.el.classList.remove('visited'); n.el.classList.add('path'); }
        state.animTimer = setTimeout(stepPath, delay * 2);
      }
      stepPath();
      return;
    }
    const n = visited[vi++];
    if (!n.isStart && !n.isEnd) n.el.classList.add('visited');
    state.animTimer = setTimeout(stepVisited, delay);
  }
  stepVisited();
}

function finishNoPath(nodeCount, t0) {
  mTime.textContent   = (performance.now() - t0).toFixed(1) + ' ms';
  mNodes.textContent  = nodeCount;
  mPath.textContent   = 'N/A';
  mStatus.textContent = 'NO PATH FOUND';
  mStatus.style.color = 'var(--accent2)';
  state.isRunning = false;
  setUIRunning(false);
}

function finishPath(path, nodeCount, t0) {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += euclidDist(path[i-1], path[i]);
  mTime.textContent   = (performance.now() - t0).toFixed(1) + ' ms';
  mNodes.textContent  = nodeCount;
  mPath.textContent   = len.toFixed(2);
  mStatus.textContent = 'DONE ✓';
  mStatus.style.color = 'var(--start)';
  state.isRunning = false;
  setUIRunning(false);
}

/* ================================================================
   RUN
   ================================================================ */
function runPathfinding() {
  if (state.isRunning) return;
  if (!state.startNode || !state.endNode) {
    mStatus.textContent = 'SET START & END FIRST';
    mStatus.style.color = 'var(--accent2)';
    return;
  }

  /* Reset node data / visuals (keep walls) */
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const n = state.grid[r][c];
      n.g = Infinity; n.h = 0; n.f = Infinity;
      n.parent = null; n.visited = false; n.inOpen = false;
      if (!n.isStart && !n.isEnd && !n.isWall) n.el.className = 'cell';
    }

  state.isRunning = true;
  setUIRunning(true);

  const algo  = algoSel.value;
  const names = { astar: 'A* Search', jps: 'Jump Point Search', theta: 'Theta*' };
  const t0    = performance.now();

  let result;
  try {
    if      (algo === 'astar') result = runAStar(state.startNode, state.endNode);
    else if (algo === 'jps')   result = runJPS(state.startNode, state.endNode);
    else                       result = runThetaStar(state.startNode, state.endNode);
  } catch (err) {
    console.error('Algorithm error:', err);
    mStatus.textContent = 'ERROR — see console';
    mStatus.style.color = 'var(--accent2)';
    state.isRunning = false;
    setUIRunning(false);
    return;
  }

  animateResults(result.visited, result.path, t0, names[algo]);
}

/* ================================================================
   UI CONTROLS
   ================================================================ */
modeBtns.forEach(btn =>
  btn.addEventListener('click', () => {
    state.mode = btn.dataset.mode;
    modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
  })
);

speedSlider.addEventListener('input', () => {
  speedLabel.textContent = SPEED_LABELS[speedSlider.value];
});

btnRun.addEventListener('click',   runPathfinding);
btnReset.addEventListener('click', resetPath);
btnClear.addEventListener('click', clearGrid);

/* Touch */
gridEl.addEventListener('touchstart', e => {
  if (state.isRunning) return;
  e.preventDefault();
  state.isMouseDown = true;
  const t  = e.touches[0];
  const el = document.elementFromPoint(t.clientX, t.clientY);
  if (el && el.classList.contains('cell')) handleCell(+el.dataset.r, +el.dataset.c);
}, { passive: false });

gridEl.addEventListener('touchmove', e => {
  if (!state.isMouseDown || state.isRunning) return;
  e.preventDefault();
  const t  = e.touches[0];
  const el = document.elementFromPoint(t.clientX, t.clientY);
  if (el && el.classList.contains('cell') && state.mode === 'wall')
    paintWall(+el.dataset.r, +el.dataset.c);
}, { passive: false });

gridEl.addEventListener('touchend', () => { state.isMouseDown = false; });

/* Keyboard */
document.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); runPathfinding(); }
  if (e.key === 'r' || e.key === 'R') resetPath();
  if (e.key === 'c' || e.key === 'C') clearGrid();
  if (e.key === 'w' || e.key === 'W') setActiveMode('wall');
  if (e.key === 's' || e.key === 'S') setActiveMode('start');
  if (e.key === 'e' || e.key === 'E') setActiveMode('end');
});

function setActiveMode(m) {
  state.mode = m;
  modeBtns.forEach(b => b.classList.toggle('active', b.dataset.mode === m));
}

/* ================================================================
   BOOT
   ================================================================ */
initGrid();
speedLabel.textContent = SPEED_LABELS[speedSlider.value];

(function addSampleWall() {
  const midC    = Math.floor(COLS / 2);
  const wallLen = Math.floor(ROWS * 0.6);
  const top     = Math.floor((ROWS - wallLen) / 2);
  for (let r = top; r < top + wallLen; r++) {
    if (r === Math.floor(ROWS / 2)) continue;
    const n = getNode(r, midC);
    if (n && !n.isStart && !n.isEnd) { n.isWall = true; applyNodeClass(n); }
  }
})();
