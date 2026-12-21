# BilanLocal

Application web française pour préparer une copie personnelle de résultats de laboratoire ou de vaccinations. L’application fonctionne dans un navigateur récent sur ordinateur ou téléphone. Son interface originale s’inspire des usages de [LabCard](https://labcard.io/fr/), projet indépendant de Jakub Misiura.

## Essayer

Ouvrir la page hébergée, choisir **Analyses**, puis **Coller texte ou IA**, **Voir un exemple fictif**, puis **Importer les résultats**. L’exemple contient des valeurs fictives à ne pas importer dans un dossier de santé.

Sur un ordinateur, le fichier autonome `BilanLocal.html` peut aussi être ouvert directement dans un navigateur. Sur iPhone, utiliser la version HTTPS dans Safari. La prévisualisation d’un fichier HTML dans Fichiers peut bloquer JavaScript. Pour installer l’application, choisir **Partager** puis **Sur l’écran d’accueil**. Charger au moins une fois la page et vérifier la disponibilité hors ligne dans **Installer l’app** avant de passer en mode avion.

## Fonctions

Depuis la version 1.6, l’accueil illustre l’ajout groupé à Santé et s’ouvre depuis le logo BilanLocal. Analyses, Vaccins et Guide restent directement accessibles depuis la navigation (liens `#analyses`, `#vaccins` et `#guide`). Le Guide est interactif : sélection du type de document et du mode, vérification d’un exemple fictif puis simulation de l’ajout, entièrement séparée des vrais brouillons et sans transfert à Santé. Les titres des modules restent visibles dans les trois modes d’import. Les brouillons et étapes de travail sont conservés en mémoire entre les pages.

Depuis la version 1.2, trois parcours sont distingués : **Scan IA locale** (Tesseract.js 6.0.1 et modèle LSTM français embarqué, PDF.js pour les PDF natifs), **Saisie manuelle** (sélection, unité, valeur puis ajout de chaque analyse) et **Coller texte ou IA** (consignes à copier dans son propre modèle, puis retour avec le texte obtenu). BilanLocal ne se connecte à aucun autre modèle : le choix du modèle externe et le traitement de ses données relèvent de l’utilisateur. Le transfert direct vers Santé reste inchangé. Depuis la version 1.3, aucun réglage de lecture n’est nécessaire. Le scan présente un seul sélecteur de fichiers ; le lien « Vos analyses restent sur cet appareil » explique le moteur OCR et la confidentialité. Depuis la version 1.9.1, chaque page PDF d’analyse est aussi relue visuellement ; les divergences reconnues entre les deux lectures sont signalées ; les nouvelles lignes codées trouvées par OCR sont ajoutées à vérifier. Les heuristiques peuvent manquer des lignes. Le bouton « Relire le PDF » à la vérification relance l’OCR sur le premier lot de documents, sans remplacement des corrections ; seules les nouvelles lignes codées non ambiguës peuvent être ajoutées, et les lectures contradictoires sont signalées. Si le nouveau bilan est illisible ou indique une date différente, les résultats actuels sont conservés. Une copie du document source est conservée uniquement en mémoire pendant la session pour cette relance.

- Scan automatique par IA OCR locale (Tesseract LSTM français embarqué), double lecture systématique des PDF d’analyses : texte intégré et rendu visuel haute résolution ; pour les vaccins, contrôle optique automatique si nécessaire, sélection d’images ou de plusieurs pages du même prélèvement. Aucun modèle distant, compte ni installation.
- Saisie guidée par analyse, catalogue de 263 entrées dont des variantes d’unités, 20 catégories et 116 correspondances LOINC. Les noms courts sont propres à ce projet.
- Collage de tableaux Markdown, de texte tabulé et de colonnes séparées par des points-virgules. Exemple ci-dessous.

```text
Date de prélèvement : 2025-02-10
Analyse ; Résultat ; Unité ; Référence
Glycémie à jeun ; 0,87 ; g/L ; 0,70 - 1,10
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

## Version 1.8.2 — tableaux et antériorités

- Reconnaissance des marqueurs d'accréditation, de l'IDR-CV, des espaces internes introduits par l'extraction PDF et des unités explicitement équivalentes. Les résultats actuels et les intervalles imprimés sont séparés des valeurs antérieures ; une date sans libellé de prélèvement n'est jamais utilisée pour dater le bilan.
- Relecture OCR ciblée des pourcentages divergents avec les coordonnées des caractères sur l'image. Le contrôle arithmétique détecte une incohérence mais ne calcule jamais le résultat à exporter. Les chiffres retrouvés viennent d'une seconde lecture des pixels, sont signalés et restent à confirmer par l'utilisateur.
- Sur certains tableaux à bordures, une deuxième lecture utilise une copie raster temporaire dont les longs traits de grille ont été retirés. L'original reste intact. Les chiffres divergents entre deux lectures, ou très éloignés de la référence imprimée, restent à saisir depuis l'original. Ce filtre de prudence peut aussi écarter des valeurs réellement très éloignées.
- Les exemples publics comprennent des formats non pris en charge en totalité, notamment des tableaux de prélèvements successifs, des scans annotés, des sérologies sans unité et des rapports anglophones complexes. La reconnaissance n'est pas une validation médicale et n'est pas exhaustive. L'import dans Santé exige toujours une vérification par l'utilisateur. Aucune donnée des utilisateurs n'a été incluse dans les tests versionnés.

Les documents d'essai ne sont pas redistribués. Les anciens résultats du banc d’essai, limités à un petit échantillon de documents, ne démontrent pas un taux de fiabilité général. Les tests de non-régression versionnés utilisent des exemples synthétiques.

## Version 1.8.3 — robustesse des lectures optiques et reprise

Les marqueurs d'accréditation typographiques ou mal reconnus (y compris les guillemets, points d'exclamation et caractères ©) sont ignorés uniquement après un libellé identifié. Les contrôles de la formule leucocytaire tiennent compte de la présence éventuelle d'un total déjà importé et, en son absence, de la concordance de plusieurs couples pourcentage/concentration. Une somme incohérente de catégories distinctes est également signalée. Ces contrôles écartent des lectures suspectes, mais ne produisent jamais de valeur médicale à partir d'un calcul. La relecture ciblée utilise les coordonnées OCR et, si nécessaire, les groupes de mots d'une même ligne visuelle ; une valeur récupérée sur l'image reste à vérifier.

La relecture est disponible pour les photos comme pour les PDF. Le bouton de reprise des lignes résiduelles ne crée pas de doublons et n'écrase pas la valeur saisie précédemment si les lectures divergent. Le chargement en ligne privilégie une réponse non mise en cache, avec un secours hors ligne. Les tests de non-régression utilisent des valeurs fictives.

## Version 1.9.0 — vérification compacte

- Résultats en lignes compactes, regroupés par catégorie, avec unité, intervalle imprimé et indicateur de position. Le crayon ouvre uniquement la mesure concernée ; enregistrer ou annuler ne modifie pas les autres résultats. Les détails et l’original restent accessibles. L’interface s’adapte aux écrans mobiles.
- La carte Santé privilégie les concentrations absolues des cinq principales sous-populations leucocytaires. Leurs pourcentages, lorsqu’ils sont présents, restent consultables séparément et conservés dans le JSON complet ; ils ne sont pas inclus dans la carte Santé. Les autres mesures exprimées en pourcentage (p. ex. hématocrite, HbA1c) conservent leur unité et leur propre code.
- En cas d’unité ambiguë, une relecture ciblée de la zone résultat/unité sur l’image est tentée avec plusieurs contrastes. Une unité n’est proposée automatiquement que si elle est effectivement relue, avec le même résultat numérique, et correspond au catalogue. Elle reste expressément à vérifier. La colonne des antériorités ne fournit jamais la date du prélèvement actuel.
- Tests locaux : 37 tests automatisés, vérification de l’interface de 320 à 1200 px, génération et décodage d’une carte signée de 14 mesures fictives. Les essais de lecture sur une capture réelle sont restés privés et hors ligne. Aucun document médical personnel ni donnée d'identité n'est versionné. L'import effectif dans Apple Santé reste à vérifier sur un iPhone.

## Version 1.9.1 — lecture stricte des concentrations et interface épurée

- Les pourcentages de la formule leucocytaire sont abandonnés comme résultats : ni tableau, ni carte Santé, ni export JSON, ni valeur conservée dans un brouillon. Le parseur peut les examiner temporairement pour distinguer les colonnes ; un marqueur vide signale une concentration non lue, sans calcul ni valeur inventée. Les analyses intrinsèquement exprimées en % (hématocrite, HbA1c, IDR, etc.) restent inchangées.
- La concentration explicitement imprimée après « soit » ou sur une ligne contiguë est prioritaire. Les variantes OCR du séparateur sont reconnues. En l’absence d’unité lisible, aucun résultat absolu n’est supposé. Un intervalle de référence manquant peut être retrouvé lors d’une autre lecture avec le même résultat et la même unité ; pour deux numérations explicitement équivalentes, les bornes peuvent être converties exactement entre G/L et /mm³. La relecture ne remplace jamais une valeur existante ni une ligne corrigée manuellement.
- Pour les PDF d’analyses, chaque page est rendue en haute résolution (jusqu’à 2800 px sur le côté long) et relue comme une image, en plus de son texte interne. Les résultats sont comparés, les valeurs différentes sont signalées avec les deux lectures ; le rendu peut devenir prioritaire si le texte intégré est incomplet ou si le PDF contient une image. Les corrections manuelles sont conservées. Pour les vaccins, la stratégie reste inchangée.
- Le scan local utilise le modèle français Tesseract embarqué. En cas de bilan incomplet, les coordonnées OCR, plusieurs segmentations de page, une autre taille de raster pour les images de faible résolution et des relectures de lignes peuvent compléter les résultats. Ces traitements prennent plus de temps et restent hors ligne. Une référence non lue reste vide. Les images très compressées demeurent difficiles à lire.
- L’identité précède le tableau. Un seul volet « Détails de l’import » rassemble le texte non importé, les informations de lecture et les réglages de mémoire. Les avertissements utiles restent associés aux lignes concernées.
- 49 tests automatisés valident notamment l’exclusion des pourcentages leucocytaires des exports et les cas de colonnes tronquées. Les fichiers médicaux de test ne sont pas inclus dans le dépôt. Le transfert physique sur iPhone reste à tester.

## Version 1.9.2 — ergonomie de la vérification et alertes ciblées

- La confusion de caractères OCR `LDR` → `IDR` est corrigée sans interaction uniquement avec une unité compatible, une valeur numérique, au moins deux autres analyses d’hémogramme reconnues et aucun IDR concurrent. Le texte original et la correction restent visibles dans les détails de l’analyse. Les suggestions d'unité non confirmées par une lecture réelle et les correspondances ambiguës restent à vérifier.
- Une discordance concernant seulement les pourcentages leucocytaires ne déclenche plus d'alerte sur une concentration si elle est explicitement corroborée sur le document dans l'autre unité (G/L et /mm³). Les concentrations, références ou lectures réellement contradictoires restent signalées.
- Changer de ligne enregistre la modification en cours si elle est valide, puis ouvre la nouvelle ligne. Un brouillon inchangé est simplement fermé ; une modification invalide ou un doublon reste dans l'éditeur et n'écrase aucune mesure. Annuler reste disponible. La confirmation globale avant le transfert Santé demeure obligatoire.

## Version 1.9.3 — vérification individuelle et captures d’écran

- Les grandes bandes noires uniformes de part et d’autre d’une capture sont détectées sur une miniature, avec une marge de sécurité. Seul le raster de travail est recadré ; le document original reste intact. Le texte utile est lu en haute résolution et, si nécessaire, comparé avec une autre taille de raster. Toute discordance sur un résultat reste visible.
- Reconnaissance de libellés explicites supplémentaires en biochimie et de l’unité du DFG CKD-EPI écrite avec `m2`. Si l’OCR endommage le symbole micro d’une créatinine, une seconde valeur massique explicitement imprimée sur la ligne de méthode contiguë peut être reprise, avec avertissement. Aucune valeur n’est calculée.
- « Enregistrer et vérifier » permet de confirmer une transcription signalée après comparaison avec l’original. Seule la confirmation explicite retire les alertes de lecture liées aux champs vérifiés ; les problèmes structurels (correspondance Santé absente, valeur invalide, doublon) subsistent. Toute nouvelle divergence ou modification invalide la confirmation précédente. La vérification globale reste nécessaire avant la préparation de la carte. La navigation automatique entre lignes ne vaut pas confirmation.
- 57 tests automatisés réussis. En navigateur mobile simulé, hors ligne, sur trois documents de test (deux fictifs et un exemple public), les 16 valeurs attendues en PDF ont été retrouvées ; 13 sur 16 dans les versions PNG. Aucun taux général ne peut être extrapolé de ce petit échantillon. La lecture des captures peut omettre des mesures. Les sérologies sans code correspondant ne sont pas incluses. Une comparaison du bilan complet avec l’original reste indispensable. Aucun document médical personnel n’est inclus dans le dépôt. La validation effective sur un iPhone et la couverture de formats supplémentaires restent à faire.

## Version 1.9.4 — sérologies, références et vérification guidée

- Les bornes de référence explicites à sens unique (par exemple « < 1,70 ») sont exportées comme bornes numériques FHIR, avec leur texte original ; aucune deuxième borne n'est inventée. Une mesure non accompagnée d'un intervalle imprimé (notamment le DFG) reste sans intervalle. Les signes d'inégalité du résultat lui-même sont également conservés.
- Reconnaissance des sérologies explicitement identifiées : IgM VHA, antigène HBs, anticorps anti-HBc, anti-HBs (titre ou présence), anti-VHC et test combiné VIH 1/2 + p24. Les résultats qualitatifs restent distincts des indices numériques spécifiques aux méthodes, qui ne sont pas assimilés à des codes de présence ou de concentration. Les lignes non associées restent consultables dans les détails de l'import.
- Relecture OCR supplémentaire ciblant les hémogrammes lorsque l'IDR manque. Les valeurs absentes, illisibles ou anciennes ne sont jamais déduites. Les alertes contradictoires identiques, inversées entre deux lectures, sont regroupées sans supprimer la divergence.
- Les indicateurs de date et d'identité signalent la présence des champs requis, non une validation médicale. Le bouton « Vérifier » est réservé aux alertes de transcription confirmables, et une erreur bloquante dirige vers le champ à corriger. Une confirmation globale reste obligatoire. La carte reste signée localement sans certification du laboratoire ni vérification publique de son émetteur ; aucun secret de signature partagé n'est incorporé au site.
- Tests automatisés sur des données fictives. L'affichage réel des bornes et sérologies, ainsi que l'acceptation de la carte, restent à confirmer sur iPhone.

## Version 1.9.5 — rapprochement des lectures et informations de laboratoire

- Une alerte liée à une valeur écartée ne s'applique plus au résultat retenu ; deux lectures divergentes restent visibles. La récupération lors d'une seconde lecture n'est déclassée qu'en présence d'une autre lecture indépendante concordant sur la valeur, l'unité et l'intervalle. La référence imprimée n'est jamais utilisée pour choisir le chiffre supposé correct.
- Pour les sérologies identifiées sans ambiguïté, les indices explicitement nommés, titres, résultats qualitatifs et règles d'interprétation imprimées sont conservés séparément. Les indices sans correspondance LOINC de méthode vérifiée restent des composants textuellement identifiés du JSON complet ; aucun code, unité ou seuil n'est inventé. La carte Santé conserve les observations codées et, lorsque le titre et le qualitatif sont explicitement liés, le qualitatif imprimé comme interprétation FHIR. Les commentaires et indices non codés restent locaux ; leur affichage dans Santé n'est pas garanti.
- Aucun rapprochement entre pages ou résultats concurrents. Retour à l'original nécessaire en cas de divergence, données absentes ou ambiguïté ; les seuils ne servent jamais à établir un diagnostic. Les tests de non-régression utilisent exclusivement des données fictives.

## Version 1.9.6 — progression globale de l’import

- Une seule barre estimée de 10 à 100 % couvre tous les fichiers, chaque page et les éventuelles relectures OCR. Elle avance uniquement au fil du travail réel, sans remise à zéro ni minuterie simulant l’avancement. La courte indication de l’étape en cours reste visible ; 100 % signifie que la lecture est terminée, pas que les résultats sont médicalement validés.
- Aucune modification du moteur de lecture, des règles d’extraction, des contrôles ou de l’export Santé.

## Version 1.9.7 — vérification sans blocage et vaccins
- Fermeture d’une ligne ou changement de ligne sans confirmation automatique de la lecture ; les modifications valides sont enregistrées, les alertes restent jusqu’à une vérification explicite. Annuler abandonne la modification.
- Mention verte « Vérifié manuellement » uniquement après une confirmation individuelle applicable aux données exactes, et jamais sur une ligne encore incertaine.
- Vaccins : identité en haut, tableau compact trié par date ou priorité, édition dépliable, document original et détails d’import repliés, validation guidée de la date réelle. Aucun changement de moteur OCR, de catalogue ou de format d’export.

## Version 2.0.0 — ordre des catégories stabilisé

- L'ordre relatif des catégories reste stable lorsque les lignes à vérifier sont remontées.
- La signature locale existante reste le seul mode accessible ; aucun service externe, aucune modification du moteur OCR ni de l’export clinique.
- 77 tests automatisés réussis, dont le nouveau test de tri. L’acceptation effective des cartes relève toujours d’Apple Santé.

### Signature vérifiable — développement préparatoire, désactivé

- Le code préparatoire est conservé pour une version ultérieure. Le choix de signature ne sera affiché que lorsque `src/signing-config.js` contient l’URL d’un émetteur opérationnel. La signature hors ligne sera le mode par défaut. L’utilisateur devra choisir l’option en ligne explicitement pour chaque préparation. Aucun basculement silencieux en cas d’échec.
- Le navigateur prépare entièrement la carte, télécharge la clé publique de l'émetteur (`GET /.well-known/jwks.json`), puis transmet uniquement `{digest,kid}` (`POST /sign` HTTPS, corps JSON). Digest : SHA-256 du JWS à signer, encodé en base64url sans remplissage. Le signataire retourne `{signature,kid}` ; signature ECDSA ES256 du **digest**, sans le hacher une seconde fois, au format JOSE R||S (64 octets). Le navigateur vérifie la signature avec la clé publique avant de permettre l'export. Le service ne reçoit pas les documents, résultats ni identité ; il reçoit les métadonnées réseau habituelles, dont l'adresse IP.
- Le service doit conserver une clé privée durable et protégée, publier seulement la clé publique P-256 (alg ES256, use sig, kid empreinte JWK RFC 7638), limiter les abus et ne jamais journaliser les corps des requêtes. Préserver les anciennes clés publiques en cas de rotation. Ne pas utiliser un émetteur tiers sans autorisation. L'émetteur atteste uniquement l'intégrité de la carte personnelle, pas son exactitude médicale : Apple Santé décide de la vérification et de l'affichage du badge vert. Aucun service en production ni test Apple Santé n'a encore été réalisé pour ce parcours.

## Version 2.0.1 — apparence et confidentialité

- Le thème suit automatiquement l’apparence du système. Le bouton Apparence dans l’en-tête permet de choisir Automatique, Clair ou Sombre. Seule cette préférence visuelle est mémorisée séparément ; aucune donnée de santé n’est nécessaire. Les documents originaux ne sont ni inversés ni recolorés.
- Le dépôt ne doit contenir que le code, les ressources graphiques de l’application et des exemples synthétiques créés spécifiquement pour les tests. Ne jamais copier de données, identités, captures, PDF, exports, numéros de dossier ou résultats provenant d’un vrai bilan, même sans nom. Les documents privés restent hors du dépôt. Le modèle OCR fourni par Tesseract est pré-entraîné : BilanLocal n’entraîne pas de modèle sur les documents importés. Les répertoires et formats de fichiers sensibles courants sont ignorés par Git ; ce filet ne dispense pas de relire chaque changement avant publication.
- Aucun changement des règles d’extraction, des contrôles médicaux ou de la signature.

## Version 2.0.2 — import simplifié

- Un seul bouton « Choisir un fichier » dans Analyses et Vaccins. Le sélecteur natif peut proposer l’appareil photo sur iPhone. Les formats, la sélection multiple et le glisser-déposer restent inchangés.

## Version 2.1.0

- Catalogue analyses : 145 codes LOINC distincts (123 en 2.0.2), dont 22 codes supplémentaires contrôlés dans les fiches du [référentiel LOINC](https://loinc.org/). Les correspondances exigent un libellé et une unité compatibles ; aucun choix arbitraire entre plusieurs codes. Les correspondances de ce catalogue de biologie sanguine ne sont ni une liste exhaustive des analyses ni une garantie de reconnaissance dans Apple Santé.
- Catalogue vaccinal : 63 noms commerciaux, codes CVX VRS corrigés et trois noms commerciaux du vaccin Mpox associés au code CVX 206, d’après les [référentiels CDC](https://www.cdc.gov/iis/code-sets/index.html). La présence au catalogue ne garantit ni l’administration ni l’acceptation par Santé.
- Vaccins : double lecture texte PDF / OCR systématique, recadrage des marges noires confirmées, différences de lecture à vérifier sur la ligne. Une date d’administration ne sera jamais déduite d’une date de péremption ni d’une seconde lecture contradictoire. Une autre vaccination ne sera proposée que si le produit et sa date apparaissent explicitement, avec contrôle humain.
- 91 tests automatisés avec données fictives (dont 5 pour les épisodes). Les nouvelles correspondances et les parcours OCR de vaccination restent à vérifier sur un iPhone réel ; les tests automatisés ne garantissent pas la compatibilité avec tous les documents ni avec Apple Santé. Pour un essai, comparer un document existant à la version précédente, puis vérifier les données proposées par Santé avant de confirmer l’ajout. Ne pas importer de données fictives dans un vrai dossier de santé. Le module Pathologies propose un essai d’import explicitement non validé sur iPhone ; aucun module Traitements n’est ajouté en l’absence d’un parcours d’import vérifié.
- Pas de données personnelles, aucun changement de signature, aucune requête réseau supplémentaire.

### Pathologies et symptômes — essai d’import

- Saisie manuelle d’un épisode (COVID-19, grippe, gastro-entérite ou libellé libre), ou uniquement de symptômes. Les suggestions ne sélectionnent et ne génèrent jamais de symptômes. Dates de début et de fin propres à chaque mesure, durée calendaire informative et intensité facultative, sans déduction de diagnostic. Aucun stockage du brouillon dans le navigateur.
- Les pathologies déclarées sont représentées en FHIR R4 par `Condition` avec statut de vérification non confirmé et le patient comme déclarant, même si celui-ci indique avoir un document. Les symptômes déclarés sont des `Observation` de catégorie `survey`, et non de biologie. Les dates inconnues restent absentes et les libellés inconnus n'obtiennent aucun code arbitraire.
- Les identifiants SNOMED CT sont référencés selon les jeux de valeurs [HL7 COVID-19](https://www.hl7.org/fhir/us/covid19library/informative1/ValueSet-covid-19-snomed-diagnosis-vs.html), [symptômes](https://www.hl7.org/fhir/us/covid19library/informative1/us-core-comparisons/vs-us-core-survey-codes-covid19-signs-1nd-symptoms-value-set.html), [IPS](https://www.hl7.org/fhir/uv/ips/STU1.1/ValueSet-allergy-reaction-snomed-ct-ips-free-set.xml.html), [fièvre](https://www.hl7.org/fhir/uv/symptoms/2026Jan/en/ValueSet-CommonSymptomCodes.html) ainsi que les fiches [grippe](https://bioportal.bioontology.org/ontologies/SNOMEDCT?conceptid=6142004&p=classes) et [gastro-entérite](https://bioportal.bioontology.org/ontologies/SNOMEDCT?conceptid=25374005&p=classes). SNOMED CT est une marque de SNOMED International ; les libellés français sont propres à BilanLocal.
- Carte personnelle de type générique [SMART Health Card](https://hl7.org/fhir/uv/smart-health-cards-and-links/STU1/cards-specification.html), signée localement et sans émetteur certifié. Aucun type « laboratory » ou « immunization » n'est attribué à ces observations subjectives. La carte et le JSON sont des exports expérimentaux ; Apple ne documente pas l'import universel des Conditions ou symptômes depuis Safari. [Les dossiers cliniques sont accessibles en lecture seule par HealthKit](https://developer.apple.com/documentation/healthkit/accessing-health-records) et les [types de symptômes natifs](https://developer.apple.com/documentation/healthkit/symptom-type-identifiers) ne constituent pas une garantie d’import de carte. L’essai réel nécessite un iPhone et des données personnelles réelles vérifiées par l’utilisateur, sans import fictif dans son dossier.

## Version 2.1.1 — correctif import

- Rétablissement du contrôle de complétude des analyses, utilisé lors de la lecture OCR des hémogrammes et après recadrage des images. Sa référence manquante pouvait interrompre la lecture.
- Le contrôle et la fusion après recadrage utilisent les règles propres au type de document (analyses ou vaccins).
- Quatre tests de non-régression du parcours image avec moteur OCR simulé, sur exemples entièrement fictifs. Aucun changement de catalogue ni des valeurs extraites.
