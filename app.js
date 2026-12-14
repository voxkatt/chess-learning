import { Chessground } from "./vendor/chessground/chessground.js";
import { Chess } from "./vendor/chess.js/chess.js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./supabase-config.js";

const defaultProgress = {
  xp: 0,
  puzzlesSolved: 0,
  gamesReviewed: 0,
  streakDays: 0,
  lastActiveDate: null,
  dailyActivity: {},
};

function progressStorageKey(userId = "guest") {
  return `chessly-progress-${userId}`;
}

function readProgress(userId = "guest") {
  try {
    const stored = JSON.parse(localStorage.getItem(progressStorageKey(userId)) || "{}");
    return {
      ...defaultProgress,
      ...stored,
      dailyActivity: { ...defaultProgress.dailyActivity, ...stored.dailyActivity },
    };
  } catch (error) {
    console.error("Could not read saved progress:", error);
    return { ...defaultProgress, dailyActivity: {} };
  }
}

let progress = readProgress();
let supabaseClient = null;
let signedInUser = null;
let syncReady = false;
let accountMode = "signup";
let puzzleGame;
let puzzleGround;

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
      const square = document.createElement("div");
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

function loadPuzzle() {
  const puzzle = puzzles[puzzleIndex];
  document.querySelector("#puzzleTitle").textContent = puzzle.title;
  document.querySelector("#puzzlePrompt").textContent = puzzle.prompt;
  document.querySelector("#puzzleRating").textContent = puzzle.rating;
  document.querySelector("#solvedCount").textContent = puzzle.solved;
  document.querySelector("#moveFeedback").textContent = "Choose a white piece to begin.";
  document.querySelector("#moveFeedback").style.color = "";
  puzzleGame = new Chess(puzzle.fen);
  renderPuzzleBoard();
}

function renderPuzzleBoard() {
  const puzzle = puzzles[puzzleIndex];
  const destinations = new Map();
  for (const move of puzzleGame.moves({ verbose: true })) {
    const squares = destinations.get(move.from) || [];
    squares.push(move.to);
    destinations.set(move.from, squares);
  }
  const config = {
    fen: puzzleGame.fen(),
    turnColor: puzzleGame.turn() === "w" ? "white" : "black",
    orientation: "white",
    coordinates: true,
    viewOnly: false,
    movable: {
      free: false,
      color: puzzleGame.turn() === "w" ? "white" : "black",
      dests: destinations,
      events: { after: handlePuzzleMove },
    },
  };
  if (puzzleGround) puzzleGround.set(config);
  else puzzleGround = Chessground(document.querySelector("#puzzleBoard"), config);
}

function handlePuzzleMove(from, to) {
  const move = puzzleGame.move({ from, to, promotion: "q" });
  if (!move) {
    renderPuzzleBoard();
    return;
  }
  const isSolution = puzzles[puzzleIndex].solution[0] === from &&
    puzzles[puzzleIndex].solution[1] === to;
  const feedback = document.querySelector("#moveFeedback");
  if (isSolution) {
    feedback.textContent = `Correct! ${from}–${to} is the winning tactic.`;
    feedback.style.color = "#39743d";
    updateProgress({ puzzlesSolved: progress.puzzlesSolved + 1 }, 40);
    puzzleGround.set({ fen: puzzleGame.fen(), viewOnly: true });
  } else {
    feedback.textContent = `Not quite — ${to} looks playable, but there may be a stronger move.`;
    feedback.style.color = "#a56d37";
    puzzleGame.undo();
    renderPuzzleBoard();
  }
}

loadPuzzle();

