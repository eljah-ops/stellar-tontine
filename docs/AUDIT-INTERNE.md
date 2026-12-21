# Audit interne renforcé du contrat de tontine

> **Nature du document.** Revue interne faite par l'équipe, sur le code figé de `main` (commit `9964c46`, wasm `4f458e7d…2500`, 19 059 octets, identique à celui déployé sur testnet). **Ce n'est pas un audit par un tiers** et il n'en a pas la valeur. Le contrat n'a pas été modifié : aucun défaut bloquant n'a été trouvé, donc aucun test n'est marqué `#[ignore]`.

## 1. Méthode

| Axe | Outil / technique | Résultat |
|---|---|---|
| Dépendances | `cargo audit` 0.23.0, base RustSec de 1 673 avis, 227 crates | 2 vulnérabilités, 2 avertissements : **aucun dans le wasm** (voir 2.1) |
| Lint | `clippy -D warnings` sur tout le code, puis `clippy::pedantic` sur la bibliothèque | `-D warnings` : propre. Pedantic : 37 remarques de style (2.2) |
| Analyse statique Soroban | Scout Soroban (CoinFabrik) | **Non lancée** : exige une chaîne nightly et `dylint`, soit une modification du système que la mission interdisait. À faire avant un audit externe. |
| Test différentiel | `src/test_proprietes.rs` : un modèle de référence, écrit à part, rejoue la même séquence d'actions que le contrat | 14 graines + 30 cercles menés au bout, tous identiques (3) |
| Menaces Soroban | `src/test_menaces.rs` et `src/test_adversarial.rs` | 5 + 17 tests verts (4) |
| Tests existants | `cargo test --all` | 52 tests verts, `fmt` propre, wasm reconstruit à l'identique |

Aucune dépendance n'a été ajoutée : le générateur est un xorshift déterministe, les graines sont fixes et rejouables.

## 2. Analyse statique

