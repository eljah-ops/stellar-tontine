// Démo scriptée : un cycle complet de tontine sur le testnet Stellar (npm run demo).
// Aucun portefeuille, aucune clé fournie, ni Rust : tous les comptes sont jetables, créés à la volée
// via friendbot, et leurs clés ne sont jamais écrites sur disque (mémoire du processus seulement).
import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { Client, OrderMode } from "tontine-client";
import {
  actif, avecReprises, cfg, deployerSac, dusd, emettre, ErreurReseau, financer, lien, pause,
  solde, trustline, UNITE, verifierReseau,
} from "./chain.mjs";

const COTISATION = 10n * UNITE; // 10 DUSD par tour
const PERIODE = 60; // secondes
const GRACE = 30; // secondes
const etapes = []; // [libellé, hash]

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

/** Appelle une écriture du contrat avec les clés d'un membre ; renvoie { hash, valeur }. */
async function ecrire(nom, cle, args) {
  return avecReprises(nom, async () => {
    const at = await client(cle)[nom](args);
    const r = at.result;
    if (r && typeof r.isErr === "function" && r.isErr()) {
      throw new Error(`${nom} refusé par le contrat : ${JSON.stringify(r.unwrapErr(), (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
    }
    const envoyee = await at.signAndSend();
    const hash = envoyee.sendTransactionResponse?.hash;
    if (!hash) throw new Error(`${nom} : pas de hash de transaction`);
    const res = envoyee.result;
    return { hash, valeur: res && typeof res.isOk === "function" ? res.unwrap() : res };
  });
}

async function lire(nom, args, cle) {
  // Lecture seule : simulation sans signature, mais le compte source doit exister.
  const at = await avecReprises(nom, () => client(cle)[nom](args));
  const r = at.result;
  return r && typeof r.unwrap === "function" ? r.unwrap() : r;
}

async function afficherSoldes(sac, comptes, titreTableau) {
  console.log(`   ${titreTableau}`);
  for (const [nom, cle] of comptes) console.log(`     ${nom.padEnd(8)} ${dusd(await solde(sac, cle.publicKey()))}`);
  console.log(`     ${"Contrat".padEnd(8)} ${dusd(await solde(sac, cfg.tontine.contractId))}`);
}

async function main() {
  console.log("Tontine on-chain — démo testnet (comptes jetables, jeton DUSD de démonstration)");
  console.log(`Contrat : ${cfg.tontine.contractId}\nhttps://stellar.expert/explorer/testnet/contract/${cfg.tontine.contractId}`);
  await verifierReseau();

  titre("1. Comptes jetables (friendbot) : émetteur DUSD + Awa, Binta, Cheikh");
  const emetteur = Keypair.random();
  const membres = [["Awa", Keypair.random()], ["Binta", Keypair.random()], ["Cheikh", Keypair.random()]];
  for (const cle of [emetteur, ...membres.map((m) => m[1])]) await financer(cle.publicKey());
  console.log("   4 comptes créés et financés en XLM de test.");

  titre("2. Jeton DUSD jetable : actif classique + contrat SAC + trustlines + émission");
  const dusdActif = actif("DUSD", emetteur.publicKey());
  const sac = dusdActif.contractId(cfg.networkPassphrase);
  trace("déploiement du contrat SAC du DUSD", await deployerSac(emetteur, dusdActif));
  console.log(`     SAC : ${sac}`);
  for (const [nom, cle] of membres) trace(`trustline DUSD de ${nom}`, await trustline(cle, dusdActif));
  for (const [nom, cle] of membres) trace(`émission de 100 DUSD à ${nom}`, await emettre(emetteur, cle.publicKey(), dusdActif, "100"));
  await afficherSoldes(sac, membres, "Soldes AVANT le cercle :");

  titre("3. Création du cercle (3 membres, cotisation 10 DUSD, période 60 s, grâce 30 s, caution 1 cotisation)");
  const [[, awa], [, binta], [, cheikh]] = membres;
  const creation = await ecrire("create_circle", awa, {
    creator: awa.publicKey(), token: sac, contribution: COTISATION, max_members: 3,
    period: BigInt(PERIODE), grace: BigInt(GRACE), guarantee_mult: 1, order_mode: OrderMode.Join,
  });
  const id = creation.valeur;
  trace(`Awa crée le cercle n°${id} et dépose sa caution (10 DUSD)`, creation.hash);
  trace("Binta rejoint (caution 10 DUSD)", (await ecrire("join", binta, { circle_id: id, member: binta.publicKey() })).hash);
  trace("Cheikh rejoint (caution 10 DUSD)", (await ecrire("join", cheikh, { circle_id: id, member: cheikh.publicKey() })).hash);
  trace("Awa démarre le cercle (ordre : Awa, Binta, Cheikh)", (await ecrire("start", awa, { circle_id: id, caller: awa.publicKey() })).hash);

  for (let tour = 0; tour < 3; tour++) {
    const beneficiaire = membres[tour][0];
    titre(`4.${tour + 1} Tour ${tour + 1}/3 — bénéficiaire : ${beneficiaire}`);
    const defaillant = tour === 0 ? "Cheikh" : null; // défaut volontaire au tour 1
    for (const [nom, cle] of membres) {
      if (nom === defaillant) {
        console.log(`   ✗ ${nom} ne cotise PAS (défaut volontaire : sa caution couvrira)`);
        continue;
      }
      trace(`${nom} cotise 10 DUSD`, (await ecrire("contribute", cle, { circle_id: id, member: cle.publicKey() })).hash);
    }
    if (defaillant) {
      const etat = await lire("get_round_status", { circle_id: id }, awa);
      const finGrace = Number(etat.grace_end);
      console.log(`   … attente de la fin du délai de grâce (≈ ${Math.max(0, Math.ceil(finGrace - Date.now() / 1000))} s)`);
      while (Date.now() / 1000 < finGrace + 6) await pause(2000);
    }
    // Sans permission : Binta clôt le tour (le contrat refuse tant que la grâce n'est pas écoulée).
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
    trace(`clôture du tour ${tour + 1} (sans permission, appelée par Binta)`, clos.hash);
    if (defaillant) {
      const m = await lire("get_member", { circle_id: id, member: cheikh.publicKey() }, awa);
      console.log(`   ℹ Compteur public de défauts de ${defaillant} : ${m.defaults} ; caution restante : ${dusd(m.guarantee)}`);
    }
  }

  const fin = await lire("get_circle", { circle_id: id }, awa);
  console.log(`\n   Cercle n°${id} : statut ${["Open", "Active", "Completed", "Cancelled"][fin.status]}, déficit ${dusd(fin.deficit)}`);

  titre("5. Retraits (claim) : cagnotte + caution restante");
  for (const [nom, cle] of membres) {
    const r = await ecrire("claim", cle, { circle_id: id, member: cle.publicKey() });
    trace(`${nom} retire ${dusd(r.valeur)}`, r.hash);
  }
  await afficherSoldes(sac, membres, "Soldes APRÈS le cercle :");

  titre("Récapitulatif des transactions");
  for (const [libelle, hash] of etapes) console.log(` - ${libelle}\n   ${lien(hash)}`);
  console.log(`\n✅ Cycle complet terminé : ${etapes.length} transactions vérifiables sur l'explorateur testnet.`);
  console.log("   (Jeton DUSD jetable de cette exécution ; le DUSD permanent est décrit dans deployments/testnet.json.)");
}

main().catch((e) => {
  const reseau = e instanceof ErreurReseau;
  console.error(`\n❌ ${reseau ? "Problème réseau" : "Échec de la démo"} : ${e.message}`);
  if (reseau) console.error("   Le testnet est parfois saturé : relancez `npm run demo` dans une minute (chaque exécution repart de comptes neufs).");
  process.exit(1);
});
