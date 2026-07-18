function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Le lien « Créer un texte en local » ne sert que lorsque le serveur local
// (et son API) tourne. Sur le site public — hébergement statique en lecture
// seule — l'API n'existe pas : on masque le lien.
async function toggleEditorLink() {
  const link = document.querySelector('.editor-link');
  if (!link) return;
  try {
    const res = await fetch('/api/texts', { method: 'GET' });
    if (!res.ok) throw new Error();
    link.hidden = false;
  } catch {
    link.hidden = true;
  }
}

let catalog = [];
let currentCategory = ''; // '' = toutes les catégories
let currentHsk = null; // null = tous les HSK de la catégorie active

// Catégories pédagogiques, dérivées du niveau HSK du texte :
//   Débutant = HSK 1-2, Intermédiaire = HSK 3-4, Avancé = HSK 5-6,
//   Expert = textes sans niveau HSK renseigné.
const CATEGORY_ORDER = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];

function hskOf(level) {
  const m = /([1-6])/.exec(level || '');
  return m ? parseInt(m[1], 10) : null;
}

function categoryOf(entry) {
  const n = hskOf(entry.level);
  if (n === null) return 'Expert';
  if (n <= 2) return 'Débutant';
  if (n <= 4) return 'Intermédiaire';
  return 'Avancé';
}

function textCard(entry) {
  const a = document.createElement('a');
  a.className = 'text-card';
  a.href = `reader.html?id=${encodeURIComponent(entry.id)}`;
  a.innerHTML = `
    <div class="text-card-title">${entry.title}</div>
    <div class="text-card-sub">${entry.titleTranslation || ''}</div>
    <div class="text-card-meta">
      <span>${entry.level || ''}</span>
      <span>${formatDuration(entry.duration || 0)}</span>
    </div>
  `;
  return a;
}

function filterChip(label, active, onClick) {
  const btn = document.createElement('button');
  btn.className = 'filter-chip';
  btn.type = 'button';
  btn.textContent = label;
  btn.classList.toggle('active', active);
  btn.addEventListener('click', onClick);
  return btn;
}

function renderFilter() {
  const bar = document.getElementById('level-filter');
  const present = new Set(catalog.map(categoryOf));
  const categories = CATEGORY_ORDER.filter((c) => present.has(c));
  if (categories.length < 2) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  bar.innerHTML = '';
  for (const category of ['', ...categories]) {
    bar.appendChild(filterChip(category || 'Tous', category === currentCategory, () => {
      currentCategory = category;
      currentHsk = null;
      renderFilter();
      renderList();
    }));
  }

  // Sous-filtre : les niveaux HSK présents dans la catégorie active
  // (ex. Débutant -> HSK 1 / HSK 2). Rien pour Expert (pas de HSK).
  if (currentCategory && currentCategory !== 'Expert') {
    const hskLevels = [...new Set(
      catalog.filter((e) => categoryOf(e) === currentCategory).map((e) => hskOf(e.level))
    )].filter((n) => n !== null).sort();
    if (hskLevels.length > 1) {
      const sub = document.createElement('div');
      sub.className = 'sub-filter';
      sub.appendChild(filterChip('Tous', currentHsk === null, () => {
        currentHsk = null;
        renderFilter();
        renderList();
      }));
      for (const n of hskLevels) {
        sub.appendChild(filterChip(`HSK ${n}`, currentHsk === n, () => {
          currentHsk = n;
          renderFilter();
          renderList();
        }));
      }
      bar.appendChild(sub);
    }
  }
}

function renderList() {
  const list = document.getElementById('text-list');
  let entries = catalog;
  if (currentCategory) entries = entries.filter((e) => categoryOf(e) === currentCategory);
  if (currentHsk !== null) entries = entries.filter((e) => hskOf(e.level) === currentHsk);
  if (!entries.length) {
    list.innerHTML = '<p class="loading">Aucun texte pour ce niveau.</p>';
    return;
  }

  // Groupe par série (dossier). Les textes sans série sont regroupés en
  // dernier, sans en-tête si aucune série n'existe.
  const groups = new Map();
  for (const entry of entries) {
    const key = entry.serie || '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b, 'fr');
  });

  list.innerHTML = '';
  const hasSeries = keys.some((k) => k);
  for (const key of keys) {
    if (hasSeries) {
      const h = document.createElement('h2');
      h.className = 'serie-heading';
      h.textContent = key || 'Autres textes';
      list.appendChild(h);
    }
    for (const entry of groups.get(key)) list.appendChild(textCard(entry));
  }
}

async function loadCatalog() {
  const list = document.getElementById('text-list');
  try {
    const res = await fetch('data/catalog.json');
    catalog = await res.json();
    if (!catalog.length) {
      list.innerHTML = '<p class="loading">Aucun texte disponible pour le moment.</p>';
      return;
    }
    renderFilter();
    renderList();
  } catch (err) {
    list.innerHTML = '<p class="loading">Impossible de charger le catalogue de textes.</p>';
    console.error(err);
  }
}

toggleEditorLink();
loadCatalog();
