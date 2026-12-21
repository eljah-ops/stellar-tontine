# Fiche de recette : téléphone et portefeuille (10 à 15 minutes)

À faire par Eljah ou Mohamed. Chaque ligne se coche ; on note le résultat et on prend une capture si quelque chose cloche.

Ce qui n'a **pas** été testé par les agents : le QR code, le lien WhatsApp, le service worker, l'installation sur téléphone, un vrai portefeuille, le vrai USDC.

## Variante A : sans hébergement (dépôt privé, même Wi-Fi)

Teste le QR code, le lien WhatsApp et l'affichage mobile. **Ne teste pas** le service worker ni l'installation (pas de `https`).

1. Sur le PC, dans le dépôt cloné :
   ```powershell
   cd web
   npm ci
   npm run dev -- --host
   ```
2. Repère l'adresse « Network » affichée (par exemple `http://192.168.1.7:5173`). Le téléphone doit être sur le même Wi-Fi. Si Windows demande d'autoriser le pare-feu, accepte pour les réseaux privés.
3. Ouvre cette adresse sur le téléphone.

## Variante B : en ligne en `https` (dépôt public, Pages activé)

Teste en plus le service worker et l'installation. Ouvre l'adresse publique de l'interface (indiquée dans le README, section « Live demo »).

## Parcours

| # | Action | Résultat attendu | OK ? |
|---|---|---|---|
| 1 | Ouvrir l'adresse sur le téléphone | L'accueil s'affiche, 375 px de large, sans défilement horizontal | |
| 2 | Choisir « Connexion » puis le compte de test local | Un avertissement rouge « clé jetable » est visible | |
| 3 | Suivre la carte « Préparer votre compte » (XLM de test) | Le solde XLM apparaît | |
| 4 | Créer un cercle (3 membres, période 60 s, XLM) | Un hash et un lien explorateur s'affichent | |
| 5 | Ouvrir « Inviter » | Un QR code et les boutons WhatsApp et copie apparaissent | |
| 6 | Sur le PC, scanner le QR code affiché sur le téléphone avec l'appareil photo | La page d'invitation du cercle s'ouvre | |
| 7 | Toucher « WhatsApp » | WhatsApp s'ouvre avec le message prérempli en français (sans rien envoyer tout seul) | |
| 8 | Envoyer le lien à Mohamed, qui le suit et rejoint le cercle depuis son téléphone | Sa page affiche « Tu es invité… » puis l'adhésion réussit | |
| 9 | Cotiser, laisser un membre en défaut, attendre l'échéance + 30 s, clôturer, retirer | Les hashes réussissent, le compteur de défauts monte | |
| 10 | Passer l'interface en anglais, puis recharger | La langue est conservée | |
| 11 | (Variante B) Menu du navigateur → « Installer l'application » | L'icône Cercle apparaît sur l'écran d'accueil | |
| 12 | (Variante B) Activer le mode avion puis rouvrir l'application installée | L'accueil minimal s'affiche hors ligne, sans erreur blanche | |

## Vrai portefeuille et vrai USDC (sur ordinateur)

Préparation (toi seul, je ne peux ni créer ton portefeuille ni saisir tes secrets) :

1. Installe l'extension **Freighter**, crée un portefeuille, **note la phrase de récupération hors ligne**, passe-la sur **Testnet**.
2. Finance le compte en XLM de test (Friendbot, via l'interface ou l'extension).
3. Ajoute la ligne de confiance **USDC** (émetteur `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`).
4. Demande **10 USDC de test** sur le faucet de Circle (https://faucet.circle.com, réseau Stellar testnet ; une demande par adresse et par jour, vérification anti-robot à faire à la main).

Test :

| # | Action | Résultat attendu | OK ? |
|---|---|---|---|
| 1 | Dans l'interface, « Connexion » → Freighter | L'adresse du portefeuille s'affiche | |
| 2 | Créer un cercle en USDC (contribution 1 USDC) | Freighter demande la signature ; la transaction réussit | |
| 3 | Faire adhérer Mohamed (autre portefeuille ou compte local avec USDC) et cotiser | Le solde USDC baisse du montant de la cotisation et de la caution | |
| 4 | Clôturer un tour et retirer | Le solde USDC augmente de la cagnotte | |
| 5 | Noter les hashes dans `PROGRESS.md` (section preuves USDC) | Les liens ouvrent l'explorateur | |

La procédure en ligne de commande équivalente est dans [`USDC-TESTNET.md`](USDC-TESTNET.md).

## Si quelque chose échoue

Note l'écran, l'heure, le hash éventuel et le message d'erreur affiché, puis transmets-les : on corrige avant la soumission du 28.
