const fs = require('fs');
const path = require('path');

const VALID_GENRES = ['lofi', 'pop', 'hiphop', 'rock', 'edm', 'jazz', 'ballad'];

const KEYWORD_RULES = [
  {
    genre: 'lofi',
    patterns: [
      /\blo[\s-]?fi\b/i,
      /\bchillhop\b/i,
      /\bstudy\s+beats?\b/i,
      /\bchill\s+beats?\b/i,
      /\bbeats?\s+to\s+(?:relax|study|sleep|chill)\b/i,
      /\bvaporwave\b/i,
      /\bambient\b/i,
      /\bdowntempo\b/i,
      /\bchillout\b/i,
      /\bchill\s+vibes?\b/i,
      /\bsleep\s+music\b/i,
    ],
  },
  {
    genre: 'hiphop',
    patterns: [
      /\bphonk\b/i,
      /\bhip[\s-]?hop\b/i,
      /\btrap\s+(?:beat|mix|music|type)\b/i,
      /\bboom\s*bap\b/i,
      /\b(?:uk\s+)?drill\s+(?:beat|mix|music|type)\b/i,
      /\brap\s+(?:beat|mix|music|playlist|cypher)\b/i,
      /\br\s*&\s*b\b/i,
      /\brnb\b/i,
      /\bfreestyle\s+(?:rap|beat|mix)\b/i,
    ],
  },
  {
    genre: 'rock',
    patterns: [
      /\bmetalcore\b/i,
      /\bdeath\s*metal\b/i,
      /\bheavy\s*metal\b/i,
      /\bnu[\s-]?metal\b/i,
      /\bthrash\s*metal\b/i,
      /\bblack\s*metal\b/i,
      /\bpower\s*metal\b/i,
      /\bpunk\s+(?:rock|mix|music|playlist)\b/i,
      /\bpop[\s-]?punk\b/i,
      /\bpost[\s-]?punk\b/i,
      /\bhard\s*rock\b/i,
      /\bclassic\s*rock\b/i,
      /\bj[\s-]?rock\b/i,
      /\bgrunge\b/i,
      /\bguitar\s+solo\b/i,
      /\balt[\s-]?rock\b/i,
      /\bpost[\s-]?hardcore\b/i,
    ],
  },
  {
    genre: 'edm',
    patterns: [
      /\bedm\b/i,
      /\bdubstep\b/i,
      /\bdrum\s*(?:and|&|n)\s*bass\b/i,
      /\bdnb\b/i,
      /\btechno\b/i,
      /\btrance\b/i,
      /\bhardstyle\b/i,
      /\bsynthwave\b/i,
      /\bretrowave\b/i,
      /\bcyberpunk\b/i,
      /\bfuture\s*bass\b/i,
      /\bdeep\s*house\b/i,
      /\btech\s*house\b/i,
      /\bprogressive\s*house\b/i,
      /\belectro\s*house\b/i,
      /\bhouse\s+mix\b/i,
      /\bclub\s+mix\b/i,
      /\belectronic\b/i,
      /\bhyperpop\b/i,
      /\beurobeat\b/i,
    ],
  },
  {
    genre: 'jazz',
    patterns: [
      /\bjazz\b/i,
      /\bbossa\s*nova\b/i,
      /\bsaxophone\b/i,
      /\bswing\b/i,
      /\bblues\b/i,
      /\bneo[\s-]?soul\b/i,
      /\bsoul\b/i,
      /\bfunk\b/i,
      /\bacoustic\b/i,
      /\bunplugged\b/i,
      /\bcoffee\s*shop\b/i,
      /\bcafe\s+music\b/i,
      /\bfolk\b/i,
    ],
  },
  {
    genre: 'ballad',
    patterns: [
      /\bclassical\b/i,
      /\borchestra(?:l)?\b/i,
      /\bsymphony\b/i,
      /\bsonata\b/i,
      /\bnocturne\b/i,
      /\bconcerto\b/i,
      /\bchopin\b/i,
      /\bbeethoven\b/i,
      /\bmozart\b/i,
      /\bdebussy\b/i,
      /\bvivaldi\b/i,
      /\bpiano\s+(?:cover|version|solo|music)\b/i,
      /\bballad\b/i,
      /\blullaby\b/i,
      /\bsad\s+(?:song|songs|music|piano)\b/i,
      /\bsoundtrack\b/i,
      /\bost\b/i,
      /\bcello\b/i,
      /\bviolin\b/i,
    ],
  },
  {
    genre: 'pop',
    patterns: [
      /\bk[\s-]?pop\b/i,
      /\bj[\s-]?pop\b/i,
      /\bnightcore\b/i,
      /\bvocaloid\b/i,
      /\banime\s+(?:op|ed|opening|ending)\b/i,
      /\bsynth[\s-]?pop\b/i,
      /\bindie\s+pop\b/i,
      /\bcity\s+pop\b/i,
      /\bdance[\s-]?pop\b/i,
      /\bpop\s+hits?\b/i,
    ],
  },
];

