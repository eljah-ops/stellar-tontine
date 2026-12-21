# Règles de travail Git / GitHub

Objectif : `main` est **toujours** livrable (compile, tests verts). Personne ne pousse dessus directement, ni les humains ni les agents.

## Branches
- `main` : protégée. Seule voie d'entrée : une Pull Request (PR) approuvée avec CI verte.
- Une branche courte par tâche, créée depuis `main` à jour, nommée `type/sujet-court` :
  `feat/contrat-cercle`, `feat/ui-creation-cercle`, `fix/calcul-caution`, `test/defauts-paiement`, `docs/readme`, `chore/ci`.
- Durée de vie : 1 jour maximum. Plus long = on découpe.
- Rôles : Ibrahima `feat/contrat-*`, Sofia `feat/ui-*`, Shérif QA `test/*` et `docs/*`. Un agent ne touche pas la branche d'un autre.

## Commits (Conventional Commits)
`type(portée): résumé à l'impératif, ≤ 72 caractères`
Types : `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `ci`.
Exemples : `feat(contrat): ajouter la couverture automatique des défauts`, `test(contrat): couvrir le tour sans permission`.
Petits commits, un sujet chacun. Jamais de secret, jamais de `--no-verify`.

## Pull Requests
1. `git switch main && git pull` puis `git switch -c feat/...`.
2. Pousser et ouvrir une PR vers `main` avec le gabarit rempli (preuve incluse).
3. **Relecteur d'abord : Mohamed (`@Bakhoum2003`).** Toute PR lui est assignée dès son ouverture (`gh pr edit <n> --add-reviewer Bakhoum2003`, ou « Reviewers » sur GitHub). Il relit, commente et **approuve** : c'est la validation qui garantit que l'équipe est alignée. Sans son approbation, la PR ne se fusionne pas. Pour une PR écrite par Mohamed, c'est Eljah qui relit et approuve.
4. La CI doit être verte. Shérif QA relit avant l'approbation humaine sur les PR de contrat.
5. Fusion en **squash merge** par Eljah (ou sur sa demande), après approbation et CI verte : un commit propre par PR. La branche est supprimée après fusion.
6. Pas de PR de plus de ~400 lignes sans bonne raison.

## Protection de `main` (à activer sur GitHub)
- PR obligatoire (aucun push direct, administrateurs inclus) avec **1 approbation** d'un propriétaire du code (CODEOWNERS : Eljah ou Mohamed, jamais l'auteur de la PR lui-même). Les agents poussent sous le compte d'Eljah : c'est donc Mohamed qui approuve leurs PR.
- Vérifications requises : `Contrat Soroban`, `Interface web`, branche à jour.
- Historique linéaire, force-push et suppression interdits, y compris pour les admins.
- Fusion en squash uniquement, suppression auto des branches fusionnées.

## Secrets
Les clés Stellar (seed `S...`), jetons et `.env` ne sont jamais committés (voir `.gitignore`). Utiliser des comptes testnet jetables et `.env.example` sans valeurs. Si un secret fuit : le considérer perdu, le révoquer, ne pas se contenter de le supprimer du dernier commit.

## Tags
Version de rendu : tag `v1.0.0` sur `main` après vérification de la checklist de soumission.
