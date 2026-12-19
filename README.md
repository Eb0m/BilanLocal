# BilanLocal

Application web française pour préparer une copie personnelle de résultats de laboratoire ou de vaccinations. L’application fonctionne dans un navigateur récent sur ordinateur ou téléphone. Son interface originale s’inspire des usages de [LabCard](https://labcard.io/fr/), projet indépendant de Jakub Misiura.

## Essayer

Ouvrir la page hébergée, choisir **Analyses**, puis **Coller texte ou IA**, **Voir un exemple fictif**, puis **Importer les résultats**. L’exemple contient des valeurs fictives à ne pas importer dans un dossier de santé.

Sur un ordinateur, le fichier autonome `BilanLocal.html` peut aussi être ouvert directement dans un navigateur. Sur iPhone, utiliser la version HTTPS dans Safari. La prévisualisation d’un fichier HTML dans Fichiers peut bloquer JavaScript. Pour installer l’application, choisir **Partager** puis **Sur l’écran d’accueil**. Charger au moins une fois la page et vérifier la disponibilité hors ligne dans **Installer l’app** avant de passer en mode avion.

## Fonctions

Depuis la version 1.6, l’accueil illustre l’ajout groupé à Santé et s’ouvre depuis le logo BilanLocal. Analyses, Vaccins et Guide restent directement accessibles depuis la navigation (liens `#analyses`, `#vaccins` et `#guide`). Le Guide est interactif : sélection du type de document et du mode, vérification d’un exemple fictif puis simulation de l’ajout, entièrement séparée des vrais brouillons et sans transfert à Santé. Les titres des modules restent visibles dans les trois modes d’import. Les brouillons et étapes de travail sont conservés en mémoire entre les pages.

Depuis la version 1.2, trois parcours sont distingués : **Scan IA locale** (Tesseract.js 6.0.1 et modèle LSTM français embarqué, PDF.js pour les PDF natifs), **Saisie manuelle** (sélection, unité, valeur puis ajout de chaque analyse) et **Coller texte ou IA** (consignes à copier dans son propre modèle, puis retour avec le texte obtenu). BilanLocal ne se connecte à aucun autre modèle : le choix du modèle externe et le traitement de ses données relèvent de l’utilisateur. Le transfert direct vers Santé reste inchangé. Depuis la version 1.3, aucun réglage de lecture n’est nécessaire. Le scan présente un seul sélecteur de fichiers ; le lien « Vos analyses restent sur cet appareil » explique le moteur OCR et la confidentialité. Le texte du PDF est privilégié et les divergences reconnues entre les deux lectures sont signalées ; les nouvelles lignes codées trouvées par OCR sont ajoutées à vérifier. Les heuristiques peuvent manquer des lignes. Le bouton « Relire le PDF » à la vérification relance l’OCR sur le premier lot de documents, sans remplacement des corrections ; seules les nouvelles lignes codées non ambiguës peuvent être ajoutées, et les lectures contradictoires sont signalées. Si le nouveau bilan est illisible ou indique une date différente, les résultats actuels sont conservés. Une copie du document source est conservée uniquement en mémoire pendant la session pour cette relance.

- Scan automatique par IA OCR locale (Tesseract LSTM français embarqué), texte PDF natif avec vérification optique automatique sur les pages sans résultats reconnus, les lignes potentiellement incomplètes ou les grandes images détectées, sélection d’images ou de plusieurs pages du même prélèvement. Aucun modèle distant, compte ni installation.
- Saisie guidée par analyse, catalogue de 263 entrées dont des variantes d’unités, 20 catégories et 116 correspondances LOINC. Les noms courts sont propres à ce projet.
- Collage de tableaux Markdown, de texte tabulé et de colonnes séparées par des points-virgules. Exemple ci-dessous.

```text
Date de prélèvement : 2025-02-10
Analyse ; Résultat ; Unité ; Référence
Glycémie à jeun ; 0,92 ; g/L ; 0,70 - 1,10
CRP ; <1 ; mg/L ; <5
```

- Correction des lignes écartées, contrôle des bornes fournies, absence de conversion automatique, confirmation avant export.
- Version 1.4 : scan local des carnets, attestations et étiquettes de vaccination, saisie guidée par nom ou maladie cible, import de tableau et plusieurs injections avec dates séparées. Brouillons Analyses et Vaccins indépendants, conservés en mémoire pendant la session (sauvegarde locale facultative par section). Une étiquette seule ne prouve pas une vaccination : la date réelle est obligatoire à la vérification. La lecture ne déduit pas de date à partir de la péremption ; seules les dates explicitement identifiées sont importées, et toutes doivent être relues. La reconnaissance de l’écriture manuscrite ou des tableaux complexes peut être incomplète. Les codes CVX décrivent des types de vaccins ; les correspondances exactes Repevax et Boostrixtetra utilisent ATC J07CA02. Les produits non répertoriés restent sous leur libellé, sans code inventé. La carte personnelle des vaccinations n’est pas un certificat, et sa compatibilité Apple Santé n’a pas été vérifiée sur un iPhone réel.
- Ajout direct à Apple Santé sur iPhone via le lien universel SMART Health Cards, partage ou enregistrement de secours, export FHIR R4 JSON complet.

## Limites importantes

La carte est signée avec une clé temporaire ES256 créée par Web Crypto sur l’appareil, avec vérification cryptographique locale. L’émetteur personnel est `https://eb0m.github.io/BilanLocal/offline` ; il n’existe volontairement pas de JWKS publié à cette adresse. La carte ne prétend pas être émise par un établissement médical. Le nom, le prénom et la date de naissance sont nécessaires au parcours d’ajout à Santé ; le JSON reste disponible sans identité. Les résultats dépourvus de code LOINC sont listés explicitement et exclus de la carte Santé, mais conservés dans le JSON complet.

Sur iPhone, le bouton **Ajouter à Apple Santé** transmet la carte via le lien universel documenté par Apple (`https://redirect.health.apple.com/SMARTHealthCard/#…`, encodage QR numérique). Les données se trouvent dans le fragment après #, pas dans la requête HTTP adressée au serveur de redirection. Santé doit confirmer l’ajout ; Safari ne peut pas écrire dans HealthKit. Apple documente ce lien pour les vaccinations ; son utilisation pour les bilans reste expérimentale et ce projet n’a pas été validé sur un iPhone réel. Santé peut refuser l’import. La vérification de l’émetteur relève d’iOS et peut nécessiter le réseau. Les cartes sont non certifiées : ni justificatif, ni preuve de vaccination, ni avis médical. Le téléchargement est une solution de secours.

Utiliser un seul bilan par import. Vérifier les dates, les colonnes d’antériorité, les unités, les décimales, les homonymes, les codes et les doublons avec le document original. Certaines présentations, polices, PDF verrouillés et images de faible qualité peuvent échouer. Les associations LOINC ne sont pas validées cliniquement. Les entrées non codées peuvent être ignorées lors de l’import. Les valeurs d’exemple sont fictives.

## Confidentialité

Le PDF et les images sont traités en mémoire. Les bibliothèques et le modèle OCR sont intégrés à la page. Aucun service d’IA, de télémétrie ou de suivi n’est appelé. La politique de sécurité limite les connexions applicatives aux ressources `blob:` et `data:`. L’hébergeur reçoit les requêtes de page, d’icônes, de manifeste et de mise à jour. Le service worker ne met en cache que les fichiers statiques de l’application.

La sauvegarde locale est désactivée initialement. En cas d’activation, un brouillon par section est conservé en clair dans le stockage de cette origine. D’autres applications sur la même origine, y compris d’autres projets GitHub Pages du même domaine, peuvent y accéder. Éviter la sauvegarde sur une origine partagée. Pour une isolation renforcée, utiliser une origine dédiée. Ne jamais déposer de vrais bilans, exports personnels ou clés dans le dépôt. Les téléchargements, le presse-papiers, les extensions et les synchronisations externes dépendent du système de l’utilisateur.

## Reconstruire et tester

Node.js 22.13+ ou 24 recommandé. Pour reconstruire les fichiers, exécuter ces commandes à la racine.

```sh
npm ci --ignore-scripts
npm test
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Ouvrir http://127.0.0.1:8080/. Le site statique est généré dans `docs/`. Le fichier autonome est généré à la racine. Le service worker met à jour son cache lorsque le contenu généré change. Fermer puis rouvrir l’onglet après une mise à jour. Si l’ancienne version reste affichée, recharger une seconde fois après la mise à jour du service worker.

Pour GitHub Pages, publier la branche `main` et sélectionner le dossier `/docs` dans **Settings → Pages → Deploy from a branch**. Reconstruire et valider les fichiers de ce dossier après chaque changement du code source. Le site peut aussi être servi tel quel sur un hôte HTTPS statique.

## Sources et crédits

- [Vaccination Info Service — noms commerciaux des vaccins](https://vaccination-info-service.fr/Generalites-sur-les-vaccinations/Les-vaccins/Les-noms-commerciaux-des-vaccins), [CDC — codes CVX](https://www2a.cdc.gov/vaccines/iis/iisstandards/vaccines.asp?rpt=cvx), [Base de données publique des médicaments](https://base-donnees-publique.medicaments.gouv.fr/), [ATC/DDD](https://atcddd.fhi.no/atc_ddd_index/). Catalogue non exhaustif ; aucun conseil sur les rappels ou les calendriers de vaccination.

- [LOINC](https://loinc.org/license/) © Regenstrief Institute, Inc. LOINC® est une marque déposée de Regenstrief Institute, Inc. Vérification des libellés de codes via [NLM Clinical Tables](https://clinicaltables.nlm.nih.gov/). [UCUM](https://ucum.org/).
- [Apple — Add to Apple Wallet and Health Guidelines](https://developer.apple.com/wallet/add-to-apple-wallet-health-guidelines/) (lien universel).
- [FHIR R4](https://hl7.org/fhir/R4/) et HL7® sont des marques de Health Level Seven International. [SMART Health Cards](https://spec.smarthealth.cards/) © Boston Children’s Hospital, CC BY 4.0.
- PDF.js, Tesseract.js, Tesseract.js Core et données du modèle français Tesseract, fflate. Notices accessibles dans l’application sous **À propos et licences**. L’adaptateur figurant dans `build.js` passe le code de langue au moteur après chargement du modèle embarqué.
- Projet indépendant, sans affiliation à Apple, LabCard ni aux organismes de normalisation.

## Module Audition — désactivé dans la version publique 1.7.1

Code conservé pour développement ultérieur. Il n’est pas inclus dans le bundle public, ni accessible depuis l’accueil, la navigation, le guide ou un lien direct. Les anciennes copies hors ligne peuvent encore contenir la version 1.7 jusqu’à mise à jour.

Le module Audition propose le scan local (PDF, JPG, PNG), la saisie manuelle et le collage d'un tableau de seuils. Il conserve son brouillon en mémoire, indépendamment des bilans et vaccins. Seuls les seuils tonals aériens en dB HL sont acceptés ; le zéro est une valeur, une absence de réponse ou de mesure reste vide. La reconnaissance de texte ne constitue pas une lecture fiable des courbes. Le pointage assisté utilise deux intersections connues d'une grille logarithmique droite, puis demande une confirmation de chaque estimation. Vérifier systématiquement l'oreille, les fréquences, les seuils et la date sur l'original. Ne pas mélanger plusieurs examens, conduction osseuse, audiométrie vocale ou valeurs ambiguës.

Export d'une image PNG d'audiogramme personnel et d'un CSV. Safari ne donne pas accès à l'écriture HealthKit : aucun ajout direct d'audiogramme par le site et aucune carte SMART Health Card simulant cette fonction. Certaines versions de Santé et les réglages des AirPods Pro compatibles proposent l'import d'un audiogramme depuis une image ; vérifier la disponibilité et l'acceptation sur l'iPhone. La signature des cartes analyses/vaccins ne s'applique pas à cet export. Sources : [Apple HealthKit — HKAudiogramSample](https://developer.apple.com/documentation/healthkit/hkaudiogramsample), [ASHA — Audiometric symbols](https://www.asha.org/policy/gl1990-00006/). L'image n'est pas un document médical certifié.

## Version 1.8 — contrôle de lecture et document original

Analyses et Vaccins : aperçu local du PDF ou de la photo pendant la vérification, sélection des pages, ouverture de l'original à proximité d'une ligne lorsque le texte extrait est retrouvé exactement sur une ou plusieurs pages. Le lien désigne une page candidate, pas la localisation précise de la valeur. Les originaux et leurs aperçus ne sont jamais ajoutés au stockage des brouillons ; ils restent dans la mémoire de l'onglet pendant la session. Le moteur OCR utilise le score interne de la page pour signaler les lectures potentiellement incertaines (seuil d'attention 85, pas une probabilité d'exactitude clinique). Les divergences par résultat, les mentions de résultats antérieurs au niveau du document, les correspondances inconnues et les doublons possibles sont signalés ; aucune valeur n'est corrigée automatiquement. Même en l'absence de signalement, toutes les lignes doivent être vérifiées. En cas de relecture, les valeurs saisies ou corrigées restent inchangées ; les nouvelles lignes codées non ambiguës sont ajoutées à vérifier. Les dates contradictoires ou les tableaux à colonnes surnuméraires ne sont pas importés automatiquement. Un document contenant plusieurs prélèvements doit être séparé. Pour le vaccin, la date d'administration reste obligatoire, et une étiquette seule ne confirme pas l'injection. L'ajout à Santé et sa signature locale restent inchangés.

## Version 1.8.1 — hémogrammes français et alertes ciblées

Prise en charge des abréviations ponctuées (V.G.M., T.C.M.H., C.C.M.H., I.D.R.) et de la formule leucocytaire « pourcentage · soit concentration ». Les deux valeurs sont transcrites séparément selon leurs unités et codes déjà présents au catalogue ; l'intervalle de référence de la concentration ne s'applique pas au pourcentage. Une concentration répétée à la ligne suivante en /mm³ et strictement équivalente à celle qui est imprimée en G/L n'est pas ajoutée deux fois. Une discordance de valeur ou de bornes reste à examiner. Aucune valeur n'est calculée pour remplir un champ manquant. Les tirets longs et les séparateurs de milliers sont reconnus dans les intervalles. Les avertissements de page (incertitude OCR, antériorités) restent au niveau de la page, et seules les divergences associées à une analyse s'affichent sur sa ligne. Les propositions de correction de caractères OCR clairement ambigus (p. ex. LD.R. vers IDR, iL vers fL pour le VGM) restent non codées jusqu'à confirmation humaine ; la valeur numérique n'est pas modifiée. Les tests du dépôt utilisent exclusivement des données fictives.
