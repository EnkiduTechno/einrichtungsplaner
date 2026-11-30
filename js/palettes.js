/* Colour palettes: a built-in general palette (own names and values) plus palettes imported from files.
   Imported palettes are kept in this browser only. Accepted files: JSON ({ name, colors: [{ name, hex, code, group }] }
   or a plain array) and CSV/TSV with a name and a hex column (comma, semicolon or tab; header row optional). */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const C = () => RP.color;
const LS = 'einrichtungsplaner:palettes', MAX_COLORS = 3000, MAX_PALETTES = 12;

const B = (name, hex) => ({ name, hex, code: '', group: '' });
const BUILTIN = { id: 'grund', builtin: true, name: 'Grundfarben (allgemein)', source: '', colors: [
  B('Reinweiß', '#f7f7f5'), B('Kalkweiß', '#f3f1ec'), B('Altweiß', '#eee8dc'), B('Leinenweiß', '#ebe4d6'), B('Kaschmir', '#e3d8c6'), B('Elfenbein', '#efe7d2'),
  B('Nebelgrau', '#d9d9d4'), B('Kieselgrau', '#bdbab2'), B('Steingrau', '#8e8c86'), B('Schiefer', '#5b5e61'), B('Anthrazit', '#3c3f42'), B('Taupe', '#a39888'),
  B('Sand', '#d8c7a8'), B('Hafer', '#cdb894'), B('Cappuccino', '#a8896b'), B('Nougat', '#8a6a50'), B('Schokolade', '#5a4033'),
  B('Pistazie', '#c3cfa5'), B('Salbei', '#9ca88c'), B('Eukalyptus', '#7f9a8c'), B('Olive', '#7a7a52'), B('Moos', '#5d6b4a'), B('Tannengrün', '#2f4a3e'),
  B('Mint', '#bfdccf'), B('Türkis', '#5fa3a0'), B('Petrol', '#2f5d66'),
  B('Himmel', '#b9cfdc'), B('Taubenblau', '#8d9fae'), B('Rauchblau', '#6f8393'), B('Jeansblau', '#4f6a86'), B('Nachtblau', '#24344d'),
  B('Puder', '#ecd8d0'), B('Rosé', '#e5c3b8'), B('Altrosa', '#c9a0a0'), B('Koralle', '#e07f68'), B('Aprikose', '#efb48c'),
  B('Terracotta', '#b8674a'), B('Ziegel', '#a5523f'), B('Rost', '#9c4f32'), B('Bordeaux', '#6e2f35'),
  B('Vanille', '#f0e3b6'), B('Zitronensorbet', '#eee39a'), B('Senf', '#c89b3c'), B('Ocker', '#b98b46'),
  B('Lavendel', '#b8b1c9'), B('Mauve', '#9d8090'), B('Aubergine', '#4e3646'), B('Tiefschwarz', '#232323')
] };

/* ---- parsing ---- */
const clean = (v, max) => typeof v === 'string' ? v.trim().slice(0, max || 60) : typeof v === 'number' ? String(v) : '';
function finish(name, colors) {
  const seen = new Set(), out = [];
  for (const c of colors) {
    const hex = C().normHex(c.hex); if (!hex) continue;
    const name2 = clean(c.name) || hex, key = hex + '|' + name2.toLowerCase();
    if (seen.has(key)) continue; seen.add(key);
    out.push({ name: name2, hex, code: clean(c.code), group: clean(c.group) });
    if (out.length >= MAX_COLORS) break;
  }
  return out.length ? { name: clean(name) || 'Importierte Palette', colors: out } : null;
}
const pickKey = (o, keys) => { for (const k of keys) if (o[k] != null) return o[k]; return undefined; };
function fromJSON(data, fallbackName) {
  const list = Array.isArray(data) ? data : data && Array.isArray(data.colors) ? data.colors : data && Array.isArray(data.farben) ? data.farben : null;
  if (!list) return null;
  const meta = data && !Array.isArray(data) ? { note: clean(data.note, 400), source: clean(data.source, 200) } : {};
  const pal = finish((data && !Array.isArray(data) && data.name) || fallbackName, list.filter(c => c && typeof c === 'object').map(c => ({
    name: pickKey(c, ['name', 'Name', 'title', 'farbton', 'Farbton']), hex: pickKey(c, ['hex', 'HEX', 'Hex', 'color', 'farbe', 'Farbe', 'value']),
    code: pickKey(c, ['code', 'Code', 'nr', 'Nr', 'number', 'id']), group: pickKey(c, ['group', 'collection', 'kollektion', 'Kollektion', 'family']) })));
  return pal && Object.assign(pal, meta);
}
const looksHex = v => /^#?[0-9a-f]{6}$|^#[0-9a-f]{3}$/i.test(String(v).trim());
function fromCSV(text, fallbackName) {
  const lines = text.split(/\r?\n/).filter(x => x.trim()); if (!lines.length) return null;
  const head = lines[0], delim = ['\t', ';', ','].map(d => [d, head.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = lines.map(line => line.split(delim).map(c => c.trim().replace(/^"(.*)"$/, '$1')));
  return finish(fallbackName, rows.map(cells => {
    const hi = cells.findIndex(looksHex); if (hi < 0) return {};
    const rest = cells.filter((_, i) => i !== hi);
    const ni = rest.findIndex(c => c && !/^\d+$/.test(c));
    return { hex: cells[hi], name: ni >= 0 ? rest[ni] : '', code: rest.filter((_, i) => i !== ni).find(Boolean) || '' };
  }));
}
function parse(text, filename) {
  if (typeof text !== 'string' || !text.trim() || text.length > 5e6) return null;
  const base = String(filename || '').replace(/\.[^.]+$/, '').replace(/[._-]+palette$/i, '');
  const t = text.trim();
  if (t[0] === '{' || t[0] === '[') { try { return fromJSON(JSON.parse(t), base); } catch (e) { return null; } }
  return fromCSV(t, base);
}

/* ---- storage (falls back to memory where localStorage is missing) ---- */
let memory = [];
const read = () => { try { const s = root.localStorage && root.localStorage.getItem(LS); const v = s ? JSON.parse(s) : memory; return Array.isArray(v) ? v : []; } catch (e) { return memory; } };
const write = list => { memory = list; try { if (root.localStorage) root.localStorage.setItem(LS, JSON.stringify(list)); return true; } catch (e) { return false; } };
const list = () => [BUILTIN].concat(read().filter(p => p && Array.isArray(p.colors)));
function add(pal) {
  const cur = read(); if (cur.length >= MAX_PALETTES) return null;
  const clean2 = finish(pal.name, pal.colors || []); if (!clean2) return null;
  const p = Object.assign({ id: 'p' + Math.random().toString(36).slice(2, 9), source: clean(pal.source || '', 200), note: clean(pal.note || '', 400) }, clean2);
  return write(cur.concat([p])) ? p : (memory = cur.concat([p]), p);
}
function remove(id) { write(read().filter(p => p.id !== id)); }
const get = id => list().find(p => p.id === id) || null;

RP.palettes = { BUILTIN, parse, list, add, remove, get, MAX_COLORS };
})(typeof window !== 'undefined' ? window : globalThis);