### 2.1 `cargo audit`
- `curve25519-dalek 4.1.3` (RUSTSEC-2026-0620, backend AVX-512) et `crypto-bigint 0.5.5` (RUSTSEC-2026-0387, temps non constant) : **tirés uniquement par `soroban-env-host`** (l'hôte de simulation des tests). `cargo tree --target wasm32v1-none -e normal` montre que le contrat ne dépend que de `soroban-sdk`. **Non exploitable sur le contrat déployé.** Correction possible seulement par une mise à jour de `soroban-sdk`, hors de notre contrôle.
- `chrono` et `paste` : non maintenus, côté outillage, sans impact sur le wasm.

### 2.2 Clippy pedantic (bibliothèque)
37 remarques, toutes de style : 18 arguments passés par valeur (imposé par l'ABI Soroban), 13 sections `# Errors` absentes de la documentation, 3 conversions `u32→i128` avec `as`, 2 imports `*`, 1 `#[must_use]`. Aucune n'est un défaut. Les conversions `as` sont sans perte (u32 vers i128).

## 3. Test différentiel (propriétés)
Pour chaque graine : n de 3 à 12, multiplicateur de caution, montant, période et délai aléatoires ; jusqu'à 160 actions aléatoires (`join`, `leave`, `cancel`, `start`, `contribute`, `settle_round`, `claim`, `extend_ttl`), appelants valides ou non, temps avançant par petits pas, jusqu'à plus de 400 jours, et ledger avançant de plusieurs centaines de jours. À **chaque** appel, le résultat (succès ou erreur typée exacte) doit être celui du modèle. Tous les 8 pas et à la fin, on compare soldes du contrat, soldes des membres, cautions, créances, défauts, déficit et statut.

Propriétés vérifiées : conservation (solde du contrat = cautions + créances + cotisations non réglées ; total des jetons constant), aucun double retrait, bénéficiaire = l'ordre d'arrivée sans doublon, caution toujours entre 0 et `contribution × mult`, aucune panique non typée, plus aucun fonds bloqué à la fin d'un cercle terminé ou annulé. Couverture mesurée : 35 tours réglés, 4 cercles terminés, 7 annulés sur les 14 graines. Un second test mène 30 cercles jusqu'au bout avec un taux de défaut propre à chaque membre (0 à 100 %), et vérifie qu'aucun jeton n'est perdu.

Limite honnête : ce n'est pas une preuve formelle. Le modèle est écrit par la même équipe, il peut partager une erreur de compréhension des règles.

## 4. Checklist de menaces Soroban

| Menace | Verdict | Preuve |
|---|---|---|
| `require_auth` sur chaque point d'entrée | OK. Toute fonction qui écrit l'exige, sauf `settle_round` et `extend_ttl`, sans permission par conception | test de revue du code source + test d'autorisations réelles de la QA |
| Réentrance via un jeton malveillant | OK. L'hôte Soroban refuse tout rappel du contrat pendant un transfert ; vérifié sur `join` et `contribute` | `reentrance_generique_…`, `EvilToken` (QA) |
| Jeton à frais / transfert partiel | **Constat I-1** ci-dessous | `jeton_a_frais_…` |
| TTL / archivage | OK. `bump_core` dans `contribute` et `claim`, `extend_ttl` public ; le test différentiel avance le ledger de centaines de jours sans divergence | QA, test différentiel |
| Dépassement d'entiers | OK. Arithmétique `checked_*`, contribution bornée à 10^15, durée bornée | QA (bornes), revue |
| DoS de stockage / de boucle | OK. Membres bornés à 12 ; 150 `join`/`leave` répétés et 60 cercles parasites ne changent pas le coût de `settle_round` (< 3 M d'instructions, ≤ 14 écritures) | `dos_de_stockage_…` |
| Griefing par `join` puis `leave` | OK. Aucun fonds bloqué, tout est retirable (150 allers-retours = 150 cautions récupérées) | idem |
| Front-running de `join` | **Constat M-1** ci-dessous | `squat_d_adhesion_…` |

## 5. Constats

**Bloquant : aucun.**

**Important**
- **I-1. Un jeton à frais rend un cercle insolvable.** Le contrat crédite le montant nominal, pas le montant réellement reçu. Avec un jeton qui prélève sur chaque transfert, le dernier à retirer échoue, et la créance reste inscrite mais non payable. Le dommage est limité au cercle qui a choisi ce jeton (le test prouve qu'un cercle à jeton sain sur le même contrat est payé intégralement). Le jeton est choisi par le créateur, et les jetons proposés par l'interface (XLM, USDC de Circle) n'ont pas de frais. *Recommandation :* conserver la liste de jetons de l'interface et avertir pour tout jeton saisi à la main ; une correction dans le contrat (mesurer le solde reçu) demanderait une nouvelle version, donc à décider après le rendu.

**Mineur**
- **M-1. Squat des places.** Dès qu'un cercle est créé, un attaquant peut le remplir d'adresses jetables ; les invités reçoivent `CircleFull`. Coût net nul pour lui (cautions remboursables), mais il bloque le cercle jusqu'à l'annulation par le créateur, qui peut ensuite recréer le cercle. Pas d'atténuation sans liste d'invités. À signaler aux utilisateurs.
- **M-2. `start` peut être appelé par n'importe quel membre** (déjà noté en QA).
- **M-3. Perte maximale d'un membre servi tôt qui cesse de payer** : `(n−1−p−g)·C` (déjà noté en QA) : inhérent à une tontine.
- **M-4. Dépendances d'outillage** : avis RustSec du 2.1, sans effet sur le wasm.

## 6. Limites de cet audit
- Revue interne par l'équipe qui a conçu le contrat ; angle mort possible.
- Le modèle de test et le contrat partagent les mêmes règles, écrites par la même équipe.
- Pas de vérification formelle, pas de fuzzing sur le wasm compilé, pas d'analyse Scout Soroban.
- Les risques économiques (gel ou récupération par l'émetteur d'un jeton comme l'USDC, jeton choisi par le créateur) ne sont pas des défauts de code et restent à la charge des utilisateurs.
- Le contrat est sur testnet : jetons sans valeur.

## 7. Recommandations
1. Avant tout usage avec de l'argent réel : un audit externe par un tiers. Le programme d'audit de la fondation Stellar (si l'équipe y est éligible) est à examiner après le hackathon ; rien n'est promis ni demandé à ce jour.
2. Lancer Scout Soroban sur une machine où l'on peut installer nightly et `dylint`.
3. Décider après le rendu si I-1 justifie une version 2 du contrat (mesure du solde réellement reçu).
4. Rejouer ce test différentiel avec davantage de graines avant toute modification du contrat : `cargo test -p tontine test_proprietes`.
