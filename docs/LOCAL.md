# Cercle à Dakar : un exemple concret

Cet exemple est **illustratif** : les montants et le taux sont des hypothèses pour expliquer le fonctionnement, pas des cours réels. Le produit tourne aujourd'hui sur le réseau de test, avec des jetons sans valeur.

## La tontine d'Awa, cinq amies, un mois à la fois

Awa, Binta, Coumba, Dior et Fatou cotisent chacune **20 000 FCFA par mois**. Chaque mois, l'une d'elles reçoit la cagnotte de **100 000 FCFA**. Le cycle dure cinq mois.

**Aujourd'hui** : l'argent passe par une seule personne (souvent Awa), qui note tout dans un cahier. Si Awa est absente, si elle se trompe ou si une membre servie dès le premier mois cesse de payer, le groupe n'a aucun recours autre que la confiance.

**Avec Cercle** :

| Étape | Ce qui se passe | Où c'est vérifiable |
|---|---|---|
| Création | Awa fixe 20 000 FCFA (en jeton stable), 5 membres, une caution d'au moins 1 cotisation, et envoie le lien sur WhatsApp | Page du cercle, lien d'invitation et QR code |
| Adhésion | Chaque amie rejoint et dépose sa caution dans le contrat, pas chez Awa | Transaction avec son hash |
| Démarrage | Quand le cercle est plein, il démarre. L'ordre de réception est l'ordre d'arrivée | Compte à rebours lu depuis le contrat |
| Chaque mois | Chacune cotise avant l'échéance. N'importe quelle membre peut clore le tour | Hash de chaque cotisation |
| Défaut | Si Coumba ne paie pas, sa caution couvre sa part, la cagnotte est versée quand même et son **compteur de défauts** passe à 1, visible de tous | Fiche du membre |
| Retrait | La bénéficiaire retire elle-même sa cagnotte | Hash du retrait |

Personne ne tient l'argent. Le contrat est public, ses règles ne changent pas en cours de cycle.

## Pourquoi la caution compte

La caution est le bouclier contre la disparition d'une membre servie tôt. Avec le minimum d'**1 cotisation**, la perte non couverte d'un cercle de 5 peut atteindre environ **3 cotisations**, soit 60 000 FCFA dans cet exemple (formule `(n − 2) × C`). Le groupe peut réduire ce risque en exigeant une caution plus élevée, ou en réunissant des personnes qui se connaissent. C'est une limite assumée du prototype, décrite dans le README.

## Comment l'argent entrerait et sortirait en vrai

Aujourd'hui, les montants sont en jetons de test. Pour un usage réel, il faudrait un pont entre le FCFA et un jeton stable sur Stellar. Les pistes à étudier, **non réalisées** :

- **Mobile money** (Wave, Orange Money et équivalents, très utilisés au Sénégal) comme moyen de payer et d'être payée en FCFA, relié à un jeton stable par un partenaire.
- **Ancres Stellar (SEP-24)** : des services qui convertissent de la monnaie locale en jeton et inversement, avec un parcours dans l'application. Nous n'avons pas vérifié quelle ancre couvrirait le FCFA : c'est un travail de partenariat pour la suite.
- **Comptes sans extension** : passkeys et frais pris en charge par l'application, pour qu'une utilisatrice n'ait ni XLM à acheter ni phrase de récupération à noter.

## Ce que montre l'interface aujourd'hui

- Montants affichés avec un **équivalent indicatif en FCFA** (taux configurable, jamais présenté comme un cours réel).
- Partage par **WhatsApp** et **QR code**, pour recruter les membres là où elles discutent déjà.
- Interface en **français** et en anglais, pensée pour le téléphone.
