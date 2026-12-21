# CADRAGE — Tontine on-chain sur Stellar/Soroban

> Auteur : Shérif (cadrage/architecture) · Date : 21 décembre 2026 · Statut : **document de cadrage initial, aligné sur la réalité du code le 21/12 (voir l'encart ci-dessous)**

> ### Mise à jour — écarts entre ce cadrage et le produit livré
> Le détail chronologique est dans [`PROGRESS.md`](../PROGRESS.md) ; l'état du code fait foi en cas de doute (`contracts/tontine/`, `deployments/testnet.json`).
>
> **Décisions prises (tranchées, appliquées dans le code)**
> | Sujet | Cadrage initial | Réalité livrée |
> |---|---|---|
> | SDK | `soroban-sdk` 30.0.0 | **30.1.0** (CLI 30.1.0) ; Wasm accepté par le testnet, pas de repli nécessaire |
> | Ordre des bénéficiaires | `Join` ou `Random` | **`Join` seul** : `Random` supprimé (l'enum `OrderMode` garde la seule valeur `Join = 0`) |
> | Démarrage | « plein ou ≥ minimum » | **cercle plein obligatoire**, pas de minimum configurable |
> | Tour suivant | non précisé | démarre **à l'instant du `settle_round`** (échéance suivante = règlement + `period`) |
> | Durées | `period` ≥ 60 s « en dev » | `period` **60 s à 365 j**, `grace` **30 s à 365 j** (fenêtre de paiement ≥ 90 s) |
> | Caution | `guarantee_mult` ∈ [0, n−1] | **`guarantee_mult` ∈ [1, n−1]** (caution minimale d'une cotisation, erreur `GuaranteeTooLow`) |
> | Cotisation | `> 0` | **1 à 10^15** unités de base (erreur `ContributionTooLarge`) ; cumuls en `checked_*` |
> | Erreurs | non chiffrées | **19 erreurs typées**, 10 événements |
> | Lecture | `RoundStatus` sans fin de grâce | `RoundStatus` expose `deadline` **et `grace_end`** ; `Circle` expose `deficit` ; ajout de `extend_ttl` (sans permission) |
> | Fin de cycle | — | `get_round_status` renvoie `NotActive` une fois le cercle terminé : lire `get_circle` |
> | Jetons de l'interface | USDC + DUSD | **XLM natif (présélectionné, aucune ligne de confiance)** + DUSD ; le vrai USDC testnet n'est pas dans la liste et son cycle reste **à exécuter à la main** (`docs/USDC-TESTNET.md`) |
> | Démo scriptée | `DUSD` partagé | `npm run demo` crée à chaque exécution **son propre DUSD jetable** (la clé de l'émetteur permanent n'est pas dans le dépôt) |
> | Interface | FR, passkey en stretch | Vite + React + TypeScript + Stellar Wallets Kit **3.0.0-beta.1**, **compte de test local jetable**, **FR/EN**, invitation WhatsApp (`wa.me`), QR code, PWA minimale. **Passkey / frais sponsorisés : non réalisés** (feuille de route) |
> | Dépôt | `scripts/setup-testnet.mjs`, `deploy.mjs`, `docs/DEPLOYMENTS.md`, `SECURITY.md` | non créés tels quels : `scripts/{chain,demo,gen-bindings,mint-dusd}.mjs`, `deployments/testnet.json`, `packages/tontine-client/` ; les preuves sont dans `PROGRESS.md` et `docs/` |
>
> **Questions du §13 : état**
> | # | Question | État |
> |---|---|---|
> | 1 | Installation Rust/VS Build Tools/CLI | **Tranché** (accord donné, installé : Rust 1.100.1, CLI 30.1.0) |
> | 2 | Go/no-go passkey | **Tranché de fait : non livré**, présenté comme feuille de route |
> | 3 | DUSD + cycle USDC réel | DUSD **fait** ; cycle USDC réel **ouvert** (à exécuter par Eljah et Mohamed) |
> | 4 | Licence / compte GitHub | Licence **MIT tranchée** ; dépôt `eljah-ops/stellar-tontine` **encore privé** : à passer en public (ouvert) |
> | 5 | Payee et éligibilité | **Ouvert** (à désigner avant la soumission) |
> | 6 | Nom du produit / langue du README | **Tranché** : produit **Cercle**, README **en anglais** (résumé français) |
> | 7 | Qui soumet / vidéo | **Ouvert** |
> | 8 | Node 26 vs 22 | **Ouvert** : Node ≥ 22.12 exigé et utilisé en CI ; Node 22 non testé en local, développé aussi avec Node 26 |
>
> Les sections ci-dessous gardent leur rédaction initiale ; les passages périmés sont annotés « *(périmé : …)* ».
> Hackathon : *Stellar Hacks: Full Orbit* (DoraHacks, sponsor SDF) · Deadline **29/12/2026 20:00 UTC** (= 20:00 à Dakar, même fuseau) · cible de rendu : **28/12**.

Légende de fiabilité : ✅ vérifié ce jour dans une source officielle · ⚠️ incertain / à vérifier par l'agent concerné · 💡 recommandation de Shérif.

---

## 0. Ce qu'on a appris de la page du hackathon (✅, lu le 21/12)

- Cagnotte 10 000 USD (1er 3 000, 2e 2 000, 3e 1 250, 4e 1 000, 5e 750, 6e–10e 400). **652 projets déjà soumis**, 1 547 inscrits : la concurrence est réelle, il faut un projet *fini et démontrable* plutôt qu'ambitieux.
- Les juges **clonent, compilent et lancent** le dépôt, vérifient les références on-chain, et notent /100 : produit qui marche 30 · innovation 25 · adéquation marché 25 · code 20. **« Les affirmations que les juges ne peuvent pas confirmer comptent comme non faites. »** Égalité départagée par le score « produit qui marche ».
- Seul le travail fait pendant la période de soumission (ouverte depuis le 14/12) est noté ; le dépôt tel qu'à la deadline est ce qui est jugé. Pas de secrets/clés privées dans le dépôt.
- Les pages DoraHacks n'étaient pas lisibles par un simple téléchargement (HTTP 405) ; je les ai lues via le navigateur intégré (pages *Ideas*, *Resources*, *Rules*). La page *Details* n'a pas été relue séparément.
- **Inspiration officielle** : la tontine n'est **pas** dans la liste « déjà vu beaucoup de fois » (mixers, paywalls x402, registres d'agents, ZK KYC, preuves de réserves, clones de jeux). C'est un point positif pour l'originalité, mais c'est aussi un classique « épargne de groupe » : l'innovation doit venir de l'exécution (passkey, frais sponsorisés, garanties, UX mobile), pas du concept.
- **Éligibilité/paiement** (✅ Rules §3, §7) : majeurs, hors pays sous sanctions complètes (le Sénégal n'est pas concerné), **un seul « payee »** par projet, vérification d'identité (Didit) + formulaire fiscal W-8BEN dans les 14 jours après notification ; prix payés en XLM. → Les superviseurs doivent décider dès maintenant qui sera le payee et partager la cagnotte entre eux (SDF n'arbitre pas les désaccords).

---

## 1. Problème et public

**Problème.** Au Sénégal et en Afrique de l'Ouest, l'épargne rotative (tontine, *natt*, *mbotaay* / caisses de femmes, cercles d'association) est un pilier de l'épargne informelle. Faiblesses structurelles :

1. **Confiance et trésorier** : l'argent passe par une personne (le « trésorier ») qui peut détourner, perdre les fonds ou être en conflit avec le groupe.
2. **Défaut de paiement** : celui qui a déjà reçu la cagnotte peut cesser de cotiser ; les règles de sanction sont orales.
3. **Opacité** : le carnet papier ou le groupe WhatsApp est la seule source de vérité, difficilement auditable.
4. **Érosion monétaire / change** : les cotisations en monnaie locale perdent de la valeur sur plusieurs mois ; les membres de la diaspora cotisent à distance avec des frais de transfert élevés. ⚠️ je n'ai pas de chiffre sourcé sur les frais ; à ne pas citer dans le README sans source.

**Public cible (hypothèse de travail).**
- Cercles de 3 à 12 personnes (femmes d'une association de quartier, collègues, commerçants d'un marché, familles avec membres de la diaspora) qui cotisent à intervalle fixe (hebdomadaire/mensuelle).
- Utilisateurs à l'aise avec WhatsApp et un smartphone, mais **pas** avec une phrase secrète de 24 mots ni avec l'achat préalable de XLM pour payer des frais.

**Ce que la recherche confirme (✅ faible niveau de preuve, qualitatif).** Les tontines sont décrites comme l'une des méthodes d'épargne les plus utilisées au Sénégal dans l'économie informelle (AllAfrica, nov. 2025) ; des tontines numériques locales existent déjà (MaTontine, Sooretul, Kobiri citées par l'observatoire OSIRIS, 2025) — **ce ne sont pas des tontines non-custodiales sur blockchain** à ma connaissance, mais je n'ai pas vérifié leurs produits. Je n'ai trouvé **aucun chiffre national fiable** sur la part d'adultes qui participent à des tontines (indicateur ancien : 19 % des adultes sénégalais n'utiliseraient que l'épargne informelle, UNCDF 2017 citant une enquête Intermedia 2015-16). 💡 Dans le README, parler de « pratique très répandue » avec lien, sans pourcentage inventé.

---

## 2. Proposition de valeur et innovation (réalistes)

**Promesse en une phrase.** *Une tontine où l'argent ne passe jamais par un trésorier : les règles (ordre, échéances, garanties, versement) sont dans un contrat Soroban, les cotisations se font en dollars numériques (USDC), et l'historique est public et vérifiable.*

| # | Élément | Pourquoi c'est « Stellar » | Statut proposé |
|---|---|---|---|
| I1 | **Contrat tontine non-custodial multi-cercles** avec garantie (caution) et couverture automatique des défauts + compteur de défauts public (« réputation ») | Soroban + SAC (SEP-41) : USDC natif Stellar, frais faibles, finalité rapide | **Cœur du MVP** |
| I2 | **Onboarding sans phrase secrète ni XLM** : compte à passkey (Smart Account Kit / comptes OpenZeppelin) + frais sponsorisés (relayer OpenZeppelin « Channels », testnet). Un compte-contrat (C…) détient des tokens SAC **sans trustline** | Passkeys secp256r1 natifs en Soroban, comptes-contrats, sponsoring de frais ; idéal pour des utilisateurs mobiles non-crypto | **Stretch** conditionné à un go/no-go J5 (voir §8). Le contrat accepte déjà tout `Address` (G… ou C…), donc aucun changement de contrat n'est requis |
| I3 | **Compatibilité USDC réel** (émetteur Circle testnet) *et* jeton de démo scripté | Le contrat est agnostique au token (adresse SAC en paramètre) | MVP |

Idées vues dans la liste officielle et **volontairement écartées** : adresses de dépôt muxées par membre (« un contrat, un million d'adresses de dépôt », Protocole 30) — séduisant mais un contrat ne peut pas réagir à un transfert entrant, il faudrait de l'indexation d'événements : trop risqué en 8 jours ⚠️ ; compte post-quantique ML-DSA, ZK, x402 : hors sujet.

💡 **Honnêteté devant les juges** : I2 est de l'intégration d'outils existants (pas une invention) ; la valeur est dans le *cas d'usage* et l'exécution. Ne pas survendre.

---

## 3. Portée (périmètre) minimale mais complète

### 3.1 User stories (MVP — tout doit marcher de bout en bout sur testnet)

| ID | En tant que… | Je veux… | Critère d'acceptation |
|---|---|---|---|
| US1 | Organisateur | créer un cercle (token, cotisation, nb de membres 3–12, période, délai de grâce, caution, mode d'ordre) | `create_circle` renvoie un id ; visible dans l'UI avec un lien d'invitation |
| US2 | Membre | rejoindre un cercle ouvert en déposant la caution | solde du contrat augmenté ; événement `joined` |
| US3 | Membre | me retirer tant que le cercle n'a pas démarré | caution remboursée (via `claim`) |
| US4 | Organisateur/membre | démarrer le cercle quand il est plein *(périmé : pas de minimum configurable, cercle plein obligatoire)* | ordre de bénéficiaires figé, tour 1 ouvert, échéance fixée |
| US5 | Membre | cotiser pour le tour en cours | transfert token membre → contrat ; état « payé » ; rejet si déjà payé ou hors fenêtre |
| US6 | Quiconque | clôturer un tour (après échéance + grâce, ou dès que tous ont payé) | défauts détectés, caution prélevée si besoin, cagnotte attribuée au bénéficiaire |
| US7 | Bénéficiaire | retirer ma cagnotte (et ma caution à la fin) | `claim` transfère le montant dû ; pas de double retrait |
| US8 | Tout le monde | voir l'état d'un cercle : membres, qui a payé, bénéficiaire du tour, échéance, défauts | page de détail lisible mobile, lien vers l'explorateur |
| US9 | Juge | lancer une démo scriptée en une commande et voir les hashes de transactions | `npm run demo` imprime les hashes + liens |

### 3.2 Stretch (seulement si le MVP est livré et testé)
- S1 : passkey + frais sponsorisés (I2).
- S2 : interface bilingue FR/EN (FR par défaut ; coût faible si i18n dès le début).
- S3 : page « carnet » listant les événements d'un cercle (via RPC `getEvents` ; ⚠️ rétention limitée des événements — à vérifier).

### 3.3 Hors périmètre (à écrire dans le README comme limites connues)
- Pas de mainnet. Aucun audit. Aucune conformité réglementaire (la tontine à intérêt/crédit est réglementée selon les juridictions ⚠️ non étudié).
- Pas de rampe fiat (Wave, Orange Money, ancres SEP-24) : en feuille de route, non promis.
- Pas de crédit/intérêts, pas de vote/gouvernance, pas de remplacement de membre en cours de cycle, pas de notifications push/SMS/WhatsApp.
- Pas de résistance complète au défaut d'un bénéficiaire déjà servi (limite fondamentale, voir §4.5).
- Pas de tirage aléatoire « à toute épreuve » (voir §4.4).

---

## 4. Design du contrat

### 4.1 Choix structurant : UN contrat, plusieurs cercles
Un seul contrat déployé gère N cercles indexés par `circle_id: u32` (un seul « Contract ID » à publier, une seule adresse pour l'UI). 💡 Alternative « un contrat par cercle » rejetée : plus de déploiements et pas de bénéfice dans les 8 jours.

### 4.2 États
```
Cercle : Open → Active → Completed
            ↘ Cancelled (seul le créateur, tant que Open ; remboursements via claim)
Tour (round) : 0..n-1 ; chaque tour a un début, une échéance (début + période), une fin de grâce (échéance + grâce)
Membre : joined | guarantee_balance | defaults (u32) | claimable (i128)
```
Constantes : 3 ≤ `max_members` ≤ 12 (boucles bornées → coût de ressources prévisible ⚠️ à valider par simulation), `contribution > 0`, `period` ≥ 60 s en dev (démo rapide), `guarantee_mult` ∈ [0, max_members − 1]. *(périmé : livré = cotisation 1 à 10^15, `period` 60 s à 365 j, `grace` 30 s à 365 j, `guarantee_mult` ∈ [1, max_members − 1] ; budget de `settle_round` à 12 membres accepté par le testnet.)*

### 4.3 Interface (⚠️ à geler **le 22/12 midi** : Sofia code contre cette liste)

| Fonction | Auth | Effet |
|---|---|---|
| `create_circle(creator, token, contribution: i128, max_members: u32, period: u64, grace: u64, guarantee_mult: u32, order_mode: OrderMode) -> u32` | creator | crée un cercle `Open` ; le créateur le rejoint (dépose la caution) |
| `join(circle_id, member)` | member | transfère la caution (`contribution × guarantee_mult`) au contrat ; refuse si plein/non `Open`/déjà membre |
| `leave(circle_id, member)` | member | tant que `Open` : retire le membre, caution → `claimable` |
| `cancel(circle_id)` | creator | tant que `Open` : annule, toutes les cautions → `claimable` |
| `start(circle_id, caller)` | membre | exige `Open` et cercle plein ; fixe l'ordre ; `round = 0`, échéance fixée |
| `contribute(circle_id, member)` | member | exige `Active`, avant `fin de grâce`, pas déjà payé ; transfère `contribution` ; marque payé |
| `settle_round(circle_id)` | aucune (n'importe qui) | exige échéance + grâce dépassées **ou** tous payés ; gère défauts ; crédite le bénéficiaire ; passe au tour suivant ou `Completed` (+ crédite les cautions restantes) |
| `claim(circle_id, member) -> i128` | member | transfère `claimable` au membre, remet à zéro **avant** le transfert |
| Lectures : `get_circle`, `get_members`, `get_member(circle_id, member)`, `get_round_status(circle_id) -> {round, beneficiary, deadline, paid: Vec<(Address,bool)>}`, `circle_count` | — | — |

Unités : les actifs Stellar classiques ont **7 décimales** (1 USDC = 10 000 000 stroops) ✅ (comportement connu ; 💡 Ibrahima le confirme en test avec le SAC). Temps : le contrat compare `env.ledger().timestamp()` à des champs `u64`. ⚠️ **Le Protocole 30 introduit des « timestamps en millisecondes »** (page Resources) : Ibrahima doit vérifier dans la doc `soroban-sdk` 30.x si `timestamp()` reste en **secondes** ou s'il existe une nouvelle API, et adapter `period`/`grace` en conséquence (une seule fonction utilitaire `now()` dans le contrat pour isoler ce risque). *(Levé : `timestamp()` reste en **secondes** ; les millisecondes ne concernent que le consensus. Voir `PROGRESS.md`.)*

### 4.4 Ordre des bénéficiaires (`OrderMode`)
- `Join` (défaut) : ordre d'arrivée dans le cercle. Déterministe, vérifiable, aucune surprise ; l'organisateur peut convenir hors-chaîne de l'ordre en le faisant rejoindre dans cet ordre.
- ~~`Random`~~ *(**supprimé** : décision des superviseurs, l'aléa on-chain est manipulable ; ne reste que `Join`)* : mélange au `start()` via le PRNG de l'environnement (`env.prng()`). ⚠️ **Non résistant à la manipulation** (un appelant peut simuler puis choisir quand soumettre ; le PRNG n'est pas fait pour des enjeux élevés). À documenter dans le README comme « tirage équitable pour amis, pas pour de gros enjeux ». Si le temps manque : **supprimer `Random`** (ne livrer que `Join`) — plutôt que livrer un tirage mal testé.

### 4.5 Règles de cotisation et gestion des défauts
1. À chaque tour, **chaque membre (y compris le bénéficiaire) verse `contribution`** → cagnotte théorique = `n × contribution`.
2. Fenêtre de paiement : du début du tour jusqu'à `échéance + grâce`. Au-delà, plus de paiement possible ; n'importe qui peut appeler `settle_round`.
3. **Défaut** (membre non payé à la fin de grâce) :
   - si `guarantee_balance ≥ contribution` : la caution couvre le tour (prélevée), la cagnotte reste complète ; `defaults += 1` ; événement `defaulted{covered: true}` ;
   - sinon : la cagnotte est **réduite** du montant manquant ; `defaults += 1` ; événement `defaulted{covered: false}` ; le déficit est enregistré (visible par tous).
4. **Aucune action de l'organisateur n'est requise** pour avancer : `settle_round` est sans permission → pas de blocage si un acteur disparaît.
5. À la clôture du dernier tour : toute caution restante est créditée en `claimable` du membre.
6. **Pull-payments** : le bénéficiaire doit appeler `claim` (le contrat ne « pousse » pas les fonds). 💡 Raison : si on poussait un transfert vers un compte G sans trustline USDC, le transfert échouerait et **bloquerait tout le cercle** ; avec `claim`, seul le membre fautif est touché.

**Limite honnête (à écrire dans le README).** Un membre déjà servi qui arrête de cotiser ne peut être contraint : la caution ne couvre que `guarantee_mult` tours. Seule une caution de `n − 1 − position` cotisations rendrait le risque nul, ce qui détruit l'intérêt pour les premiers servis. *(Chiffré par la QA du contrat : avec la caution minimale d'une cotisation, la perte non couverte d'un fuyard servi en premier peut atteindre `(n − 2)` cotisations ; formule générale `(n − 1 − p − g)·C`. Écrit dans le README.)* Compromis retenu : caution **paramétrable** + **compteur de défauts public** pour que les groupes choisissent leurs membres en connaissance de cause. Le contrat **réduit** le risque, il ne l'élimine pas.

### 4.6 Événements (indexables)
`circle_created`, `joined`, `left`, `cancelled`, `started{order}`, `contributed{round, member, amount}`, `defaulted{round, member, covered}`, `round_settled{round, beneficiary, pot}`, `claimed{member, amount}`, `completed`. Utiliser le mécanisme d'événements typés du SDK courant (⚠️ vérifier la syntaxe `#[contractevent]` dans la doc 30.x).

### 4.7 Sécurité (check-list pour Ibrahima et la revue QA)
- `require_auth()` sur tout acteur ; vérification d'appartenance au cercle ; aucune fonction d'administration ni de « backdoor » ; pas de fonction `upgrade` (ou alors documentée — 💡 pas d'upgrade pour le MVP).
- **Checks-effects-interactions** : mettre à jour l'état *avant* tout transfert (surtout `claim`).
- Arithmétique `i128` vérifiée (`overflow-checks = true` en release, `checked_*`), pas de `unwrap()` non justifié ; erreurs typées (`#[contracterror]`).
- Le token est fourni par le créateur : un faux token peut mentir. L'UI limite la liste à USDC Circle testnet + jeton de démo ; le README l'explique. 🔒 Ne pas supposer que n'importe quel token SEP-41 est sûr.
- ~~Pas de dépendance à `Random` pour de la sécurité~~ *(sans objet : `Random` supprimé, voir §4.4)*.
- **TTL du stockage** : étendre le TTL des entrées persistantes du cercle à chaque écriture (sinon archivage) ; tester avec avancement de ledger.
- Tests de propriété/invariants : « solde du contrat pour un token = somme des soldes dus (`claimable` + cautions + cotisations du tour en cours) » ; voir doc fuzzing (lien §11).
- Disclaimers : **non audité, testnet uniquement**.

---

## 5. Stack choisie et justification

| Couche | Choix | Justification |
|---|---|---|
| Contrat | **Rust + `soroban-sdk` 30.0.0** (épinglé), CLI Stellar **30.0.1** *(périmé : **30.1.0 retenu** pour le SDK et la CLI, accepté par le testnet)* | ✅ Testnet **et** mainnet tournent le Protocole 30 « Bell » (page *Software versions* et *Resources*). Un contrat compilé avec un SDK plus récent que le protocole du réseau est refusé ; la page Resources recommande SDK 30.0.0. ⚠️ crates.io montre aussi **30.1.0 publié le 18/12/2026** : plus récent que ce que la page de versions recommande → 💡 rester sur **30.0.0** sauf besoin avéré, et vérifier que `stellar-cli` de version majeure ≥ 30 est utilisé (exigence ✅ de la doc) |
| Build | `stellar contract build` → cible `wasm32v1-none` | ✅ doc officielle (Rust ≥ 1.91 requis) |
| Tests contrat | `cargo test` + `soroban-sdk` testutils (`Env::default()`, `mock_all_auths`, actif Stellar de test) | standard ; notation « qualité du code » |
| Frontend | **Vite + React + TypeScript** (SPA), `@stellar/stellar-sdk` **17.4.0**, client TS **généré** par `stellar contract bindings typescript` ⚠️ (commande à confirmer dans la doc CLI 30) | léger, mobile-first, aucun serveur. Node ≥ 22.12 exigé ✅ ; la machine a Node **v26.13.0** ⚠️ (plus récent que ce qui est documenté) → tester tôt ; fallback : Node 22 LTS |
| Wallet | **Stellar Wallets Kit** (`@stellar-wallets-kit/kit`) | ✅ une seule librairie pour connecter les principaux wallets (dont Varial — ex-Freighter — d'après la page Resources) ; ⚠️ la liste exacte des wallets et le support testnet par wallet restent à confirmer dans la matrice de la doc |
| Wallet passkey (stretch) | **Smart Account Kit** (`smart-account-kit`) + relayer **OpenZeppelin Channels (testnet)** | ✅ recommandé par la doc Stellar pour les nouveaux projets (comptes OpenZeppelin, passkeys, politiques). ⚠️ logiciel *non audité*, README du kit : version 0.x, paramètres à renseigner (hash WASM du compte, vérificateur WebAuthn), pas de release publiée ; la clé API Channels et les appels doivent passer **côté serveur** (CORS) → ajoute un mini-backend (fonction serverless / petit serveur Node). C'est précisément pourquoi c'est un **stretch** |
| Démo scriptée | **Node.js (ESM)** + `@stellar/stellar-sdk`, point d'entrée `npm run demo` | une seule commande sur Windows/macOS/Linux, sans dépendre de `make` |
| CI | GitHub Actions : `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, `stellar contract build`, `npm run build`/`lint` du web | points « qualité du code » |
| Hébergement UI | `npm run dev` suffit ; 💡 optionnel : déploiement statique (GitHub Pages/Vercel) comme lien « live » | Rules : « instructions de lancement **ou** lien live » |

**Scaffold Stellar** (CLI `stellar scaffold init`, template Vite/React, clients TS générés) est une option officielle. ✅ documentée, mais je la **déconseille** ici : crate en 0.0.x (~21 versions), installation Rust longue, dépendance à Docker pour le nœud local, comportement Windows peu documenté, et la structure imposée alourdit la collaboration entre 3 agents. 💡 Plan B si Sofia perd du temps à câbler les bindings à la main.

**Jeton de démo vs USDC réel.**
- ✅ USDC testnet (Circle) : émetteur `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` ; il faut d'abord **un compte financé en XLM (Friendbot)** et **une trustline USDC** pour un compte G… ; la faucet Circle (`faucet.circle.com`, réseau « Stellar Testnet ») donne **10 USDC par demande, 1 demande/24 h par adresse** ⚠️ (limites relevées dans la doc Circle, susceptibles de changer). La faucet est une page web : **non scriptable** en démo.
- Donc : **`npm run demo` utilise un jeton de démo « DUSD »** (actif classique émis par un compte du projet, SAC déployé) pour être 100 % automatique et rejouable par les juges ; **le même contrat est prouvé avec le vrai USDC testnet** lors d'**un cycle manuel** exécuté par les superviseurs (tous les hashes consignés dans `docs/DEPLOYMENTS.md`). Ne **jamais** nommer le jeton de démo « USDC ».
- ⚠️ Pour obtenir l'ID du contrat SAC d'un actif : la doc dit que n'importe qui peut le déployer ; la commande exacte (`stellar contract asset deploy` / `stellar contract id asset`) n'a pas été confirmée dans les pages lues → à vérifier dans la doc CLI.

---

## 6. Architecture du dépôt

```
stellar-tontine/
├── README.md                  # quoi / pour qui / comment lancer / limites honnêtes / IDs & hashes testnet
├── LICENSE                    # MIT (tranché)
├── PROGRESS.md
├── docs/
│   ├── CADRAGE.md             # ce document
│   ├── DEPLOYMENTS.md         # IDs de contrat, hashes de tx (démo scriptée + cycle USDC réel), dates
│   └── SECURITY.md            # modèle de menace, limites, non-audité
├── Cargo.toml                 # workspace Rust (soroban-sdk 30.1.0, Cargo.lock commité)
├── contracts/
│   └── tontine/
│       ├── Cargo.toml
│       └── src/ {lib.rs, types.rs, errors.rs, events.rs, storage.rs, test.rs}
├── bindings/                  # client TS généré (commit ou regénéré par script — décision Sofia/Ibrahima J3)
├── scripts/
│   ├── setup-testnet.mjs      # génère/finance les comptes de démo (Friendbot), émet DUSD, trustlines
│   ├── deploy.mjs             # build + déploiement + écrit deployments/testnet.json
│   └── demo.mjs               # cycle complet 3 membres / 3 tours, imprime hashes + liens explorateur
├── deployments/testnet.json   # contract ID, token IDs (sans secrets)
├── web/                       # Vite + React + TS (src/, .env.example)
├── package.json               # scripts racine : demo, deploy, web, test
├── .github/workflows/ci.yml
└── .gitignore                 # .stellar/, .env, .demo-keys.json, target/, node_modules/
```
Règles : **aucune clé secrète commitée** (le hackathon le interdit) ; les comptes de démo sont régénérés à la volée et stockés dans un fichier ignoré par git. Un commit par fonctionnalité, messages en français ou anglais cohérents, historique propre (les juges peuvent le lire ; seul le travail pendant le hackathon compte).

**Commandes cibles pour les juges** (à rendre vraies avant le 28/12) :
```
git clone … && cd stellar-tontine
npm install
npm run demo        # cycle complet sur testnet, hashes affichés (aucun wallet requis)
npm run web         # interface (wallet testnet requis)
cargo test          # tests du contrat
```
Dépendance à prévoir : `npm run demo` appelle le contrat **déjà déployé** (ID dans `deployments/testnet.json`) → un juge n'a **pas besoin** d'installer Rust ni la CLI Stellar pour la démo. Seul `cargo test` et la recompilation en ont besoin ; le README le dit.

---

## 7. Mise en place des outils (étape 2, hors du contrat de Shérif — accord requis)

État de la machine (✅ vérifié) : Node v26.13.0, npm 11.20.0, Docker et `winget` présents ; **Rust/cargo/rustc/stellar absents**.
Procédure officielle Windows (✅ page *Setup*) :
1. `rustup-init.exe` ; si demandé, installer **Visual Studio Build Tools – « Desktop development with C++ »** (⚠️ plusieurs Go, 15–40 min : **le point de plus grand risque calendaire de J1**).
2. `rustc --version` ≥ **1.91.0** ; `rustup update stable` sinon.
3. `rustup target add wasm32v1-none`.
4. `winget install --id Stellar.StellarCLI` (ou `cargo install --locked stellar-cli`, long) → `stellar --version` doit afficher **30.x**.
5. Utiliser **Windows Terminal** (les emojis de la CLI s'affichent en « ? » dans cmd/PowerShell classiques).
6. Testnet : `stellar keys generate <nom> --network testnet --fund` ; déploiement : `stellar contract deploy --wasm target/wasm32v1-none/release/<nom>.wasm --source-account <nom> --network testnet --alias <alias>` ; appel : `stellar contract invoke --id <alias> --source-account <nom> --network testnet -- <fonction> --arg …` ✅ (extraits de la doc officielle ; le `--` est obligatoire).
**Plan B si la chaîne MSVC bloque > 1 h** : compiler dans Docker (image Rust officielle + CLI) ou WSL2 ; ⚠️ non testé.

---

## 8. Plan jour par jour (Dakar = UTC)

Rôles : **Ibrahima** = contrat + scripts on-chain · **Sofia** = interface · **Shérif QA** = tests/README/CI/recette · **Superviseurs** = décisions, comptes, soumission. Principe : **feature freeze le 26/12 au soir**, ensuite uniquement correctifs, doc et recette.

| Jour | Ibrahima (contrat) | Sofia (interface) | Shérif QA | Superviseurs |
|---|---|---|---|---|
| **J1 lun 21/12** | (après accord) installer Rust/CLI ; squelette workspace ; **« hello »** compilé et déployé sur testnet (prouve la chaîne d'outils) | Squelette Vite+React+TS, connexion wallet testnet via Wallets Kit (sans contrat) | `.gitignore`, LICENSE, squelette README, CI vide qui passe ; matrice de tests (§9) | **Valider ce cadrage** ; autoriser l'install ; créer le dépôt GitHub **public** ; désigner le *payee* ; s'inscrire/vérifier l'inscription DoraHacks |
| **J2 mar 22/12** | Types, erreurs, stockage, `create_circle`, `join`, `leave`, `cancel`, `start` + tests ; **gel de l'interface avant midi** (signatures, stubs compilables) | Écrans avec données factices contre l'interface gelée (liste cercles, créer, détail) | Relecture de l'interface vs user stories ; premiers cas de test écrits | — |
| **J3 mer 23/12** | `contribute`, `settle_round`, défauts/caution, `claim`, événements ; **déploiement testnet v0** ; génération des bindings TS | Branche `create/join/start` sur le vrai contrat | Revue de code J2-J3 (check-list §4.7) ; tests négatifs | Obtenir USDC de test via la faucet pour 2–3 comptes (10/24 h/adresse → **commencer tôt**) |
| **J4 jeu 24/12** | Durcissement : TTL, budget de ressources (n=12), invariants, couverture des scénarios ; correctifs | `contribute`, état du tour, `claim`, erreurs lisibles, rendu mobile | Premier run **bout-en-bout** à la CLI ; liste de bugs priorisée | Choisir jeton par défaut dans l'UI |
| **J5 ven 25/12** | `scripts/` : `setup-testnet`, `deploy`, `demo` (3 membres/3 tours, période courte) ; **go/no-go passkey à 12:00** | Polish, états vides/chargement, FR (+ EN si i18n déjà en place) | Exécute `npm run demo` 3 fois sur machine propre ; README v1 | **Décision go/no-go S1 (passkey)** avec Shérif ; si go → Ibrahima+Sofia dédiés J6 |
| **J6 sam 26/12** | (si go) mini-backend relayer + déploiement du compte passkey ; sinon : tests/fuzz supplémentaires | (si go) intégration Smart Account Kit ; sinon : accessibilité/mobile | Cycle **réel avec USDC testnet** avec les superviseurs ; remplit `docs/DEPLOYMENTS.md` ; **FEATURE FREEZE le soir** | Exécuter le cycle USDC réel (wallet) avec QA |
| **J7 dim 27/12** | Correctifs uniquement ; nettoyage code, docs de code, `clippy` | Correctifs UI ; captures d'écran | **Clone propre** dans un dossier vide → `npm install && npm run demo` ; README final ; (optionnel) vidéo ≤ 3 min | Relire README, décider de la vidéo |
| **J8 lun 28/12** | Astreinte correctifs bloquants | Astreinte | Recette finale, checklist soumission (§10) | **Soumettre le BUIDL sur DoraHacks avant 18:00 UTC** |
| **J9 mar 29/12** | Aucune nouvelle fonctionnalité | — | Revérifier dépôt public, liens, IDs | Marge uniquement ; **rien après 12:00 UTC** ; deadline 20:00 UTC |

---

## 9. Stratégie de tests (Shérif QA)

- **Contrat** (`cargo test`) : parcours nominal 3 membres ; ordre `Join` ; échec si cercle plein/déjà membre ; paiement double ; paiement hors fenêtre ; `settle_round` trop tôt ; défaut couvert vs non couvert ; `claim` double ; `leave`/`cancel` avant démarrage ; fin de cycle + remboursement des cautions ; non-membre rejeté ; événements émis ; **invariant de solde** ; test à n=12 (ressources).
- **Intégration testnet** : `npm run demo` (jeton DUSD) ; **un cycle manuel USDC réel** ; vérifier chaque hash sur l'explorateur.
- **Interface** : parcours manuel sur mobile (Chrome devtools + vrai téléphone) ; erreurs wallet (refus de signature, solde insuffisant, pas de trustline).
- **Recette « juge »** : dossier vide, `git clone`, suivre le README **à la lettre** ; chronométrer ; toute étape implicite = bug de README.

---

## 10. Checklist de soumission (J8)
- [ ] Dépôt public, créé pendant le hackathon, aucun secret (scanner l'historique)
- [ ] README : quoi / pour qui / comment lancer / limites honnêtes (non audité, testnet, défaut post-versement ; *`Random` supprimé*) / IDs de contrat / hashes
- [ ] `docs/DEPLOYMENTS.md` : contrat, tokens, hashes de la démo et du cycle USDC réel
- [ ] `npm run demo` réussi depuis un clone propre
- [ ] CI verte
- [ ] BUIDL créé sur DoraHacks avec le lien du dépôt ; payee désigné ; (vidéo optionnelle)

---

## 11. Risques et plan B

| Risque | Proba | Impact | Parade / plan B |
|---|---|---|---|
| Install Rust/MSVC lente ou échoue sur Windows | moyenne | **bloque tout** | Démarrer J1 matin ; plan B Docker/WSL2 ; garder la CLI par winget |
| Incompatibilité SDK/CLI/protocole (30.0.0 vs 30.1.0, upload refusé) | faible-moyenne | élevé | Épingler 30.0.0 + CLI 30.0.1 ; test de déploiement « hello » en J1 *(**levé** : SDK 30.1.0 accepté par le testnet)* |
| API de temps du P30 (ms vs s) mal gérée | moyenne | moyen (tours trop courts/longs) | Fonction `now()` isolée + test avec `ledger().set_timestamp` + essai testnet J3 |
| Faucet USDC limitée (10/24 h/adresse) / Friendbot rate-limité | moyenne | moyen | Jeton DUSD pour la démo ; faucet dès J3 ; plusieurs adresses ; cotisation de 0,5–1 USDC |
| Wallet navigateur non disponible/instable pour les juges | moyenne | moyen | La démo `npm run demo` ne nécessite **aucun** wallet ; UI = bonus lisible |
| Bindings TS générés incompatibles / cassés | moyenne | moyen | Plan B : appels `@stellar/stellar-sdk` directs (`Contract.call`) ou Scaffold Stellar |
| Passkey/Smart Account Kit instable (non audité, pré-1.0, relayer externe) | haute | faible si stretch | Go/no-go J5 ; sinon on le **présente comme feuille de route**, sans le prétendre |
| Dépassement de ressources/budget Soroban (boucles sur 12 membres) | faible | moyen | Plafond à 12 ; mesurer par simulation J4 ; réduire à 8 si besoin |
| Concurrence (652 projets) / projet jugé « banal » | haute | moyen | Insister sur : zéro trésorier, caution/défaut, démo rejouable, USDC réel prouvé, contexte Afrique de l'Ouest, honnêteté sur les limites |
| Affirmations non vérifiables par les juges = « non fait » | — | élevé | Tout ce qui est dit dans le README doit avoir un hash, un ID ou une commande |
| Coordination 3 agents / conflits de fichiers | moyenne | moyen | Dossiers séparés (`contracts/`, `web/`, `scripts/`+`docs/`), branche par agent, interface gelée J2 |
| Éligibilité / paiement (Didit, W-8BEN, un payee) | — | financier | Décisions des superviseurs **dès J1**, hors travail technique |

**Plan B global** (si le contrat n'est pas stable le 26/12) : réduire à `Join` seul, sans `Random` *(déjà appliqué)*, caution fixe 1 cotisation, 3 membres max ; supprimer toute fonctionnalité stretch ; livrer la démo scriptée + README honnête.

---

## 12. Liens de documentation

**Vérifiés ce jour (page lue ou contenu récupéré) ✅**
- Page hackathon — Ideas / Resources / Rules : `https://dorahacks.io/hackathon/stellar-hacks-full-orbit/{ideas,resources,rules}` (lues via navigateur ; le téléchargement direct renvoie 405)
- Versions logicielles par protocole : https://developers.stellar.org/docs/networks/software-versions (Protocole 30, CLI 30.0.1, soroban-sdk 30.0.0, JS SDK v17.3.0 testnet / v17.4.0 mainnet — la page Resources recommande 17.4.0)
- Installation Rust/CLI (Windows) : https://developers.stellar.org/docs/build/smart-contracts/getting-started/setup
- Hello World (init/build/test) : https://developers.stellar.org/docs/build/smart-contracts/getting-started/hello-world
- Déploiement/appel testnet : https://developers.stellar.org/docs/build/smart-contracts/getting-started/deploy-to-testnet
- Stellar Asset Contract (trustlines, transferts, C-accounts) : https://developers.stellar.org/docs/tokens/stellar-asset-contract
- Smart wallets (Smart Account Kit vs Passkey Kit) : https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets
- Smart Account Kit (README, non audité) : https://github.com/stellar/smart-account-kit
- OpenZeppelin Relayer / Channels testnet : https://developers.stellar.org/docs/tools/openzeppelin-relayer (clé API : https://channels.openzeppelin.com/testnet/gen)
- Stellar Wallets Kit : https://stellarwalletskit.dev (repo : https://github.com/Creit-Tech/Stellar-Wallets-Kit)
- Scaffold Stellar : https://developers.stellar.org/docs/tools/scaffold-stellar · https://stellarscaffold.org/docs/quick-start
- Guestbook passkey (tutoriel) : https://developers.stellar.org/docs/build/apps/guestbook (page-index ; détails dans ses sous-pages)
- USDC sur réseaux de test (émetteur Stellar testnet) : https://developers.circle.com/stablecoins/usdc-on-test-networks
- crates.io `soroban-sdk` (30.1.0 publié le 2026-12-18) : https://crates.io/crates/soroban-sdk · notes de migration : https://docs.rs/crate/soroban-sdk/30.1.0/source/src/_migrating.rs

**Fournis par la page Resources mais NON ouverts par moi (à lire par l'agent concerné) ⚠️**
- Protocole 30 « Bell » : https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide
- Faucet Circle : https://faucet.circle.com (indiquée par la doc Circle, non ouverte)
- Fuzzing/property tests : https://developers.stellar.org/docs/build/guides/testing/fuzzing
- Bonnes pratiques sécurité DeFi : https://stellar.org/blog/ecosystem/stellar-defi-security-standards-and-best-practices
- OpenZeppelin Contracts for Stellar : https://developers.stellar.org/docs/tools/openzeppelin-contracts
- Lab (explorateur/finance testnet) : https://lab.stellar.org
- Doc CLI : https://developers.stellar.org/docs/tools/cli · plugins : https://developers.stellar.org/docs/tools/cli/plugins-list
- Index pour agents : https://developers.stellar.org/llms.txt · Stellar Skills : https://skills.stellar.org/ · MCP Raven : https://raven.stellar.org
- FAQ hackathon : https://github.com/briwylde08/stellar-hackathon-faq · Telegram Stellar Hacks (lien sur la page Resources)

**Sources sur le contexte tontines (qualitatif)** : AllAfrica, « Les tontines, un moyen d'économiser de l'argent au Sénégal (2/2) », nov. 2025 — https://fr.allafrica.com/stories/202511190555.html · OSIRIS, « Tontines numériques : un levier innovant pour l'inclusion financière » — https://osiris.sn/tontines-numeriques-un-levier-innovant-pour-l-inclusion-financiere.html · UNCDF (2017), revue de recherche — https://www.uncdf.org/download/file/127/4041/16082017-research-reviewfr-finalpdf

---

## 13. Questions ouvertes pour les superviseurs
*(Liste initiale du 21/12. L'état de chaque question est dans l'encart en tête de document : restent ouvertes la 3 (cycle USDC réel), la 4 (dépôt à rendre public), la 5 (payee), la 7 (soumission, vidéo) et la 8 (Node 22).)*

1. **Accord d'installation** de Rust + Visual Studio Build Tools (plusieurs Go) + Stellar CLI via winget — go ?
2. **Stretch passkey** : acceptez-vous le principe d'un go/no-go le 25/12 midi (sinon feuille de route seulement) ?
3. **Jeton** : OK pour « DUSD » en démo scriptée + un cycle manuel USDC réel que vous exécutez (faucet Circle, 10 USDC/24 h/adresse) ?
4. **Licence** (MIT vs Apache-2.0) et **compte GitHub** propriétaire du dépôt public ?
5. **Payee** du prix et partage entre vous (vérification Didit + W-8BEN en 14 jours) ; confirmez que tous les membres de l'équipe sont majeurs et éligibles.
6. **Nom du produit** (le dépôt s'appelle `stellar-tontine`) et langue principale du README (FR + EN court ?).
7. Qui **soumet** le BUIDL sur DoraHacks (J8) et la vidéo est-elle souhaitée ?
8. Node v26 sur la machine : OK d'épingler Node 22 LTS si des incompatibilités apparaissent ?
