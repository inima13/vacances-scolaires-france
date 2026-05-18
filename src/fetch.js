#!/usr/bin/env node
/**
 * vacances-scolaires-france — fetcher CLI
 *
 * Récupère le calendrier scolaire officiel depuis l'API data.gouv.fr,
 * normalise les données et exporte en JSON / CSV / iCal.
 *
 * Documentation : https://github.com/inima13/vacances-scolaires-france
 * Source des données : https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/
 * Version interactive : https://iniprof.fr/vacances-scolaires
 *
 * Licence : MIT (code) — Licence Ouverte 2.0 Etalab (données)
 */

import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const API_BASE = 'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records';
const PAGE_SIZE = 100;
const MAX_PAGES = 30;
const USER_AGENT = 'vacances-scolaires-france/1.0 (+https://github.com/inima13/vacances-scolaires-france)';

const ZONE_ALIASES = {
  'Zone A': 'A',
  'Zone B': 'B',
  'Zone C': 'C',
  'Corse': 'Corse',
};

/**
 * Fetch une page de l'API et applique un retry exponentiel sur 429/5xx.
 */
async function fetchPage(url, attempt = 1) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } });

  if (res.status === 429 || res.status >= 500) {
    if (attempt >= 5) throw new Error(`Échec API après ${attempt} tentatives : ${res.status}`);
    const delay = 500 * Math.pow(2, attempt - 1);
    await new Promise((r) => setTimeout(r, delay));
    return fetchPage(url, attempt + 1);
  }

  if (!res.ok) throw new Error(`API a retourné ${res.status} ${res.statusText} pour ${url}`);
  return res.json();
}

/**
 * Récupère toutes les périodes pour une année scolaire donnée.
 *
 * @param {object} opts
 * @param {string} opts.year - Année scolaire au format "2025-2026"
 * @param {string[]} [opts.zones] - Filtrer par zones (ex. ['A', 'B'])
 * @param {boolean} [opts.includeOutreMer] - Inclure DOM-TOM (défaut false)
 */
export async function fetchCalendrier({ year, zones, includeOutreMer = false } = {}) {
  if (!year || !/^\d{4}-\d{4}$/.test(year)) {
    throw new Error(`year doit être au format YYYY-YYYY (reçu : ${year})`);
  }

  const where = `annee_scolaire="${year}"`;
  let all = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${API_BASE}?where=${encodeURIComponent(where)}&limit=${PAGE_SIZE}&offset=${offset}&order_by=start_date`;
    const data = await fetchPage(url);
    const results = data.results || [];
    if (results.length === 0) break;
    all = all.concat(results);
    if (results.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  let periodes = all.map(normaliser).filter(Boolean);

  const seen = new Set();
  periodes = periodes.filter((p) => {
    const key = `${p.libelle}|${p.zone}|${p.date_debut}|${p.date_fin}|${p.population}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (zones && zones.length > 0) {
    const want = new Set(zones.map((z) => z.toUpperCase()));
    periodes = periodes.filter((p) => want.has(p.zone.toUpperCase()));
  }

  if (!includeOutreMer) {
    const metropole = new Set(['A', 'B', 'C', 'CORSE']);
    periodes = periodes.filter((p) => metropole.has(p.zone.toUpperCase()));
  }

  return {
    annee_scolaire: year,
    source: 'https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/',
    derniere_maj: new Date().toISOString(),
    periodes,
  };
}

function normaliser(record) {
  if (!record?.start_date || !record?.end_date || !record?.description) return null;

  const start = record.start_date.slice(0, 10);
  const endInclusive = decrementerJour(record.end_date.slice(0, 10));
  const duree = calculerDuree(start, endInclusive);

  return {
    libelle: record.description,
    zone: ZONE_ALIASES[record.zones] || record.zones || 'Inconnue',
    date_debut: start,
    date_fin: endInclusive,
    duree_jours: duree,
    population: record.population || 'Élèves',
    annee_scolaire: record.annee_scolaire,
  };
}

