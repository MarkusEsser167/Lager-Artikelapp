import { scanField } from '../formFields.js';
import { loadArtikelLagerplatzListe, loadLagerplatzListe } from '../refData.js';

// Lagerplatz-Check (Gegencheck, ab v1.4.6, nur Standort 106): Lagerplatz wählen → alle Artikel,
// die laut System (data/artikel-lagerplatz.xlsx) auf diesem Platz stehen, werden aufgelistet und
// können einzeln abgehakt werden. Ist der Platz für einen Artikel nur REFERENZlagerplatz (nicht
// Hauptlagerplatz), wird das deutlich markiert. Es wird nichts gesendet – die Häkchen werden nur
// auf dem Tablet gespeichert (localStorage, je Lagerplatz), damit sie beim Wechseln des Platzes
// oder Neuladen der App erhalten bleiben.
const STORE_PREFIX = 'lagerplatzCheck:';

function ladeHaken(platz) {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORE_PREFIX + platz.toLowerCase()) || '[]'));
  } catch {
    return new Set();
  }
}
function speichereHaken(platz, set) {
  try {
    if (set.size) localStorage.setItem(STORE_PREFIX + platz.toLowerCase(), JSON.stringify([...set]));
    else localStorage.removeItem(STORE_PREFIX + platz.toLowerCase());
  } catch {
    /* Speicher nicht verfügbar – Häkchen gelten dann nur bis zum Verlassen der Seite. */
  }
}

// Rolle des Platzes für einen Artikel: Haupt- oder Referenzlagerplatz (gleiche Regel wie in der
// Lagerplatz-Erfassung: ein einzelner Platz gilt als Hauptlagerplatz, auch ohne Kennzeichen).
function rolle(artikel, platz) {
  const locs = artikel.locations || [];
  const ziel = platz.toLowerCase();
  const treffer = locs.find((l) => String(l.code).trim().toLowerCase() === ziel);
  if (!treffer) return null;
  const andere = locs.filter((l) => l !== treffer).map((l) => l.code);
  const hauptPlatz = locs.find((l) => l.haupt);
  if (!treffer.haupt && locs.length > 1 && hauptPlatz) {
    return { key: 'referenz', hauptPlatz: hauptPlatz.code, andere };
  }
  return { key: 'haupt', andere };
}

