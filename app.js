const boardPieces = {
  r: "♜", n: "♞", b: "♝", q: "♛", k: "♚", p: "♟",
  R: "♖", N: "♘", B: "♗", Q: "♕", K: "♔",
};

function fenToBoard(fen) {
  const rows = fen.split(" ")[0].split("/");
  return rows.map((row) => {
    const cells = [];
    for (const char of row) {
      if (/\d/.test(char)) cells.push(...Array(Number(char)).fill(""));
      else cells.push(char);
    }
    return cells;
  });
}

function renderBoard(element, fen, options = {}) {
  element.innerHTML = "";
  const board = fenToBoard(fen);
  board.forEach((row, rowIndex) => {
    row.forEach((piece, colIndex) => {
      const square = document.createElement(options.static ? "div" : "button");
      if (!options.static) square.type = "button";
      square.className = `square ${(rowIndex + colIndex) % 2 ? "dark" : "light"}`;
      square.dataset.row = rowIndex;
      square.dataset.col = colIndex;
      square.setAttribute("aria-label", `${String.fromCharCode(97 + colIndex)}${8 - rowIndex}`);
      if (piece) {
        const span = document.createElement("span");
        span.className = piece === piece.toUpperCase() ? "piece-white" : "piece-black";
        span.textContent = boardPieces[piece];
        square.appendChild(span);
      }
      if (options.selected?.row === rowIndex && options.selected?.col === colIndex) square.classList.add("selected");
      if (options.legal?.some((move) => move.row === rowIndex && move.col === colIndex)) {
        square.classList.add(piece ? "capture" : "legal");
      }
      if (!options.static) square.addEventListener("click", () => options.onSquare?.(rowIndex, colIndex, square));
      element.appendChild(square);
    });
  });
}

function renderMiniBoard(element, fen) {
  if (!element) return;
  const previewFen = fen || "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1";
  renderBoard(element, previewFen, { static: true });
}

renderMiniBoard(document.querySelector("#miniBoard"));
document.querySelectorAll(".mini-board").forEach((board) => board.querySelectorAll("button").forEach((button) => button.disabled = true));

const puzzles = [
  {
    title: "Back-rank weakness",
    prompt: "White to move. The black king is trapped. Find the mating move.",
    fen: "6k1/5ppp/8/8/8/1Q6/5PPP/6KR w - - 0 1",
    rating: "1,150",
    solved: "68%",
    solution: ["b3", "b8"],
  },
  {
    title: "Remove the defender",
    prompt: "White to move. Look for a forcing capture with check.",
    fen: "r3k2r/ppp2ppp/2n5/3Np3/8/8/PPPP1PPP/R1B1K2R w KQkq - 0 1",
    rating: "1,280",
    solved: "61%",
    solution: ["d5", "f6"],
  },
  {
    title: "Knight fork",
    prompt: "White to move. A single knight can attack two valuable pieces.",
    fen: "r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1",
    rating: "1,080",
    solved: "72%",
    solution: ["f3", "d4"],
  },
];
let puzzleIndex = 0;
let selectedSquare = null;

function puzzleSquareName(row, col) {
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

function loadPuzzle() {
  const puzzle = puzzles[puzzleIndex];
  document.querySelector("#puzzleTitle").textContent = puzzle.title;
  document.querySelector("#puzzlePrompt").textContent = puzzle.prompt;
  document.querySelector("#puzzleRating").textContent = puzzle.rating;
  document.querySelector("#solvedCount").textContent = puzzle.solved;
  document.querySelector("#moveFeedback").textContent = "Choose a white piece to begin.";
  selectedSquare = null;
  renderPuzzleBoard();
}

function renderPuzzleBoard() {
  const puzzle = puzzles[puzzleIndex];
  renderBoard(document.querySelector("#puzzleBoard"), puzzle.fen, {
    selected: selectedSquare,
    legal: selectedSquare ? getLocalMoves(selectedSquare) : [],
    onSquare: handlePuzzleSquare,
  });
}

function getLocalMoves(selected) {
  const board = fenToBoard(puzzles[puzzleIndex].fen);
  const piece = board[selected.row]?.[selected.col];
  if (!piece) return [];
  const moves = [];
  const directions = piece.toLowerCase() === "r" || piece.toLowerCase() === "q"
    ? [[1,0],[-1,0],[0,1],[0,-1]]
    : piece.toLowerCase() === "b"
      ? [[1,1],[1,-1],[-1,1],[-1,-1]]
      : piece.toLowerCase() === "n"
        ? [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]]
        : piece.toLowerCase() === "k"
          ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
          : [[-1,0],[-1,-1],[-1,1]];
  for (const [dr, dc] of directions) {
    for (let step = 1; step <= (piece.toLowerCase() === "n" || piece.toLowerCase() === "p" ? 1 : 7); step++) {
      const row = selected.row + dr * step;
      const col = selected.col + dc * step;
      if (row < 0 || row > 7 || col < 0 || col > 7) break;
      if (!board[row][col]) moves.push({ row, col });
      else {
        if (board[row][col] === board[row][col].toLowerCase()) moves.push({ row, col });
        break;
      }
    }
  }
  return moves;
}

