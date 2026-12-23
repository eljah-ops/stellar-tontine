# QA finale — projet complet (Stellar Hacks: Full Orbit)

> Relecteur : Shérif QA · 21 décembre 2026 · Base : `main` @ `c72389b` (contenant `6d2fbbc`, plus README, LICENSE et `docs/SUBMISSION.md`).
> Méthode : clone propre dans un dossier jetable, uniquement les instructions du README ; interface réelle pilotée dans le navigateur intégré sur le testnet avec 3 comptes locaux jetables ; démo scriptée complète ; audit du dépôt.

## Verdict pour une soumission le 28 décembre : **REFUS en l'état, corrigible en moins d'une journée**

Le contrat, les bindings, la démo scriptée et la CI sont solides. Deux points empêchent un juge de constater que « ça marche » ; trois autres sont à corriger avant le 28.

**À corriger pour obtenir PASS (liste exacte) :**
1. **B-1** : passer le dépôt en public (action d'Eljah) ; vérifier ensuite que la CI et un clone anonyme fonctionnent.
2. **B-2** : un juge ne peut pas utiliser l'interface sur le vrai contrat (pas de DUSD). Ajouter le jeton XLM natif (déjà dans `deployments/testnet.json`, `nativeSacContractId`) à la liste par défaut de l'interface, et le dire dans le README.
3. **I-1** : les erreurs des jetons sont affichées comme des erreurs du contrat de tontine (messages faux).
4. **I-2** : `PROGRESS.md` et `docs/CADRAGE.md` contredisent le code livré.
5. **I-3** : retirer de `docs/SUBMISSION.md` (ou livrer) le partage WhatsApp et l'interface anglaise.

Tout le reste (Mineurs, constats d'information) peut attendre ou être documenté.

## 1. Ce qui est prouvé (à froid, sur le commit de `main`)

| Vérification | Résultat |
|---|---|
| `git clone` + `cargo fmt --check` + `cargo clippy --all-targets -D warnings` | OK |
| `cargo test --all` | 45 réussis, 0 ignoré |
| `stellar contract build` | OK ; hash Wasm `4f458e7d…2500` = hash de `deployments/testnet.json` et du contrat déployé |
| Bindings TypeScript régénérés depuis ce Wasm | **identiques octet pour octet** au `src/index.ts` commité |
| `web/` : `npm ci` (≈ 2 min) + `npm run lint` + `npm run build` | OK, 0 vulnérabilité (avertissement de bundle : 965 Ko en un seul fichier) |
| CI GitHub sur `main` | verte sur les 4 derniers commits |
| `npm ci` + `npm run demo` depuis le clone | **réussi en 4 min 03 s, 25 transactions** réelles (3 membres, défaut volontaire couvert, clôtures, 3 retraits 40/40/30 DUSD), identique à ce que décrivent la PR 10 et le README |
| Secrets : recherche de `S[A-Z2-7]{55}` dans tout l'historique, fichiers `.env`, `*.key`, `identity/` | rien (seul `web/.env.example`, sans valeur) ; `.gitignore` couvre `.env`, `*.key`, `secrets/`, `identity/`, `.stellar/` |
| Cohérence contrat / bindings / interface | 19 codes d'erreur identiques (contrat = bindings = table de l'interface) ; minima identiques (période ≥ 60, grâce ≥ 30, caution ≥ 1, plafond 10^15 : mock, formulaire et message « 100 000 000 jetons ») ; l'ID de contrat de l'interface (`web/src/config.ts`) vient de `deployments/testnet.json` = `CBLGC5PR…F7LT`, le même que le README et la démo |

Node 22 : non testé localement (la machine a Node 26 ; `nvm`, `fnm` et `volta` sont absents). La CI utilise Node 22 et passe.

## 2. Cycle complet rejoué depuis l'interface réelle (testnet)

Interface sur `main`, mode `chain` par défaut, avec `VITE_EXTRA_TOKEN="XLM:CDLZFC3S…CYSC"` (XLM natif, faute de pouvoir émettre du DUSD : la clé de l'émetteur n'est pas dans le dépôt). 3 comptes locaux jetables (Awa `GD6U…5XI6`, Binta `GDYO…W2XJ`, Cheikh `GDIT…27TZ`), financés par le friendbot depuis le bouton « Obtenir des XLM ». Cercle créé depuis le formulaire : 5 XLM, 3 membres, caution 1 ×, tour 1 minute, grâce 30 s (contrat n°7, affiché « Cercle n°8 »).

| Étape | Résultat | Hash |
|---|---|---|
| Création (Awa) | « Cercle créé », caution 5 XLM déposée | `49c3e074fb57145b4fa8bf7865dcf355166576fc0913597c423cb571a320ba5b` |
| Adhésions | Binta, Cheikh : « Vous avez rejoint le cercle » | `6000850c2ad4511c47b994d9629052966ba8e7e977bbdf82588505ab455aa205`, `df99cc8e5ae266779bc92944f765e7408c7e992d8f9582b530c6884e0bda4a85` |
| Démarrage (Cheikh) | « Cercle démarré », ordre Awa, Binta, Cheikh | `e30a1413a45eb0864344241396dbbea6b4d60769333a926edb3b7c7f803182e5` |
| Tour 1 : cotisations Awa et Binta, **Cheikh ne paie pas** | compte à rebours « avant l'échéance » puis « Fin du délai de grâce », puis « Fenêtre de paiement fermée » ; bouton « Clôturer le tour » absent tant que le tour n'est pas clôturable | `0438797fc0dce56fd89b27c0af039d569c51bf0bff701617e3dd559bd8e7001f`, `11fafe5e3fbbd352967178166983f38f64bbe0728c7034594d075fa16868a92c` |
| Clôture du tour 1 (Binta) | « Tour clôturé » ; Cheikh : « 1 défaut », sa caution est consommée ; Awa voit « Retirer 15 XLM » | `ab3f7f7f0ecce53d1c154a4d3d599339964bc27f5d844899f65d3ed0062ccafd` |
| Tours 2 et 3 : tous cotisent, clôture anticipée dès que 3/3 ont payé | OK | `34565c9e…42b4`, `9c92b6a7…1e9d`, `b934029b…cea8`, `2535b6be…1c0f`, `66254167…869e`, `6eff9fcd…1d05`, `1229b454…a04f`, `df929970…84cd` (liste complète : section 6) |
| Retraits (claim) | Awa **20 XLM** (cagnotte 15 + caution 5), Binta **20 XLM**, Cheikh **15 XLM** (cagnotte 15, caution déjà consommée) : exactement les montants attendus | `59c3eed1cdff4899b605be5bbd9b7c30d93b57b59c127bfda05545622cbbb0bd`, `bc1517d6ae15ed7d105f49da5249fcb15212a5358b2b9cdbde4bfe336c866c0a`, `53d19806c624f9097189f593588b92ca4d8b582ef0ad69d298f467dfed6303ed` |

Les 21 transactions des trois comptes sont toutes `successful: true` sur Horizon testnet (3 de financement par friendbot, 18 du cycle). Cet enchaînement refait en conditions réelles le scénario de la démo scriptée.

**États et ergonomie observés :**
- Chargement : blocs-squelettes beiges puis contenu ; boutons désactivés avec spinner pendant la transaction ; toast « tx abcdef…1234 · voir sur l'explorateur ↗ » après chaque action ; état « Terminé » ; textes entièrement en français, `lang="fr"`.
- Mobile 375 px : aucun débordement horizontal (`scrollWidth` = 375), aucune cible tactile inférieure à 40 px, champs ≥ 16 px.
- Contrastes : aucun couple texte/fond sous 4,5:1 sur l'écran de détail (mesure calculée sur tous les textes visibles) ; styles `:focus-visible` et `prefers-reduced-motion` présents. Navigation complète au clavier non rejouée.
- Bouton « Retirer » encore affiché quelques secondes après un retrait réussi (rafraîchissement différé), sans conséquence.

## 3. Constats

### Bloquant

**B-1 — Le dépôt est privé.** `gh repo view` : `isPrivate: true`. Le règlement exige un dépôt public, et le juge ne peut pas cloner. La checklist de `docs/SUBMISSION.md` le prévoit (« action d'Eljah »). Correctif : passer en public après relecture finale, puis refaire un clone anonyme (`git clone` sans identifiants), vérifier que la CI s'exécute et qu'aucun secret n'est présent (la recherche d'aujourd'hui est négative).

**B-2 — Un juge ne peut pas utiliser l'interface sur le vrai contrat.** Scénario : un juge clone, lance `npm run dev`, crée un compte local, obtient des XLM, accepte la ligne de confiance DUSD, puis lit « Il n'y a pas de robinet automatique : un membre de l'équipe vous envoie du DUSD ». Sans la clé de l'émetteur (jamais dans le dépôt), il ne peut ni créer, ni rejoindre, ni cotiser. Seuls `npm run demo` (qui émet son propre DUSD jetable) et le mode simulé fonctionnent seuls. Le README ne dit pas que l'interface réelle est inutilisable sans l'équipe. Or « les affirmations que les juges ne peuvent pas confirmer comptent comme non faites » (30 points « produit qui marche »).
Correctif proposé (petit) : ajouter à la liste des jetons par défaut le XLM natif, `CDLZFC3S…CYSC` (déjà dans `deployments/testnet.json`) : il ne demande ni ligne de confiance ni émission, le friendbot donne 10 000 XLM ; c'est exactement ce que j'ai utilisé pour le cycle ci-dessus. Alternative : un script `faucet-dusd` côté équipe, mais il exige une clé de service, donc à éviter. Mettre à jour le README (« essayez avec XLM »).

### Important

**I-1 — Les erreurs des jetons sont présentées comme des erreurs de la tontine (messages faux).** Cause : `web/src/lib/errors.ts` convertit tout `Error(Contract, #N)` avec la table du contrat de tontine, y compris quand l'erreur vient du contrat du jeton (SAC). Preuves :
- Création d'un cercle en DUSD avec un compte sans ligne de confiance (erreur SAC n°13, `TrustlineMissing`) : l'interface affiche « Seul le créateur du cercle peut faire cela. »
- Création en XLM avec une cotisation de 20 000 XLM et 9 999 XLM de solde (erreur SAC n°10, solde insuffisant) : l'interface affiche « Vous êtes déjà membre de ce cercle. »
Scénario réel : un juge sans DUSD ou sans solde reçoit un message incompréhensible. Correctif : ne traduire `#N` en code de tontine que si le message d'erreur ou les événements de diagnostic désignent le contrat de tontine (son ID) ; sinon afficher « Solde insuffisant » / « Ce compte n'a pas accepté le jeton (ligne de confiance manquante) » ; vérifier d'abord le solde et la ligne de confiance avant d'envoyer.

**I-2 — `PROGRESS.md` et `docs/CADRAGE.md` ne reflètent pas la réalité.**
- Tableau des étapes de `PROGRESS.md` : l'étape 3 est « à valider (PR feat/contrat-cercle) », l'étape 4 « contrat simulé », l'étape 5 « reste le branchement du vrai client », l'étape 6 « revue du contrat faite : REFUS », alors que ces PR sont fusionnées, l'interface est branchée et le contrat est PASS. Les cases « Validé par les superviseurs » sont toutes vides.
- `docs/CADRAGE.md` décrit encore `OrderMode::Random`, `soroban-sdk 30.0.0`, `guarantee_mult ∈ [0, n−1]`, `period ≥ 60 s en dev`, « Random non sûr » dans la checklist. Le code a changé (Random supprimé, SDK 30.1.0, caution ≥ 1, période ≥ 60, grâce ≥ 30, plafond 10^15). Un juge qui lit le cadrage y verra des promesses ou des risques qui n'existent plus.
Correctif : mettre à jour le tableau ; ajouter en tête de `CADRAGE.md` un encart « Document de cadrage initial (21/12). Écarts postérieurs : voir `PROGRESS.md` » avec la liste des quatre ou cinq écarts.

**I-3 — Affirmations non livrées dans `docs/SUBMISSION.md`.** « French UI (English and WhatsApp invitation links in progress) » et « partage par WhatsApp (à confirmer une fois livré) » : le code de `web/` ne contient ni partage WhatsApp ni interface anglaise (recherche de `whatsapp`, `navigator.share`, `i18n` : aucun résultat). Ces phrases sont dans le texte à copier sur DoraHacks et dans la grille de critères. Correctif : les supprimer, ou livrer un simple lien `https://wa.me/?text=…` vers la page du cercle avant le gel. L'exemple de script vidéo (étape 3) montre aussi ce partage.

**I-4 — TTL du contrat sur testnet non vérifié.** Le code du contrat prolonge ses entrées, mais le TTL du Wasm et de l'instance n'est prolongeable que par `stellar contract extend` (déjà dans la checklist de soumission). À faire et à prouver (`get_circle` répond) le 28 au matin ; testnet peut aussi être réinitialisé par la SDF : vérifier le jour J.

### Mineur

- **M-1** Le panneau « Préparer votre compte de test » occupe tout le premier écran pour un compte déjà financé, y compris sur la page de création, et parle uniquement de DUSD même avec un autre jeton. Le replier quand les étapes sont faites.
- **M-2** Numérotation incohérente : l'interface affiche « Cercle n°8 » pour l'identifiant de contrat 7 (URL `#/cercle/7`) ; la démo et l'explorateur parlent de « n°7 ». À aligner.
- **M-3** En mode simulé, la bannière dit « Le contrat n'est pas encore branché » (texte périmé).
- **M-4** Un seul fichier JavaScript de 965 Ko (avertissement Vite) : découper (`import()`) ou ignorer. Le premier affichage dépend du réseau mobile.
- **M-5** README, section « Run it » : la démo exige `npm ci` à la racine, l'interface `npm ci` dans `web/` ; c'est écrit, mais un `npm ci` racine ne suffit pas pour l'interface. Mentionner la durée (≈ 2 minutes) et que Node ≥ 22.12 est requis.
- **M-6** `docs/SUBMISSION.md` annonce « 45 tests » : exact aujourd'hui (28 + 17), à ne pas laisser dériver.
- **M-7** `docs/SUBMISSION.md` liste le cycle USDC réel comme case à cocher : il n'est pas fait (honnêtement noté dans `PROGRESS.md` et `docs/USDC-TESTNET.md`). S'il n'est pas exécuté avant le 28, l'écrire explicitement dans le README (« non exécuté avec le vrai USDC »). *(Suivi : exécuté le 22 décembre.)*

### Information

- **Honnêteté des mentions** : bannière testnet permanente (« jetons sans valeur, contrat non audité »), pied de page, limites chiffrées dans le README (pire perte ≈ (n−2) cotisations), mention « simulé » présente en mode simulé. Aucune surévaluation relevée, hors I-3.
- Fichiers inutiles : aucun. `package-lock.json` racine (60 Ko) et `web/package-lock.json` (324 Ko) sont normaux. Licence MIT présente.
- Le nom de l'équipe et des superviseurs est cité dans `CODEOWNERS` (`@eljah-ops @Bakhoum2003`) : voulu.
- Comptes testnet de cette QA : clés jetables, conservées uniquement dans le `sessionStorage`/`localStorage` du navigateur de test, aucune écrite dans le dépôt.

## 4. Cohérence contrat / interface / bindings (détail)

- Codes 1 à 19 : identiques dans `contracts/tontine/src/errors.rs`, `packages/tontine-client/src/index.ts` et `web/src/contract/types.ts` (`CONTRACT_ERROR_BY_NUMBER`).
- Minima côté interface : `MIN` période 60 s et grâce 30 s dans le formulaire (options « minimum, démo ») ; plafond 10^15 (`MAX_CONTRIBUTION`), message « 100 000 000 jetons par tour » (= 10^15 / 10^7) exact.
- Message `InvalidPeriod` : « de 1 minute à 365 jours » et « 30 secondes à 365 jours » : correct.
- L'interface lit `get_round_status` (échéance, fin de grâce) : les compteurs observés (« 52 s avant l'échéance », « Fin du délai de grâce 8 s », « Fermée depuis 10 s ») correspondent aux horodatages du ledger.

## 5. Ce qui n'a pas été fait

- Cycle complet avec le vrai USDC (Circle) : non fait au moment de cette QA. *(Suivi : fait le 22 décembre, cercle n°22, `docs/USDC-CYCLE.md`.)*
- Test avec un vrai portefeuille de navigateur (Stellar Wallets Kit) : seul le compte local a été utilisé.
- Test sur un téléphone physique et Node 22 local.
- Relevé exact des ressources Soroban de `settle_round` sur le réseau.
- Test du TTL du Wasm déployé (voir I-4).

## 6. Preuves : transactions du cycle d'interface (contrat n°7)

Dans l'ordre chronologique (Awa = A, Binta = B, Cheikh = C), toutes visibles sur `https://stellar.expert/explorer/testnet/tx/<hash>` :
1. A create `49c3e074fb57145b4fa8bf7865dcf355166576fc0913597c423cb571a320ba5b`
2. B join `6000850c2ad4511c47b994d9629052966ba8e7e977bbdf82588505ab455aa205`
3. C join `df99cc8e5ae266779bc92944f765e7408c7e992d8f9582b530c6884e0bda4a85`
4. C start `e30a1413a45eb0864344241396dbbea6b4d60769333a926edb3b7c7f803182e5`
5. A contribute (tour 1) `0438797fc0dce56fd89b27c0af039d569c51bf0bff701617e3dd559bd8e7001f`
6. B contribute (tour 1) `11fafe5e3fbbd352967178166983f38f64bbe0728c7034594d075fa16868a92c`
7. B settle_round (tour 1, défaut de C) `ab3f7f7f0ecce53d1c154a4d3d599339964bc27f5d844899f65d3ed0062ccafd`
8. B contribute (tour 2) `34565c9e64d922b2f4bea118cbe17c3c7e4477a58b552c5a40424c86139142b4`
9. A contribute (tour 2) `9c92b6a7eac2dbcd4f8bfd51e5f4b6117179f6950e3b0bc5ff7b97a956ce1e9d`
10. C contribute (tour 2) `b934029b673bd67840807cdcc3ba16f6ebd7de0a221f9e7f25cff7b2a484cea8`
11. C settle_round (tour 2) `2535b6be9889c48060153e8dd032489a444b2146da34b19fdb6b82d78e211c0f`
12. C contribute (tour 3) `66254167fa81169b09f58d8c31af3c143ce615dd45bd3c8143ff16deb493869e`
13. A contribute (tour 3) `6eff9fcd314f951684d98182464f1ffe1698baf245bb1893809570e430c11d05`
14. B contribute (tour 3) `1229b45479fced521d45593d596de55258d5aa5f96bde6b4741e18120dc4a04f`
15. B settle_round (tour 3, cercle terminé) `df92997080ac33aa0f3ecdc15948da847598632cbff823de80d68c39b30984cd`
16. B claim (20 XLM) `bc1517d6ae15ed7d105f49da5249fcb15212a5358b2b9cdbde4bfe336c866c0a`
17. A claim (20 XLM) `59c3eed1cdff4899b605be5bbd9b7c30d93b57b59c127bfda05545622cbbb0bd`
18. C claim (15 XLM) `53d19806c624f9097189f593588b92ca4d8b582ef0ad69d298f467dfed6303ed`

Démo scriptée depuis le clone : 25 transactions (exemples : clôture du tour 3 `4ad127b91abe25825f3db69f508fce25bd4653cb11d1e07c5bf4c81299ba61e8`, retraits `0f4662eb0ddc0ff6279120a20042b9995545803597de1245f2711ad023806ec5`, `327bd41993df1e6813bfab31d4557ceb62166a664869bceb8000d9cd902975c1`, `e1518d72c1c017ec0a39b43edb93c68f1dc8f222ceab7dac973ae4a56c7180e3`).
Les deux hashes cités dans `docs/SUBMISSION.md` (`24299ec2…5fb8` clôture avec défaut, `a29dc36f…91fe` retrait) existent aussi sur testnet, avec succès.
