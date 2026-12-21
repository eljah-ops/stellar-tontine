# Cercle — dossier de soumission DoraHacks (Stellar Hacks: Full Orbit)

Texte prêt à copier dans le formulaire « Submit Build », avec la checklist et le script vidéo.
Rendu : **29 décembre 2026, 20h00 UTC** (viser le 28, avant 18h00 UTC).

## 1. Champs du formulaire

**Nom** : Cercle

**Accroche (une ligne)** : A tontine without a treasurer: a Soroban contract holds the pot, enforces the rules and covers missed payments from a guarantee.

**Description courte (EN)**

Cercle brings the tontine (rotating savings circle), a core savings tool in West Africa, on Stellar. Members contribute each round and one member receives the pot per round. Instead of trusting one treasurer, a Soroban contract holds the funds, serves beneficiaries in joining order, takes a guarantee from every member, covers a missed contribution from that member's guarantee, and exposes a public default counter. Anyone can settle a round and beneficiaries claim their own pot, so no single account can block the group.

**Description longue (EN)**

*Problem.* Tontines move billions of dollars a year across Africa and its diaspora, but they depend on one trusted person holding the cash. When the organiser disappears, or members stop paying after being served, the group loses money and trust.

*What we built during the hackathon.*
- A multi-circle Soroban contract (Rust): create / join / leave / cancel / start / contribute / settle_round (permissionless) / claim / extend_ttl, 10 events, 19 typed errors, storage TTL handled. Guarantees cover defaults automatically; a public default counter makes reliability visible. Funds are conserved at every step (checked by tests).
- 45 unit and adversarial tests, plus an independent adversarial review (`docs/QA-contrat.md`) that found and led to fixes for a griefing path (1-second rounds), a zero-guarantee exit scam, and an overflow edge case.
- A mobile-first web app (React + TypeScript + Stellar Wallets Kit) wired to the real testnet contract, with transaction hashes and explorer links, French UI (English and WhatsApp invitation links in progress: confirm before submitting), and a throwaway local test account so anyone can try it without an extension.
- A scripted end-to-end demo (`npm run demo`) that runs a real 3-member circle on testnet, including a deliberate default covered by its guarantee, and prints every transaction.
- TypeScript bindings, a demo token (DUSD), CI on every pull request, and a documented manual cycle with the real testnet USDC.

*Why Stellar.* Cheap, fast stablecoin payments and Soroban's auth model make a permissionless, low-fee savings protocol practical for small recurring amounts. Settlement of a full 12-member round with 12 defaults was accepted on testnet.

*Honest limits.* Testnet prototype, not audited. Public circles; the minimum guarantee (1x contribution) bounds but does not remove the loss from a member who is served early and stops paying. The token is chosen by the circle creator. Details in the README.

*What's next.* Invite-only circles, an on-chain reliability score reusable by other apps, local on/off-ramps (mobile money anchors via SEP-24), passkey smart accounts with sponsored fees.

**Tags** : Soroban, Rust, Payments, Stablecoins, DeFi (savings), Smart contracts

## 2. Liens et preuves à renseigner

| Champ | Valeur |
|---|---|
| Dépôt public | https://github.com/eljah-ops/stellar-tontine (**à passer en public avant l'envoi**) |
| Contrat testnet | `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` |
| Explorateur | https://stellar.expert/explorer/testnet/contract/CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT |
| Wasm hash | `4f458e7dc588005d47abff4cd93bee6d1fe9a77b8cca9411952adea01a712500` |
| Clôture d'un tour avec défaut couvert | `24299ec24004275f15c9f1cd7574224950847cba67071572a0e082b721ca5fb8` |
| Retrait de la cagnotte (claim) | `a29dc36f142f6dc77eca554921102e6d21f997bd4dc7770fe45af805b3ab91fe` |
| Tour à 12 défauts (pire cas) | `894ade16705b7e44e611c15b0b2d77847f75d02842387cfe98598ba2cdbb55ec` |
| Démo en ligne | à ajouter si l'interface est hébergée (nécessite un dépôt public pour GitHub Pages) |
| Vidéo | optionnelle, script ci-dessous |

Lien de transaction : `https://stellar.expert/explorer/testnet/tx/<hash>`.

## 3. Correspondance avec les critères des juges (100 points)

| Critère | Points | Ce que Cercle montre |
|---|---|---|
| Produit qui marche | 30 | Contrat déployé, `npm run demo` (25 transactions réelles), interface sur le vrai contrat, CI verte, instructions de lancement dans le README |
| Innovation pour Stellar | 25 | Tontine à caution avec couverture automatique des défauts et compteur public, tour permissionless, retrait par le bénéficiaire |
| Adéquation marché | 25 | Usage ancré (tontines en Afrique de l'Ouest), partage par WhatsApp (à confirmer une fois livré), interface mobile en français, limites assumées |
| Qualité du code | 20 | 45 tests dont revue adversariale, bindings générés, règles Git, CI, historique propre, README honnête |

## 4. Script vidéo (90 secondes, optionnel mais recommandé)

1. **0–10 s, le problème.** « Une tontine repose sur une seule personne qui garde l'argent. Si elle disparaît, tout le groupe perd. »
2. **10–25 s, l'idée.** Écran d'accueil de Cercle : « Cercle remplace le trésorier par un contrat Soroban. »
3. **25–55 s, démo mobile.** Créer un cercle (3 membres, 60 s), partager le lien par WhatsApp, un membre rejoint, cotise ; montrer le hash et l'explorateur.
4. **55–75 s, le défaut.** Un membre ne paie pas : clôture du tour, la caution couvre, le compteur de défauts passe à 1, le bénéficiaire retire sa cagnotte.
5. **75–90 s, la preuve et la suite.** Terminal avec `npm run demo` (25 transactions), l'ID du contrat, « testnet, non audité » ; ouverture : cercles privés, score de fiabilité, mobile money.

Conseils : enregistrer en 1080p vertical pour la partie mobile, sous-titres français et anglais, pas de musique sous droits.

## 5. Checklist de soumission (28 décembre)

- [ ] `main` à jour, CI verte, aucun secret dans l'historique (`git log -p | grep -E "S[A-Z2-7]{55}"`).
- [ ] README et LICENSE présents, la section « Run it » fonctionne sur un clone propre.
- [ ] Dépôt **public** (action d'Eljah).
- [ ] Contrat toujours en vie : `stellar contract extend` sur le wasm et l'instance (TTL), puis vérifier qu'un `get_circle` répond.
- [ ] Du DUSD envoyé aux comptes de démonstration (`npm run mint-dusd`), ou le compte de test local suffit.
- [ ] Cycle manuel avec le vrai USDC testnet exécuté (`docs/USDC-TESTNET.md`).
- [ ] Rejoindre le groupe Telegram du hackathon, poser les questions de dernière minute.
- [ ] Formulaire DoraHacks rempli avec les champs ci-dessus, un seul « payee » désigné.
- [ ] Vérifier l'éligibilité des membres (âge, vérification d'identité demandée aux gagnants).
- [ ] Soumettre avant 18h00 UTC le 28, garder le 29 comme marge.
