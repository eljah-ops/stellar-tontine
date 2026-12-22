// Cycle complet de tontine avec le VRAI USDC testnet de Circle (npm run usdc-cycle).
// Prérequis (voir docs/USDC-CYCLE.md) : un compte A financé en XLM, avec une ligne de confiance USDC et de l'USDC
// reçu de la faucet Circle. Sa clé secrète est lue UNIQUEMENT dans la variable d'environnement USDC_A_SECRET :
// elle n'est jamais écrite, jamais affichée. Les comptes B et C sont jetables (friendbot, mémoire seule).
//   USDC_A_SECRET=S… npm run usdc-cycle            cycle complet
//   USDC_A_SECRET=S… npm run usdc-cycle -- --verifier   contrôle des prérequis, sans rien envoyer
import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { Client, OrderMode } from "tontine-client";
import {
  actif, avecReprises, cfg, emettre, ErreurReseau, financer, lien, pause, server, solde, trustline, UNITE, verifierReseau,
} from "./chain.mjs";

// Surcharges réservées aux répétitions avec un faux « USDC » jetable (jamais pour la preuve officielle).
const USDC_EMETTEUR = process.env.USDC_EMETTEUR ?? "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const USDC_SAC = process.env.USDC_SAC ?? "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const REPETITION = Boolean(process.env.USDC_EMETTEUR || process.env.USDC_SAC);
const COTISATION = UNITE / 2n; // 0,5 USDC par tour
const CAUTION = COTISATION; // guarantee_mult = 1
const PERIODE = 60; // secondes
const GRACE = 30; // secondes
// Budget (3 membres, 3 tours, un défaut de C couvert par sa caution) :
//   A et B : caution 0,5 + 3 cotisations de 0,5 = 2,0 USDC chacun (au plus, avant de recevoir leur cagnotte)
//   C : caution 0,5 + 2 cotisations (tours 2 et 3) = 1,5 USDC ; on lui en envoie 2,0 par prudence
const DOTATION_B = 2n * UNITE;
const DOTATION_C = 2n * UNITE;
const BESOIN_A = 2n * UNITE + DOTATION_B + DOTATION_C; // 6,0 USDC (sur les 10 de la faucet)

const usdc = (n) => `${(Number(n) / Number(UNITE)).toFixed(2)} USDC`;
const montantDecimal = (n) => `${n / UNITE}.${(n % UNITE).toString().padStart(7, "0")}`;
const etapes = [];
const titre = (t) => console.log(`\n━━ ${t}`);
const trace = (libelle, hash) => {
  etapes.push([libelle, hash]);
  console.log(`   ✓ ${libelle}\n     ${lien(hash)}`);
};

function client(cle) {
  return new Client({
    contractId: cfg.tontine.contractId,
    networkPassphrase: cfg.networkPassphrase,
    rpcUrl: cfg.rpcUrl,
    publicKey: cle.publicKey(),
    ...basicNodeSigner(cle, cfg.networkPassphrase),
  });
}

const jsonBigint = (_, v) => (typeof v === "bigint" ? v.toString() : v);

async function ecrire(nom, cle, args) {
  return avecReprises(nom, async () => {
    const at = await client(cle)[nom](args);
    const r = at.result;
    if (r && typeof r.isErr === "function" && r.isErr()) {
      throw new Error(`${nom} refusé par le contrat : ${JSON.stringify(r.unwrapErr(), jsonBigint)}`);
    }
    const envoyee = await at.signAndSend();
    const hash = envoyee.sendTransactionResponse?.hash;
    if (!hash) throw new Error(`${nom} : pas de hash de transaction`);
    const res = envoyee.result;
    return { hash, valeur: res && typeof res.isOk === "function" ? res.unwrap() : res };
  });
}

async function lire(nom, args, cle) {
  const at = await avecReprises(nom, () => client(cle)[nom](args));
  const r = at.result;
  return r && typeof r.unwrap === "function" ? r.unwrap() : r;
}

/** Clé de A depuis l'environnement ; message clair, sans jamais afficher la valeur. */
function cleDeA() {
  const secret = process.env.USDC_A_SECRET;
  if (!secret) {
    throw new Error(
      "variable d'environnement USDC_A_SECRET absente. Exemple (PowerShell) : $env:USDC_A_SECRET = \"S…\"; npm run usdc-cycle\n" +
        "   La clé du compte A n'est jamais écrite ni affichée par ce script (voir docs/USDC-CYCLE.md).",
    );
  }
  try {
    return Keypair.fromSecret(secret.trim());
  } catch {
    throw new Error("USDC_A_SECRET n'est pas une clé secrète Stellar valide (elle commence par « S » et compte 56 caractères). Rien n'a été envoyé.");
  }
}

