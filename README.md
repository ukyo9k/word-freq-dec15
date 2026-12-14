# Fastest Top-10 Word Frequency Sprint in Node

![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ukyo9k/word-freq-dec15/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/ukyo9k/word-freq-dec15/reward.svg)

Entry for the make.fun bounty
[Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636).

`main.ts` (plain JavaScript, Node.js standard library only) reads the
single file in `/input`, counts word frequencies in one pass over the
raw bytes with a hand-rolled open-addressing hash table that stores
word offsets instead of strings, and writes the ten most frequent
words to `/output` — count descending, ties in ascending byte order.
Repeat occurrences are confirmed by byte comparison, so hash
collisions never merge distinct words.
