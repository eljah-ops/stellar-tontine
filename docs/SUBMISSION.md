# Cercle — dossier de soumission DoraHacks (Stellar Hacks: Full Orbit)

**Projet soumis le 27 décembre 2026** : https://dorahacks.io/build/56988. La fiche DoraHacks fait foi ; elle reprend ce dossier en version plus courte.
Échéance officielle : **29 décembre 2026, 20h00 UTC**.

## 1. Champs du formulaire

**Nom** : Cercle

**Accroche (une ligne)** : A tontine without a treasurer: a Soroban contract holds the pot, enforces the rules and covers missed payments from a guarantee.

**Description courte (EN)**

Cercle brings the tontine (rotating savings circle), a core savings tool in West Africa, on Stellar. Members contribute each round and one member receives the pot per round. Instead of trusting one treasurer, a Soroban contract holds the funds, serves beneficiaries in joining order, takes a guarantee from every member, covers a missed contribution from that member's guarantee, and exposes a public default counter. Anyone can settle a round and beneficiaries claim their own pot, so no single account can block the group.

**Description longue (EN)**

*Problem.* Tontines are a very common way to save together in West Africa and its diaspora, but they depend on one trusted person holding the cash. When the organiser disappears, or members stop paying after being served, the group loses money and trust. Community savings groups are huge: about 500 million people take part across three continents, according to [an article published by the World Economic Forum](https://www.weforum.org/stories/2026/06/informal-economies-solutions-recognition/) (June 2026). In low- and middle-income economies in 2024, 31% of adults borrowed from family or friends and 5% from a savings club such as a rotating savings association, against 24% who borrowed formally ([World Bank, Global Findex 2025](https://www.worldbank.org/en/publication/globalfindex/report), section 3.2, pp. 152-153). The WEF article calls the gap a problem of legibility: members' discipline leaves no record a formal lender can read. Cercle makes that record public and verifiable. (We found no reliable national figure for Senegal alone, so we do not quote one.)

*What we built during the hackathon.*
- A multi-circle Soroban contract (Rust): create / join / leave / cancel / start / contribute / settle_round (permissionless) / claim / extend_ttl, 10 events, 19 typed errors, storage TTL handled. Guarantees cover defaults automatically; a public default counter makes reliability visible. Funds are conserved at every step (checked by tests).
- 52 unit, adversarial and property tests, plus an internal adversarial review (`docs/QA-contrat.md`) that found and led to fixes for a griefing path (1-second rounds), a zero-guarantee exit scam, and an overflow edge case.
- A mobile-first web app (React + TypeScript + Stellar Wallets Kit) wired to the real testnet contract, with transaction hashes and explorer links, a French and English interface (FR/EN switch), an invitation flow (WhatsApp `wa.me` link, copyable link and in-browser QR code), a guided tour, a minimal installable PWA, and a throwaway local test account so anyone can try it without a wallet extension. Native XLM is the default token (no trustline needed; the friendbot funds it); the DUSD demo token is optional. The invitation flow, the guided demo, installation and offline opening were tried on a physical phone on 22 December 2026 and reported working by the maintainer (self-reported).
- A scripted end-to-end demo (`npm run demo`) that runs a real 3-member circle on testnet, including a deliberate default covered by its guarantee, and prints every transaction.
- TypeScript bindings, a demo token (DUSD), CI on every pull request, and a full cycle run with the real testnet USDC from Circle (circle #22, 24 transactions, a default covered by its guarantee, funds conserved; `docs/USDC-CYCLE.md`).

*Why Stellar.* Cheap, fast stablecoin payments and Soroban's auth model make a permissionless, low-fee savings protocol practical for small recurring amounts. Settlement of a full 12-member round with 12 defaults was accepted on testnet.

*Honest limits.* Testnet prototype, not audited. Public circles; the minimum guarantee (1x contribution) bounds but does not remove the loss from a member who is served early and stops paying (up to about n − 2 contributions, around 10 in a 12-member circle). The token is chosen by the circle creator. Not tested with a real browser wallet (Freighter). Details in the README.

*What's next.* Invite-only circles, an on-chain reliability score reusable by other apps, local on/off-ramps (mobile money anchors via SEP-24), passkey smart accounts with sponsored fees.

**Tags** : Soroban, Rust, Payments, Stablecoins, DeFi (savings), Smart contracts

## 2. Liens et preuves à renseigner

| Champ | Valeur |
|---|---|
| Dépôt public | https://github.com/eljah-ops/stellar-tontine (public) |
| Contrat testnet | `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` |
| Explorateur | https://stellar.expert/explorer/testnet/contract/CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT |
| Wasm hash | `4f458e7dc588005d47abff4cd93bee6d1fe9a77b8cca9411952adea01a712500` |
| Clôture d'un tour avec défaut couvert | `24299ec24004275f15c9f1cd7574224950847cba67071572a0e082b721ca5fb8` |
| Retrait de la cagnotte (claim) | `a29dc36f142f6dc77eca554921102e6d21f997bd4dc7770fe45af805b3ab91fe` |
| Tour à 12 défauts (pire cas) | `894ade16705b7e44e611c15b0b2d77847f75d02842387cfe98598ba2cdbb55ec` |
| Cycle complet depuis l'interface réelle (QA finale, 3 comptes locaux, XLM, 1 défaut couvert) | 18 transactions, voir `docs/QA-final.md` §6, par exemple création `49c3e074fb57145b4fa8bf7865dcf355166576fc0913597c423cb571a320ba5b`, clôture avec défaut `ab3f7f7f0ecce53d1c154a4d3d599339964bc27f5d844899f65d3ed0062ccafd`, retrait `59c3eed1cdff4899b605be5bbd9b7c30d93b57b59c127bfda05545622cbbb0bd` |
| Démo scriptée complète | `npm run demo` : 25 transactions réelles à chaque exécution (hashes affichés en fin de commande) |
| Démo en ligne | https://eljah-ops.github.io/stellar-tontine/ (page des preuves : https://eljah-ops.github.io/stellar-tontine/#/preuves) |
| Vidéo | https://youtu.be/T1-W4DOVgdE |

Lien de transaction : `https://stellar.expert/explorer/testnet/tx/<hash>`.

## 3. Correspondance avec les critères des juges (100 points)

| Critère | Points | Ce que Cercle montre |
|---|---|---|
| Produit qui marche | 30 | Contrat déployé, `npm run demo` (25 transactions réelles, rejoué à froid en 4 min par la QA), interface sur le vrai contrat avec un cycle complet rejoué (18 transactions), CI verte, instructions de lancement dans le README |
| Innovation pour Stellar | 25 | Tontine à caution avec couverture automatique des défauts et compteur public, tour permissionless, retrait par le bénéficiaire |
| Adéquation marché | 25 | Usage ancré (tontines en Afrique de l'Ouest), invitation par lien WhatsApp / lien copiable / QR code (livrée, essayée sur un téléphone physique le 22 décembre), interface mobile FR/EN, XLM utilisable sans ligne de confiance, limites chiffrées et assumées |
| Qualité du code | 20 | 52 tests (unitaires, adverses, propriétés), revue adversariale interne, bindings générés, règles Git, CI, historique propre, README honnête |

## 4. Captures d'écran et vidéo

**Captures déjà dans le dépôt** (`docs/screens/`, prises sur l'interface réelle, référencées par le README) :

| Fichier | Contenu |
|---|---|
| `mobile-invitation.jpg` | page d'invitation d'un visiteur sans compte (375 px) |
| `mobile-partage-qr.jpg` | dialogue « Inviter » : WhatsApp, lien, QR code |
| `mobile-accueil-preuve-onchain.jpg` | accueil, compteur de cercles lu sur le contrat, lien explorateur |
| `mobile-visite-guidee.jpg` | visite guidée d'un cercle fictif |
| `desktop-accueil.jpg` | accueil bureau |
| `desktop-invitation-en.jpg` | invitation en anglais (bureau) |

**Facultatif, non fait** : une capture de l'écran de détail d'un cercle en cours (tour, bénéficiaire, qui a payé, compteur de défauts), une capture d'un hash sur l'explorateur Stellar Expert, et une capture du terminal à la fin de `npm run demo`. Les captures actuelles ne montrent pas le détail d'un cercle ni un défaut couvert.

**Vidéo** : https://youtu.be/T1-W4DOVgdE (64 s, en anglais, sous-titres incrustés, voix de synthèse). Écrans réels de l'application et cycle n°22 rejoué, joué par nos comptes de test. Le script ci-dessous est la version initiale, gardée pour mémoire.

## 5. Script vidéo (90 secondes, optionnel mais recommandé)

1. **0–10 s, le problème.** « Une tontine repose sur une seule personne qui garde l'argent. Si elle disparaît, tout le groupe perd. »
2. **10–25 s, l'idée.** Écran d'accueil de Cercle : « Cercle remplace le trésorier par un contrat Soroban. »
3. **25–55 s, démo mobile.** Créer un cercle en XLM (3 membres, tour de 60 s, grâce 30 s), ouvrir le dialogue « Inviter » (lien WhatsApp, lien, QR), un second compte rejoint depuis le lien, cotise ; montrer le hash et l'explorateur. *(Tourner la scène WhatsApp/QR sur un vrai téléphone : c'est la seule fois où elle sera réellement testée.)*
4. **55–75 s, le défaut.** Un membre ne paie pas : clôture du tour, la caution couvre, le compteur de défauts passe à 1, le bénéficiaire retire sa cagnotte.
5. **75–90 s, la preuve et la suite.** Terminal avec `npm run demo` (25 transactions), l'ID du contrat, « testnet, non audité » ; ouverture : cercles privés, score de fiabilité, mobile money.

Conseils : enregistrer en 1080p vertical pour la partie mobile, sous-titres français et anglais, pas de musique sous droits. Ne montrer aucune clé : le compte de test local affiche une adresse G… publique seulement.

## 6. Checklist de soumission (faite le 27 décembre)

- [x] `main` à jour, CI verte, aucun secret dans l'historique (`git log -p | grep -E "S[A-Z2-7]{55}"`).
- [x] README et LICENSE présents.
- [x] Clone propre du dépôt public, le 27 décembre : `npm ci` à la racine, puis `npm ci` et `npm run build` dans `web/`, sans erreur.
- [ ] `npm run demo` sur ce clone : non relancé ce jour-là (dernière exécution à froid : QA du 21 décembre).
- [x] Dépôt **public**.
- [x] Contrat toujours en vie : contrôlé le 27 décembre avec `npm run ttl -- 22`, environ 174 jours restants pour l'instance, le Wasm et le cercle n°22.
- [ ] DUSD : facultatif (`npm run mint-dusd`) ; l'interface fonctionne sans, avec le XLM natif.
- [x] Cycle avec le vrai USDC testnet exécuté le 22 décembre (cercle n°22, 24 transactions, voir `docs/USDC-CYCLE.md`).
- [x] Test sur un téléphone physique (QR, lien WhatsApp, démo guidée, installation, hors ligne) : fait le 22 décembre par Eljah, déclaré sans problème.
- [ ] Test avec un vrai portefeuille de navigateur (Freighter) dans l'interface : non fait, le laisser écrit comme tel.
- [ ] Rejoindre le groupe Telegram du hackathon, poser les questions de dernière minute.
- [x] Formulaire DoraHacks envoyé, équipe de deux membres : https://dorahacks.io/build/56988.
- [x] Éligibilité des deux membres confirmée par Eljah en acceptant le règlement.
- [x] Soumis avant l'échéance (27 décembre).