function decrementerJour(yyyymmdd) {
  const d = new Date(yyyymmdd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function calculerDuree(debut, fin) {
  const d1 = new Date(debut + 'T00:00:00Z');
  const d2 = new Date(fin + 'T00:00:00Z');
  return Math.round((d2 - d1) / 86400000) + 1;
}

/**
 * Convertit un objet calendrier en chaîne CSV.
 */
export function toCSV(data) {
  const header = 'annee_scolaire,zone,libelle,date_debut,date_fin,duree_jours,population';
  const rows = data.periodes.map((p) =>
    [p.annee_scolaire, p.zone, csvEscape(p.libelle), p.date_debut, p.date_fin, p.duree_jours, csvEscape(p.population)].join(',')
  );
  return [header, ...rows].join('\n');
}

function csvEscape(s) {
  if (typeof s !== 'string') return s;
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/**
 * Convertit un objet calendrier en chaîne iCal (RFC 5545).
 */
export function toICal(data) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MBS Media Z//vacances-scolaires-france 1.0//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Vacances scolaires France ${data.annee_scolaire}`,
    'X-WR-CALDESC:Calendrier des vacances scolaires France - https://iniprof.fr/vacances-scolaires',
    'X-WR-TIMEZONE:Europe/Paris',
  ];

  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  for (const p of data.periodes) {
    const uid = `${p.annee_scolaire}-${p.zone}-${p.libelle}-${p.date_debut}`.replace(/[^a-zA-Z0-9-]/g, '_') + '@vacances-scolaires-france';
    const dtstart = p.date_debut.replace(/-/g, '');
    const dtend = incrementerJour(p.date_fin).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dtstart}`,
      `DTEND;VALUE=DATE:${dtend}`,
      `SUMMARY:${icalEscape(p.libelle + ' (Zone ' + p.zone + ')')}`,
      `DESCRIPTION:${icalEscape('Vacances scolaires - ' + p.population + ' - ' + p.duree_jours + ' jours. Source : data.gouv.fr. Plus d info : https://iniprof.fr/vacances-scolaires')}`,
      `CATEGORIES:Vacances scolaires,Zone ${p.zone}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function incrementerJour(yyyymmdd) {
  const d = new Date(yyyymmdd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function icalEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

async function main() {
  const { values } = parseArgs({
    options: {
      year: { type: 'string' },
      output: { type: 'string' },
      format: { type: 'string', default: 'json' },
      zone: { type: 'string', multiple: true },
      'include-outre-mer': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help || !values.year) {
    console.log(`
vacances-scolaires-france — wrapper API data.gouv.fr

Usage :
  node src/fetch.js --year 2025-2026 [options]

Options :
  --year <YYYY-YYYY>       Année scolaire (obligatoire)
  --output <file>          Fichier de sortie (défaut : stdout)
  --format <json|csv|ical> Format de sortie (défaut : json)
  --zone <A|B|C|Corse>     Filtrer une zone (peut être répété)
  --include-outre-mer      Inclure DOM-TOM
  -h, --help               Affiche cette aide

Exemples :
  node src/fetch.js --year 2025-2026
  node src/fetch.js --year 2025-2026 --format ical --output cal.ics
  node src/fetch.js --year 2025-2026 --zone A --zone B

Documentation : https://github.com/inima13/vacances-scolaires-france
Version web   : https://iniprof.fr/vacances-scolaires
`);
    process.exit(values.help ? 0 : 1);
  }

  try {
    const data = await fetchCalendrier({
      year: values.year,
      zones: values.zone,
      includeOutreMer: values['include-outre-mer'],
    });

    console.error(`✓ ${data.periodes.length} périodes récupérées depuis data.education.gouv.fr (${values.year})`);

    let output;
    switch (values.format) {
      case 'csv':
        output = toCSV(data);
        break;
      case 'ical':
      case 'ics':
        output = toICal(data);
        break;
      case 'json':
      default:
        output = JSON.stringify(data, null, 2);
    }

    if (values.output) {
      await writeFile(values.output, output, 'utf8');
      console.error(`→ ${values.output} (${(output.length / 1024).toFixed(1)} KB)`);
    } else {
      process.stdout.write(output);
      if (values.format !== 'json' || !process.stdout.isTTY) process.stdout.write('\n');
    }
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('fetch.js')) {
  main();
}
