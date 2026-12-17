// POKERTEN Five-O. Keep authoritative game objects on the server, expose only view().
(function (factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.PTFiveRules = factory();
})(function () {
  'use strict';
  const faces = '23456789TJQKA';
  const cards52 = [...faces].flatMap(face => [...'shdc'].map(suit => face + suit));
  const cards54 = cards52.concat('X1', 'X2');
  const columns = [0, 1, 2, 3, 4];
  const names = [
    'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight',
    'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'
  ];
  const isSeat = seat => seat === 0 || seat === 1;

  function randomBelow(n) {
    const rng = globalThis.crypto || require('node:crypto').webcrypto;
    const limit = 0x100000000 - (0x100000000 % n);
    const buf = new Uint32Array(1);
    do { rng.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function shuffled(jokers) {
    const cards = (jokers ? cards54 : cards52).slice();
    for (let i = cards.length - 1; i > 0; --i) {
      const j = randomBelow(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }

  // A category followed by up to five base-15 rank digits compares lexicographically.
  function strength(category, kickers) {
    let value = category;
    for (let i = 0; i < 5; i++) value = value * 15 + (kickers[i] || 0);
    return { category, name: names[category], kickers, value };
  }

  function natural(cards) {
    const counts = new Map();
    for (const card of cards) {
      const face = faces.indexOf(card[0]) + 2;
      counts.set(face, (counts.get(face) || 0) + 1);
    }
    const ranks = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || b - a);
    const top = counts.get(ranks[0]);
    const second = counts.get(ranks[1]);
    if (top === 4) return strength(7, ranks);
    if (top === 3) return strength(second === 2 ? 6 : 3, ranks);
    if (top === 2) return strength(second === 2 ? 2 : 1, ranks);
    const flush = cards.every(card => card[1] === cards[0][1]);
    const high = ranks[0] - ranks[4] === 4 ? ranks[0] :
      ranks[0] === 14 && ranks[1] === 5 ? 5 : 0;
    if (!high) return strength(flush ? 5 : 0, ranks);
    return strength(flush ? (high === 14 ? 9 : 8) : 4, [high]);
  }

  function rank(cards) {
    if (!Array.isArray(cards) || cards.length !== 5 || new Set(cards).size !== 5 ||
        !cards.every(card => cards54.includes(card))) throw new Error('Invalid five-card hand');
    const hand = cards.filter(card => card[0] !== 'X');
    if (hand.length === 5) return natural(hand);
    // Each wild card must stand for a distinct real card within this column.
    // There are only four suits, so even two wild cards cannot make five of a kind.
    const choices = cards52.filter(card => !hand.includes(card));
    let best;
    function substitute(start) {
      if (hand.length === 5) {
        const candidate = natural(hand);
        if (!best || candidate.value > best.value) best = candidate;
        return;
      }
      for (let i = start; i < choices.length; ++i) {
        hand.push(choices[i]);
        substitute(i + 1);
        hand.pop();
      }
    }
    substitute(0);
    return best;
  }

  function compare(a, b) {
    return Math.sign(rank(a).value - rank(b).value);
  }

  function deal(game, starter) {
    const deck = shuffled(game.options.jokers);
    const boards = [0, 1].map(() => ({ cards: Array(25).fill(null) }));
    for (const col of columns) {
      boards[starter].cards[col] = deck.pop();
      boards[1 - starter].cards[col] = deck.pop();
    }
    return Object.assign(game, {
      phase: 'play', starter, turn: starter, row: 2, moves: 0, boards, deck,
      draw: deck.pop(), result: null, winner: null, votes: [null, null]
    });
  }

  function newGame(options = {}) {
    const { jokers = false, doubleHidden = false, bestOf = 1 } = options;
    if (typeof jokers !== 'boolean' || typeof doubleHidden !== 'boolean' ||
        (bestOf !== 1 && bestOf !== 3)) throw new Error('Invalid Five-O options');
    return deal({
      options: { jokers, doubleHidden, bestOf }, round: 1, match: 1, score: [0, 0]
    }, randomBelow(2));
  }

  function legal(game, seat) {
    if (!isSeat(seat) || game.phase !== 'play' || game.turn !== seat) return [];
    return columns.filter(col => game.boards[seat].cards[(game.row - 1) * 5 + col] === null);
  }

  function showdown(game) {
    const wins = [0, 0];
    const results = columns.map(col => {
      const [a, b] = game.boards.map(board => rank(columns.map(i => board.cards[i * 5 + col])));
      const winner = a.value === b.value ? null : a.value > b.value ? 0 : 1;
      if (winner !== null) wins[winner]++;
      return { winner, names: [a.name, b.name] };
    });
    const winner = wins[0] === wins[1] ? null : wins[0] > wins[1] ? 0 : 1;
    game.result = { wins, winner, columns: results };
    if (winner !== null) game.score[winner]++;
    // A tied single game is a split. In a series only decisive rounds count.
    const finished = game.options.bestOf === 1 || game.score.includes(2);
    game.phase = finished ? 'done' : 'round';
    game.winner = finished ? winner : null;
    game.turn = game.draw = null;
    return game;
  }

  function place(game, seat, column) {
    if (!legal(game, seat).includes(column)) throw new Error('Illegal Five-O placement');
    game.boards[seat].cards[(game.row - 1) * 5 + column] = game.draw;
    game.moves++;
    if (game.moves === 40) return showdown(game);
    game.row = 2 + Math.floor(game.moves / 10);
    game.turn = 1 - seat;
    game.draw = game.deck.pop();
    return game;
  }

  function nextRound(game) {
    if (game.phase !== 'round') throw new Error('No round pending');
    game.round++;
    return deal(game, 1 - game.starter);
  }

  function rematch(game, seat, yes) {
    if (game.phase !== 'done' || !isSeat(seat) || typeof yes !== 'boolean' ||
        game.votes.includes(false)) throw new Error('Invalid rematch vote');
    game.votes[seat] = yes;
    if (game.votes.every(vote => vote === true)) {
      game.round = 1;
      game.match++;
      game.score = [0, 0];
      return deal(game, 1 - game.starter);
    }
    return game;
  }

  function view(game, viewer) {
    const seat = isSeat(viewer) ? viewer : null;
    const { phase, row, round, match, turn, winner } = game;
    const { jokers, doubleHidden, bestOf } = game.options;
    const playing = phase === 'play';
    const revealed = !playing && game.moves === 40 && game.result !== null;
    const boards = game.boards.map(({ cards }, owner) => ({
      cards: cards.map((card, i) => {
        const hidden = i >= 20 || (doubleHidden && i >= 10 && i < 15);
        return card && !revealed && seat !== owner && hidden ? '??' : card;
      })
    }));
    const result = revealed && game.result ? {
      wins: game.result.wins.slice(), winner: game.result.winner,
      columns: game.result.columns.map(c => ({ winner: c.winner, names: c.names.slice() }))
    } : null;
    return {
      seat, phase, row, round, match, turn, winner, options: { jokers, doubleHidden, bestOf },
      score: game.score.slice(), votes: game.votes.slice(), boards, result,
      draw: playing && turn === seat ? game.draw : null, legal: legal(game, seat)
    };
  }

  return Object.freeze({ newGame, place, nextRound, rematch, view, rank, compare, legal });
});