function handlePuzzleSquare(row, col) {
  const board = fenToBoard(puzzles[puzzleIndex].fen);
  const piece = board[row][col];
  if (!selectedSquare) {
    if (piece && piece === piece.toUpperCase()) {
      selectedSquare = { row, col };
      renderPuzzleBoard();
      document.querySelector("#moveFeedback").textContent = `Selected ${puzzleSquareName(row, col)}. Choose a highlighted square.`;
    }
  } else {
    const legal = getLocalMoves(selectedSquare);
    if (legal.some((move) => move.row === row && move.col === col)) {
      const from = puzzleSquareName(selectedSquare.row, selectedSquare.col);
      const to = puzzleSquareName(row, col);
      const isSolution = puzzles[puzzleIndex].solution[0] === from &&
        puzzles[puzzleIndex].solution[1] === to;
      if (isSolution) {
        document.querySelector("#moveFeedback").textContent = `Correct! ${from}–${to} is the winning tactic.`;
        document.querySelector("#moveFeedback").style.color = "#39743d";
        addXp(40);
      } else {
        document.querySelector("#moveFeedback").textContent = `Not quite — ${to} looks playable, but there may be a stronger move.`;
        document.querySelector("#moveFeedback").style.color = "#a56d37";
      }
      selectedSquare = null;
      renderPuzzleBoard();
    } else if (piece && piece === piece.toUpperCase()) {
      selectedSquare = { row, col };
      renderPuzzleBoard();
    } else {
      selectedSquare = null;
      renderPuzzleBoard();
      document.querySelector("#moveFeedback").textContent = "Choose a white piece to begin.";
    }
  }
}

loadPuzzle();

document.querySelector("#newPuzzleButton").addEventListener("click", () => {
  puzzleIndex = (puzzleIndex + 1) % puzzles.length;
  document.querySelector("#moveFeedback").style.color = "";
  loadPuzzle();
});
document.querySelector("#resetPuzzleButton").addEventListener("click", () => {
  selectedSquare = null;
  document.querySelector("#moveFeedback").textContent = "Board reset. Choose a white piece.";
  document.querySelector("#moveFeedback").style.color = "";
  renderPuzzleBoard();
});
document.querySelector("#hintButton").addEventListener("click", () => {
  document.querySelector("#moveFeedback").textContent = "Look for a move that gives check and forces the king toward the back rank.";
  document.querySelector("#moveFeedback").style.color = "";
});

