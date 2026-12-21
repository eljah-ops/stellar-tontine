# PROGRESS — Stellar Hacks: Full Orbit (tontine on-chain)

**Deadline de rendu : 29 décembre 2026, 20h00 UTC** (viser le rendu le 28).
**Équipe :** Eljah (superviseur) · Mohamed Bakhoum (superviseur) · agents : Shérif (cadrage/architecture), Ibrahima (contrat + backend), Sofia (interface), Shérif QA (contrôle qualité).
**Règle :** chaque agent met à jour ce fichier à la fin de son étape. Les superviseurs valident avant l'étape suivante.

## Contraintes du hackathon (source : page DoraHacks)
- Dépôt public GitHub/GitLab/Bitbucket + README clair (quoi, pour qui, comment lancer). Dire honnêtement ce qui est incomplet ou simulé.
- Doit tourner sur Stellar (testnet ou mainnet) : fournir ID de contrat ou hashes de transactions.
- Instructions de lancement : une commande qui démarre la démo.
- Notation /100 : produit qui marche 30 · innovation 25 · adéquation marché 25 · qualité du code 20. Seul le travail fait pendant le hackathon compte.

## Étapes
| # | Étape | Responsable | Statut | Validé par les superviseurs |
|---|---|---|---|---|
| 0 | Dépôt Git + PROGRESS.md | Claude | fait | — |
| 1 | Cadrage (portée, stack, plan jour par jour) | Shérif | à valider par les superviseurs (voir docs/CADRAGE.md) | ☐ |
| 2 | Installation outils (Rust, CLI Stellar) | Claude (accord requis) | fait : tests Soroban OK, build wasm OK | ☐ |
| 3 | Contrat Soroban + tests | Ibrahima | à valider (PR `feat/contrat-cercle`, voir journal 2026-12-21) | ☐ |
| 4 | Interface web | Sofia | à valider par les superviseurs (PR `feat/ui-cercle`, contrat simulé : voir journal) | ☐ |
| 5 | Déploiement testnet + intégration | Ibrahima + Sofia | partie contrat à valider (PR `feat/bindings-demo` : bindings TS, DUSD, `npm run demo`, procédure USDC) ; reste le branchement du vrai client dans `web/` (Sofia) | ☐ |
| 6 | Contrôle qualité, README, vidéo optionnelle | Shérif QA | en cours (revue du contrat faite : REFUS, voir docs/QA-contrat.md) | ☐ |
| 7 | Soumission DoraHacks | Superviseurs | à faire | ☐ |

