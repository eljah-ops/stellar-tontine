# QA — Revue du contrat de tontine (étape 3, PR #4)

> Relecteur : Shérif QA · Date : 21 décembre 2026 · Base relue : `feat/contrat-cercle` @ `410c7f5`
> Périmètre : `contracts/tontine/src/` (lib, storage, types, errors, events, tests d'Ibrahima).
> Tests ajoutés : `contracts/tontine/src/test_adversarial.rs` (19 tests dont 2 `#[ignore = "bug: ..."]`).
> Note : `OrderMode::Random` doit être supprimé par Ibrahima (décision des superviseurs) : il n'est pas attaqué ici.

## Verdict : **REFUS en l'état** (aucun bloquant « fonds perdus », mais 2 points Important à corriger avant PASS)

Aucune faille de perte de fonds exploitable n'a été trouvée sur le code relu : conservation des fonds, ordre des effets, autorisations, réentrance et isolation entre cercles tiennent sous les tests adversariaux. Le refus porte sur deux défauts de conception qui permettent de **piéger des membres honnêtes** et sur un défaut arithmétique qui peut **figer un cercle**.

**À corriger pour obtenir PASS (liste exacte) :**
1. **I-2** : refuser `period` trop courte (et exiger une grâce minimale réaliste) dans `create_circle` ; faire passer `periode_trop_courte_doit_etre_refusee`.
2. **M-1** : plafonner `contribution` (≤ `i128::MAX / (MAX_MEMBERS²)`) ou utiliser `checked_add` partout dans `settle_round` ; faire passer `cotisation_gigantesque_doit_etre_refusee_a_la_creation`. (Correctif d'une ligne, exigé car il fige définitivement un cercle.)
3. **I-1** : décision écrite des superviseurs, au choix : (a) liste d'invités optionnelle à la création, (b) caution minimale ≥ 1 cotisation imposée, ou (c) limite assumée et affichée dans le README et l'interface (« cercle public : n'importe qui peut entrer »). Sans l'une des trois, REFUS maintenu.

Déjà prouvé correct (tests verts) : voir §4.

---

## 1. Conformité au cadrage

| Point du cadrage | Constat |
|---|---|
| §4.3 interface (9 fonctions + lectures) | Conforme. Ajouts justifiés dans PROGRESS (`extend_ttl`, `deficit`, `grace_end`). |
| §4.2 `period ≥ 60 s` | **Écart** : `period ≥ 1 s`, justifié par « démos rapides » mais exploitable, voir **I-2**. |
| §4.5 défauts, caution, pull-payment, `settle_round` sans permission | Conforme. |
| §4.6 événements | Conforme (10 événements typés, `#[contractevent]`). |
| §4.7 `checked_*`, pas de `unwrap` non justifié | Presque : `deficit += …` (lib.rs:322), `claimable += …` (lib.rs:193, 210, 333) non vérifiés, voir **M-1**. |
| §4.7 tests de propriété / invariants | Invariant vérifié dans des scénarios fixes seulement (reconnu dans PROGRESS). Comblé par `conservation_des_fonds_scenarios_aleatoires`. |
| §4.7 token fourni par le créateur | Risque documenté ; voir **M-3** et §3. |
| §4.4 `Random` | Sera supprimé : hors revue. |
| Écarts 1–9 de PROGRESS (4 : le tour suivant démarre au règlement ; 5 : paiement jusqu'à échéance+grâce inclus) | Cohérents avec le code et testés (`double_reglement_et_bornes_de_temps`). |

## 2. Constats

### Bloquant
Aucun.

### Important

**I-1 — Cercle public sans liste d'invités : « entrer, être servi, disparaître »**
- `lib.rs:167-175` (`join`) : n'importe qui peut rejoindre un cercle `Open`, le créateur ne peut ni choisir ni exclure ; `lib.rs:122-127` autorise `guarantee_mult = 0` (adhésion gratuite). Les identifiants de cercle sont séquentiels et l'événement `circle_created` est public.
- Scénario : cercle de 4, caution 0. L'attaquant entre en 2e position, paie 2 tours, est servi au tour 1 (4C), cesse de payer. Gain +2C, deux membres honnêtes −C chacun (test `inconnu_entre_en_2e_position_sans_caution_et_part_avec_la_cagnotte`). Avec caution ≥ 1 le gain reste positif dès n ≥ 3 : seule une liste d'invités ou une caution proche de n−1 l'empêche.
- Aggravant : un inconnu peut aussi squatter la dernière place puis `leave` juste avant `start`, sans coût.
- Correctif : voir verdict (a), (b) ou (c). (a) = paramètre `invitees: Vec<Address>` vide = public ; modifie l'interface gelée, à décider vite.

**I-2 — `period = 1 s`, `grace = 0` acceptés : piège de démarrage**
- `lib.rs:122` n'impose qu'un plancher de 1 s ; `start` (`lib.rs:221`) peut être appelé par n'importe quel membre à l'instant où le cercle se remplit.
- Scénario : le créateur crée un cercle `period=1, grace=0, caution=2C`, 2 victimes entrent, le créateur appelle `start` et `contribute` dans la même seconde (via son propre contrat). Un ledger ≈ 5 s : les victimes ne peuvent plus payer ; au règlement leurs cautions sont prélevées et le créateur (1er servi) encaisse 3C pour 1C payé (test `periode_d_une_seconde_piege_les_membres_et_enrichit_le_createur`).
- Correctif : `MIN_PERIOD` ≥ 60 s (valeur du cadrage) et `grace` ≥ ~1 h hors mode démo, ou `period + grace ≥ 60 s` ; pour les démos, utiliser 60 s. Test à faire passer : `periode_trop_courte_doit_etre_refusee` (`#[ignore]`).

### Mineur

**M-1 — Dépassement arithmétique non géré : un cercle peut être figé**
- `lib.rs:322` `circle.deficit += circle.contribution` et `lib.rs:344` ne sont pas vérifiés ; la création ne borne que `n × c + mult × c` (lib.rs:129-135), pas le cumul `n × n × c`.
- Scénario : `contribution = i128::MAX/13`, 12 membres, caution 0 (aucun fonds requis). Le tour 0 passe, le tour 1 fait paniquer `settle_round` : cercle figé. Impact réel limité (jeton réel ≤ i64 de supply ; un faux jeton ne nuit qu'à son propre cercle) mais correctif d'une ligne.
- Tests : `cotisation_gigantesque_bloque_le_cercle_par_depassement` (prouve le blocage), `cotisation_gigantesque_doit_etre_refusee_a_la_creation` (`#[ignore]`, à faire passer).

**M-2 — Prolongation de TTL partielle** (`storage.rs`, `lib.rs:249-280`)
- `contribute` et `claim` ne prolongent que l'entrée du membre ; `Circle`, `Members` et l'instance ne le sont que par `join`/`settle_round`/`extend_ttl` (test `ttl_les_ecritures_courantes_ne_prolongent_pas_cercle_liste_et_instance`). Avec une période ≤ 365 j et un TTL de 180 j, un cercle à longue période passera par l'archivage. Depuis le protocole 23 la restauration est automatique (test `restauration_automatique_apres_longue_inactivite`) : pas de blocage, seulement des frais plus élevés. Proposer : appeler `bump_circle` dans `contribute`, ou plafonner `period` à ~150 j. Le TTL du code Wasm n'est pas prolongeable par le contrat : à ajouter au script de déploiement.

**M-3 — Une adresse quelconque est acceptée comme jeton** (`lib.rs:104-164`)
- Sans caution, `create_circle` ne touche jamais au jeton : un cercle sur une adresse non-jeton est créé puis mort (aucun fonds perdu, test `jeton_non_contrat_cree_un_cercle_mort_sans_perte`). Correctif facultatif : appeler `balance(creator)` à la création pour rejeter les non-jetons.

**M-4 — `get_round_status` renvoie `NotActive` après la fin** (`lib.rs:419-423`) : l'interface ne peut pas lire l'état final par cette fonction (utiliser `get_circle`). À documenter pour Sofia.

## 3. Limites de confiance (non corrigeables dans le contrat, à écrire dans le README)
- **Émetteur du jeton** : un actif avec `AUTH_REQUIRED`, gel ou `clawback` (c'est le cas de l'USDC) permet à l'émetteur de bloquer un `claim` ou de reprendre des fonds au contrat. Le jeton de démo DUSD doit être émis **sans** ces drapeaux.
- **Faux jeton** : le créateur choisit le jeton ; rien ne protège contre un jeton qui ment. Prouvé inoffensif pour les autres jetons/cercles (le contrat ne lit jamais de solde), mais l'interface doit limiter la liste.
- **Membre déjà servi** : peut cesser de payer au-delà de sa caution (limite du cadrage §4.5).
- **Coûts en Wasm** : les mesures ci-dessous sont natives (sous-estiment les coûts de VM) ; à confirmer par simulation sur testnet (étape 5).

## 4. Ce qui est prouvé par les tests (`test_adversarial.rs`)

| Risque examiné | Test | Résultat |
|---|---|---|
| Conservation : solde du contrat = cautions + créances + cotisations en cours, et aucun jeton créé/détruit ; double claim, double paiement, bénéficiaires distincts, compteur de défauts, départs/retours avant démarrage | `conservation_des_fonds_scenarios_aleatoires` (10 graines, n de 3 à 12, caution 0..n−1) | OK, solde final du contrat = 0 |
| Réentrance via jeton hostile pendant `contribute` et `claim` | `reentrance_pendant_claim_et_contribute_refusee` | Refusée par l'hôte, créance intacte |
| Trustline absente / destinataire gelé | `destinataire_refuse_ne_bloque_que_lui` | Seul le membre bloqué est touché, sa créance est conservée |
| Membre qui ne paie jamais | `membre_qui_ne_paie_jamais_ne_bloque_pas_le_cercle` | Cercle terminé par un tiers sans autorisation |
| Créateur qui annule/quitte après démarrage ou paiements | `createur_ne_peut_ni_annuler_ni_quitter_...` | `NotOpen` |
| Autorisations réelles (arbre `contribute → transfer`, montant détourné, `claim`) | `autorisations_reelles_join_contribute_claim` | OK : le sous-appel exact est exigé |
| `settle_round`/`extend_ttl` sans signature ; `contribute`/`claim` exigent la signature | `settle_round_et_extend_ttl_sans_aucune_autorisation` | OK |
| Double règlement, bornes exactes de la fenêtre | `double_reglement_et_bornes_de_temps` | OK |
| Étanchéité entre cercles de même jeton | `cercles_partageant_le_meme_jeton_restent_etanches` | OK |
| Budget à n = 12 (limites mainnet du SDK) | `ressources_a_12_membres_sous_les_limites_mainnet` | `settle_round` : 1,2 M instructions (limite 400 M), 13 écritures, 4 Ko écrits (natif) |
| Restauration après 400 jours | `restauration_automatique_apres_longue_inactivite` | OK |
| Pas d'`upgrade` ni d'admin | `aucune_fonction_d_administration_ni_upgrade` | OK |
| I-1, I-2, M-1, M-2, M-3 | voir constats | prouvés ; I-2 et M-1 ont un test `#[ignore = "bug: ..."]` qui échoue tant que non corrigé (`cargo test -- --ignored`) |

## 5. Vérifications exécutées
`cargo fmt --all -- --check` OK · `cargo clippy --all-targets -- -D warnings` OK · `cargo test --all` : 43 réussis, 2 ignorés (bugs ci-dessus) · `stellar contract build` OK (Wasm 18 937 octets, 14 fonctions exportées).

## 6. Rebasage
Ces tests ont été écrits sur `410c7f5`. La suppression de `OrderMode::Random` modifie la signature de `create_circle` : adapter la constante `JOIN` et les appels à `create_circle` dans `test_adversarial.rs` après la mise à jour de la PR 4.
