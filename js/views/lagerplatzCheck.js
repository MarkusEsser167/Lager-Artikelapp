import { scanField, normEan, eanList } from '../formFields.js';
import { loadArtikelListe, loadArtikelLagerplatzListe, loadLagerplatzListe } from '../refData.js';
import { startMultiScan, isMultiScanSupported } from '../massScan.js';

// Lagerplatz-Check (Gegencheck, ab v1.4.6, nur Standort 106): Lagerplatz wählen → alle Artikel,
// die laut System (data/artikel-lagerplatz.xlsx) auf diesem Platz stehen, werden aufgelistet und
// können einzeln abgehakt werden. Ist der Platz für einen Artikel nur REFERENZlagerplatz (nicht
// Hauptlagerplatz), wird das deutlich markiert.
// Ab v1.4.7 auch per Scan: Kamera (bleibt offen, erkennt mehrere Codes) oder Einzelscan/Eingabe.
// Ein gescannter Artikel, der auf dem Platz stehen soll, wird abgehakt; steht er laut System NICHT
// dort, wird er rot gemeldet und unter „Nicht erwartet“ aufgelistet.
// Es wird nichts gesendet – Häkchen und „Nicht erwartet“ werden nur auf dem Tablet gespeichert
// (localStorage, je Lagerplatz), damit sie beim Wechseln des Platzes oder Neuladen erhalten bleiben.
const STORE_PREFIX = 'lagerplatzCheck:';

