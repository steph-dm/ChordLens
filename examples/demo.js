import { ChordAnalyzer } from '../chord-analyzer.js';

const analyzer = new ChordAnalyzer();

console.log('Detection');
for (const pitches of [
  ['C4', 'E4', 'G4'],
  ['E3', 'G3', 'C4'],
  ['C4', 'E4', 'B4'],
  ['Bb3', 'D4', 'F4', 'Ab4'],
  ['C4', 'E4'],
  ['C4', 'D4', 'E4'],
]) {
  const analysis = analyzer.analyzeNotes(pitches);
  console.log('  ' + pitches.join(' ') + ': ' + analysis.explanation);
}

console.log('\nThe same chord from MIDI numbers, piano keys, and with a key or a hint');
console.log('  ' + analyzer.detectMidi([58, 62, 65])[0].name, analyzer.detectKeys([38, 42, 45])[0].name);
console.log('  ' + analyzer.detectMidi([63, 67, 70], { key: 'F major' })[0].fullName);
console.log(
  '  ' + analyzer.detectNotes(['E3', 'G3', 'Bb3', 'D4'], { allowRootless: true, rootHint: 'C' })[0].explanation,
);
console.log('  ' + analyzer.detectNotes(['C4', 'D4', 'E4'], { allowIncomplete: true })[0].explanation);

console.log('\nChord names');
for (const name of ['F#7/A#', 'C(add9)', 'Cmi7', 'C7(b9,#11)', 'C7add13', 'C7(no3)(no5)']) {
  const chord = analyzer.parseChord(name);
  console.log(`  ${name} -> ${chord.name}: ${chord.notes.join(' ')} (${chord.fullName})`);
}
console.log('  ' + analyzer.getChordTypes().length + ' chord types in the catalogue');

console.log('\nVoicings');
for (const voicing of analyzer.generateVoicings('F', {
  previous: ['C4', 'E4', 'G4'],
  noteCount: 3,
  low: 'C4',
  high: 'C5',
})) {
  console.log('  F after C4 E4 G4:', voicing.notes.join(' '), '- movement', voicing.movement);
}
console.log('  C13:', analyzer.generateVoicings('C13')[0].notes.join(' '));
console.log(
  '  C in four voices:',
  analyzer.generateVoicings('C', { noteCount: 4, allowDoubling: true })[0].notes.join(' '),
);

console.log('\nProgressions');
console.log('  ' + analyzer.analyzeProgression(['Dm7', 'G7', 'Cmaj7'], { key: 'C major' }).explanation);
console.log('  ' + analyzer.analyzeProgression(['C', 'Am', 'F', 'G']).explanation);
console.log('  ' + analyzer.analyzeProgression(['A7', 'Dm', 'G7', 'C'], { key: 'C' }).explanation);