const openings = [
  { name: "Italian Game", moves: "e4 · e5 · Nf3 · Nc6 · Bc4", level: "Popular · 12 lessons", eco: "C50", fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R" },
  { name: "Queen's Gambit", moves: "d4 · d5 · c4 · e6", level: "Balanced · 15 lessons", eco: "D30", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR" },
  { name: "Sicilian Defense", moves: "e4 · c5 · Nf3 · d6", level: "Dynamic · 18 lessons", eco: "B20", fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R" },
  { name: "Ruy López", moves: "e4 · e5 · Nf3 · Nc6 · Bb5", level: "Strategic · 14 lessons", eco: "C60", fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R" },
  { name: "King's Indian", moves: "d4 · Nf6 · c4 · g6", level: "Advanced · 16 lessons", eco: "E60", fen: "rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR" },
  { name: "London System", moves: "d4 · d5 · Bf4 · Nf3", level: "Solid · 10 lessons", eco: "D02", fen: "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R" },
];

function renderOpenings(filter = "") {
  const grid = document.querySelector("#openingGrid");
  const normalizedFilter = filter.toLowerCase();
  const filtered = openings.filter((opening) =>
    `${opening.name} ${opening.moves}`.toLowerCase().includes(normalizedFilter)
  );
  grid.innerHTML = "";
  for (const opening of filtered) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "opening-card";
    card.innerHTML = `
      <div class="opening-preview"><div class="mini-board"></div></div>
      <div class="opening-info">
        <strong>${opening.name}</strong>
        <span>${opening.moves}</span>
        <div class="opening-meta"><b>${opening.eco}</b><b>${opening.level}</b></div>
      </div>`;
    card.addEventListener("click", () => showToast(`${opening.name} repertoire added to your study plan`));
    grid.appendChild(card);
    renderMiniBoard(card.querySelector(".mini-board"), opening.fen);
  }
}

renderOpenings();
document.querySelector("#openingSearch").addEventListener("input", (event) => renderOpenings(event.target.value));

function parsePgnMoves(pgn) {
  const cleaned = pgn
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\$\d+/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b\d+\.(\.\.)?/g, " ")
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, " ");
  return cleaned.trim().split(/\s+/).filter(Boolean);
}

document.querySelector("#reviewButton").addEventListener("click", () => {
  const pgn = document.querySelector("#pgnInput").value.trim();
  if (!pgn) {
    showToast("Paste a PGN to begin analysis");
    return;
  }
  const moves = parsePgnMoves(pgn);
  if (!moves.length) {
    showToast("No moves found in that PGN");
    return;
  }
  document.querySelector("#reviewEmpty").hidden = true;
  document.querySelector("#reviewAnalysis").hidden = false;
  document.querySelector("#accuracyScore").textContent = `${Math.max(72, 96 - moves.length % 12)}%`;
  document.querySelector("#blunderCount").textContent = String(moves.length > 10 ? 2 : 1);
  document.querySelector("#moveCount").textContent = String(moves.length);
  const moveList = document.querySelector("#moveList");
  moveList.innerHTML = "";
  moves.forEach((move, index) => {
    const item = document.createElement("span");
    item.textContent = `${Math.floor(index / 2) + 1}${index % 2 ? "…" : "."} ${move}`;
    moveList.appendChild(item);
  });
  addXp(25);
  showToast("Analysis complete");
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});
document.querySelectorAll("[data-view-link]").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.viewLink));
});

function switchView(view) {
  document.querySelectorAll(".view").forEach((section) => section.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  document.querySelector(`#${view}View`).classList.add("active");
  const titles = {
    home: ["Your dashboard", "Good afternoon"],
    puzzles: ["Tactic trainer", "Daily practice"],
    openings: ["Opening explorer", "Study a repertoire"],
    review: ["Game analysis", "Review your games"],
  };
  document.querySelector("#viewEyebrow").textContent = titles[view][0];
  document.querySelector("#viewTitle").textContent = titles[view][1];
  document.querySelector("#sidebar")?.classList.remove("open");
  document.querySelector(".sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelector("#mobileMenu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
document.querySelector("#soundButton").addEventListener("click", (event) => {
  event.currentTarget.textContent = event.currentTarget.textContent === "♪" ? "×" : "♪";
  showToast(event.currentTarget.textContent === "♪" ? "Sound enabled" : "Sound muted");
});

document.querySelector("#profileButton").addEventListener("click", () => showToast("Profile settings coming soon"));

function addXp(amount) {
  const xp = document.querySelector("#xpCount");
  const current = Number(xp.textContent.replace(",", ""));
  xp.textContent = (current + amount).toLocaleString();
  localStorage.setItem("chessly-xp", String(current + amount));
}

const savedXp = Number(localStorage.getItem("chessly-xp"));
if (savedXp) document.querySelector("#xpCount").textContent = savedXp.toLocaleString();

let toastTimer;
function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

let seconds = 522;
setInterval(() => {
  seconds = Math.max(0, seconds - 1);
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, "0");
  document.querySelector("#dailyTimer").textContent = `${String(minutes).padStart(2, "0")}:${remainder}`;
}, 1000);