const RAW_GENRE_MAP = [
  // Lo-fi / Chill
  [/lo[\s-]?fi|chillhop|ambient|vaporwave|downtempo|new\s*age|chillout|relaxation|meditation|chill/i, 'lofi'],
  // Hip-Hop / R&B / Phonk
  [/hip[\s-]?hop|rap|trap|phonk|drill|r&b|rnb|urban|boom\s*bap|gangsta|grime|afrobeat/i, 'hiphop'],
  // Rock / Metal / Punk
  [/metal|punk|rock|grunge|hardcore|emo|shoegaze|post-punk|alternative|indie\s*rock|britpop|garage/i, 'rock'],
  // EDM / Electronic / Dance
  [/electronic|edm|dance|house|techno|trance|dubstep|dnb|drum\s*(&|and|n)\s*bass|synthwave|club|electro|hardstyle|breakbeat|idm|garage\s*uk|hyperpop|disco/i, 'edm'],
  // Jazz / Acoustic / Soul / Blues / Folk
  [/jazz|bossa|blues|soul|funk|acoustic|folk|americana|country|bluegrass|singer[\s\/-]?songwriter|reggae|ska|gospel|latin|salsa|flamenco/i, 'jazz'],
  // Ballad / Classical / Soundtrack
  [/classical|orchestr|opera|symphon|piano|ballad|soundtrack|score|cinematic|instrumental|chamber|baroque|romantic|sad|easy\s*listening|lullaby/i, 'ballad'],
  // Pop / K-Pop / J-Pop / Anime / Indie
  [/pop|anime|vocaloid|k-pop|j-pop|c-pop|cantopop|mandopop|indie|teen|kayokyoku|enka|world/i, 'pop'],
];

const GENERIC_ARTISTS = new Set([
  '',
  'youtube',
  'youtube music',
  'chrome',
  'google chrome',
  'microsoft edge',
  'edge',
  'firefox',
  'brave',
  'opera',
  'unknown',
  'unknown artist',
  'various artists',
]);

