# QA — Revue du contrat de tontine (étape 3, PR #4)

> Relecteur : Shérif QA · Revue 1 : 21/12/2026 sur `410c7f5` (REFUS) · **Revue 2 : 21/12/2026 sur `3860d94`** (corrections d'Ibrahima).
> Périmètre : `contracts/tontine/src/`. Tests adversariaux : `contracts/tontine/src/test_adversarial.rs`.

## Verdict (revue 2) : **PASS du contrat**, avec réserves de documentation

Les trois points exigés par le REFUS sont corrigés et prouvés par des tests : I-2, M-1, I-1 (option b). Aucun bloquant, aucun nouveau défaut introduit par le diff `410c7f5..3860d94`. Le Wasm compilé depuis la branche est **identique octet pour octet** à celui déployé sur testnet (SHA-256 `4f458e7d…2500`).

**Réserves à tenir avant la soumission (pas de modification du contrat) :**
1. README et interface doivent écrire la limite résiduelle chiffrée de l'I-1 (voir §2). `PROGRESS.md` la documente déjà (« limite résiduelle de la caution minimale »).
2. README : le jeton est choisi par le créateur ; un actif avec `AUTH_REQUIRED`/gel/`clawback` (USDC) permet à l'émetteur de bloquer un `claim` ; le DUSD de démo doit être émis sans ces drapeaux (déjà noté dans PROGRESS).
3. Interface : prévenir que `start` peut être appelé par n'importe quel membre dès que le cercle est plein et que la fenêtre de paiement est d'au moins 90 s (M-5).
4. Coûts Wasm : le seul chiffre natif est ~1,2 M instructions pour `settle_round` à 12 membres ; la transaction à 12 défauts est acceptée par le testnet (voir §3). Pas de relevé exact de ressources réseau.

## 1. Statut des constats de la revue 1

| Id | Constat | Statut | Preuve |
|---|---|---|---|
| I-1 | Cercle public, entrée gratuite, « entrer, être servi, disparaître » | **Atténué, limite assumée** : `guarantee_mult ≥ 1` (erreur `GuaranteeTooLow`). Pas de liste d'invités (option b retenue) | `bornes_des_parametres_apres_correctifs`, `perte_maximale_...` |
| I-2 | `period = 1 s` / `grace = 0` : piège de démarrage | **Corrigé** : `period ≥ 60 s`, `grace ≥ 30 s` | `bornes_des_parametres_apres_correctifs` (59/60, 29/30) |
| M-1 | Dépassement de `deficit`, cercle figé | **Corrigé** : cotisation ≤ 10^15 et `checked_*` partout | `plafond_de_cotisation_tous_defauts_sans_depassement` (12 membres, cotisation maximale, 12 tours de défauts, cercle terminé) |
| M-2 | TTL partiel | **Corrigé** : `bump_core` dans `contribute` et `claim` | `ttl_contribute_et_claim_prolongent_cercle_liste_et_instance` |
| M-3 | Non-jeton accepté | **Résolu de fait** : la caution minimale oblige un transfert à la création, qui échoue | `jeton_non_contrat_refuse_des_la_creation` |
| M-4 | `get_round_status` en `NotActive` après la fin | Documenté dans PROGRESS (utiliser `get_circle`) | — |
| Random | `OrderMode::Random` | Supprimé (enum à une seule variante, signature stable) | — |

Les deux tests `#[ignore]` de la revue 1 sont retirés : ils sont remplacés par les tests de bornes ci-dessus, qui passent.

## 2. I-1 revisité : la caution minimale suffit-elle ?

**Non, elle ne supprime pas le risque, elle le plafonne et le rend coûteux.** Elle supprime l'entrée gratuite et les places squattées sans coût (une place coûte désormais au moins une cotisation immobilisée), et chaque tour manqué est couvert une fois. Elle n'empêche pas un membre servi tôt de partir.

Formule, pour un attaquant servi au tour `p` (0-indexé), caution `g` cotisations, cercle de `n` membres, cotisation `C` :
- gain de l'attaquant = `(n − 1 − p − g)·C`, perte totale des membres honnêtes = la même somme (le contrat ne crée ni ne détruit de fonds) ;
- **pire cas : le créateur lui-même (`p = 0`) avec `g = 1` : gain = perte = `(n − 2)·C`**, soit 10 C à 12 membres (cagnotte de 12 C) ; chaque honnête perd au plus 1 C. Mesuré exactement par `perte_maximale_d_un_cercle_membre_servi_en_premier_qui_disparait`.
- Seule une caution de `n − 1 − p` cotisations annule le risque, ce qui détruit l'intérêt des premiers servis (cadrage §4.5).

Documentation : `PROGRESS.md` (limites honnêtes) écrit déjà que le cercle reste public, que la caution faible permet à un membre servi de partir avec un gain net et que cela doit aller dans le README et l'interface. **Il manque la formule chiffrée ci-dessus : à reprendre dans le README.** Conseil produit : l'interface devrait afficher la caution et le « risque maximal pour un membre honnête » à l'entrée d'un cercle.

## 3. Relecture du diff d'Ibrahima (`410c7f5..3860d94`, contrat et tests)

- `create_circle` : ordre des contrôles correct (montant → plafond → membres → période/grâce → caution mini → caution maxi → cumuls) ; bornes testées des deux côtés.
- **`MIN_GRACE = 30 s` : jugé acceptable.** Avec `MIN_PERIOD = 60 s`, la fenêtre de paiement est ≥ 90 s, soit une quinzaine de ledgers, suffisante pour qu'un membre en ligne signe. Ce n'est pas une protection contre un membre hors ligne : un cercle de démonstration ou entre amis en ligne peut utiliser ces minimums ; un cercle réel devrait prendre des durées en jours. Le minimum n'est pas un défaut de sécurité, c'est la limite basse du piège (M-5).
- **M-5 (Mineur, nouveau, non bloquant)** : `start` reste appelable par n'importe quel membre à l'instant où le cercle se remplit (`lib.rs`, `start`). Un membre peut donc déclencher le démarrage au moment où les autres sont absents ; ils ont `period + grace` pour payer. Atténué par les minimums ; à traiter par l'interface (notification, durées raisonnables) et le README.
- `bump_core` (prolongation du cercle, de la liste et de l'instance) est appelé après l'écriture d'état et avant le transfert : ordre des effets préservé. Coût : 3 prolongations de plus par `contribute`/`claim`, sans parcourir les membres.
- `checked_add` partout où la somme croît (`leave`, `cancel`, `settle_round`). Il reste `m.defaults += 1` (u32, borné par le nombre de tours) : sans risque.
- `OrderMode` conservé avec la seule variante `Join` : pas de régression d'interface (le `repr` de la variante est inchangé).
- Aucune nouvelle fonction exportée, aucun point d'administration, pas d'`upgrade` (test `aucune_fonction_d_administration_ni_upgrade`).
- Résultat : fmt, clippy `-D warnings`, `cargo test --all` (45 tests : 28 d'Ibrahima + 17 adversariaux, 0 ignoré) et `stellar contract build` (19 059 octets) verts.

### Vérification des hashes testnet (Horizon testnet, lu le 21/12/2026)
- Les 24 hashes de transactions cités dans `PROGRESS.md` existent sur testnet et sont **réussis** : upload du Wasm (ledger 6367689), déploiement (6367690), cycle complet cercle 0 (create, 2 join, start, 3×3 contribute, 3 settle_round, 3 claim : ledgers 6367694 à 6367716), pire cas à 12 membres (create, start, `settle_round` à 12 défauts : ledgers 6367717 à 6367754). Chaque transaction contient une seule opération `invoke_host_function` (frais de la transaction à 12 défauts : 30 365 stroops).
- Le hash de Wasm cité (`4f458e7d…2500`) est celui de `stellar contract fetch` sur `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` **et** celui de la compilation locale de la branche : le contrat déployé correspond au code relu.
- Le cycle complet est donc réel. Non vérifié : le contenu des arguments et des événements de chaque transaction (seul le succès et le type d'opération ont été contrôlés) ; les soldes finaux annoncés (4 XLM par membre) sont cohérents avec le test hôte mais n'ont pas été relus sur la chaîne.

## 4. Ce qui est prouvé par les tests (`test_adversarial.rs`, 17 tests)

| Risque | Test |
|---|---|
| Conservation (solde du contrat = cautions + créances + cotisations en cours ; aucun jeton créé/détruit), double claim/paiement, bénéficiaires distincts, compteur de défauts, départs/retours, solde final 0 | `conservation_des_fonds_scenarios_aleatoires` (10 graines, n de 3 à 12, caution 1..n−1) |
| Réentrance d'un jeton hostile pendant `contribute` et `claim` | `reentrance_pendant_claim_et_contribute_refusee` (refusée par l'hôte) |
| Trustline absente / compte gelé | `destinataire_refuse_ne_bloque_que_lui` |
| Membre qui ne paie jamais ; règlement par un tiers sans signature | `membre_qui_ne_paie_jamais_ne_bloque_pas_le_cercle`, `settle_round_et_extend_ttl_sans_aucune_autorisation` |
| Créateur qui annule après démarrage ou paiements | `createur_ne_peut_ni_annuler_ni_quitter_...` |
| Autorisations réelles (`contribute → transfer`, montant détourné, `claim`) | `autorisations_reelles_join_contribute_claim` |
| Double règlement, bornes exactes de la fenêtre | `double_reglement_et_bornes_de_temps` |
| Étanchéité entre cercles de même jeton | `cercles_partageant_le_meme_jeton_restent_etanches` |
| Bornes (caution 0 ; période 59/60 ; grâce 29/30 ; cotisation 10^15 et 10^15 + 1 ; maxima) | `bornes_des_parametres_apres_correctifs` |
| Cotisation maximale, 12 membres, 12 tours de défauts | `plafond_de_cotisation_tous_defauts_sans_depassement` |
| Perte maximale d'un fuyard servi en premier | `perte_maximale_d_un_cercle_membre_servi_en_premier_qui_disparait` |
| Budget à 12 membres (limites mainnet du SDK, natif) | `ressources_a_12_membres_sous_les_limites_mainnet` (1,2 M instructions, 13 écritures) |
| TTL prolongé par `contribute`/`claim` ; restauration automatique après 400 jours | `ttl_contribute_et_claim_prolongent_...`, `restauration_automatique_apres_longue_inactivite` |
| Non-jeton refusé ; pas d'`upgrade` | `jeton_non_contrat_refuse_des_la_creation`, `aucune_fonction_d_administration_ni_upgrade` |

## 5. Limites de confiance (inchangées, pour le README)
Émetteur du jeton (gel, `clawback`) ; faux jeton choisi par le créateur ; membre déjà servi qui cesse de payer (chiffré en §2) ; contrat non audité, testnet uniquement.