export async function renderLagerplatzCheck(container, router) {
  container.innerHTML = '';

  const backBtn = document.createElement('button');
  backBtn.className = 'btn-back';
  backBtn.textContent = '← Zurück';
  backBtn.addEventListener('click', () => router.navigate(''));
  container.appendChild(backBtn);

  const header = document.createElement('div');
  header.className = 'view-header';
  header.innerHTML = `
    <h1>Lagerplatz-Check</h1>
    <p class="view-subtitle">Gegencheck: Welche Artikel stehen laut System auf dem Lagerplatz? Vor Ort abhaken.</p>
  `;
  container.appendChild(header);

  const loading = document.createElement('div');
  loading.className = 'empty-state';
  loading.textContent = 'Lade Lagerplatz- und Artikelliste…';
  container.appendChild(loading);

  const [artikelLagerplatzListe, lagerplatzListe] = await Promise.all([
    loadArtikelLagerplatzListe(),
    loadLagerplatzListe(),
  ]);
  loading.remove();

  // Plätze für die Suche: Lagerplatzliste plus alle Plätze, die in der Referenzliste vorkommen.
  const platzMap = new Map(lagerplatzListe.map((l) => [l.code.toLowerCase(), l]));
  artikelLagerplatzListe.forEach((a) =>
    (a.locations || []).forEach((l) => {
      const k = String(l.code).trim().toLowerCase();
      if (k && !platzMap.has(k)) platzMap.set(k, { code: String(l.code).trim(), bezeichnung: '' });
    })
  );
  const platzItems = [...platzMap.values()];

  const section = document.createElement('div');
  section.className = 'section';
  container.appendChild(section);

  const result = document.createElement('div');
  container.appendChild(result);

  const lagerplatz = scanField({
    id: 'check-lagerplatz',
    label: 'Lagerplatz *',
    placeholder: 'Lagerplatz scannen, eingeben oder suchen',
    items: platzItems,
    valueKey: 'code',
    labelKey: 'bezeichnung',
    onSelect: (p) => zeige(p.code),
  });
  section.appendChild(lagerplatz.wrap);
  // Freie Eingabe (z.B. Platz, der in keiner Liste steht) auch per Enter/Verlassen des Feldes prüfen.
  lagerplatz.input.addEventListener('change', () => {
    const v = lagerplatz.input.value.trim();
    if (v && !platzMap.has(v.toLowerCase())) zeige(v);
  });

  function zeige(platzRaw) {
    const platz = String(platzRaw || '').trim();
    result.innerHTML = '';
    if (!platz) return;
    const codeAnzeige = (platzMap.get(platz.toLowerCase()) || { code: platz }).code;

    const artikel = artikelLagerplatzListe
      .map((a) => ({ a, r: rolle(a, platz) }))
      .filter((x) => x.r)
      .sort((x, y) => String(x.a.nummer).localeCompare(String(y.a.nummer), 'de', { numeric: true }));

    const sec = document.createElement('div');
    sec.className = 'section';
    result.appendChild(sec);

    if (!artikel.length) {
      sec.innerHTML = `<div class="empty-state">Laut System stehen auf <strong>${escapeHtml(codeAnzeige)}</strong> keine Artikel.</div>`;
      return;
    }

    const haken = ladeHaken(codeAnzeige);
    // Häkchen von Artikeln, die nicht mehr auf dem Platz stehen (neue Liste), nicht mitzählen.
    const nummern = new Set(artikel.map((x) => x.a.nummer));
    [...haken].forEach((n) => { if (!nummern.has(n)) haken.delete(n); });

    const nRef = artikel.filter((x) => x.r.key === 'referenz').length;
    const summary = document.createElement('div');
    summary.className = 'check-summary';
    sec.appendChild(summary);

    if (nRef) {
      const warn = document.createElement('div');
      warn.className = 'error-box';
      warn.innerHTML = `⚠️ <strong>${nRef} ${nRef === 1 ? 'Artikel hat' : 'Artikel haben'}</strong> ${escapeHtml(codeAnzeige)} nur als ` +
        '<strong>Referenzlagerplatz</strong> eingetragen (rot markiert) – der Hauptlagerplatz ist ein anderer.';
      sec.appendChild(warn);
    }

    const list = document.createElement('div');
    list.className = 'check-list';
    sec.appendChild(list);

    const aktualisiere = () => {
      summary.innerHTML = `<strong>${escapeHtml(codeAnzeige)}</strong>: ${artikel.length} Artikel laut System · ` +
        `<span class="${haken.size === artikel.length ? 'check-done' : ''}">${haken.size} von ${artikel.length} abgehakt</span>`;
      resetBtn.disabled = !haken.size;
    };

    artikel.forEach(({ a, r }) => {
      const row = document.createElement('label');
      row.className = 'check-row' + (r.key === 'referenz' ? ' check-ref' : '') + (haken.has(a.nummer) ? ' checked' : '');
      const hinweis = r.key === 'referenz'
        ? `<span class="badge badge-verschrottung">Referenzlagerplatz</span> <span class="check-sub">Hauptlagerplatz: <strong>${escapeHtml(r.hauptPlatz)}</strong></span>`
        : `<span class="badge badge-fertig">Hauptlagerplatz</span>${r.andere.length ? ` <span class="check-sub">Weitere Plätze: ${escapeHtml(r.andere.join(', '))}</span>` : ''}`;
      row.innerHTML = `
        <input type="checkbox" ${haken.has(a.nummer) ? 'checked' : ''} />
        <span class="check-body">
          <span class="check-title">${escapeHtml(a.nummer)}</span>
          <span class="check-text">${escapeHtml(a.bezeichnung || '')}</span>
          <span class="check-hint">${hinweis}</span>
        </span>
      `;
      const cb = row.querySelector('input');
      cb.addEventListener('change', () => {
        if (cb.checked) haken.add(a.nummer); else haken.delete(a.nummer);
        row.classList.toggle('checked', cb.checked);
        speichereHaken(codeAnzeige, haken);
        aktualisiere();
      });
      list.appendChild(row);
    });

    const resetBtn = document.createElement('button');
    resetBtn.className = 'btn btn-ghost btn-block';
    resetBtn.textContent = 'Alle Häkchen auf diesem Platz entfernen';
    resetBtn.addEventListener('click', () => {
      if (!confirm(`Alle Häkchen für ${codeAnzeige} entfernen?`)) return;
      haken.clear();
      speichereHaken(codeAnzeige, haken);
      zeige(codeAnzeige);
    });
    sec.appendChild(resetBtn);
    aktualisiere();
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
