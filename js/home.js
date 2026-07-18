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

function textCard(entry) {
  const a = document.createElement('a');
  a.className = 'text-card';
  a.href = `reader.html?id=${encodeURIComponent(entry.id)}`;
  a.innerHTML = `
    <div>
      <div class="text-card-title">${entry.title}</div>
      <div class="text-card-sub">${entry.titleTranslation || ''}</div>
    </div>
    <div class="text-card-meta">${entry.level || ''}<br>${formatDuration(entry.duration || 0)}</div>
  `;
  return a;
}

async function loadCatalog() {
  const list = document.getElementById('text-list');
  try {
    const res = await fetch('data/catalog.json');
    const catalog = await res.json();
    if (!catalog.length) {
      list.innerHTML = '<p class="loading">Aucun texte disponible pour le moment.</p>';
      return;
    }

    // Groupe par série (dossier). Les textes sans série sont regroupés en
    // dernier, sans en-tête si aucune série n'existe.
    const groups = new Map();
    for (const entry of catalog) {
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
  } catch (err) {
    list.innerHTML = '<p class="loading">Impossible de charger le catalogue de textes.</p>';
    console.error(err);
  }
}

toggleEditorLink();
loadCatalog();
