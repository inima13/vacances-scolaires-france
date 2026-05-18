# API & utilisation programmatique

Ce document détaille l'API JavaScript publique de `vacances-scolaires-france`. Pour un usage CLI, voir le [README](../README.md).

## Sommaire

- [Installation](#installation)
- [`fetchCalendrier(opts)`](#fetchcalendrieropts)
- [`toICal(data)`](#toicaldata)
- [`toCSV(data)`](#tocsvdata)
- [Stratégie de retry](#stratégie-de-retry)
- [Limites de l'API officielle](#limites-de-lapi-officielle)
- [Voir aussi](#voir-aussi)

## Installation

```bash
npm install vacances-scolaires-france
```

Ou en clonant le dépôt directement :

```bash
git clone https://github.com/inima13/vacances-scolaires-france.git
cd vacances-scolaires-france
```

Aucune dépendance npm en production (utilise `fetch` natif).

## `fetchCalendrier(opts)`

Récupère et normalise les périodes de vacances pour une année scolaire.

### Signature

```ts
async function fetchCalendrier(opts: {
  year: string;             // Format "YYYY-YYYY", ex. "2025-2026"
  zones?: string[];         // ['A', 'B', 'C', 'Corse'] — défaut : toutes
  includeOutreMer?: boolean; // Défaut : false
}): Promise<Calendrier>;
```

### Retourne

```ts
type Calendrier = {
  annee_scolaire: string;
  source: string;
  derniere_maj: string;     // ISO 8601
  periodes: Periode[];
};

type Periode = {
  libelle: string;
  zone: string;
  date_debut: string;       // YYYY-MM-DD inclus
  date_fin: string;         // YYYY-MM-DD inclus
  duree_jours: number;
  population: string;
  annee_scolaire: string;
};
```

### Exemple

```js
import { fetchCalendrier } from 'vacances-scolaires-france';

const data = await fetchCalendrier({
  year: '2025-2026',
  zones: ['A'],
});

console.log(`${data.periodes.length} périodes en Zone A`);
data.periodes.forEach(p => {
  console.log(`${p.libelle} : ${p.date_debut} → ${p.date_fin} (${p.duree_jours}j)`);
});
```

## `toICal(data)`

Convertit un objet calendrier en chaîne iCal conforme RFC 5545.

### Signature

```ts
function toICal(data: Calendrier): string;
```

### Exemple

```js
import { fetchCalendrier, toICal } from 'vacances-scolaires-france';
import { writeFile } from 'node:fs/promises';

const data = await fetchCalendrier({ year: '2025-2026' });
const ics = toICal(data);
await writeFile('calendrier.ics', ics, 'utf8');
```

Chaque période devient un `VEVENT` toute-journée avec :

- `DTSTART;VALUE=DATE` : premier jour de vacances
- `DTEND;VALUE=DATE` : jour de la rentrée (exclusif, comme la norme iCal)
- `SUMMARY` : `Vacances de la Toussaint (Zone A)`
- `CATEGORIES` : `Vacances scolaires,Zone A`
- `TRANSP:TRANSPARENT` : ne bloque pas la disponibilité dans les calendriers professionnels

## `toCSV(data)`

Convertit un objet calendrier en chaîne CSV avec en-tête.

### Signature

```ts
function toCSV(data: Calendrier): string;
```

### Colonnes

| Colonne | Type | Exemple |
|---------|------|---------|
| `annee_scolaire` | string | `2025-2026` |
| `zone` | string | `A` |
| `libelle` | string | `Vacances de la Toussaint` |
| `date_debut` | YYYY-MM-DD | `2025-10-18` |
| `date_fin` | YYYY-MM-DD | `2025-11-03` |
| `duree_jours` | integer | `17` |
| `population` | string | `Élèves` |

Les valeurs contenant des virgules, sauts de ligne ou guillemets sont échappées selon RFC 4180.

## Stratégie de retry

L'API officielle `data.education.gouv.fr` peut retourner des `429 Too Many Requests` en cas de trafic important. Le client intègre un retry exponentiel :

| Tentative | Délai avant retry |
|-----------|-------------------|
| 1 | 500 ms |
| 2 | 1 000 ms |
| 3 | 2 000 ms |
| 4 | 4 000 ms |
| 5 | échec |

Le retry s'applique aussi aux erreurs `5xx`. Les `4xx` autres que `429` sont remontés immédiatement.

## Limites de l'API officielle

- **Pagination** : 100 enregistrements par page (max 10 000 hits par requête).
- **Filtrage** : via paramètre `where=` (syntaxe Opendatasoft OQL).
- **Tri** : via `order_by=`.
- **Format de date** : ISO 8601 avec timezone Europe/Paris.
- **Endpoint utilisé** : `https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records`

## Voir aussi

- 🌐 Version web interactive : [iniprof.fr/vacances-scolaires](https://iniprof.fr/vacances-scolaires)
- 📦 Dataset source : [data.gouv.fr — Le calendrier scolaire](https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/)
- 📄 [Documentation Opendatasoft API v2.1](https://help.opendatasoft.com/apis/ods-explore-v2/)
- 🇫🇷 [JORF — Légifrance](https://www.legifrance.gouv.fr/jorf) (arrêtés DOM-TOM)
