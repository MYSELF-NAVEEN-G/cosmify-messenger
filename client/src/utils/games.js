const TTT_WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

const MEMORY_EMOJIS = ['⚡', '🔥', '🚀', '🐉', '🎮', '🌟'];

export const HANGMAN_WORDS = [
  'PIKACHU',
  'OMNITRIX',
  'DORAEMON',
  'SHINCHAN',
  'DRACONIUM',
  'NARUTO',
  'RASENGAN',
  'COSMIFY',
  'SUPERSAIYAN',
  'SPIDERMAN',
  'STARLIGHT',
  'GALAXY'
];

export const TOD_PROMPTS = {
  truth: [
    'Who was your favorite cartoon hero growing up?',
    'What is the funniest text you accidentally sent to the wrong chat?',
    'If you could have one Doraemon gadget for a week, which one would you pick?',
    'What song do you secretly replay on repeat?',
    'Which friend in this app texts back the fastest?'
  ],
  dare: [
    'Send a Doodle drawing of a Pikachu or alien in 20 seconds!',
    'Reply to your next 3 messages using ONLY emojis or stickers!',
    'Set your Vibe badge to "🎮 Gaming" for the next hour!',
    'Send a Ghost 10s secret compliment right now!',
    'Challenge a friend to Math Blitz right now!'
  ]
};

const EMOJI_QUIZ_POOL = [
  { clues: '⚡ 🐭 🔴', answer: 'Pikachu', options: ['Pikachu', 'Charmander', 'Gengar', 'Raichu'] },
  { clues: '⌚ 👽 🔟', answer: 'Ben 10', options: ['Ben 10', 'Generator Rex', 'Danny Phantom', 'Iron Man'] },
  { clues: '🤖 🐱 🔔', answer: 'Doraemon', options: ['Doraemon', 'Nobita', 'Astro Boy', 'Baymax'] },
  { clues: '🖍️ 👦 🍫', answer: 'Shinchan', options: ['Shinchan', 'Doraemon', 'Chhota Bheem', 'Gumball'] },
  { clues: '🍥 🦊 ⚡', answer: 'Naruto', options: ['Naruto', 'Sasuke', 'Luffy', 'Ichigo'] },
  { clues: '🐉 🟠 ⭐', answer: 'Dragon Ball Z', options: ['Dragon Ball Z', 'One Piece', 'Bleach', 'Pokémon'] },
  { clues: '🕷️ 🕸️ 🏙️', answer: 'Spider-Man', options: ['Spider-Man', 'Batman', 'Deadpool', 'Venom'] },
  { clues: '🏴‍☠️ 👒 ⛵', answer: 'One Piece', options: ['One Piece', 'Fairy Tail', 'Black Clover', 'Attack on Titan'] }
];

const WYR_POOL = [
  {
    a: 'Own a real Ben 10 Omnitrix ⌚',
    b: 'Own Doraemon’s 4D Pocket 🔔'
  },
  {
    a: 'Master Super Saiyan Aura ⚡',
    b: 'Command a Dragon from Dragon Booster 🐉'
  },
  {
    a: 'Never lose a multiplayer game 🎮',
    b: 'Read any friend’s Ghost message twice 👻'
  },
  {
    a: 'Live in the Pokémon World 🌍',
    b: 'Swing through Spider-Verse NYC 🕸️'
  },
  {
    a: 'Unlimited Chocobi snacks forever 🍫',
    b: 'Anywhere Door to travel instantly 🚪'
  }
];

