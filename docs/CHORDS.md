# Chord catalogue

ChordLens includes 69 immutable built-in templates. This file is generated from the actual definitions and the parser with `npm run docs:chords`.

Required roles must be played in strict mode; other roles may be omitted. Rootless and incomplete modes have explicit additional rules described in the [API](API.md). Example notes use C and musical degree order, not a prescribed voicing.

| Symbol | Name | Category | Roles | Required | Example notes |
| --- | --- | --- | --- | --- | --- |
| `5` | Power Chord | power | R 5 | R 5 | C G |
| `""` (major) | Major | triad | R 3 5 | R 3 5 | C E G |
| `m` | Minor | triad | R b3 5 | R b3 5 | C Eb G |
| `dim` | Diminished | triad | R b3 b5 | R b3 b5 | C Eb Gb |
| `aug` | Augmented | triad | R 3 #5 | R 3 #5 | C E G# |
| `sus2` | Suspended 2nd | suspended | R 2 5 | R 2 5 | C D G |
| `sus4` | Suspended 4th | suspended | R 4 5 | R 4 5 | C F G |
| `maj7` | Major 7th | seventh | R 3 5 7 | R 3 7 | C E G B |
| `7` | Dominant 7th | seventh | R 3 5 b7 | R 3 b7 | C E G Bb |
| `m7` | Minor 7th | seventh | R b3 5 b7 | R b3 b7 | C Eb G Bb |
| `dim7` | Diminished 7th | seventh | R b3 b5 bb7 | R b3 b5 bb7 | C Eb Gb Bbb |
| `m7b5` | Half-Diminished 7th | seventh | R b3 b5 b7 | R b3 b5 b7 | C Eb Gb Bb |
| `mMaj7` | Minor-Major 7th | seventh | R b3 5 7 | R b3 7 | C Eb G B |
| `maj7#5` | Major 7th Sharp 5 | altered | R 3 #5 7 | R 3 #5 7 | C E G# B |
| `7#5` | Dominant 7th Sharp 5 | altered | R 3 #5 b7 | R 3 #5 b7 | C E G# Bb |
| `7b5` | Dominant 7th Flat 5 | altered | R 3 b5 b7 | R 3 b5 b7 | C E Gb Bb |
| `7sus4` | Dominant 7th Suspended 4th | suspended | R 4 5 b7 | R 4 b7 | C F G Bb |
| `7sus2` | Dominant 7th Suspended 2nd | suspended | R 2 5 b7 | R 2 b7 | C D G Bb |
| `maj7b5` | Major 7th Flat 5 | altered | R 3 b5 7 | R 3 b5 7 | C E Gb B |
| `6` | Major 6th | sixth | R 3 5 6 | R 3 6 | C E G A |
| `m6` | Minor 6th | sixth | R b3 5 6 | R b3 6 | C Eb G A |
| `add9` | Major Add 9 | added | R 3 5 9 | R 9 3 5 | C E G D |
| `madd9` | Minor Add 9 | added | R b3 5 9 | R 9 b3 5 | C Eb G D |
| `add11` | Major Add 11 | added | R 3 5 11 | R 3 11 5 | C E G F |
| `9` | Dominant 9th | extended | R 3 5 b7 9 | R 3 b7 9 | C E G Bb D |
| `maj9` | Major 9th | extended | R 3 5 7 9 | R 3 7 9 | C E G B D |
| `m9` | Minor 9th | extended | R b3 5 b7 9 | R b3 b7 9 | C Eb G Bb D |
| `6/9` | Major 6/9 | sixth | R 3 5 6 9 | R 9 3 6 | C E G A D |
| `m6/9` | Minor 6/9 | sixth | R b3 5 6 9 | R 9 b3 6 | C Eb G A D |
| `7b9` | Dominant 7th Flat 9 | altered | R 3 5 b7 b9 | R b9 3 b7 | C E G Bb Db |
| `7#9` | Dominant 7th Sharp 9 | altered | R 3 5 b7 #9 | R #9 3 b7 | C E G Bb D# |
| `mMaj9` | Minor-Major 9th | extended | R b3 5 7 9 | R 9 b3 7 | C Eb G B D |
| `9sus4` | Dominant 9th Suspended 4th | suspended | R 4 5 b7 9 | R 9 4 b7 | C F G Bb D |
| `11` | Dominant 11th | extended | R 3 5 b7 9 11 | R b7 11 | C E G Bb D F |
| `maj11` | Major 11th | extended | R 3 5 7 9 11 | R 3 7 11 | C E G B D F |
| `m11` | Minor 11th | extended | R b3 5 b7 9 11 | R b3 b7 11 | C Eb G Bb D F |
| `7#11` | Dominant 7th Sharp 11 | altered | R 3 5 b7 #11 | R 3 #11 b7 | C E G Bb F# |
| `maj7#11` | Major 7th Sharp 11 | altered | R 3 5 7 #11 | R 3 #11 7 | C E G B F# |
| `9#11` | Dominant 9th Sharp 11 | altered | R 3 5 b7 9 #11 | R 9 3 #11 b7 | C E G Bb D F# |
| `13` | Dominant 13th | extended | R 3 5 b7 9 11 13 | R 3 b7 13 | C E G Bb D F A |
| `maj13` | Major 13th | extended | R 3 5 7 9 11 13 | R 3 7 13 | C E G B D F A |
| `m13` | Minor 13th | extended | R b3 5 b7 9 11 13 | R b3 b7 13 | C Eb G Bb D F A |
| `13sus4` | Dominant 13th Suspended 4th | suspended | R 4 5 b7 9 13 | R 4 b7 13 | C F G Bb D A |
| `13b9` | Dominant 13th Flat 9 | altered | R 3 5 b7 b9 13 | R b9 3 b7 13 | C E G Bb Db A |
| `13#11` | Dominant 13th Sharp 11 | altered | R 3 5 b7 9 #11 13 | R 3 #11 b7 13 | C E G Bb D F# A |
| `7#5b9` | Dominant 7th Sharp 5 Flat 9 | altered | R 3 #5 b7 b9 | R b9 3 #5 b7 | C E G# Bb Db |
| `7#5#9` | Dominant 7th Sharp 5 Sharp 9 | altered | R 3 #5 b7 #9 | R #9 3 #5 b7 | C E G# Bb D# |
| `7b5b9` | Dominant 7th Flat 5 Flat 9 | altered | R 3 b5 b7 b9 | R b9 3 b5 b7 | C E Gb Bb Db |
| `7b5#9` | Dominant 7th Flat 5 Sharp 9 | altered | R 3 b5 b7 #9 | R #9 3 b5 b7 | C E Gb Bb D# |
| `7b13` | Dominant 7th Flat 13 | altered | R 3 5 b7 b13 | R 3 b13 b7 | C E G Bb Ab |
| `7b9b13` | Dominant 7th Flat 9 Flat 13 | altered | R 3 5 b7 b9 b13 | R b9 3 b13 b7 | C E G Bb Db Ab |
| `7#9b13` | Dominant 7th Sharp 9 Flat 13 | altered | R 3 5 b7 #9 b13 | R #9 3 b13 b7 | C E G Bb D# Ab |
| `madd11` | Minor Add 11 | added | R b3 5 11 | R b3 11 5 | C Eb G F |
| `add#11` | Major Add Sharp 11 | added | R 3 5 #11 | R 3 #11 5 | C E G F# |
| `maj9#11` | Major 9th Sharp 11 | altered | R 3 5 7 9 #11 | R 9 3 #11 7 | C E G B D F# |
| `maj13#11` | Major 13th Sharp 11 | altered | R 3 5 7 9 #11 13 | R 3 #11 13 7 | C E G B D F# A |
| `9#5` | Dominant 9th Sharp 5 | altered | R 3 #5 b7 9 | R 9 3 #5 b7 | C E G# Bb D |
| `9b5` | Dominant 9th Flat 5 | altered | R 3 b5 b7 9 | R 9 3 b5 b7 | C E Gb Bb D |
| `maj9#5` | Major 9th Sharp 5 | altered | R 3 #5 7 9 | R 9 3 #5 7 | C E G# B D |
| `7sus4b9` | Dominant 7th Suspended 4th Flat 9 | suspended | R 4 5 b7 b9 | R b9 4 b7 | C F G Bb Db |
| `7b9#11` | Dominant 7th Flat 9 Sharp 11 | altered | R 3 5 b7 b9 #11 | R b9 3 #11 b7 | C E G Bb Db F# |
| `7#9#11` | Dominant 7th Sharp 9 Sharp 11 | altered | R 3 5 b7 #9 #11 | R #9 3 #11 b7 | C E G Bb D# F# |
| `13#9` | Dominant 13th Sharp 9 | altered | R 3 5 b7 #9 13 | R #9 3 13 b7 | C E G Bb D# A |
| `m7#5` | Minor 7th Sharp 5 | altered | R b3 #5 b7 | R b3 #5 b7 | C Eb G# Bb |
| `mb6` | Minor Flat 6 | added | R b3 5 b6 | R b3 5 b6 | C Eb G Ab |
| `m9b5` | Half-Diminished 9th | extended | R b3 b5 b7 9 | R 9 b3 b5 b7 | C Eb Gb Bb D |
| `dimMaj7` | Diminished Major 7th | seventh | R b3 b5 7 | R b3 b5 7 | C Eb Gb B |
| `maj7sus4` | Major 7th Suspended 4th | suspended | R 4 5 7 | R 4 7 | C F G B |
| `7alt` | Altered Dominant 7th | altered | R 3 b5 b7 b9 #9 b13 | R #9 3 b13 b7 | C E Gb Bb Db D# Ab |