## Journal
- 2026-12-21 : dépôt créé, PROGRESS.md initialisé.
- 2026-12-21 : Outils installés avec l'accord d'Eljah : Rust 1.100.1 (cible wasm32v1-none), VS Build Tools 2022 (C++), Stellar CLI 30.1.0 (le cadrage visait 30.0.1). Contrat d'exemple `stellar contract init` : `cargo test` OK (soroban-sdk 30.1.0 dans le gabarit, le cadrage recommandait 30.0.0 : à trancher par Ibrahima). Premier build ~5 min, ensuite plus rapide. `stellar contract build` (wasm) lancé, résultat à confirmer. Ouvrir un NOUVEAU terminal pour que le PATH soit à jour.
- 2026-12-21 : Shérif — cadrage rédigé dans docs/CADRAGE.md (protocole 30, soroban-sdk 30.0.0, CLI 30.0.1 ; contrat multi-cercles avec caution ; démo scriptée `npm run demo` ; plan J1–J9 ; 8 questions ouvertes en §13). En attente de validation des superviseurs avant l'étape 2.
- 2026-12-21 : Sofia — interface web livrée dans `web/` (branche `feat/ui-cercle`, PR ouverte, non fusionnée). Vite + React + TypeScript, Stellar Wallets Kit (connexion réelle), écrans : accueil/liste, création, détail (tour, bénéficiaire, qui a payé, défauts publics), cotiser, clôturer le tour, retirer (claim), connexion. `npm run lint` et `npm run build` passent ; parcours vérifié dans un navigateur (mobile 375 px et bureau 1280 px).
  - **Décision** : couche d'accès `ContractClient` (interface TypeScript, `web/src/contract/client.ts`) + implémentation **simulée en mémoire** (`mock.ts`) qui reproduit les règles de CADRAGE §4 (caution, grâce, défauts couverts ou non, pull-payment). Elle est annoncée comme simulée dans l'UI (bandeau, « (simulé) » sur chaque action) et dans `web/README.md`. Le vrai client (bindings générés) se branche dans `web/src/contract/index.tsx` sans toucher aux écrans.
  - **Décision** : outils de démonstration (horloge simulée, faucet simulée, comptes de démo) visibles uniquement en mode simulé, pour pouvoir jouer échéances et défauts sans attendre.
  - **Écarts du cadrage** : (1) pas de nom de cercle (le contrat n'en stocke pas) : « Cercle n°N » ; (2) Stellar Wallets Kit en **3.0.0-beta.1** (seule version publiée en `latest`) ; (3) TypeScript épinglé en 6.0.x (un pair de dépendance du Kit refuse TypeScript 7) ; (4) pas d'image photographique : l'identité visuelle repose sur l'anneau SVG des membres (pas de téléchargement d'images sans accord) ; (5) interface en français seulement (pas d'i18n, stretch S2) ; (6) interface du contrat gelée appliquée : `Random` supprimé, `deficit` affiché, `extend_ttl` exposé dans le client ; l'id du cercle vient de l'URL ; échéances toujours lues dans `get_round_status`.
  - **Reste à faire** : client réel (bindings, signature, hash et lien explorateur réels, `now()` ledger, solde SAC) ; confirmer le comportement de `timestamp()` au Protocole 30 ; liste des jetons réels (ID du SAC USDC testnet, DUSD) ; historique des tours passés (nécessite des événements) ; passkey (stretch S1) ; test sur un vrai téléphone et avec un vrai portefeuille ; tests automatisés de la couche simulée.
  - **À finaliser** : `web/src/lib/errors.ts` contient la table codes → messages français ; la compléter avec les 17 codes typés du contrat dès que la liste est publiée dans PROGRESS.md (« Interface gelée »).
  - **Règles ajoutées (QA)** : période ≥ 60 s, caution ≥ 1 × cotisation, cotisation ≤ plafond, validées dans le formulaire et le mock (mêmes erreurs). Le plafond (`MAX_CONTRIBUTION` dans `web/src/contract/mock.ts`) est **provisoire (1 000 000)** : à aligner sur la valeur d'Ibrahima.
- 2026-12-21 : Ibrahima — contrat de tontine implémenté (`contracts/tontine/`, workspace Cargo à la racine), PR `feat/contrat-cercle` (non fusionnée, en attente de relecture), déployé sur testnet.
  - **Fait** : `create_circle`, `join`, `leave`, `cancel`, `start`, `contribute`, `settle_round` (sans permission), `claim`, `extend_ttl` (sans permission) + lectures (`get_circle`, `get_members`, `get_member` dont compteur public de défauts, `get_round_status`, `circle_count`) ; 10 événements typés ; 19 erreurs typées ; 28 tests unitaires (cycle nominal 3 et 12 membres, défaut couvert, caution épuisée avec déficit, double paiement, double claim, hors-fenêtre, non-membre, bornes de tous les paramètres, 7 appels non autorisés, ordre d'arrivée, TTL, cotisation maximale, invariant de solde du contrat vérifié à chaque étape, budget de `settle_round` à 12 membres).
  - **Décision SDK** : `soroban-sdk` « 30 » (résolu en 30.1.0, `Cargo.lock` commité), et non 30.0.0 du cadrage : CLI 30.1.0 installée, gabarit officiel. **Confirmé** : le Wasm 30.1.0 est accepté par le testnet (upload + déploiement + invocations OK), pas de repli sur 30.0.0 nécessaire.
  - **Unité du temps (doute du cadrage levé)** : `env.ledger().timestamp()` est en **secondes** en Protocole 30 (doc du SDK 30.1.0 + guide « Bell » : les millisecondes (CAP-88) n'existent qu'au niveau consensus/XDR). Plusieurs ledgers consécutifs peuvent partager la même seconde ; le contrat ne suppose jamais un timestamp strictement croissant.
  - **Décisions des superviseurs appliquées** : `OrderMode::Random` supprimé (enum conservé avec la seule variante `Join = 0`, signature stable) ; démarrage seulement si le cercle est plein, sans minimum configurable ; le tour suivant démarre à l'instant du `settle_round` (échéance suivante = instant du règlement + `period`) ; interface gelée (voir plus bas). Suite à la revue de Shérif QA (I-1, I-2, M-1) : **caution minimale** (`guarantee_mult ≥ 1`, erreur `GuaranteeTooLow`), **`period` ≥ 60 s et `grace` ≥ 30 s** (fenêtre de paiement ≥ 90 s, erreur `InvalidPeriod`), **cotisation ≤ 10^15** unités de base (erreur `ContributionTooLarge`), cumuls en `checked_*`, et TTL du cercle prolongé aussi par `contribute` et `claim` (M-2).
  - **Autres écarts / précisions vs cadrage** : `period`, `grace` ≤ 365 j ; `leave` interdit au créateur (il doit `cancel`) ; un paiement est accepté jusqu'à `échéance + grâce` **inclus**, `settle_round` possible dès que tous ont payé ou strictement après la fin de grâce ; cagnotte réduite du montant entier de la cotisation manquante ; ajouts `extend_ttl`, champ `deficit`, `grace_end` ; `DUSD` hors de cette PR (étape 5, actif classique + SAC, pas de code contrat) ; `get_round_status` renvoie `NotActive` une fois le cercle terminé (utiliser `get_circle` pour l'état final).
  - **TTL** : entrées persistantes prolongées à chaque écriture (seuil 30 j, cible 180 j, plafonné par le réseau) ; `extend_ttl` public pour un cercle dormant ; testé par avancement de ledger. Le TTL du code Wasm n'est pas prolongeable par le contrat : à prévoir dans le script de déploiement.
  - **Déploiement testnet** (réseau « Test SDF Network ; September 2015 », comptes jetables créés par friendbot, clés dans l'identité locale de la CLI Stellar hors dépôt ; jeton = XLM natif `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`, cotisation 1 XLM) :
    - **Contrat actuel (v2, toutes les règles ci-dessus)** : `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` (hash Wasm `4f458e7dc588005d47abff4cd93bee6d1fe9a77b8cca9411952adea01a712500`) ; tx upload `2f5668f2cff29fd35d255003b384999516406b2ecc453c4925326508eb8f27cd`, tx déploiement `42632185cd9efa7b2d403df48bcc269c5eba2c5c549eabc0d9e753feb6bcbeb9`. Explorateur : `https://stellar.expert/explorer/testnet/tx/<hash>`.
    - **Cycle complet cercle 0** (3 membres, caution 1, `period` 60 s, `grace` 30 s, 3 tours, tous paient puis règlement immédiat) : `create_circle` `982f54d25d45390e56a07926643e74dd7d16726cdac05c928801ed26252cab4d` · `join` `e87e9ef53749396ded216caa6cda545841ec96bc684ab8906c4577d71fb7a948`, `3db200cbc8555e6da221a1710718359e8888ff8015d455faeb18526231d5ac85` · `start` `ea7f7010cfe03fef3f8f1aec69c0f3e06d77b9b2550a6d266fb16e6c45fa3bcd` · tour 0 : `contribute` `696dbf12f0995ca479ced69b10e9da95afcf1d6f193792d507144d485b5bacd9`, `70fc16b89d3199b2901fe58150f255083333d550294e9d0de2ef90655c1a7b5f`, `382a423df70dcc1e3371030cb9f856173d429c409098ebd40d71ca94deddd68b`, `settle_round` `a45f91828fed6c3cd32fb9d86c398a92e5a2e51961d1ded523ef5a295c02c7b0` · tour 1 : `contribute` `61508055f0c276760cd4c5b03557547d15d30c68f910f7159ed7d7ff6e05351d`, `84d9af061c199c250f806a78e5224daeeb7b23403558af2870de4690dfc73d5a`, `3ef6a3efda263b834a5f230cf79c27c63d18bffd842fb94c379d480ea0e10ac9`, `settle_round` `9f7e11b7daabbae4b72eb75ebfe7561f04bb2ae7cd9f30b4fa65cdda710b5a6e` · tour 2 : `contribute` `e9a5136cb3408c8eb1d66cbb2339c6664d750aefec92a1d89714a25be7012797`, `b1ee057958ae9d2749a865d6b233aa0fa08696a6853d305cad0122992f054f00`, `2f171c04bad3a23f974134a134ced6bcb19172284b1d8716d9c337135b0828f8`, `settle_round` `76c5f6bbf7877ad1ae338f0c8775df4c1b4a685144568c66f9bcf3e845a1b059` · `claim` (chacun reçoit 4 XLM = cagnotte 3 + caution 1) `d6015a84b3d4ffbcc235849bb425cde907cbb1f51b64542276709a0d31289e6e`, `1ae9837424f0e3a23a132264ed85baab6d1e38746230a91659409799d0857e10`, `f34532b2a8a72b482333d862720d634426b53c77a7eca90b384bd5e53a9f7887`.
    - **Pire cas à 12 membres, sur le réseau** (cercle 1, caution 11, personne ne paie) : `create_circle` `8201c7a793f2457f8038fe54db17026ce5ec459c75cfd6b707ef769605ad24ac`, `start` `fdcd8b337b4595353ebdb698276b1a6b60050a33477093cb4a029e05f9d0decc`, **`settle_round` avec 12 défauts couverts `894ade16705b7e44e611c15b0b2d77847f75d02842387cfe98598ba2cdbb55ec` : transaction acceptée et exécutée par le testnet** (le budget réseau est donc suffisant) ; la lecture `get_member` d'un membre défaillant donne `defaults: 1, guarantee: 100000000` (caution de 11 XLM réduite de 1 XLM). Les chiffres précis de ressources (instructions, octets) n'ont **pas** été relevés sur le réseau ; le test hôte (natif, sous-estime la VM) donne ~1,2 M instructions.
    - **Contrat v1 obsolète** (premier essai, sans les règles QA) : `CB526IH3TZC5TO7OD7SEKYEROWT4RL3RTSLI5KYS5U2S7QVMEBYZUSAY`, ne pas utiliser.
    - Incident : une première exécution a échoué sur une erreur RPC transitoire du testnet (« preflight queue full ») ; relancée avec reprises automatiques.
  - **Limites honnêtes / pas fait** : non audité ; pas de fuzzing (invariant seulement vérifié dans des scénarios fixes, plus les tests aléatoires de Shérif QA) ; budget réseau exact non relevé ; le jeton est choisi par le créateur (un faux jeton peut mentir) et un actif à `AUTH_REQUIRED`/clawback (USDC) permet à son émetteur de bloquer un `claim` ; **limite résiduelle de la caution minimale** : un cercle reste public (n'importe qui peut entrer) et avec une caution faible (1 cotisation) un membre déjà servi peut cesser de payer et partir avec un gain net (cadrage §4.5) : à écrire dans le README et l'interface ; cercle public, pas de liste d'invités (décision I-1 : option (b)) ; bindings TypeScript non générés.

## Interface gelée (contrat `tontine`, version 2 — référence pour Sofia)

Les types `Address` sont des adresses Stellar (G… ou C…). Montants `i128` en unités de base du jeton (7 décimales pour un actif Stellar : 1 jeton = 10 000 000). Durées et instants `u64` en **secondes** (timestamp du ledger). Les fonctions qui renvoient `Result<T, Error>` échouent avec un code d'erreur ci-dessous.

**Types** : `OrderMode` = entier `0` (`Join`, seule valeur) · `Status` = `0 Open`, `1 Active`, `2 Completed`, `3 Cancelled` · `Circle { creator: Address, token: Address, contribution: i128, max_members: u32, period: u64, grace: u64, guarantee_mult: u32, order_mode: OrderMode, status: Status, round: u32, round_start: u64, deficit: i128 }` · `Member { active: bool, guarantee: i128, defaults: u32, claimable: i128, paid_round: u32 }` (`paid_round == round + 1` ⇔ a payé le tour courant) · `RoundStatus { round: u32, beneficiary: Address, deadline: u64, grace_end: u64, paid: Vec<(Address, bool)> }`.

**Écritures** (signature exigée = `require_auth` de l'adresse en gras) :
| Fonction | Retour | Signature requise |
|---|---|---|
| `create_circle(creator, token, contribution: i128, max_members: u32, period: u64, grace: u64, guarantee_mult: u32, order_mode: OrderMode)` | `Result<u32, Error>` (id du cercle) | **creator** |
| `join(circle_id: u32, member)` | `Result<(), Error>` | **member** |
| `leave(circle_id: u32, member)` | `Result<(), Error>` | **member** |
| `cancel(circle_id: u32)` | `Result<(), Error>` | **créateur du cercle** |
| `start(circle_id: u32, caller)` | `Result<(), Error>` | **caller** (membre) |
| `contribute(circle_id: u32, member)` | `Result<(), Error>` | **member** (sous-autorisation du transfert de jeton incluse) |
| `settle_round(circle_id: u32)` | `Result<(), Error>` | aucune |
| `claim(circle_id: u32, member)` | `Result<i128, Error>` (montant retiré) | **member** |
| `extend_ttl(circle_id: u32)` | `Result<(), Error>` | aucune |

**Lectures** : `get_circle(circle_id) -> Result<Circle, Error>` · `get_members(circle_id) -> Result<Vec<Address>, Error>` (membres actifs, dans l'ordre de passage = ordre d'arrivée) · `get_member(circle_id, member) -> Result<Member, Error>` (`NotMember` si inconnu ; un ancien membre parti garde son entrée avec `active = false`) · `get_round_status(circle_id) -> Result<RoundStatus, Error>` (`NotActive` hors état `Active`, y compris après la fin : utiliser `get_circle`) · `circle_count() -> u32`.

**Paramètres valides pour `create_circle`** (validés par le contrat, à reproduire dans le formulaire) :
- `contribution` : 1 ≤ valeur ≤ **10^15** (`1_000_000_000_000_000`) unités de base ;
- `max_members` : 3 à 12 ;
- `period` : **60 à 31 536 000** s (365 j) ; `grace` : **30 à 31 536 000** s ;
- `guarantee_mult` : **1 à `max_members − 1`** ; caution = `contribution × guarantee_mult`, déposée à l'adhésion (créateur compris) ;
- dépôt initial du créateur = caution ; cotisation de chaque tour = `contribution` (le bénéficiaire cotise aussi) ; cagnotte d'un tour = `max_members × contribution` si tous paient ou sont couverts.

**Règles de temps** : le tour N commence au démarrage (N = 0) ou à l'instant du `settle_round` précédent ; échéance = début + `period` (`deadline`) ; `contribute` accepté jusqu'à `grace_end` = début + `period` + `grace` **inclus** ; `settle_round` appelable dès que tous ont payé, ou strictement après `grace_end`.

**Codes d'erreur (19)** :
| Code | Nom | Sens |
|---|---|---|
| 1 | `CircleNotFound` | Cercle inexistant |
| 2 | `InvalidAmount` | Cotisation nulle ou négative, ou dépassement arithmétique |
| 3 | `InvalidMembers` | Nombre de membres hors de 3 à 12 |
| 4 | `InvalidPeriod` | `period` hors de 60 s à 365 j, ou `grace` hors de 30 s à 365 j |
| 5 | `InvalidGuarantee` | `guarantee_mult` supérieur à `max_members − 1` |
| 6 | `NotOpen` | Le cercle n'est pas ouvert (déjà démarré, annulé ou terminé) |
| 7 | `NotActive` | Le cercle n'est pas en cours (pas encore démarré, terminé ou annulé) |
| 8 | `CircleFull` | Le cercle est complet |
| 9 | `CircleNotFull` | Le cercle n'est pas plein : démarrage impossible |
| 10 | `AlreadyMember` | Déjà membre de ce cercle |
| 11 | `NotMember` | Pas membre de ce cercle |
| 12 | `CreatorCannotLeave` | Le créateur ne peut pas quitter son cercle (il doit l'annuler) |
| 13 | `NotCreator` | Réservé au créateur (code réservé : l'annulation par un autre échoue par défaut d'autorisation) |
| 14 | `AlreadyPaid` | Cotisation déjà versée pour ce tour |
| 15 | `PaymentWindowClosed` | Fenêtre de paiement du tour terminée |
| 16 | `RoundNotOver` | Tour pas terminé : tous n'ont pas payé et la grâce n'est pas écoulée |
| 17 | `NothingToClaim` | Rien à retirer |
| 18 | `GuaranteeTooLow` | Caution minimale : `guarantee_mult` doit être au moins 1 |
| 19 | `ContributionTooLarge` | Cotisation supérieure au plafond de 10^15 unités de base |

Une signature manquante ou fausse n'est pas un code d'erreur du contrat : l'échec est une erreur d'autorisation de l'hôte (la simulation échoue). Événements (topics = nom + `circle_id`) : `circle_created`, `joined`, `left`, `cancelled`, `started`, `contributed`, `defaulted`, `round_settled`, `claimed`, `completed`.
- 2026-12-21 : Shérif QA — revue 1 du contrat (base `410c7f5`) : REFUS (I-1, I-2, M-1). **Revue 2 (base `3860d94`) : PASS du contrat**, rapport `docs/QA-contrat.md`. I-2, M-1, M-2 corrigés et prouvés ; I-1 atténué par la caution minimale (perte maximale d'un fuyard servi en premier = `(n−2)·C`, formule générale `(n−1−p−g)·C`, à reprendre dans le README et l'interface). Hash du Wasm déployé = hash de la compilation locale ; les 24 transactions testnet citées existent et sont réussies. 17 tests adversariaux (`test_adversarial.rs`), `fmt`, `clippy`, `test` (45), build Wasm verts. Réserves : documenter la limite I-1, les risques d'émetteur de jeton et le démarrage par n'importe quel membre (M-5). Étape 6 : QA du contrat faite, reste README, recette et soumission.
- 2026-12-21 : Ibrahima — étape 5, partie contrat (PR `feat/bindings-demo`, non fusionnée).
  - **Bindings TypeScript** : `packages/tontine-client/` (workspace npm racine), `src/index.ts` généré par `stellar contract bindings typescript` à partir du Wasm de `main`, `@stellar/stellar-sdk` épinglé à 17.4.0. Régénération : `npm run bindings` (compile le contrat, génère dans un dossier temporaire, ne recopie que `src/index.ts`). Vérifié contre l'« Interface gelée » : 14 fonctions (9 écritures + 5 lectures), types `Circle`/`Member`/`RoundStatus`, enums `Status` et `OrderMode.Join = 0`, 19 codes d'erreur ; `npm run build:client` (tsc) passe. Le générateur CLI est signalé « déprécié » au profit de la CLI du SDK JS ; il fonctionne et reste reproductible, à surveiller.
  - **Déploiement** : le Wasm de `main` a exactement le hash du contrat déjà déployé (`4f458e7d…2500`), donc pas de redéploiement : contrat `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT`, consigné dans `deployments/testnet.json`.
  - **DUSD permanent** (testnet) : émetteur `GAIEQ3XSV44WQG4EAHQLYQ4AOBQLBJ4DPPEOJGSXIWTLIWIKXATTTPGN` (sans drapeaux AUTH/clawback ; clé hors dépôt, dans l'identité locale de la CLI), SAC `CBSJ2DRJRORVDMKDJHV4A7PXHLSS73OWTTZOYL6U7D4UURVWELVWL55J`, tx de déploiement `f841c10f46d670365ed3cda142ff43abed328ae9ba73b668b40581a80545b738`. `npm run mint-dusd -- <G…> [montant]` (avec `DUSD_ISSUER_SECRET` en variable d'environnement) émet du DUSD ; testé : 100 DUSD envoyés, tx `0a1698ec82fe2c825af1b29f9180bea3ca0ab0aa1096f0adebf623a95c9a2f33`.
  - **Décision (écart à la consigne)** : `npm run demo` n'utilise **pas** le DUSD permanent, car minter exige la clé de l'émetteur, qui ne doit jamais être dans le dépôt. La démo crée à chaque exécution son propre émetteur jetable, un actif `DUSD` et son SAC, puis déroule le cycle sur le contrat tontine déployé (le contrat accepte n'importe quel jeton). Conséquence : pas de jeton partagé entre exécutions, mais la démo est rejouable par n'importe qui sans rien installer d'autre que Node. Pour l'interface web, le DUSD permanent doit être approvisionné via `mint-dusd` (décision à prendre : faucet côté serveur ou envoi manuel).
  - **`npm run demo`** (Node ≥ 22, sans Rust ni portefeuille, ~4 min dont 80-90 s d'attente de la grâce) : 4 comptes friendbot, SAC + trustlines + émission, cercle de 3 membres (période 60 s, grâce 30 s, caution 1), un défaut volontaire de Cheikh au tour 1 couvert par sa caution (compteur public `defaults = 1`), 3 clôtures sans permission, 3 claims, soldes avant/après (chacun retrouve 100 DUSD, contrat à 0). Exécution du 2026-12-21 : cercle n°3, 25 transactions réussies, par exemple création `11b80c0d97cc7227364c5f8948c5f7256957950b8e55eb5375465e46f1957621`, clôture du tour 1 avec défaut couvert `24299ec24004275f15c9f1cd7574224950847cba67071572a0e082b721ca5fb8`, claim d'Awa `a29dc36f142f6dc77eca554921102e6d21f997bd4dc7770fe45af805b3ab91fe` (la liste complète s'affiche à la fin de la commande). Les clés restent en mémoire du processus.
  - **`docs/USDC-TESTNET.md`** : procédure manuelle pour Eljah et Mohamed (comptes, trustline, faucet Circle, cycle complet à la CLI, variante avec défaut, contrôles, pièges). **Non exécutée** : la faucet Circle est une page web ; l'identifiant du SAC de l'USDC testnet a été calculé avec la CLI mais pas encore utilisé en transaction.
  - **Limites honnêtes** : le cycle avec le vrai USDC n'a pas été fait ; le client réel n'est pas branché dans `web/` (Sofia) ; le comportement de la démo en cas de saturation du testnet repose sur des reprises (6 essais) puis un échec explicite ; les chiffres de ressources exacts de `settle_round` à 12 membres restent non relevés ; le contrat n'est toujours pas audité ; le Wasm du contrat n'a pas de TTL prolongé automatiquement (à surveiller avant le rendu avec `stellar contract extend`).