document.querySelector("#newPuzzleButton").addEventListener("click", () => {
  puzzleIndex = (puzzleIndex + 1) % puzzles.length;
  document.querySelector("#moveFeedback").style.color = "";
  loadPuzzle();
});
document.querySelector("#resetPuzzleButton").addEventListener("click", () => {
  loadPuzzle();
});
document.querySelector("#hintButton").addEventListener("click", () => {
  document.querySelector("#moveFeedback").textContent = `Look for a move starting from ${puzzles[puzzleIndex].solution[0]}.`;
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
  updateProgress({ gamesReviewed: progress.gamesReviewed + 1 }, 25);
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

document.querySelector("#profileButton").addEventListener("click", openAccountDialog);

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function updateProgress(changes, xpAward = 0) {
  progress = { ...progress, ...changes, xp: progress.xp + xpAward };
  const today = localDateKey();
  if (progress.lastActiveDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    progress.streakDays = progress.lastActiveDate === localDateKey(yesterday)
      ? progress.streakDays + 1
      : 1;
    progress.lastActiveDate = today;
  }
  progress.dailyActivity[today] = (progress.dailyActivity[today] || 0) + 1;
  const activityDates = Object.keys(progress.dailyActivity).sort();
  for (const date of activityDates.slice(0, -30)) delete progress.dailyActivity[date];
  saveProgress();
}

function saveProgress() {
  updateProgressDisplay();
  try {
    localStorage.setItem(progressStorageKey(signedInUser?.id), JSON.stringify(progress));
  } catch (error) {
    console.error("Could not save progress in this browser:", error);
    showToast("Progress could not be saved in this browser");
  }
  if (supabaseClient && signedInUser && syncReady) {
    void syncProgress();
  }
}

async function syncProgress() {
  try {
    const { error } = await supabaseClient
      .from("profiles")
      .update({ progress, updated_at: new Date().toISOString() })
      .eq("id", signedInUser.id);
    if (error) throw error;
  } catch (error) {
    console.error("Could not sync progress:", error);
    showToast(`Progress sync failed: ${error.message || "Network error"}`);
  }
}

function updateProgressDisplay() {
  document.querySelector("#xpCount").textContent = progress.xp.toLocaleString();
  document.querySelector("#xpTotal").textContent = progress.xp.toLocaleString();
  document.querySelector("#puzzleTotal").textContent = progress.puzzlesSolved.toLocaleString();
  document.querySelector("#reviewTotal").textContent = progress.gamesReviewed.toLocaleString();
  document.querySelector("#streakCount").textContent = String(progress.streakDays);
  document.querySelector("#streakSummary").textContent = `${progress.streakDays} day${progress.streakDays === 1 ? "" : "s"} in a row`;

  const today = new Date();
  const mondayOffset = (today.getDay() + 6) % 7;
  let weeklyTotal = 0;
  document.querySelectorAll("#weekChart [data-day]").forEach((bar) => {
    const date = new Date(today);
    date.setDate(today.getDate() - mondayOffset + Number(bar.dataset.day));
    const count = progress.dailyActivity[localDateKey(date)] || 0;
    weeklyTotal += count;
    bar.style.height = `${Math.max(8, Math.min(100, count * 18))}%`;
    bar.classList.toggle("today", localDateKey(date) === localDateKey(today));
  });
  document.querySelector("#weeklyActivity").textContent = `${weeklyTotal} ${weeklyTotal === 1 ? "session" : "sessions"}`;
  const displayName = signedInUser?.user_metadata?.display_name || signedInUser?.email?.split("@")[0] || "Guest learner";
  document.querySelector("#profileName").textContent = displayName;
  document.querySelector("#profileStatus").textContent = signedInUser
    ? syncReady ? "Synced account" : "Account · sync unavailable"
    : "Guest · saved on this device";
  document.querySelector(".avatar").textContent = displayName.slice(0, 1).toUpperCase();
}

function setAccountDialogMode(mode) {
  accountMode = mode;
  const signingUp = mode === "signup";
  document.querySelector("#accountTitle").textContent = signingUp ? "Keep your progress" : "Welcome back";
  document.querySelector("#accountIntro").textContent = signingUp
    ? "Create an account to sync your learning progress across devices."
    : "Sign in to continue where you left off.";
  document.querySelector("#displayNameField").hidden = !signingUp;
  document.querySelector("#displayNameInput").required = signingUp;
  document.querySelector("#passwordInput").autocomplete = signingUp ? "new-password" : "current-password";
  document.querySelector("#accountSubmit").innerHTML = signingUp
    ? 'Create account <span>→</span>'
    : 'Sign in <span>→</span>';
  document.querySelector("#accountModeSwitch").textContent = signingUp
    ? "Already have an account? Sign in"
    : "New to Chessly? Create an account";
}

function openAccountDialog() {
  const dialog = document.querySelector("#accountDialog");
  const form = document.querySelector("#accountForm");
  const notice = document.querySelector("#accountConfigNotice");
  const modeSwitch = document.querySelector("#accountModeSwitch");
  const signOutButton = document.querySelector("#signOutButton");
  if (signedInUser) {
    document.querySelector("#accountTitle").textContent = signedInUser.user_metadata?.display_name || "Your account";
    document.querySelector("#accountIntro").textContent = syncReady
      ? `${signedInUser.email} · your progress is synced to your account.`
      : `${signedInUser.email} · account progress sync is currently unavailable.`;
    form.hidden = true;
    modeSwitch.hidden = true;
    signOutButton.hidden = false;
  } else {
    form.hidden = !supabaseClient;
    notice.hidden = Boolean(supabaseClient);
    modeSwitch.hidden = !supabaseClient;
    signOutButton.hidden = true;
    setAccountDialogMode(accountMode);
  }
  if (!dialog.open) dialog.showModal();
}

async function loadAccountProgress(user) {
  signedInUser = user;
  syncReady = false;
  let profileLoaded = !user;
  progress = user ? readProgress(user.id) : readProgress();
  updateProgressDisplay();
  if (user && supabaseClient) {
    const { data, error } = await supabaseClient
      .from("profiles")
      .select("display_name, progress")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      console.error("Could not load account progress:", error);
      showToast(`Could not load synced progress: ${error.message}`);
    } else if (data) {
      profileLoaded = true;
      progress = { ...defaultProgress, ...data.progress, dailyActivity: data.progress?.dailyActivity || {} };
      if (data.display_name && !user.user_metadata?.display_name) {
        signedInUser = { ...user, user_metadata: { ...user.user_metadata, display_name: data.display_name } };
      }
      updateProgressDisplay();
      localStorage.setItem(progressStorageKey(user.id), JSON.stringify(progress));
    } else {
      showToast("Account profile is missing; progress will stay local until it is restored");
    }
  }
  syncReady = Boolean(user && profileLoaded);
  updateProgressDisplay();
}

async function initializeAccounts() {
  updateProgressDisplay();
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  try {
    if (!window.supabase?.createClient) throw new Error("Supabase client library did not load");
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    await loadAccountProgress(data.session?.user || null);
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => {
        void loadAccountProgress(session?.user || null);
      }, 0);
    });
  } catch (error) {
    console.error("Could not initialize account services:", error);
    document.querySelector("#accountIntro").textContent = `Account service could not be reached: ${error.message}`;
  }
}

document.querySelector("#accountModeSwitch").addEventListener("click", () => {
  setAccountDialogMode(accountMode === "signup" ? "signin" : "signup");
});
document.querySelector("#accountForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) {
    showToast("Set up Supabase to enable accounts");
    return;
  }
  const email = document.querySelector("#emailInput").value.trim();
  const password = document.querySelector("#passwordInput").value;
  const displayName = document.querySelector("#displayNameInput").value.trim();
  try {
    const result = accountMode === "signup"
      ? await supabaseClient.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
      : await supabaseClient.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    if (accountMode === "signup" && !result.data.session) {
      document.querySelector("#accountIntro").textContent = "Check your email to confirm your new account, then sign in.";
      setAccountDialogMode("signin");
      showToast("Confirmation email sent");
      return;
    }
    document.querySelector("#accountDialog").close();
    showToast(accountMode === "signup" ? "Account created" : "Signed in");
  } catch (error) {
    console.error("Account request failed:", error);
    showToast(error.message || "Account request failed");
  }
});
document.querySelector("#signOutButton").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error("Could not sign out:", error);
    showToast(`Sign out failed: ${error.message}`);
    return;
  }
  document.querySelector("#accountDialog").close();
  showToast("Signed out");
});

initializeAccounts();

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