function ladeStand(platz) {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_PREFIX + platz.toLowerCase()) || '[]');
    // v1.4.6 speicherte nur ein Array der abgehakten Artikelnummern.
    if (Array.isArray(v)) return { haken: new Set(v), fremd: [] };
    return { haken: new Set(v.haken || []), fremd: Array.isArray(v.fremd) ? v.fremd : [] };
  } catch {
    return { haken: new Set(), fremd: [] };
  }
}
function speichereStand(platz, stand) {
  try {
    const key = STORE_PREFIX + platz.toLowerCase();
    if (stand.haken.size || stand.fremd.length) {
      localStorage.setItem(key, JSON.stringify({ haken: [...stand.haken], fremd: stand.fremd }));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    /* Speicher nicht verfügbar – Stand gilt dann nur bis zum Verlassen der Seite. */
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
    <p class="view-subtitle">Gegencheck: Welche Artikel stehen laut System auf dem Lagerplatz? Vor Ort abhaken oder scannen.</p>
  `;
  container.appendChild(header);

  const loading = document.createElement('div');
  loading.className = 'empty-state';
  loading.textContent = 'Lade Lagerplatz- und Artikelliste…';
  container.appendChild(loading);

  const [artikelLagerplatzListe, lagerplatzListe, artikelListe] = await Promise.all([
    loadArtikelLagerplatzListe(),
    loadLagerplatzListe(),
    loadArtikelListe(),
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

  // Nachschlage-Indizes für gescannte Codes: Artikelnummer und jede EAN → Artikel (Artikelliste
  // plus Referenzliste, damit auch Artikel gefunden werden, die nur dort stehen).
  const byNummer = new Map();
  const byEan = new Map();
  const merke = (a) => {
    const k = String(a.nummer).trim().toLowerCase();
    if (!byNummer.has(k)) byNummer.set(k, a);
    eanList(a.ean).forEach((e) => {
      if (!byEan.has(e)) byEan.set(e, []);
      if (!byEan.get(e).some((x) => x.nummer === a.nummer)) byEan.get(e).push(a);
    });
  };
  artikelListe.forEach(merke);
  artikelLagerplatzListe.forEach(merke);
  const systemByNummer = new Map(artikelLagerplatzListe.map((a) => [a.nummer, a]));
  const resolveCode = (raw) => {
    const direkt = byNummer.get(String(raw).trim().toLowerCase());
    if (direkt) return [direkt];
    const n = normEan(raw);
    return n.length >= 6 ? byEan.get(n) || [] : [];
  };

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
    const aufPlatz = new Map(artikel.map((x) => [x.a.nummer, x]));

    const stand = ladeStand(codeAnzeige);
    // Häkchen von Artikeln, die nicht mehr auf dem Platz stehen (neue Liste), nicht mitzählen.
    [...stand.haken].forEach((n) => { if (!aufPlatz.has(n)) stand.haken.delete(n); });
    const speichern = () => speichereStand(codeAnzeige, stand);

    const sec = document.createElement('div');
    sec.className = 'section';
    result.appendChild(sec);

    const summary = document.createElement('div');
    summary.className = 'check-summary';
    sec.appendChild(summary);

    if (!artikel.length) {
      const leer = document.createElement('div');
      leer.className = 'empty-state';
      leer.innerHTML = `Laut System stehen auf <strong>${escapeHtml(codeAnzeige)}</strong> keine Artikel.`;
      sec.appendChild(leer);
    }

    const nRef = artikel.filter((x) => x.r.key === 'referenz').length;
    if (nRef) {
      const warn = document.createElement('div');
      warn.className = 'error-box';
      warn.innerHTML = `⚠️ <strong>${nRef} ${nRef === 1 ? 'Artikel hat' : 'Artikel haben'}</strong> ${escapeHtml(codeAnzeige)} nur als ` +
        '<strong>Referenzlagerplatz</strong> eingetragen (rot markiert) – der Hauptlagerplatz ist ein anderer.';
      sec.appendChild(warn);
    }

    // ---- Scannen: Kamera (mehrere Codes, bleibt offen) oder Einzelscan/Eingabe ----
    const scanBox = document.createElement('div');
    scanBox.className = 'check-scan';
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'btn btn-primary btn-block';
    camBtn.textContent = '📷 Artikel per Kamera abhaken';
    scanBox.appendChild(camBtn);
    if (!isMultiScanSupported()) {
      camBtn.disabled = true;
      const hint = document.createElement('div');
      hint.className = 'check-sub';
      hint.textContent = 'Kamera-Erkennung auf diesem Gerät nicht verfügbar – Artikel unten eingeben oder abhaken.';
      scanBox.appendChild(hint);
    }
    const einzel = scanField({
      id: 'check-artikel',
      label: 'Artikel scannen oder eingeben (Nummer/EAN)',
      placeholder: 'Artikelnummer oder EAN',
    });
    scanBox.appendChild(einzel.wrap);
    const meldung = document.createElement('div');
    meldung.className = 'check-meldung';
    meldung.hidden = true;
    scanBox.appendChild(meldung);
    sec.appendChild(scanBox);

    const list = document.createElement('div');
    list.className = 'check-list';
    sec.appendChild(list);

    const fremdSec = document.createElement('div');
    sec.appendChild(fremdSec);

    const resetBtn = document.createElement('button');
    resetBtn.className = 'btn btn-ghost btn-block';
    resetBtn.textContent = 'Alle Häkchen auf diesem Platz entfernen';
    resetBtn.addEventListener('click', () => {
      if (!confirm(`Alle Häkchen und gescannten Fremdartikel für ${codeAnzeige} entfernen?`)) return;
      stand.haken.clear();
      stand.fremd = [];
      speichern();
      zeige(codeAnzeige);
    });
    sec.appendChild(resetBtn);

    const rows = new Map();
    artikel.forEach(({ a, r }) => {
      const row = document.createElement('label');
      row.className = 'check-row' + (r.key === 'referenz' ? ' check-ref' : '');
      const hinweis = r.key === 'referenz'
        ? `<span class="badge badge-verschrottung">Referenzlagerplatz</span> <span class="check-sub">Hauptlagerplatz: <strong>${escapeHtml(r.hauptPlatz)}</strong></span>`
        : `<span class="badge badge-fertig">Hauptlagerplatz</span>${r.andere.length ? ` <span class="check-sub">Weitere Plätze: ${escapeHtml(r.andere.join(', '))}</span>` : ''}`;
      row.innerHTML = `
        <input type="checkbox" />
        <span class="check-body">
          <span class="check-title">${escapeHtml(a.nummer)}</span>
          <span class="check-text">${escapeHtml(a.bezeichnung || '')}</span>
          <span class="check-hint">${hinweis}</span>
        </span>
      `;
      const cb = row.querySelector('input');
      cb.addEventListener('change', () => setzeHaken(a.nummer, cb.checked));
      rows.set(a.nummer, { row, cb });
      list.appendChild(row);
    });

    function setzeHaken(nummer, an) {
      if (an) stand.haken.add(nummer); else stand.haken.delete(nummer);
      speichern();
      aktualisiere();
    }

    function aktualisiere() {
      rows.forEach(({ row, cb }, nummer) => {
        const an = stand.haken.has(nummer);
        cb.checked = an;
        row.classList.toggle('checked', an);
      });
      summary.innerHTML = `<strong>${escapeHtml(codeAnzeige)}</strong>: ${artikel.length} Artikel laut System · ` +
        `<span class="${artikel.length && stand.haken.size === artikel.length ? 'check-done' : ''}">${stand.haken.size} von ${artikel.length} abgehakt</span>` +
        (stand.fremd.length ? ` · <span class="check-fremd-count">${stand.fremd.length} nicht erwartet</span>` : '');
      resetBtn.disabled = !stand.haken.size && !stand.fremd.length;
      fremdSec.innerHTML = '';
      if (stand.fremd.length) {
        const box = document.createElement('div');
        box.className = 'error-box check-fremd';
        box.innerHTML = `<strong>❗ Gescannt, aber laut System NICHT auf ${escapeHtml(codeAnzeige)} (${stand.fremd.length}):</strong>` +
          '<ul>' + stand.fremd.map((f) =>
            `<li><strong>${escapeHtml(f.nummer || f.code)}</strong> ${escapeHtml(f.bezeichnung || (f.nummer ? '' : '– Code nicht in Artikelliste'))}` +
            `${f.system ? ` <span class="check-sub">· laut System auf: ${escapeHtml(f.system)}</span>` : f.nummer ? ' <span class="check-sub">· kein Lagerplatz im System</span>' : ''}</li>`
          ).join('') + '</ul>';
        fremdSec.appendChild(box);
      }
    }

    // Einen gescannten/eingegebenen Code verarbeiten. Ergebnis: 'abgehakt' | 'schon' | 'fremd' | 'platz' | 'leer'
    function verarbeite(raw, { unbekanntMerken = true } = {}) {
      const code = String(raw || '').trim();
      if (!code) return { key: 'leer' };
      const k = resolveCode(code);
      if (!k.length) {
        if (platzMap.has(code.toLowerCase())) return { key: 'platz' }; // Lagerplatz-Etikett im Bild
        // Kamera: fremde Barcodes auf Verpackungen o.ä. nicht als „nicht erwartet“ merken.
        if (!unbekanntMerken) return { key: 'unbekannt' };
        if (!stand.fremd.some((f) => f.code === code)) stand.fremd.push({ code, nummer: '', bezeichnung: '', system: '' });
        speichern();
        aktualisiere();
        return { key: 'fremd', text: `Code ${code} ist nicht in der Artikelliste.` };
      }
      // Bei mehreren Artikeln mit derselben EAN den nehmen, der auf dem Platz stehen soll.
      const a = k.find((x) => aufPlatz.has(x.nummer)) || k[0];
      if (aufPlatz.has(a.nummer)) {
        if (stand.haken.has(a.nummer)) return { key: 'schon', a };
        setzeHaken(a.nummer, true);
        return { key: 'abgehakt', a };
      }
      const sys = systemByNummer.get(a.nummer);
      if (!stand.fremd.some((f) => f.nummer === a.nummer)) {
        stand.fremd.push({ code, nummer: a.nummer, bezeichnung: a.bezeichnung || '', system: (sys && sys.lagerplatz) || '' });
      }
      speichern();
      aktualisiere();
      return { key: 'fremd', a, system: (sys && sys.lagerplatz) || '' };
    }

    function zeigeMeldung(res) {
      meldung.hidden = false;
      meldung.className = 'check-meldung ' + (res.key === 'fremd' ? 'warn' : res.key === 'abgehakt' ? 'ok' : '');
      const name = res.a ? `${res.a.nummer} – ${res.a.bezeichnung || ''}` : '';
      meldung.textContent =
        res.key === 'abgehakt' ? `✅ Abgehakt: ${name}`
        : res.key === 'schon' ? `☑️ War schon abgehakt: ${name}`
        : res.key === 'platz' ? 'Das ist ein Lagerplatz-Etikett, kein Artikel.'
        : res.key === 'fremd' ? (res.a
          ? `❗ NICHT auf ${codeAnzeige} laut System: ${name}${res.system ? ` (laut System auf: ${res.system})` : ' (kein Lagerplatz im System)'}`
          : `❗ ${res.text}`)
        : '';
      if (res.key === 'abgehakt' || res.key === 'schon') {
        const r = rows.get(res.a.nummer);
        if (r) r.row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      if (res.key === 'fremd' && navigator.vibrate) navigator.vibrate([150, 80, 150]);
    }

    einzel.input.addEventListener('change', () => {
      const res = verarbeite(einzel.input.value);
      if (res.key === 'leer') return;
      zeigeMeldung(res);
      einzel.input.value = '';
    });

    camBtn.addEventListener('click', async () => {
      await startMultiScan({
        title: `Lagerplatz-Check ${codeAnzeige}`,
        lookup: (raw) => {
          const k = resolveCode(raw);
          if (!k.length) return null;
          const a = k.find((x) => aufPlatz.has(x.nummer)) || k[0];
          const ok = aufPlatz.has(a.nummer);
          return {
            known: true,
            warn: !ok,
            short: a.nummer,
            label: `${ok ? '✅' : '❗ NICHT AUF DIESEM PLATZ –'} ${a.nummer} – ${a.bezeichnung || ''}`,
          };
        },
        // Mitgezählt werden neu abgehakte Artikel (grün) und Artikel, die laut System NICHT auf dem
        // Platz stehen (rot, mit Warnzeile + Vibration); schon abgehakte und unbekannte Codes grau.
        onCapture: (raw) => ['abgehakt', 'fremd'].includes(verarbeite(raw, { unbekanntMerken: false }).key),
        warnText: (w) => `❗ ${w.length} Artikel laut System NICHT auf ${codeAnzeige}: ${w.map((x) => x.short).join(', ')}`,
      });
      aktualisiere();
    });

    aktualisiere();
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
