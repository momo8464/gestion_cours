# Mes Cours

Gestion de cours particuliers, installable sur Android et utilisable sans connexion.
Les données des élèves restent sur le téléphone (aucun serveur, aucun compte).

## Fonctions
- **Élèves** : classe, matières, tarif (par séance, à l'heure ou forfait mensuel), parent à contacter, notes, couleur
- **Planning** de la semaine, avec cours réguliers (« chaque mercredi à 14 h ») créés 5 semaines à l'avance
- **Compte rendu** de chaque séance : faite / absent / annulée, travail effectué, devoirs, note sur 20, remarque
- **Paiements** : ce que chaque élève doit, ce qu'il a payé, impayés, avances
- **Accueil** (page du jour) : cours du jour, cours passés à compléter, chiffres du mois, qui doit payer
- **Progrès** : courbe des notes de chaque élève
- **Bilan aux parents** : message WhatsApp prêt à envoyer, texte à copier, ou PDF
- **Relance de paiement** par WhatsApp en un toucher
- Archivage des élèves (l'historique est conservé)
- Sauvegarde / restauration (.json), export tableur (CSV)
- Code PIN à l'ouverture (avec verrouillage en arrière-plan)
- Thème automatique, clair ou sombre ; absences facturées ou non

## Lancer sur le PC
```
node serve.js
```
Puis ouvre http://localhost:5173 dans le navigateur.

## Fichiers
- `index.html` : la structure de la page
- `style.css` : l'apparence (thème « cahier d'écolier »)
- `js/` : le fonctionnement, un fichier par partie
  - `core.js` : données, stockage, calculs (montants dus, soldes) et formatage
  - `today.js` : page du jour
  - `sessions.js` : séances, cours réguliers, planning, comptes rendus
  - `students.js` : élèves, fiche élève, progrès, paiements
  - `reports.js` : bilans aux parents (WhatsApp, PDF) et relances
  - `settings.js` : réglages, sauvegarde, export
  - `security.js` : code PIN
  - `dialog.js` : fenêtre de saisie réutilisable
  - `install.js` : proposition d'installation
  - `main.js` : navigation et démarrage (chargé en dernier)
- `manifest.webmanifest`, `sw.js` : installation sur le téléphone et mode hors ligne
- `icons/` : icônes (régénérables avec `node tools/make-icons.js`)
- `serve.js` : petit serveur de test

## Design
Idée directrice : le cahier d'écolier. La page du jour est une feuille à grands carreaux
(lignes bleues, marge rouge) avec la date écrite en haut et soulignée, comme à l'école.
Le bleu « stylo » sert aux actions, le rouge « correction » à ce qui reste à payer ou à compléter.
