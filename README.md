# vacances-scolaires-france

> 📅 Wrapper open source de l'API officielle **Le calendrier scolaire** (Ministères de l'Éducation nationale) — exports JSON, CSV et iCal des vacances scolaires France métropole + Outre-mer.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Données : Licence Ouverte 2.0](https://img.shields.io/badge/Donn%C3%A9es-Licence%20Ouverte%202.0-orange.svg)](https://www.etalab.gouv.fr/licence-ouverte-open-licence)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org)

Ce dépôt fournit un client Node.js minimaliste autour de l'[API calendrier scolaire](https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/) publiée par les Ministères de l'Éducation nationale sur [data.gouv.fr](https://www.data.gouv.fr). Il convertit les données officielles en JSON normalisé, CSV plat et fichier iCal directement importable dans Google Calendar, Apple Calendar ou Outlook.

🌐 **Pour une version interactive web (calendrier filtrable par zone, export iCal en 1 clic) :** [iniprof.fr/vacances-scolaires](https://iniprof.fr/vacances-scolaires)

---

## 📋 Sommaire

- [Pourquoi ce projet](#-pourquoi-ce-projet)
- [Couverture](#-couverture)
- [Installation](#-installation)
- [Utilisation](#-utilisation)
- [Formats de sortie](#-formats-de-sortie)
- [Structure du JSON](#-structure-du-json)
- [Sources officielles](#-sources-officielles)
- [Cas d'usage](#-cas-dusage)
- [Limites connues](#-limites-connues)
- [Licence](#-licence)
- [Contribuer](#-contribuer)
- [Ressources liées](#-ressources-liées)

---

## 💡 Pourquoi ce projet

L'API officielle `data.education.gouv.fr` est gratuite et bien documentée, mais :

1. Le format `record` retourné est verbeux (métadonnées Opendatasoft).
2. Les exports `.ics` ne sont pas fournis nativement.
3. Les données Outre-mer (Réunion, Mayotte, Guadeloupe, Martinique, Guyane, Nouvelle-Calédonie, Polynésie française, Saint-Barthélemy, Saint-Martin, Saint-Pierre-et-Miquelon, Wallis-et-Futuna) sont publiées **séparément** par les vice-rectorats locaux dans des arrêtés JORF distincts, et ne sont pas systématiquement intégrées à l'API.
4. La structure « période / zone / population » nécessite un peu de massage pour produire un calendrier simple.

Ce wrapper résout ces 4 frictions en ≈ 200 lignes de code, sans dépendance externe.

> ⚠️ **Ce dépôt ne remplace pas la source officielle.** Les dates en cas de doute font foi sur [data.gouv.fr](https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/) ou directement sur le [JORF](https://www.legifrance.gouv.fr/jorf).

---

## 🗺️ Couverture

| Zone | Académies | Source |
|------|-----------|--------|
| **Zone A** | Besançon, Bordeaux, Clermont-Ferrand, Dijon, Grenoble, Limoges, Lyon, Poitiers | API officielle |
| **Zone B** | Aix-Marseille, Amiens, Caen, Lille, Nancy-Metz, Nantes, Nice, Orléans-Tours, Reims, Rennes, Rouen, Strasbourg | API officielle |
| **Zone C** | Créteil, Montpellier, Paris, Toulouse, Versailles | API officielle |
| **Corse** | Corse | API officielle |
| **DOM-TOM** | Réunion, Mayotte, Guadeloupe, Martinique, Guyane, Nouvelle-Calédonie, Polynésie française, Saint-Pierre-et-Miquelon, Saint-Barthélemy, Saint-Martin, Wallis-et-Futuna | Arrêtés JORF par vice-rectorat |

**Années scolaires couvertes :** de la rentrée 2017 à l'année scolaire la plus récente publiée par le Ministère (typiquement N+3 à partir de la date courante).

---

## 📦 Installation

```bash
git clone https://github.com/inima13/vacances-scolaires-france.git
cd vacances-scolaires-france
npm install
```

Aucune dépendance npm en production (utilise `fetch` natif de Node 18+). Les devDependencies sont uniquement pour les tests.

---

## 🚀 Utilisation

### CLI (le plus simple)

```bash
# JSON pour une année scolaire complète, toutes zones
node src/fetch.js --year 2025-2026 --output examples/output-2025-2026.json

# CSV plat (1 ligne par période)
node src/fetch.js --year 2025-2026 --format csv --output examples/output-2025-2026.csv

# iCal directement importable
node src/fetch.js --year 2025-2026 --format ical --output examples/output-2025-2026.ics

# Filtrer une zone
node src/fetch.js --year 2025-2026 --zone A

# Inclure DOM-TOM
node src/fetch.js --year 2025-2026 --include-outre-mer
```

### En module Node.js

```js
import { fetchCalendrier, toICal, toCSV } from './src/fetch.js';

const data = await fetchCalendrier({ year: '2025-2026', zones: ['A', 'B', 'C'] });
console.log(`${data.periodes.length} périodes trouvées`);

// Export iCal
const ics = toICal(data);
await fs.writeFile('calendrier.ics', ics);
```

### Sortie console attendue

```
✓ Fetched 17 périodes from data.education.gouv.fr (2025-2026)
✓ Zone A : 5 périodes  |  Zone B : 5 périodes  |  Zone C : 5 périodes  |  Corse : 2 périodes
→ examples/output-2025-2026.json (3.2 KB)
```

---

## 📤 Formats de sortie

### JSON (par défaut)

Structure normalisée, idéale pour intégration dans un site web ou une app.

### CSV

Une ligne par période de vacances avec colonnes : `annee_scolaire,zone,libelle,date_debut,date_fin,duree_jours`.

### iCal (.ics)

Format standard RFC 5545. Chaque période = un événement `VEVENT` toute-journée. Importable dans :
- 📱 Apple Calendar (iOS, macOS)
- 📧 Google Calendar (bouton "Importer")
- 💼 Microsoft Outlook
- 🗓️ Thunderbird / Lightning
- ⚡ Tous les clients qui parsent RFC 5545

> 💡 Si tu cherches un export iCal "1-clic" sans installer Node.js : utilise directement le bouton d'export sur [iniprof.fr/vacances-scolaires](https://iniprof.fr/vacances-scolaires).

---

## 🧾 Structure du JSON

```json
{
  "annee_scolaire": "2025-2026",
  "source": "https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/",
  "derniere_maj": "2026-05-18T09:50:00Z",
  "periodes": [
    {
      "libelle": "Vacances de la Toussaint",
      "zone": "A",
      "date_debut": "2025-10-18",
      "date_fin": "2025-11-03",
      "duree_jours": 17,
      "population": "Élèves",
      "annee_scolaire": "2025-2026"
    },
    {
      "libelle": "Vacances de Noël",
      "zone": "A",
      "date_debut": "2025-12-20",
      "date_fin": "2026-01-05",
      "duree_jours": 17,
      "population": "Élèves",
      "annee_scolaire": "2025-2026"
    }
  ]
}
```

Champ par champ :

| Champ | Type | Description |
|-------|------|-------------|
| `annee_scolaire` | string | Format `YYYY-YYYY` |
| `source` | string | URL canonique des données originales |
| `derniere_maj` | ISO 8601 | Timestamp du fetch |
| `periodes[].libelle` | string | Nom officiel de la période |
| `periodes[].zone` | string | `A`, `B`, `C`, `Corse`, ou code DOM-TOM (`974`, `986`, …) |
| `periodes[].date_debut` | YYYY-MM-DD | Premier jour de vacances (inclus) |
| `periodes[].date_fin` | YYYY-MM-DD | Dernier jour avant la rentrée (inclus) |
| `periodes[].duree_jours` | integer | Calculé, jours calendaires inclusifs |
| `periodes[].population` | string | `Élèves`, `Enseignants`, ou `Élèves+Enseignants` |

---

## 📚 Sources officielles

Toutes les données proviennent de sources publiques officielles. Si tu utilises ce projet en production, garde ces sources sous la main pour vérification.

| Source | URL | Usage |
|--------|-----|-------|
| **data.gouv.fr** — Le calendrier scolaire | <https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/> | Dataset référence |
| **API calendrier scolaire** | <https://www.data.gouv.fr/fr/dataservices/api-calendrier-scolaire/> | Endpoint REST utilisé par `src/fetch.js` |
| **JORF — Légifrance** | <https://www.legifrance.gouv.fr/jorf> | Arrêtés officiels (DOM-TOM, modifications de dernière minute) |
| **Éduscol — Calendrier scolaire** | <https://www.education.gouv.fr/le-calendrier-scolaire-100148> | Communication officielle Ministère |
| **Iniprof — Calendrier interactif** | <https://iniprof.fr/vacances-scolaires> | Version web filtrable + fiches pédagogiques par période |

---

## 🎯 Cas d'usage

Ce wrapper a été créé pour les besoins suivants :

- **Sites scolaires / associatifs** : afficher le prochain vacances dans un widget.
- **Applications parents** : caler des activités, planifier les modes de garde.
- **Outils enseignants** : synchroniser un planning de classe ([Iniprof](https://iniprof.fr) — assistant IA pour professeurs des écoles — utilise exactement ce pipeline pour sa page [vacances-scolaires](https://iniprof.fr/vacances-scolaires)).
- **Data journalism** : analyser l'évolution du nombre de jours de classe sur 10 ans.
- **CMS éditoriaux** : générer automatiquement des articles "Quand sont les prochaines vacances en Zone B ?".
- **Notifications push** : déclencher J-15 / J-7 avant chaque période.

---

## ⚠️ Limites connues

1. **DOM-TOM partiels** — Certains vice-rectorats publient leurs arrêtés JORF tardivement (Corse, Martinique et Guyane 2026-2027 n'étaient pas publiés au 14 mai 2026, à recroiser).
2. **Pas de prise en compte des ponts** — Le calendrier officiel ne mentionne pas les "ponts" décrétés par chaque établissement.
3. **Jours fériés non inclus** — Ce dépôt couvre uniquement les vacances scolaires. Pour les 11 jours fériés français + jours fériés Alsace-Moselle, voir [date-holidays](https://www.npmjs.com/package/date-holidays).
4. **API rate limit** — L'API data.gouv.fr applique un rate limit doux (~100 req/min). Le script intègre un retry exponentiel.

---

## 📜 Licence

- **Code** : MIT — voir [LICENSE](LICENSE)
- **Données fournies par data.gouv.fr** : Licence Ouverte 2.0 (Etalab) — réutilisation libre y compris commerciale, avec attribution.

L'attribution Etalab recommandée :

> *"Données : Ministères de l'Éducation nationale, via data.gouv.fr — Licence Ouverte 2.0"*

---

## 🤝 Contribuer

Les contributions sont bienvenues. Voici quelques pistes :

- 🐛 **Rapporter un bug** : ouvrir une issue avec l'année scolaire concernée et la sortie observée.
- 📅 **Compléter les DOM-TOM** : si un vice-rectorat publie un arrêté JORF non encore intégré, joindre le lien Légifrance.
- 🔧 **Ports vers d'autres langages** : Python, Go, PHP — fork bienvenu.

Pour les PR : merci de garder le projet sans dépendance npm en production (la légèreté est volontaire).

---

## 🔗 Ressources liées

- [iniprof.fr/vacances-scolaires](https://iniprof.fr/vacances-scolaires) — Version interactive web (zones A/B/C + DOM-TOM, export iCal, fiches pédagogiques par période, calendrier imprimable A4)
- [iniprof.fr](https://iniprof.fr) — Iniprof, assistant IA gratuit pour professeurs des écoles primaires
- [data.gouv.fr — Le calendrier scolaire](https://www.data.gouv.fr/fr/datasets/le-calendrier-scolaire/) — Dataset officiel
- [Éduscol — Calendrier officiel](https://www.education.gouv.fr/le-calendrier-scolaire-100148) — Source institutionnelle

---

*Ce projet est édité par MBS Média Z (SIREN 907 917 322) dans le cadre du SaaS Iniprof. Il n'est pas affilié au Ministère de l'Éducation nationale.*
