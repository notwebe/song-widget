const test = require('node:test');
const assert = require('node:assert/strict');
const {
  GenreDetector,
  cleanTrackQuery,
  matchKeywords,
  normalizeRawGenre,
} = require('../src/main/genre-detector');

test('cleanTrackQuery strips YouTube/Spotify clutter and splits generic artist titles', () => {
  const r1 = cleanTrackQuery(
    'YOASOBI - Idol (Official Music Video) [HD] - YouTube',
    'YouTube'
  );
  assert.equal(r1.artist, 'YOASOBI');
  assert.equal(r1.title, 'Idol');

  const r2 = cleanTrackQuery('Blinding Lights (Official Audio) ft. Someone', 'The Weeknd - Topic');
  assert.equal(r2.artist, 'The Weeknd');
  assert.equal(r2.title, 'Blinding Lights');

  const r3 = cleanTrackQuery('Song Name [Lyrics] | Channel Mix', 'ArtistVEVO');
  assert.equal(r3.artist, 'Artist');
  assert.equal(r3.title, 'Song Name');
});

test('matchKeywords identifies all 7 genre categories from titles and channels', () => {
  assert.equal(matchKeywords('lofi hip hop radio - beats to relax/study to', 'Lofi Girl')?.genre, 'lofi');
  assert.equal(matchKeywords('K-Pop Summer Hits Mix', 'Music')?.genre, 'pop');
  assert.equal(matchKeywords('TOKYO DRIFT PHONK', 'Kuro')?.genre, 'hiphop');
  assert.equal(matchKeywords('Master of Puppets (Heavy Metal)', 'Band')?.genre, 'rock');
  assert.equal(matchKeywords('Midnight Synthwave Cyberpunk Mix', 'DJ')?.genre, 'edm');
  assert.equal(matchKeywords('Warm Bossa Nova Coffee Shop Jazz', 'Cafe')?.genre, 'jazz');
  assert.equal(matchKeywords('Chopin Nocturne Op. 9 No. 2 Piano Cover', 'Pianist')?.genre, 'ballad');
});

test('normalizeRawGenre maps diverse iTunes/Deezer/Spotify genre tags cleanly', () => {
  assert.equal(normalizeRawGenre('Hip-Hop/Rap'), 'hiphop');
  assert.equal(normalizeRawGenre('K-Pop'), 'pop');
  assert.equal(normalizeRawGenre('J-Pop'), 'pop');
  assert.equal(normalizeRawGenre('Alternative'), 'rock');
  assert.equal(normalizeRawGenre('Death Metal'), 'rock');
  assert.equal(normalizeRawGenre('Electronic'), 'edm');
  assert.equal(normalizeRawGenre('Dance'), 'edm');
  assert.equal(normalizeRawGenre('Bossa Nova'), 'jazz');
  assert.equal(normalizeRawGenre('R&B/Soul'), 'hiphop');
  assert.equal(normalizeRawGenre('Classical'), 'ballad');
  assert.equal(normalizeRawGenre('Soundtrack'), 'ballad');
  assert.equal(normalizeRawGenre('Chillout'), 'lofi');
});

test('GenreDetector respects manual override, SMTC native genres, and online lookup caching', async () => {
  let fetchCalls = 0;
  const mockFetch = async () => {
    fetchCalls += 1;
    return {
      ok: true,
      json: async () => ({
        results: [{ artistName: 'Daft Punk', primaryGenreName: 'Electronic' }],
      }),
    };
  };

  const detector = new GenreDetector({ fetchImpl: mockFetch });

  // Manual override takes highest precedence
  const overridden = await detector.detect(
    { title: 'lofi beats', artist: 'Someone' },
    { override: 'rock' }
  );
  assert.equal(overridden.genre, 'rock');
  assert.equal(overridden.source, 'override');

  // Native SMTC genre takes precedence over network
  const nativeHit = await detector.detect({
    title: 'Unknown Song',
    artist: 'Local Band',
    nativeGenres: ['Jazz'],
  });
  assert.equal(nativeHit.genre, 'jazz');
  assert.equal(nativeHit.source, 'smtc');
  assert.equal(fetchCalls, 0);

  // Online lookup populates cache so second call hits cache (0 extra fetches)
  const firstLookup = await detector.detect({ title: 'Instant Crush', artist: 'Daft Punk' });
  assert.equal(firstLookup.genre, 'edm');
  assert.equal(firstLookup.source, 'itunes');
  assert.equal(fetchCalls, 1);

  const cachedLookup = await detector.detect({ title: 'Instant Crush', artist: 'Daft Punk' });
  assert.equal(cachedLookup.genre, 'edm');
  assert.equal(fetchCalls, 1);
});
