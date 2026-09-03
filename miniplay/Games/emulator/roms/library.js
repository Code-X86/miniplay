// Manifest for the ROMs bundled under /emulator/roms/.
//
// One record per game. `file` is relative to the emulator page, so the
// library loader can `fetch()` it and hand the bytes to EmulatorJS the
// same way the local-file picker hands over a File. `console` keys into
// EMULATOR_CONSOLES, which is what supplies the core and the accent.
//
// Everything here is freely redistributable homebrew / open-source, with
// one exception: any file you drop in yourself. To add your own dump,
// copy it into roms/<console>/ and push a record on this list — nothing
// else in the shell needs to change.
(function () {
  'use strict';

  const LIBRARY = [
    // ---- NES ------------------------------------------------------
    {
      console: 'nes',
      file: 'roms/nes/super-mario-bros-3.nes',
      title: 'Super Mario Bros. 3',
      by: 'Nintendo',
      blurb: 'The 1990 platformer. Local dump — not distributed with this project.',
      emoji: '🍄',
      local: true
    },
    {
      console: 'nes',
      file: 'roms/nes/famidash.nes',
      title: 'Famidash',
      by: 'TFD Soft',
      blurb: 'Geometry Dash, rebuilt for the Famicom. Rhythm-precision platforming.',
      emoji: '🟩'
    },
    {
      console: 'nes',
      file: 'roms/nes/famidash-b-sides.nes',
      title: 'Famidash: B-Sides',
      by: 'TFD Soft',
      blurb: 'The harder companion cartridge of extra Famidash levels.',
      emoji: '🎵'
    },
    {
      console: 'nes',
      file: 'roms/nes/nova-the-squirrel.nes',
      title: 'Nova the Squirrel',
      by: 'NovaSquirrel',
      blurb: 'Open-source puzzle platformer — copy enemy abilities to clear stages.',
      emoji: '🐿️'
    },
    {
      console: 'nes',
      file: 'roms/nes/ghosts-and-graves.nes',
      title: 'Ghosts and Graves',
      by: 'Anthony Bongers',
      blurb: 'Arcade grave-digging under a rising tide of ghosts.',
      emoji: '👻'
    },
    {
      console: 'nes',
      file: 'roms/nes/thwaite.nes',
      title: 'Thwaite',
      by: 'Damian Yerrick',
      blurb: 'Missile Command with a conscience — shoot down rockets, spare the towns.',
      emoji: '🚀'
    },
    {
      console: 'nes',
      file: 'roms/nes/opennes-snake.nes',
      title: 'openNES Snake',
      by: 'Sebastian Dine',
      blurb: 'Snake, on a cartridge. Exactly what it says.',
      emoji: '🐍'
    },
    {
      console: 'nes',
      file: 'roms/nes/pong.nes',
      title: 'Pong',
      by: 'zorchenhimer',
      blurb: 'Two paddles, one ball, NTSC timing.',
      emoji: '🏓'
    },

    // ---- Sega Genesis / Mega Drive --------------------------------
    {
      console: 'sega',
      file: 'roms/sega/cave-story.gen',
      title: 'Cave Story MD',
      by: 'Andrew Wnuk',
      blurb: 'The full Cave Story, ported to the Mega Drive. Hours of Metroidvania.',
      emoji: '🕳️'
    },
    {
      console: 'sega',
      file: 'roms/sega/speedrun-tower.bin',
      title: 'Speedrun Tower',
      by: 'Hugues Johnson',
      blurb: 'Climb 50 floors against the clock. Built for the leaderboard.',
      emoji: '🗼'
    },
    {
      console: 'sega',
      file: 'roms/sega/penguin-world.bin',
      title: 'Penguin World',
      by: 'alicesim1',
      blurb: 'Block-pushing puzzle action in the ice caves.',
      emoji: '🐧'
    },

    // ---- Game Boy / Game Boy Color --------------------------------
    {
      console: 'gb',
      file: 'roms/gb/ucity.gbc',
      title: 'µCity',
      by: 'AntonioND',
      blurb: 'A full SimCity-style city builder running on Game Boy Color.',
      emoji: '🏙️'
    },
    {
      console: 'gb',
      file: 'roms/gb/hover-defender.gb',
      title: 'Hover Defender',
      by: 'kldobrev',
      blurb: 'Side-scrolling shooter on a hoverbike.',
      emoji: '🛸'
    },
    {
      console: 'gb',
      file: 'roms/gb/libbet.gb',
      title: "Libbet and the Magic Floor",
      by: 'Damian Yerrick',
      blurb: 'Roll across every tile without stranding yourself. Deceptively hard.',
      emoji: '🎲'
    },
    {
      console: 'gb',
      file: 'roms/gb/snakeboy.gb',
      title: 'SnakeBoy',
      by: 'sebb01',
      blurb: 'Pocket-sized Snake with a high-score table.',
      emoji: '🟢'
    }
  ];

  window.EMULATOR_LIBRARY = LIBRARY;

  // Games belonging to a console that consoles.js has disabled stay in
  // the manifest (and on disk) but never reach the UI — there is no way
  // to boot them, so listing them would just be a dead card.
  function playable(game) {
    return !window.isConsoleEnabled || window.isConsoleEnabled(game.console);
  }

  // Games for one console, or every playable game when `consoleId` is
  // falsy (the picker view renders them all in one grid).
  window.getLibraryGames = function getLibraryGames(consoleId) {
    return LIBRARY.filter(
      (g) => playable(g) && (!consoleId || g.console === consoleId)
    );
  };

  // Resolve a `?game=` value against the manifest. Returns null for
  // anything not listed, so the query param can never point `fetch()`
  // at an arbitrary path.
  window.findLibraryGame = function findLibraryGame(file) {
    if (!file) return null;
    return LIBRARY.find((g) => g.file === file && playable(g)) || null;
  };
})();
