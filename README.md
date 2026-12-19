# BilanLocal

Application web française pour préparer une copie personnelle de résultats de laboratoire ou de vaccinations. L’application fonctionne dans un navigateur récent sur ordinateur ou téléphone. Son interface originale s’inspire des usages de [LabCard](https://labcard.io/fr/), projet indépendant de Jakub Misiura.

## Essayer

Ouvrir la page hébergée, puis choisir **Coller un tableau** et **Essayer un exemple**. L’exemple contient des valeurs fictives à ne pas importer dans un dossier de santé.

Sur un ordinateur, le fichier autonome `BilanLocal.html` peut aussi être ouvert directement dans un navigateur. Sur iPhone, utiliser la version HTTPS dans Safari. La prévisualisation d’un fichier HTML dans Fichiers peut bloquer JavaScript. Pour installer l’application, choisir **Partager** puis **Sur l’écran d’accueil**. Charger au moins une fois la page et vérifier la disponibilité hors ligne dans **Installer l’app** avant de passer en mode avion.

## Fonctions

- PDF avec texte sélectionnable, scan ou image, lecture optique française Tesseract intégrée, sélection de plusieurs pages du même prélèvement.
- Saisie manuelle, catalogue de 263 entrées dont des variantes d’unités, 20 catégories et 116 correspondances LOINC. Les noms courts sont propres à ce projet.
- Collage de tableaux Markdown, de texte tabulé et de colonnes séparées par des points-virgules. Exemple ci-dessous.

```text
Date de prélèvement : 2025-02-10
Analyse ; Résultat ; Unité ; Référence
Glycémie à jeun ; 0,92 ; g/L ; 0,70 - 1,10
CRP ; <1 ; mg/L ; <5
```

- Correction des lignes écartées, contrôle des bornes fournies, absence de conversion automatique, confirmation avant export.
- Déclaration personnelle de vaccination avec nom du produit, date, lieu et numéro de lot facultatifs. Aucun code produit déduit.
- Export de données FHIR R4 JSON et carte expérimentale au format `.smart-health-card`.

## Limites importantes

Le fichier de carte est signé avec une clé temporaire ES256 créée par Web Crypto. Le navigateur en vérifie la signature avant export. L’adresse réservée `https://bilanlocal.invalid` indique un émetteur sans infrastructure de vérification. La clé publique n’est pas publiée. Ce prototype ne satisfait donc pas les conditions de vérification d’un émetteur SMART Health Cards. L’acceptation par Apple Santé n’est ni garantie ni testée sur iPhone. Aucun accès direct à HealthKit. Ni justificatif, ni preuve de vaccination, ni avis médical.

Utiliser un seul bilan par import. Vérifier les dates, les colonnes d’antériorité, les unités, les décimales, les homonymes, les codes et les doublons avec le document original. Certaines présentations, polices, PDF verrouillés et images de faible qualité peuvent échouer. Les associations LOINC ne sont pas validées cliniquement. Les entrées non codées peuvent être ignorées lors de l’import. Les valeurs d’exemple sont fictives.

## Confidentialité

Le PDF et les images sont traités en mémoire. Les bibliothèques et le modèle OCR sont intégrés à la page. Aucun service d’IA, de télémétrie ou de suivi n’est appelé. La politique de sécurité limite les connexions applicatives aux ressources `blob:` et `data:`. L’hébergeur reçoit les requêtes de page, d’icônes, de manifeste et de mise à jour. Le service worker ne met en cache que les fichiers statiques de l’application.

La sauvegarde locale est désactivée initialement. En cas d’activation, un seul brouillon est conservé en clair dans le stockage de cette origine. D’autres applications sur la même origine, y compris d’autres projets GitHub Pages du même domaine, peuvent y accéder. Éviter la sauvegarde sur une origine partagée. Pour une isolation renforcée, utiliser une origine dédiée. Ne jamais déposer de vrais bilans, exports personnels ou clés dans le dépôt. Les téléchargements, le presse-papiers, les extensions et les synchronisations externes dépendent du système de l’utilisateur.

## Reconstruire et tester

Node.js 22.13+ ou 24 recommandé. Pour reconstruire les fichiers, exécuter ces commandes à la racine.

```sh
npm ci --ignore-scripts
npm test
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Ouvrir http://127.0.0.1:8080/. Le site statique est généré dans `docs/`. Le fichier autonome est généré à la racine. Le service worker met à jour son cache lorsque le contenu généré change. Fermer puis rouvrir l’onglet après une mise à jour.

Pour GitHub Pages, publier la branche `main` et sélectionner le dossier `/docs` dans **Settings → Pages → Deploy from a branch**. Reconstruire et valider les fichiers de ce dossier après chaque changement du code source. Le site peut aussi être servi tel quel sur un hôte HTTPS statique.

## Sources et crédits

- [LOINC](https://loinc.org/license/) © Regenstrief Institute, Inc. LOINC® est une marque déposée de Regenstrief Institute, Inc. Vérification des libellés de codes via [NLM Clinical Tables](https://clinicaltables.nlm.nih.gov/). [UCUM](https://ucum.org/).
- [FHIR R4](https://hl7.org/fhir/R4/) et HL7® sont des marques de Health Level Seven International. [SMART Health Cards](https://spec.smarthealth.cards/) © Boston Children’s Hospital, CC BY 4.0.
- PDF.js, Tesseract.js, Tesseract.js Core et données du modèle français Tesseract, fflate. Notices accessibles dans l’application sous **À propos et licences**. L’adaptateur figurant dans `build.js` passe le code de langue au moteur après chargement du modèle embarqué.
- Projet indépendant, sans affiliation à Apple, LabCard ni aux organismes de normalisation.