## Common aliases

| Input | Canonical symbol |
| --- | --- |
| `M`, `maj`, `major`, `Δ`, `(major)` | `""` |
| `min`, `minor`, `mi`, `-`, `−` | `m` |
| `M7`, `Δ7`, `^7`, `major7`, `ma7` | `maj7` |
| `min7`, `MIN7`, `mi7`, `-7` | `m7` |
| `dom7`, `dominant7` | `7` |
| `mM7`, `minMaj7`, `minorMajor7`, `m(maj7)`, `-Δ7` | `mMaj7` |
| `mM9`, `minMaj9` | `mMaj9` |
| `ø`, `ø7`, `half-diminished`, `m7(b5)`, `m7-5` | `m7b5` |
| `°`, `o`, `diminished` | `dim` |
| `°7`, `o7`, `diminished7` | `dim7` |
| `+`, `augmented`, `+5`, `(#5)` | `aug` |
| `+7`, `aug7`, `7+`, `7+5`, `7aug` | `7#5` |
| `+M7`, `augMaj7`, `aug(maj7)`, `maj7+` | `maj7#5` |
| `+9`, `aug9`, `augmented9` | `9#5` |
| `maj6`, `M6`, `add6`, `add13` | `6` |
| `69`, `6add9`, `maj6/9` | `6/9` |
| `m69`, `m6add9` | `m6/9` |
| `sus`, `4` | `sus4` |
| `7sus`, `sus7` | `7sus4` |
| `9sus`, `sus9` | `9sus4` |
| `13sus`, `sus13` | `13sus4` |
| `2`, `add2`, `(add9)` | `add9` |
| `madd2` | `madd9` |
| `add4` | `add11` |
| `madd4` | `madd11` |
| `7(b9)`, `7(♭9)`, `7-9` | `7b9` |
| `7(#9,b5)`, `7(b5)(#9)` | `7b5#9` |
| `7(9)` | `9` |
| `7(13)` | `13` |
| `m(b6)`, `maddb6` | `mb6` |
| `alt`, `7alt` | `7alt` |

Chord names are read as a quality, a number, and then any mix of suspensions (`sus2`, `sus4`), alterations (`b5`, `#5`, `b9`, `#9`, `#11`, `b13`), additions (`add9`, `add11`, `add13`) and omissions (`no3`, `no5`, `no7`, `no9`, `no11`, `no13`, or `omit…`). Parentheses, commas and inner slashes only separate the parts. The single letters `M` and `m` keep their case; words such as `maj`, `MIN` and `Dim` do not.

A name that combines these parts without matching a row above still parses: `C7add13`, `Cm7add11` and `C13b9#11` yield their tones with `category: "computed"`. Detection only reports catalogue chords and any custom templates.

A slash followed by a note names the bass: `Cmaj7/E`, `C6/9/E`. Roots are the letters A to G only; solfège names are not recognised, so `Do` is D with the `o` diminished sign.
