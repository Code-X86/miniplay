# Wordle

A browser-based Wordle with a daily puzzle and an unlimited practice mode. No
build step, no dependencies — open `index.html`.

## Features

- **Daily puzzle** — everyone gets the same word, derived from the date. An
  in-progress game is saved, so a reload or a closed window resumes where you
  left off.
- **Unlimited mode** — endless random puzzles for practice. Results are not
  recorded.
- **On-screen keyboard** with letter states, alongside physical keyboard input.
- **Statistics** — games played, win rate, current and max streak, and a guess
  distribution. Daily puzzles only; practice games never touch your streak.
- **Share** — copies the emoji grid to the clipboard, via the native share
  sheet where there is one. If both are blocked, the text is shown so it can be
  copied by hand.
- **Hard mode** — any revealed hint must be used in later guesses. Can only be
  switched on between games, never mid-puzzle.
- **High contrast mode** — orange and blue instead of green and yellow, for
  red-green colour blindness. The shared emoji grid follows the same setting.
- **Light and dark themes.**
- **Responsive** — the board scales down on short viewports rather than pushing
  the keyboard off-screen, so it works in a small window.
- Respects `prefers-reduced-motion`.

## How to play

Guess the five-letter word in six tries. After each guess the tiles show how
close you were:

- **Green** — right letter, right spot.
- **Yellow** — right letter, wrong spot.
- **Grey** — not in the word.

Repeated letters are scored the way the original does: greens claim their
letter first, and yellows only appear for copies that are actually left over.

## Word lists

`words.js` holds two lists:

| List      | Size   | Role                                        |
| --------- | ------ | ------------------------------------------- |
| `ANSWERS` | 2,315  | Everyday words; the only possible solutions. |
| `EXTRAS`  | 12,540 | Accepted as guesses but never the answer.    |

Together they make 14,855 legal guesses, so obscure words still work as probes
while the answer is always something guessable.

This replaced a 5.3 MB `words.txt` that the game fetched on every load. That
file was a general English dictionary, so its 22,950 five-letter "answers"
included entries like `aalii` and `zoeae` — unguessable, and a 5.3 MB download
to boot. `words.js` is about 104 KB and loads as a plain script.

The daily sequence walks `ANSWERS` in a fixed shuffled order. The shuffle was
done once and committed, so day *N* is the same word for everyone and stays
that way; **re-shuffling the list would change every past and future daily
puzzle.**

## Project structure

```
wordle/
├── index.html   # markup and modals
├── styles.css   # theming, layout, animations
├── script.js    # game engine
└── words.js     # answer and guess lists
```

## Stored data

Everything is in `localStorage` under three keys, and all of it is local to the
browser:

- `wordle.stats` — totals, streaks, guess distribution
- `wordle.daily` — the in-progress or finished daily game
- `wordle.settings` — mode and display toggles

Reads and writes are best-effort: if storage is unavailable the game still
plays, it just will not remember anything.

## License

MIT — see `LICENSE`.

## Acknowledgments

- Original Wordle by Josh Wardle.
- Answer list from the original game; the wider guess list from
  [tabatkins/wordle-list](https://github.com/tabatkins/wordle-list).