const buildMemoryDeck = () => {
  const deck = [...MEMORY_EMOJIS, ...MEMORY_EMOJIS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const buildQuizRound = () => {
  const q = EMOJI_QUIZ_POOL[Math.floor(Math.random() * EMOJI_QUIZ_POOL.length)];
  return {
    clues: q.clues,
    answer: q.answer,
    options: shuffleArray(q.options),
    winner: null,
    winnerName: null,
    wrongBy: []
  };
};

const buildMathRound = (prevScores = {}, prevNames = {}) => {
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a;
  let b;
  let ans;
  if (op === '+') {
    a = 12 + Math.floor(Math.random() * 45);
    b = 11 + Math.floor(Math.random() * 45);
    ans = a + b;
  } else if (op === '-') {
    a = 35 + Math.floor(Math.random() * 55);
    b = 10 + Math.floor(Math.random() * 30);
    ans = a - b;
  } else {
    a = 4 + Math.floor(Math.random() * 9);
    b = 3 + Math.floor(Math.random() * 9);
    ans = a * b;
  }

  const wrongs = new Set();
  while (wrongs.size < 3) {
    const delta = (Math.floor(Math.random() * 11) - 5) || 3;
    const candidate = ans + delta;
    if (candidate !== ans && candidate > 0) wrongs.add(candidate);
  }

  return {
    question: `${a} ${op} ${b} = ?`,
    answer: ans,
    options: shuffleArray([ans, ...wrongs]),
    winner: null,
    winnerName: null,
    scores: prevScores,
    names: prevNames
  };
};

const buildWyrRound = () => {
  const picked = WYR_POOL[Math.floor(Math.random() * WYR_POOL.length)];
  return {
    a: picked.a,
    b: picked.b,
    votesA: [],
    votesB: []
  };
};

export const ARCADE_GAMES = [
  { id: 'quiz', title: 'Emoji Quiz', desc: 'Guess anime & heroes from clues', badge: 'Trivia' },
  { id: 'math', title: 'Math Blitz', desc: 'Fastest brain wins the point', badge: 'Speed' },
  { id: 'wyr', title: 'Would You Rather', desc: 'Vote & debate fun dilemmas', badge: 'Social' },
  { id: 'guess', title: 'Number Hunt', desc: 'Crack the secret 1–50 code', badge: 'Logic' },
  { id: 'ttt', title: 'Tic-Tac-Toe', desc: 'Classic 3×3 X & O duel', badge: '2 Players' },
  { id: 'rps', title: 'RPS Clash', desc: 'Secret rock-paper-scissors', badge: 'Quick Clash' },
  { id: 'memory', title: 'Memory Flip', desc: 'Match cosmic emoji pairs', badge: 'Brain' },
  { id: 'hangman', title: 'Word Guess', desc: 'Crack anime & hero words', badge: 'Puzzle' },
  { id: 'tod', title: 'Truth or Dare', desc: 'Draw fun party challenges', badge: 'Party' }
];

export const createGamePayload = (gameType, user, opts = {}) => {
  const uid = user?._id || 'anon';
  const username = user?.username || 'Player 1';

  switch (gameType) {
    case 'quiz':
      return {
        gamePayload: { type: 'quiz', ...buildQuizRound(), scores: { [uid]: 0 }, names: { [uid]: username } },
        previewLabel: '🧩 Emoji Quiz Challenge'
      };
    case 'math':
      return {
        gamePayload: { type: 'math', ...buildMathRound({ [uid]: 0 }, { [uid]: username }) },
        previewLabel: '⚡ Math Blitz Duel'
      };
    case 'wyr':
      return {
        gamePayload: { type: 'wyr', ...buildWyrRound() },
        previewLabel: '🤔 Would You Rather?'
      };
    case 'guess':
      return {
        gamePayload: {
          type: 'guess',
          secret: 1 + Math.floor(Math.random() * 50),
          min: 1,
          max: 50,
          history: [],
          winner: null,
          winnerName: null
        },
        previewLabel: '🔢 Number Hunt (1–50)'
      };
    case 'ttt':
      return {
        gamePayload: {
          type: 'ttt',
          board: Array(9).fill(''),
          players: { X: uid },
          turnSymbol: 'O',
          turnUid: null,
          winner: null,
          winnerSymbol: null,
          winLine: null,
          isDraw: false
        },
        previewLabel: '🎮 Tic-Tac-Toe Duel'
      };
    case 'memory':
      return {
        gamePayload: {
          type: 'memory',
          cards: buildMemoryDeck(),
          matched: [],
          flipped: [],
          scores: { [uid]: 0 },
          names: { [uid]: username },
          winner: null,
          winnerName: null,
          isDraw: false
        },
        previewLabel: '🎴 Cosmic Memory Flip'
      };
    case 'hangman': {
      const picked =
        opts.customWord && opts.customWord.length >= 3
          ? opts.customWord
          : HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
      return {
        gamePayload: {
          type: 'hangman',
          word: picked,
          guessed: [],
          wrongCount: 0,
          winner: null,
          isDraw: false
        },
        previewLabel: '🔤 Word Guess Duel'
      };
    }
    case 'tod':
      return {
        gamePayload: {
          type: 'tod',
          mode: null,
          prompt: null,
          pickerName: null
        },
        previewLabel: '🔥 Truth or Dare'
      };
    case 'rps':
    default:
      return {
        gamePayload: {
          type: 'rps',
          choices: {},
          names: { [uid]: username },
          winner: null,
          winnerName: null,
          isDraw: false
        },
        previewLabel: '✊✋✌️ Rock Paper Scissors'
      };
  }
};

export const applyGameMove = (game, payload, user) => {
  if (!game || !user?._id) return null;
  const uid = user._id;
  const username = user.username || 'Player';

  if (game.type === 'ttt') {
    if (payload.rematch) return createGamePayload('ttt', user).gamePayload;
    if (game.winner || game.isDraw) return null;
    const idx = payload.index;
    const board = [...(game.board || Array(9).fill(''))];
    if (board[idx]) return null;

    const players = { ...(game.players || {}) };
    let mySymbol = null;
    if (players.X === uid) mySymbol = 'X';
    else if (players.O === uid) mySymbol = 'O';
    else if (!players.O) {
      players.O = uid;
      mySymbol = 'O';
    } else return null;

    const isEmptyBoard = board.every((c) => !c);
    const expectedSymbol = isEmptyBoard ? mySymbol : (game.turnSymbol || 'X');
    if (!isEmptyBoard && mySymbol !== expectedSymbol) return null;

    board[idx] = mySymbol;
    let winLine = null;
    for (const line of TTT_WIN_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        winLine = line;
        break;
      }
    }
    const isDraw = !winLine && board.every(Boolean);
    const nextSymbol = mySymbol === 'X' ? 'O' : 'X';
    return {
      ...game,
      board,
      players,
      turnSymbol: nextSymbol,
      turnUid: players[nextSymbol] || null,
      winner: winLine ? uid : null,
      winnerSymbol: winLine ? mySymbol : null,
      winLine,
      isDraw
    };
  }

  if (game.type === 'rps') {
    if (payload.rematch) return createGamePayload('rps', user).gamePayload;
    const move = payload.rpsMove;
    if (!move) return null;
    const choices = { ...(game.choices || {}) };
    const names = { ...(game.names || {}), [uid]: username };
    if (choices[uid] || Object.keys(choices).length >= 2) return null;
    choices[uid] = move;

    const entries = Object.entries(choices);
    let winner = null;
    let winnerName = null;
    let isDraw = false;
    if (entries.length >= 2) {
      const [[u1, m1], [u2, m2]] = entries;
      if (m1 === m2) isDraw = true;
      else if (
        (m1 === 'rock' && m2 === 'scissors') ||
        (m1 === 'paper' && m2 === 'rock') ||
        (m1 === 'scissors' && m2 === 'paper')
      ) {
        winner = u1;
        winnerName = names[u1] || 'Player 1';
      } else {
        winner = u2;
        winnerName = names[u2] || 'Player 2';
      }
    }
    return { ...game, choices, names, winner, winnerName, isDraw };
  }

  if (game.type === 'memory') {
    if (payload.rematch) return createGamePayload('memory', user).gamePayload;
    if (game.winner || game.isDraw || typeof payload.cardIndex !== 'number') return null;
    const cards = game.cards || [];
    const matched = [...(game.matched || [])];
    let flipped = [...(game.flipped || [])];
    const scores = { ...(game.scores || {}), [uid]: game.scores?.[uid] || 0 };
    const names = { ...(game.names || {}), [uid]: username };

    if (matched.includes(payload.cardIndex)) return null;
    if (flipped.length >= 2) flipped = [];
    if (flipped.includes(payload.cardIndex)) return null;
    flipped.push(payload.cardIndex);

    if (flipped.length === 2) {
      const [a, b] = flipped;
      if (cards[a] && cards[a] === cards[b]) {
        matched.push(a, b);
        flipped = [];
        scores[uid] = (scores[uid] || 0) + 1;
      }
    }

    let winner = null;
    let winnerName = null;
    let isDraw = false;
    if (matched.length >= cards.length && cards.length > 0) {
      const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
      if (sorted.length >= 2 && sorted[0][1] === sorted[1][1]) isDraw = true;
      else if (sorted.length > 0) {
        winner = sorted[0][0];
        winnerName = names[winner] || 'Player';
      }
    }
    return { ...game, matched, flipped, scores, names, winner, winnerName, isDraw };
  }

  if (game.type === 'hangman') {
    if (payload.rematch) return createGamePayload('hangman', user).gamePayload;
    const letter = payload.letter;
    if (!letter) return null;
    const word = game.word || 'COSMIFY';
    const guessed = [...(game.guessed || [])];
    if (guessed.includes(letter)) return null;
    guessed.push(letter);
    const wrongCount = (game.wrongCount || 0) + (word.includes(letter) ? 0 : 1);
    const solved = word.split('').every((ch) => guessed.includes(ch));
    return { ...game, guessed, wrongCount, winner: solved ? uid : null, isDraw: false };
  }

  if (game.type === 'tod' && payload.drawMode) {
    const pool = TOD_PROMPTS[payload.drawMode] || TOD_PROMPTS.truth;
    const prompt = pool[Math.floor(Math.random() * pool.length)];
    return { ...game, mode: payload.drawMode, prompt, pickerName: username };
  }

  if (game.type === 'quiz') {
    if (payload.rematch) {
      return {
        ...game,
        ...buildQuizRound(),
        scores: game.scores || { [uid]: 0 },
        names: { ...(game.names || {}), [uid]: username }
      };
    }
    if (game.winner || !payload.option) return null;
    const scores = { ...(game.scores || {}), [uid]: game.scores?.[uid] || 0 };
    const names = { ...(game.names || {}), [uid]: username };
    if (payload.option === game.answer) {
      scores[uid] = (scores[uid] || 0) + 1;
      return { ...game, scores, names, winner: uid, winnerName: username };
    }
    const wrongBy = [...new Set([...(game.wrongBy || []), `${uid}:${payload.option}`])];
    return { ...game, scores, names, wrongBy };
  }

  if (game.type === 'math') {
    if (payload.rematch) {
      return {
        type: 'math',
        ...buildMathRound(game.scores || { [uid]: 0 }, { ...(game.names || {}), [uid]: username })
      };
    }
    if (game.winner || payload.mathOption === undefined) return null;
    const scores = { ...(game.scores || {}), [uid]: game.scores?.[uid] || 0 };
    const names = { ...(game.names || {}), [uid]: username };
    if (Number(payload.mathOption) === Number(game.answer)) {
      scores[uid] = (scores[uid] || 0) + 1;
      return { ...game, scores, names, winner: uid, winnerName: username };
    }
    return null;
  }

  if (game.type === 'wyr') {
    if (payload.rematch) return { type: 'wyr', ...buildWyrRound() };
    if (!payload.wyrChoice) return null;
    const votesA = (game.votesA || []).filter((id) => id !== uid);
    const votesB = (game.votesB || []).filter((id) => id !== uid);
    if (payload.wyrChoice === 'a') votesA.push(uid);
    else votesB.push(uid);
    return { ...game, votesA, votesB };
  }

  if (game.type === 'guess') {
    if (payload.rematch) return createGamePayload('guess', user).gamePayload;
    if (game.winner) return null;
    const num = Number(payload.guessNum);
    if (!Number.isFinite(num) || num < 1 || num > 50) return null;
    const hint = num === game.secret ? '🎯 Exact!' : num < game.secret ? '🔼 Higher' : '🔽 Lower';
    const nextMin = num < game.secret ? Math.max(game.min || 1, num + 1) : (game.min || 1);
    const nextMax = num > game.secret ? Math.min(game.max || 50, num - 1) : (game.max || 50);
    const history = [...(game.history || []).slice(-5), { uid, name: username, num, hint }];
    return {
      ...game,
      min: nextMin,
      max: nextMax,
      history,
      winner: num === game.secret ? uid : null,
      winnerName: num === game.secret ? username : null
    };
  }

  return null;
};
