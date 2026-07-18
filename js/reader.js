// Lecteur de texte chinois avec audio synchronisé.
// Organisation : chargement des données -> rendu du texte -> synchro audio -> options.

const PREFS_KEY = 'zh-reader-prefs';
const DEFAULT_TONE_COLORS = {
  1: '#c0392b',
  2: '#d68910',
  3: '#1e8449',
  4: '#2471a3',
  0: '#7d7871',
};
const DEFAULT_PREFS = {
  fontSize: 28,
  pinyinSize: 42,
  fontFamily: 'sans',
  showPinyin: true,
  pinyinStyle: 'full', // 'full' (wǒ) | 'plain' (wo) | 'tone-only' (3)
  toneColors: true,
  traditional: false,
  toneColorValues: { ...DEFAULT_TONE_COLORS },
};

const state = {
  text: null,
  prefs: loadPrefs(),
  activeSentenceIndex: -1,
  selectedWordEl: null,
  pressedWord: null,
  autoScroll: true,
  translationHidden: false,
};

function loadPrefs() {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFS_KEY));
    return { ...DEFAULT_PREFS, ...(stored || {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
}

// ---------- Chargement des données ----------

async function loadText() {
  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const body = document.getElementById('text-body');
  if (!id) {
    body.innerHTML = '<p class="loading">Aucun texte demandé.</p>';
    return;
  }
  try {
    const catalog = await (await fetch('data/catalog.json')).json();
    const entry = catalog.find((c) => c.id === id);
    if (!entry) throw new Error('Texte introuvable dans le catalogue');
    const text = await (await fetch(`data/${entry.file}`)).json();
    state.text = text;
    document.title = `${text.title} — Lecture chinoise`;
    document.getElementById('audio').src = `data/${text.audio}`;
    renderText();
    initAudio();
    setSentenceBanner(0);
  } catch (err) {
    body.innerHTML = '<p class="loading">Impossible de charger ce texte.</p>';
    console.error(err);
  }
}

// ---------- Rendu du texte ----------

function toneClass(tone) {
  return tone === null || tone === undefined ? '' : `tone-${tone}`;
}

const TONE_MARKS = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ', 0: '·' };

function pinyinLabel(style, word, cIndex, tone) {
  if (style === 'tone-only') return tone === 0 ? '·' : String(tone);
  if (style === 'tone-mark') return TONE_MARKS[tone] ?? '';
  if (style === 'plain') return word.pinyinPlain[cIndex];
  return word.pinyin[cIndex];
}

function appendWordCharacters(wordEl, word, prefs) {
  const chars = prefs.traditional ? [...word.traditional] : [...word.simplified];
  chars.forEach((ch, cIndex) => {
    const tone = word.tones[cIndex];
    const pinyin = pinyinLabel(prefs.pinyinStyle, word, cIndex, tone);
    const charEl = document.createElement('span');
    charEl.className = `char ${prefs.toneColors ? toneClass(tone) : ''}`;
    if (prefs.toneColors && tone !== null && tone !== undefined) {
      charEl.style.setProperty('--char-tone-color', `var(--tone-${tone})`);
    }
    if (prefs.showPinyin && tone !== null && tone !== undefined) {
      const ruby = document.createElement('ruby');
      const hanziSpan = document.createElement('span');
      hanziSpan.className = 'char-hanzi';
      hanziSpan.textContent = ch;
      const rt = document.createElement('rt');
      if (prefs.pinyinStyle === 'tone-mark') {
        // Le glyphe accent est enveloppé dans un span : les transforms CSS
        // sont ignorés sur les éléments ruby-text (rt), mais pas sur un
        // inline-block interne — nécessaire pour rapprocher l'accent des
        // caractères chinois (voir rt.tone-mark span dans style.css).
        rt.className = 'tone-mark';
        const glyph = document.createElement('span');
        glyph.textContent = pinyin;
        rt.appendChild(glyph);
      } else {
        rt.textContent = pinyin;
      }
      ruby.appendChild(hanziSpan);
      ruby.appendChild(rt);
      charEl.appendChild(ruby);
    } else {
      const hanziSpan = document.createElement('span');
      hanziSpan.className = 'char-hanzi';
      hanziSpan.textContent = ch;
      charEl.appendChild(hanziSpan);
    }
    wordEl.appendChild(charEl);
  });
}

function renderText() {
  const body = document.getElementById('text-body');
  body.innerHTML = '';
  const { prefs } = state;

  body.classList.toggle('font-serif', prefs.fontFamily === 'serif');
  body.classList.toggle('font-kai', prefs.fontFamily === 'kai');
  body.classList.toggle('font-system', prefs.fontFamily === 'system');
  body.style.fontSize = `${prefs.fontSize}px`;
  body.style.setProperty('--pinyin-size', `${prefs.pinyinSize}%`);
  // Facteur d'échelle des accents seuls, relatif à la taille par défaut
  // (42 %). Appliqué en transform: scale() — purement visuel — pour que la
  // taille des accents n'influence jamais la mise en page du texte chinois.
  body.style.setProperty('--pinyin-scale', String(prefs.pinyinSize / 42));

  state.text.sentences.forEach((sentence, sIndex) => {
    if (sentence.speaker) {
      const speakerEl = document.createElement('span');
      speakerEl.className = 'speaker-label';
      if (sentence.speakerWord) {
        appendWordCharacters(speakerEl, sentence.speakerWord, prefs);
        speakerEl.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          showWordInfo(sentence.speakerWord);
        });
        speakerEl.addEventListener('pointerup', hideWordInfo);
        speakerEl.addEventListener('pointercancel', hideWordInfo);
        speakerEl.addEventListener('contextmenu', (e) => e.preventDefault());
      } else {
        speakerEl.textContent = sentence.speaker;
      }
      body.appendChild(speakerEl);
      const colonEl = document.createElement('span');
      colonEl.className = 'punctuation';
      colonEl.textContent = ' : ';
      body.appendChild(colonEl);
    }
    const sEl = document.createElement('span');
    sEl.className = 'sentence';
    sEl.dataset.index = String(sIndex);

    sentence.words.forEach((word, wIndex) => {
      const isPunctuation = word.tones.every((tone) => tone === null || tone === undefined);

      const wordEl = document.createElement('span');
      wordEl.className = isPunctuation ? 'punctuation' : 'word';
      wordEl.dataset.sentence = String(sIndex);
      wordEl.dataset.word = String(wIndex);

      appendWordCharacters(wordEl, word, prefs);

      if (!isPunctuation) {
        // La traduction ne s'affiche que tant que le doigt/clic est maintenu :
        // pointerdown l'affiche, le relâchement (géré globalement, cf. plus bas)
        // la masque. Pas de croix.
        wordEl.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          onWordPress(sIndex, wIndex, wordEl);
        });
        wordEl.addEventListener('contextmenu', (e) => e.preventDefault());
      }
      sEl.appendChild(wordEl);
    });

    body.appendChild(sEl);

    // espace après le titre (première phrase) avant le corps du texte
    if (sIndex === 0) {
      body.appendChild(document.createElement('br'));
      body.appendChild(document.createElement('br'));
    } else if (sentence.speaker) {
      body.appendChild(document.createElement('br'));
    }
  });
}