function cleanTrackQuery(rawTitle = '', rawArtist = '') {
  let title = String(rawTitle || '').trim();
  let artist = String(rawArtist || '').trim();

  // Strip common browser/YouTube suffixes
  title = title
    .replace(/\s*-\s*YouTube(?:\s+Music)?\s*$/i, '')
    .replace(/\s*\((?:official\s+)?(?:music\s+)?(?:video|audio|lyric\s+video|lyrics|visualizer|hd|4k|hq|mv|m\/v|live|remastered(?:\s+\d{4})?)\)/gi, '')
    .replace(/\s*\[(?:official\s+)?(?:music\s+)?(?:video|audio|lyric\s+video|lyrics|visualizer|hd|4k|hq|mv|m\/v|live|remastered(?:\s+\d{4})?)\]/gi, '')
    .replace(/\s*\|\s*[^|]+$/g, '')
    .replace(/\s*(?:ft\.?|feat\.?|featuring)\s+[^([\-\|]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  artist = artist
    .replace(/\s*-\s*Topic\s*$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*Official\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If artist is empty or browser name, try splitting "Artist - Track" from title
  if (GENERIC_ARTISTS.has(artist.toLowerCase())) {
    const dashMatch = title.match(/^([^-\u2013\u2014]{2,50})\s*[-\u2013\u2014]\s*(.+)$/);
    if (dashMatch) {
      artist = dashMatch[1].trim();
      title = dashMatch[2].trim();
    } else if (GENERIC_ARTISTS.has(artist.toLowerCase())) {
      artist = '';
    }
  }

  return { title, artist };
}

function matchKeywords(title = '', artist = '', album = '') {
  const combined = `${title} ${artist} ${album}`.trim();
  if (!combined) return null;

  for (const rule of KEYWORD_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(combined)) {
        const match = combined.match(pattern);
        return {
          genre: rule.genre,
          matched: match ? match[0] : rule.genre,
        };
      }
    }
  }
  return null;
}

function normalizeRawGenre(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (VALID_GENRES.includes(cleaned.toLowerCase())) {
    return cleaned.toLowerCase();
  }
  for (const [regex, genre] of RAW_GENRE_MAP) {
    if (regex.test(cleaned)) return genre;
  }
  return null;
}

class GenreDetector {
  constructor(options = {}) {
    this.cachePath = options.cachePath || null;
    this.maxCacheSize = options.maxCacheSize || 500;
    this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    this.cache = new Map();
    this._loadCache();
  }

  _loadCache() {
    if (!this.cachePath) return;
    try {
      if (fs.existsSync(this.cachePath)) {
        const raw = JSON.parse(fs.readFileSync(this.cachePath, 'utf8'));
        if (raw && typeof raw === 'object') {
          for (const [k, v] of Object.entries(raw)) {
            if (v && VALID_GENRES.includes(v.genre)) {
              this.cache.set(k, v);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt cache file
    }
  }

  _saveCache() {
    if (!this.cachePath) return;
    try {
      const dir = path.dirname(this.cachePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const obj = Object.fromEntries(this.cache.entries());
      fs.writeFileSync(this.cachePath, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Ignore disk write failure
    }
  }

  _cacheSet(key, value) {
    if (this.cache.has(key)) this.cache.delete(key);
    this.cache.set(key, value);
    while (this.cache.size > this.maxCacheSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this._saveCache();
  }

  async detect(track, options = {}) {
    const override = options.override || 'auto';
    if (override && override !== 'auto' && VALID_GENRES.includes(override)) {
      return {
        genre: override,
        confidence: 'high',
        source: 'override',
        rawGenre: override,
      };
    }

    const rawTitle = track?.title || '';
    const rawArtist = track?.artist || '';
    const rawAlbum = track?.album || '';
    const nativeGenres = Array.isArray(track?.nativeGenres) ? track.nativeGenres : [];

    if (!rawTitle && !rawArtist) {
      return { genre: 'lofi', confidence: 'unknown', source: 'fallback', rawGenre: '' };
    }

    // Layer 1a: Native SMTC genres (e.g. VLC, Apple Music, local players)
    for (const g of nativeGenres) {
      const norm = normalizeRawGenre(g);
      if (norm) {
        return { genre: norm, confidence: 'high', source: 'smtc', rawGenre: g };
      }
    }

    // Layer 1b: Instant high-precision keyword match (especially great for YouTube titles)
    const kwHit = matchKeywords(rawTitle, rawArtist, rawAlbum);
    if (kwHit) {
      return {
        genre: kwHit.genre,
        confidence: 'high',
        source: 'keyword',
        rawGenre: kwHit.matched,
      };
    }

    const { title, artist } = cleanTrackQuery(rawTitle, rawArtist);
    const cacheKey = `${artist.toLowerCase()}::${title.toLowerCase()}`;

    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      // Refresh LRU position
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      return cached;
    }

    // Layer 2: Online keyless public APIs (iTunes -> Deezer -> MusicBrainz)
    if (this.fetchImpl && !options.offlineOnly) {
      const online = await this._lookupOnline(title, artist);
      if (online) {
        this._cacheSet(cacheKey, online);
        return online;
      }
    }

    // Unknown -> renderer Layer 3 live audio classifier takes over smoothly
    return {
      genre: 'pop',
      confidence: 'unknown',
      source: 'fallback',
      rawGenre: '',
    };
  }

  async _fetchJson(url, headers = {}) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await this.fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          ...headers,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async _lookupOnline(title, artist) {
    const query = [artist, title].filter(Boolean).join(' ').trim();
    if (!query) return null;

    // 1. iTunes Search API (fast, reliable, keyless)
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=4`;
    const itunesData = await this._fetchJson(itunesUrl);
    if (itunesData && Array.isArray(itunesData.results) && itunesData.results.length > 0) {
      const lowerArtist = artist.toLowerCase();
      const best =
        itunesData.results.find(
          (r) => lowerArtist && r.artistName && r.artistName.toLowerCase().includes(lowerArtist)
        ) || itunesData.results[0];

      if (best && best.primaryGenreName) {
        const norm = normalizeRawGenre(best.primaryGenreName);
        if (norm) {
          return {
            genre: norm,
            confidence: 'high',
            source: 'itunes',
            rawGenre: best.primaryGenreName,
          };
        }
      }
    }

    // 2. Deezer Public Search + Album Genre API
    const deezerUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=1`;
    const deezerData = await this._fetchJson(deezerUrl);
    const firstTrack = deezerData?.data?.[0];
    if (firstTrack?.album?.id) {
      const albumData = await this._fetchJson(`https://api.deezer.com/album/${firstTrack.album.id}`);
      const dzGenres = albumData?.genres?.data || [];
      for (const g of dzGenres) {
        const norm = normalizeRawGenre(g.name);
        if (norm) {
          return {
            genre: norm,
            confidence: 'medium',
            source: 'deezer',
            rawGenre: g.name,
          };
        }
      }
    }

    // 3. MusicBrainz community tags
    const mbQuery = artist
      ? `recording:"${title.replace(/"/g, '')}" AND artist:"${artist.replace(/"/g, '')}"`
      : `recording:"${title.replace(/"/g, '')}"`;
    const mbUrl = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(mbQuery)}&fmt=json&limit=2`;
    const mbData = await this._fetchJson(mbUrl, {
      'User-Agent': 'VibeBuddyWidget/1.0 (https://localhost)',
    });
    const recordings = mbData?.recordings || [];
    for (const rec of recordings) {
      const tags = (rec.tags || []).slice().sort((a, b) => (b.count || 0) - (a.count || 0));
      for (const tag of tags) {
        const norm = normalizeRawGenre(tag.name);
        if (norm) {
          return {
            genre: norm,
            confidence: 'medium',
            source: 'musicbrainz',
            rawGenre: tag.name,
          };
        }
      }
    }

    return null;
  }
}

module.exports = {
  GenreDetector,
  VALID_GENRES,
  cleanTrackQuery,
  matchKeywords,
  normalizeRawGenre,
};