async function soldes(comptes, titreTableau) {
  console.log(`   ${titreTableau}`);
  const lecture = {};
  for (const [nom, adresse] of comptes) {
    lecture[nom] = await solde(USDC_SAC, adresse);
    console.log(`     ${nom.padEnd(8)} ${usdc(lecture[nom])}`);
  }
  return lecture;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--aide") || args.includes("-h")) {
    console.log("Usage : USDC_A_SECRET=S… npm run usdc-cycle [-- --verifier]\n  --verifier  contrôle les prérequis (solde USDC de A) sans rien envoyer\nVoir docs/USDC-CYCLE.md.");
    return;
  }
  const verifierSeulement = args.includes("--verifier");
  const inconnus = args.filter((a) => !["--verifier", "--aide", "-h"].includes(a));
  if (inconnus.length) throw new Error(`argument inconnu : ${inconnus.join(" ")} (essayez --aide)`);

  const awa = cleDeA(); // échoue avant tout accès réseau si la clé est absente ou invalide
  console.log(REPETITION
    ? "⚠ RÉPÉTITION avec un faux jeton « USDC » (USDC_EMETTEUR / USDC_SAC définis) : ce n'est PAS la preuve avec l'USDC de Circle."
    : "Tontine on-chain — cycle complet avec le VRAI USDC testnet (Circle)");
  console.log(`Contrat : ${cfg.tontine.contractId}\nUSDC : ${USDC_EMETTEUR} (SAC ${USDC_SAC})\nCompte A : ${awa.publicKey()}`);
  await verifierReseau();

  titre("1. Contrôle des prérequis du compte A");
  const compteA = await server_compte(awa.publicKey());
  if (!compteA) throw new Error(`le compte A (${awa.publicKey()}) n'existe pas sur le testnet : financez-le d'abord en XLM (friendbot).`);
  let soldeA;
  try {
    soldeA = await solde(USDC_SAC, awa.publicKey());
  } catch (e) {
    if (/#13|trustline/i.test(String(e.message))) {
      throw new Error(`le compte A n'a pas de ligne de confiance USDC (émetteur ${USDC_EMETTEUR}). Posez-la (voir docs/USDC-CYCLE.md, étape 1) puis demandez l'USDC à la faucet Circle. Rien n'a été envoyé.`);
    }
    throw e;
  }
  console.log(`   Solde USDC de A : ${usdc(soldeA)} (besoin : ${usdc(BESOIN_A)})`);
  if (soldeA === 0n) {
    throw new Error(
      "le solde USDC de A est nul. Vérifiez (1) la ligne de confiance USDC de A et (2) la faucet Circle (https://faucet.circle.com, réseau « Stellar Testnet », 10 USDC par demande et par 24 h). Rien n'a été envoyé.",
    );
  }
  if (soldeA < BESOIN_A) {
    throw new Error(`le solde USDC de A (${usdc(soldeA)}) est inférieur au besoin (${usdc(BESOIN_A)}). Reprenez de l'USDC à la faucet Circle. Rien n'a été envoyé.`);
  }
  console.log("   ✓ prérequis remplis.");
  if (verifierSeulement) {
    console.log("\n✅ Vérification terminée (option --verifier) : rien n'a été envoyé.");
    return;
  }

  const usdcActif = actif("USDC", USDC_EMETTEUR);
  const binta = Keypair.random();
  const cheikh = Keypair.random();
  const membres = [["Awa (A)", awa], ["Binta (B)", binta], ["Cheikh (C)", cheikh]];

  titre("2. Comptes B et C (jetables) : friendbot, ligne de confiance USDC, dotation depuis A");
  await financer(binta.publicKey());
  await financer(cheikh.publicKey());
  trace("ligne de confiance USDC de B", await trustline(binta, usdcActif));
  trace("ligne de confiance USDC de C", await trustline(cheikh, usdcActif));
  trace(`A envoie ${usdc(DOTATION_B)} à B`, await emettre(awa, binta.publicKey(), usdcActif, montantDecimal(DOTATION_B)));
  trace(`A envoie ${usdc(DOTATION_C)} à C`, await emettre(awa, cheikh.publicKey(), usdcActif, montantDecimal(DOTATION_C)));
  const adresses = [...membres.map(([nom, cle]) => [nom, cle.publicKey()]), ["Contrat", cfg.tontine.contractId]];
  const avant = await soldes(adresses, "Soldes AVANT le cercle :");
  const totalAvant = Object.values(avant).reduce((a, b) => a + b, 0n);

  titre(`3. Création du cercle (3 membres, cotisation ${usdc(COTISATION)}, période ${PERIODE} s, grâce ${GRACE} s, caution 1 cotisation)`);
  const creation = await ecrire("create_circle", awa, {
    creator: awa.publicKey(), token: USDC_SAC, contribution: COTISATION, max_members: 3,
    period: BigInt(PERIODE), grace: BigInt(GRACE), guarantee_mult: 1, order_mode: OrderMode.Join,
  });
  const id = creation.valeur;
  trace(`A crée le cercle n°${id} et dépose sa caution (${usdc(CAUTION)})`, creation.hash);
  trace("B rejoint (caution)", (await ecrire("join", binta, { circle_id: id, member: binta.publicKey() })).hash);
  trace("C rejoint (caution)", (await ecrire("join", cheikh, { circle_id: id, member: cheikh.publicKey() })).hash);
  trace("A démarre le cercle (ordre : A, B, C)", (await ecrire("start", awa, { circle_id: id, caller: awa.publicKey() })).hash);

  for (let tour = 0; tour < 3; tour++) {
    titre(`4.${tour + 1} Tour ${tour + 1}/3 — bénéficiaire : ${membres[tour][0]}`);
    const defaillant = tour === 0 ? "Cheikh (C)" : null; // défaut volontaire au tour 1
    for (const [nom, cle] of membres) {
      if (nom === defaillant) {
        console.log(`   ✗ ${nom} ne cotise PAS (défaut volontaire : sa caution couvrira)`);
        continue;
      }
      trace(`${nom} cotise ${usdc(COTISATION)}`, (await ecrire("contribute", cle, { circle_id: id, member: cle.publicKey() })).hash);
    }
    if (defaillant) {
      const etat = await lire("get_round_status", { circle_id: id }, awa);
      const finGrace = Number(etat.grace_end);
      console.log(`   … attente de la fin du délai de grâce (≈ ${Math.max(0, Math.ceil(finGrace - Date.now() / 1000))} s)`);
      while (Date.now() / 1000 < finGrace + 6) await pause(2000);
    }
    let clos;
    for (let essai = 0; essai < 12 && !clos; essai++) {
      try {
        clos = await ecrire("settle_round", binta, { circle_id: id });
      } catch (e) {
        if (!/#16|RoundNotOver/.test(String(e.message))) throw e;
        await pause(5000);
      }
    }
    if (!clos) throw new Error("clôture du tour impossible : la fin de grâce n'est toujours pas atteinte pour le ledger");
    trace(`clôture du tour ${tour + 1} (sans permission, appelée par B)`, clos.hash);
    if (defaillant) {
      const m = await lire("get_member", { circle_id: id, member: cheikh.publicKey() }, awa);
      console.log(`   ℹ Compteur public de défauts de C : ${m.defaults} ; caution restante : ${usdc(m.guarantee)}`);
    }
  }

  const fin = await lire("get_circle", { circle_id: id }, awa);
  console.log(`\n   Cercle n°${id} : statut ${["Open", "Active", "Completed", "Cancelled"][fin.status]}, déficit ${usdc(fin.deficit)}`);

  titre("5. Retraits (claim) : cagnotte + caution restante");
  for (const [nom, cle] of membres) {
    const r = await ecrire("claim", cle, { circle_id: id, member: cle.publicKey() });
    trace(`${nom} retire ${usdc(r.valeur)}`, r.hash);
  }
  const apres = await soldes(adresses, "Soldes APRÈS le cercle :");
  const totalApres = Object.values(apres).reduce((a, b) => a + b, 0n);
  if (totalApres !== totalAvant || apres.Contrat !== 0n) {
    throw new Error(`conservation des fonds NON vérifiée : total avant ${usdc(totalAvant)}, après ${usdc(totalApres)}, contrat ${usdc(apres.Contrat)}`);
  }
  console.log(`   ✅ Conservation des fonds : total ${usdc(totalApres)} avant et après, contrat à 0.`);

  titre("6. Restitution : B et C renvoient leur USDC à A (les comptes B et C sont jetables)");
  for (const [nom, cle] of membres.slice(1)) {
    const reste = apres[nom];
    if (reste > 0n) trace(`${nom} renvoie ${usdc(reste)} à A`, await emettre(cle, awa.publicKey(), usdcActif, montantDecimal(reste)));
  }
  const soldeFinalA = await solde(USDC_SAC, awa.publicKey());
  console.log(`   Solde USDC final de A : ${usdc(soldeFinalA)} (initial : ${usdc(soldeA)})`);
  if (soldeFinalA !== soldeA) console.log("   ⚠ Le solde final de A diffère du solde initial : vérifiez les transactions ci-dessus.");

  titre("Récapitulatif des transactions");
  for (const [libelle, hash] of etapes) console.log(` - ${libelle}\n   ${lien(hash)}`);
  console.log(`\n✅ Cycle USDC complet terminé : ${etapes.length} transactions vérifiables sur l'explorateur testnet.`);
}

async function server_compte(adresse) {
  return avecReprises("lecture du compte A", () => server.getAccount(adresse).catch((e) => (/not found/i.test(String(e?.message)) ? null : Promise.reject(e))));
}

main().catch((e) => {
  const reseau = e instanceof ErreurReseau;
  console.error(`\n❌ ${reseau ? "Problème réseau" : "Échec"} : ${e.message}`);
  if (reseau) console.error("   Le testnet est parfois saturé : relancez la commande (le script ne rejoue pas ce qui a déjà réussi : A garde son USDC, B et C sont jetables).");
  process.exit(1);
});