function onWordPress(sIndex, wIndex, wordEl) {
  const sentence = state.text.sentences[sIndex];
  const word = sentence.words[wIndex];

  if (state.selectedWordEl) state.selectedWordEl.classList.remove('selected');
  wordEl.classList.add('selected');
  state.selectedWordEl = wordEl;

  const audio = document.getElementById('audio');
  const wasPlaying = !audio.paused;
  const start = word.start ?? estimatedWordStart(sentence, wIndex);
  audio.currentTime = Math.max(sentence.start, start - 0.1, 0);
  if (wasPlaying) audio.play().catch(() => {});

  showWordInfo(word);
}

function wordWeight(word) {
  let weight = 0;
  for (const char of word.simplified) {
    if (char >= '一' && char <= '鿿') weight += 1;
    else if (char === '，' || char === ',') weight += 1.5;
    else weight += 0.6;
  }
  return weight || 0.6;
}

// Les anciens textes peuvent ne pas contenir de timing par mot. Dans ce cas,
// on l'estime proportionnellement au nombre de caractères de la phrase.
function estimatedWordStart(sentence, wordIndex) {
  const weights = sentence.words.map(wordWeight);
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const before = weights.slice(0, wordIndex).reduce((sum, weight) => sum + weight, 0);
  return sentence.start + ((sentence.end - sentence.start) * before / total);
}

// Le relâchement est capté au niveau du document : où que le pointeur soit
// relâché (y compris hors du mot), la traduction disparaît.
function onGlobalRelease() {
  if (state.selectedWordEl) hideWordInfo();
}
document.addEventListener('pointerup', onGlobalRelease);
document.addEventListener('pointercancel', onGlobalRelease);

function showWordInfo(word) {
  state.pressedWord = word;
  renderSentenceBanner();
}

function hideWordInfo() {
  state.pressedWord = null;
  if (state.selectedWordEl) {
    state.selectedWordEl.classList.remove('selected');
    state.selectedWordEl = null;
  }
  renderSentenceBanner();
}

// ---------- Audio ----------

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function initAudio() {
  const audio = document.getElementById('audio');
  const playBtn = document.getElementById('play-btn');
  const progress = document.getElementById('progress');
  const timeCurrent = document.getElementById('time-current');
  const timeTotal = document.getElementById('time-total');
  const speedSelect = document.getElementById('speed-select');

  audio.playbackRate = 1;
  if ('preservesPitch' in audio) audio.preservesPitch = true;
  if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;

  playBtn.addEventListener('click', () => {
    if (audio.paused) audio.play(); else audio.pause();
  });
  audio.addEventListener('play', () => { playBtn.textContent = '⏸'; });
  audio.addEventListener('pause', () => { playBtn.textContent = '▶'; });

  audio.addEventListener('loadedmetadata', () => {
    timeTotal.textContent = formatTime(audio.duration);
  });

  let seeking = false;
  progress.addEventListener('input', () => {
    seeking = true;
    const t = (progress.value / 1000) * (audio.duration || state.text.duration);
    timeCurrent.textContent = formatTime(t);
  });
  progress.addEventListener('change', () => {
    const t = (progress.value / 1000) * (audio.duration || state.text.duration);
    audio.currentTime = t;
    seeking = false;
  });

  function tick() {
    if (!seeking) {
      const duration = audio.duration || state.text.duration || 1;
      progress.value = String(Math.round((audio.currentTime / duration) * 1000));
      timeCurrent.textContent = formatTime(audio.currentTime);
    }
    updateActiveSentence(audio.currentTime);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  speedSelect.addEventListener('change', () => {
    audio.playbackRate = parseFloat(speedSelect.value);
  });
}

function updateActiveSentence(t) {
  const sentences = state.text.sentences;
  let index = sentences.findIndex((s) => t >= s.start && t < s.end);
  if (index === -1) {
    // entre deux phrases ou après la fin : garde la dernière phrase passée
    for (let i = sentences.length - 1; i >= 0; i--) {
      if (t >= sentences[i].start) { index = i; break; }
    }
  }
  if (index === state.activeSentenceIndex) return;
  state.activeSentenceIndex = index;

  document.querySelectorAll('.sentence.active').forEach((el) => el.classList.remove('active'));
  if (index >= 0) {
    const el = document.querySelector(`.sentence[data-index="${index}"]`);
    if (el) {
      el.classList.add('active');
      if (state.autoScroll) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    setSentenceBanner(index);
  }
}

const TRANSLATION_PLACEHOLDER = 'Cliquez ici pour voir la traduction';

function setSentenceBanner(index) {
  const sentence = state.text.sentences[index];
  if (sentence) {
    state.currentTranslation = sentence.translation;
    renderSentenceBanner();
  }
}

function renderSentenceBanner() {
  const el = document.getElementById('sentence-translation');
  if (state.pressedWord) {
    const word = state.pressedWord;
    const hanzi = state.prefs.traditional ? word.traditional : word.simplified;
    el.textContent = `${hanzi} · ${word.pinyin.join(' ')} — ${word.translation || '—'}`;
    el.classList.remove('placeholder');
    return;
  }
  if (state.translationHidden) {
    el.textContent = TRANSLATION_PLACEHOLDER;
    el.classList.add('placeholder');
  } else {
    el.textContent = state.currentTranslation || '—';
    el.classList.remove('placeholder');
  }
}

document.getElementById('sentence-translation').addEventListener('click', () => {
  state.translationHidden = !state.translationHidden;
  renderSentenceBanner();
});

// débraye le défilement auto si l'utilisateur scrolle lui-même
let scrollTimeout;
window.addEventListener('scroll', () => {
  state.autoScroll = false;
  clearTimeout(scrollTimeout);
  scrollTimeout = setTimeout(() => { state.autoScroll = true; }, 4000);
}, { passive: true });

// ---------- Panneau d'options ----------

function applyPrefsToUI() {
  const { prefs } = state;
  document.getElementById('font-size-value').textContent = `${prefs.fontSize}px`;
  document.getElementById('pinyin-size-value').textContent = `${prefs.pinyinSize}%`;
  document.getElementById('font-family-select').value = prefs.fontFamily;
  document.getElementById('toggle-pinyin').checked = prefs.showPinyin;
  document.getElementById('pinyin-style-select').value = prefs.pinyinStyle;
  document.getElementById('toggle-tone-colors').checked = prefs.toneColors;
  document.getElementById('toggle-traditional').checked = prefs.traditional;
  for (const tone of Object.keys(DEFAULT_TONE_COLORS)) {
    const input = document.getElementById(`tone-color-${tone}`);
    if (input) input.value = prefs.toneColorValues[tone] || DEFAULT_TONE_COLORS[tone];
  }
  applyToneColorsToRoot();
}

function applyToneColorsToRoot() {
  const root = document.documentElement;
  for (const [tone, color] of Object.entries(state.prefs.toneColorValues)) {
    root.style.setProperty(`--tone-${tone}`, color);
  }
}

function openOptions() {
  document.getElementById('options-panel').hidden = false;
  document.getElementById('options-overlay').hidden = false;
}
function closeOptions() {
  document.getElementById('options-panel').hidden = true;
  document.getElementById('options-overlay').hidden = true;
}

document.getElementById('options-toggle').addEventListener('click', openOptions);
document.getElementById('options-close').addEventListener('click', closeOptions);
document.getElementById('options-overlay').addEventListener('click', closeOptions);

document.getElementById('font-size-minus').addEventListener('click', () => {
  state.prefs.fontSize = Math.max(18, state.prefs.fontSize - 2);
  applyPrefsToUI(); renderText(); savePrefs();
});
document.getElementById('font-size-plus').addEventListener('click', () => {
  state.prefs.fontSize = Math.min(48, state.prefs.fontSize + 2);
  applyPrefsToUI(); renderText(); savePrefs();
});
document.getElementById('pinyin-size-minus').addEventListener('click', () => {
  state.prefs.pinyinSize = Math.max(24, state.prefs.pinyinSize - 2);
  applyPrefsToUI(); renderText(); savePrefs();
});
document.getElementById('pinyin-size-plus').addEventListener('click', () => {
  state.prefs.pinyinSize = Math.min(80, state.prefs.pinyinSize + 2);
  applyPrefsToUI(); renderText(); savePrefs();
});
document.getElementById('font-family-select').addEventListener('change', (e) => {
  state.prefs.fontFamily = e.target.value;
  renderText(); savePrefs();
});
document.getElementById('toggle-pinyin').addEventListener('change', (e) => {
  state.prefs.showPinyin = e.target.checked;
  renderText(); savePrefs();
});
document.getElementById('pinyin-style-select').addEventListener('change', (e) => {
  state.prefs.pinyinStyle = e.target.value;
  renderText(); savePrefs();
});
document.getElementById('toggle-tone-colors').addEventListener('change', (e) => {
  state.prefs.toneColors = e.target.checked;
  renderText(); savePrefs();
});
document.getElementById('toggle-traditional').addEventListener('change', (e) => {
  state.prefs.traditional = e.target.checked;
  renderText(); savePrefs();
});

for (const tone of Object.keys(DEFAULT_TONE_COLORS)) {
  const input = document.getElementById(`tone-color-${tone}`);
  if (!input) continue;
  input.addEventListener('input', (e) => {
    state.prefs.toneColorValues[tone] = e.target.value;
    applyToneColorsToRoot();
    savePrefs();
  });
}
document.getElementById('tone-colors-reset').addEventListener('click', () => {
  state.prefs.toneColorValues = { ...DEFAULT_TONE_COLORS };
  applyPrefsToUI();
  savePrefs();
});

applyPrefsToUI();
loadText();
