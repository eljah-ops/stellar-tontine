# Cercle

**A tontine without a treasurer, on Stellar.** Cercle is a rotating savings circle (a *tontine*, or ROSCA) run by a Soroban smart contract: members contribute every round, one member receives the pot per round, and the contract holds the money, enforces the rules and covers missed payments from a deposit.

> **Résumé (FR)** — Cercle est une tontine sans trésorier : un contrat Soroban garde les fonds, applique les règles, prélève une caution pour couvrir les défauts de paiement et affiche un compteur de défauts public. Un contrat est déployé sur le testnet Stellar, une interface web mobile permet de créer un cercle, cotiser et retirer la cagnotte, et un script (`npm run demo`) déroule un cycle complet avec des transactions réelles. **C'est un prototype de hackathon sur testnet, non audité : n'y mettez pas de vrais fonds.**

**[Watch the demo video (64 s)](https://youtu.be/T1-W4DOVgdE)** · **[Try the live app](https://eljah-ops.github.io/stellar-tontine/)**

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Everything runs on **Stellar testnet**.

## Architecture

There is no application server: the smart contract is the backend. It holds the funds, applies the rules and stores the state. The web app is static files that read the contract through Stellar's public RPC and sign with the user's wallet.

```mermaid
flowchart LR
  U[Member's phone or browser] --> W[Cercle web app<br/>static React app]
  W -- sign --> K[Wallet or throwaway<br/>local test account]
  W -- read and send transactions --> R[Stellar RPC<br/>public]
  R --> C[(Cercle contract<br/>Soroban, Rust)]
  C --> T[Token contract<br/>XLM, USDC, DUSD]
  W -. links .-> E[Block explorer<br/>proof of every action]
```

Design choices: no server holding funds (that would bring back the trusted treasurer), anyone can settle a round (no operator to wait for), the beneficiary withdraws their own pot, and every action shows its transaction hash. A reminder service and an indexer for reliability scores are deliberate next steps, not part of the prototype.

## Who is it for

Tontines are how many families and neighbours in West Africa (and well beyond) save together. They run on trust in one person who holds the cash. Cercle keeps the social format and replaces the trusted treasurer with code: nobody can run away with the pot, and everyone can see who paid and who defaulted.

## How it works

1. **Create a circle**: contribution amount, token, 3 to 12 members, guarantee (deposit) multiplier, round length, grace period.
2. **Join**: each member locks a guarantee of at least one contribution.
3. **Start**: once the circle is full, any member starts it. Beneficiaries are served in joining order.
4. **Each round**: members contribute before the deadline (plus grace). When everyone has paid, or the grace period is over, **anyone** can settle the round.
5. **Defaults**: a missed contribution is taken from that member's guarantee, the pot is still paid, and a public **default counter** goes up.
6. **Claim**: the beneficiary withdraws the pot themself (`claim`), so one account that cannot receive the token never blocks the group.

Contract rules (enforced on-chain): 3 to 12 members, round length ≥ 60 s, grace ≥ 30 s, guarantee ≥ 1× the contribution, contribution ≤ 10^15 base units. 19 typed errors. Funds are conserved at every step (property checked by tests).

## What is deployed on testnet

| Item | Value |
|---|---|
| Cercle contract | `CBLGC5PRDYTUERYK7WZJZH5P2RWW74PT6JF4LRYX65CV5R7SDJK7F7LT` |
| Wasm hash | `4f458e7dc588005d47abff4cd93bee6d1fe9a77b8cca9411952adea01a712500` |
| DUSD (demo token) issuer | `GAIEQ3XSV44WQG4EAHQLYQ4AOBQLBJ4DPPEOJGSXIWTLIWIKXATTTPGN` |
| DUSD token contract | `CBSJ2DRJRORVDMKDJHV4A7PXHLSS73OWTTZOYL6U7D4UURVWELVWL55J` |

Source of truth: [`deployments/testnet.json`](deployments/testnet.json). Explorer: https://stellar.expert/explorer/testnet. DUSD is a worthless demo token. A full cycle with the **real testnet USDC from Circle** was run on 22 December 2026 (circle #22, 24 transactions, one default covered by its guarantee, funds conserved, contract back to 0): see [`docs/USDC-CYCLE.md`](docs/USDC-CYCLE.md). Rerun it with `npm run usdc-cycle`. A manual procedure is in [`docs/USDC-TESTNET.md`](docs/USDC-TESTNET.md).

## Run it

Requirements: Node ≥ 22.12 (`web/.nvmrc`). The Rust toolchain is only needed to build the contract. `npm ci` in `web/` takes about 2 minutes; the root `npm ci` is a separate install used by the scripted demo.

**Web app** (talks to the real testnet contract by default):

```bash
cd web
npm ci
npm run dev        # http://localhost:5173
```

Connect a Stellar wallet, or use the throwaway **local test account** (testnet only, key kept in `sessionStorage`, never put real funds in it). **Easiest way to try it: pick native XLM as the circle token** (preselected; the friendbot funds it and no trustline is needed). A new account is guided through testnet XLM (friendbot); the DUSD steps (trustline, and DUSD sent by the team) are optional. Set `VITE_CONTRACT_MODE=mock` to use an in-memory simulated contract instead.

**Scripted demo** (no wallet, no Rust): creates throwaway accounts, runs a full 3-member circle on testnet with one deliberate default covered by its guarantee, and prints every transaction with its explorer link.

```bash
npm ci
npm run demo       # about 4 minutes, needs internet
```

**Contract**:

```bash
cargo test --all                # unit and adversarial tests
stellar contract build          # needs the Stellar CLI 30.x
npm run bindings                # regenerate the TypeScript bindings
```

## Live demo

**Video**: [youtu.be/T1-W4DOVgdE](https://youtu.be/T1-W4DOVgdE), 64 seconds, in English with captions. It shows real screens of the app and a real testnet cycle (circle #22) played by our own test accounts. The voice-over is synthetic.

**https://eljah-ops.github.io/stellar-tontine/** — the web app, connected to the real testnet contract. It is deployed by the workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) (run manually from the Actions tab: Pages → Run workflow). Routing is hash-based, so there is no 404 on reload. The [on-chain proofs page](https://eljah-ops.github.io/stellar-tontine/#/preuves) re-reads the key transactions live from the RPC. To run it locally, see "Run it".

## Screenshots

Mobile (375 px) and desktop. The interface is in French by default, with an English switch (FR/EN button, choice kept locally).

| Invitation link landing | Share: WhatsApp, link, QR code | Home with on-chain proof |
| --- | --- | --- |
| ![Invitation landing](docs/screens/mobile-invitation.jpg) | ![Share dialog with QR code](docs/screens/mobile-partage-qr.jpg) | ![Home with the circle counter and the contract link](docs/screens/mobile-accueil-preuve-onchain.jpg) |

| Guided tour of a demo circle | Desktop home | Desktop invitation (English) |
| --- | --- | --- |
| ![Guided tour](docs/screens/mobile-visite-guidee.jpg) | ![Desktop home](docs/screens/desktop-accueil.jpg) | ![Desktop invitation in English](docs/screens/desktop-invitation-en.jpg) |

| On-chain proofs, verified live | Test USDC: guided trustline and faucet link |
| --- | --- |
| ![On-chain proofs page](docs/screens/mobile-preuves-onchain.jpg) | ![Token choice with USDC trustline](docs/screens/mobile-usdc-ligne-de-confiance.jpg) |

The home button "Try it with nothing to install" replays a real USDC cycle (circle #22) step by step, with every transaction linked. The same page has a live demo in a collapsible block: three disposable browser accounts run a real circle on the testnet, with one voluntary default covered by the deposit, in about 2.5 minutes.

![Guided live demo on mobile](docs/screens/mobile-demo-guidee.jpg)

Reminders (no server): the circle page shows the next deadline, an `.ics` calendar file with 24 h and 1 h alarms, a WhatsApp reminder for the group and optional local notifications.

![Reminders block on a running circle](docs/screens/desktop-rappels.jpg)

The app is an installable PWA (manifest, icons, minimal offline home screen).

## Repository layout

```
contracts/tontine/      Soroban contract (Rust) and its tests
packages/tontine-client/  generated TypeScript bindings
scripts/                demo and DUSD tooling
web/                    React + TypeScript + Vite interface (mobile first)
deployments/            testnet addresses
docs/                   design (CADRAGE), QA reports, USDC procedure
```

## Honest status and limits

- **Testnet prototype, not audited.** Do not use it with real money.
- **Public circles.** Anyone can join an open circle. The minimum guarantee (1× contribution) limits the damage of a member who is served early and then stops paying, but does not remove it: with the minimum guarantee the unrecovered amount can reach about (n − 2) contributions, around 10 in a 12-member circle.
- **The token is chosen by the circle creator.** A fake token can lie, and an issued asset such as USDC lets its issuer freeze or claw back funds. A token that takes a fee on transfers makes the circle that chose it insolvent (its last claim fails); other circles are unaffected. The interface only proposes XLM, USDC and DUSD; fixing this in the contract would need a v2 (see [`docs/AUDIT-INTERNE.md`](docs/AUDIT-INTERNE.md)).
- **Round start.** The next round starts when the previous one is settled (not at the theoretical deadline), so settling early moves the calendar forward. Any member can start a full circle.
- No random ordering (removed on purpose: on-chain randomness can be gamed). Order is joining order.
- **Resource use is measured on the network, not only natively.** On testnet (protocol 30), `settle_round` in a 12-member circle uses at most about 3.3 M instructions out of 400 M allowed (0.82 %), 16 ledger entries read and 13 written (limits: 200 each), 4,168 bytes written (limit 132,096) and about 0.003 XLM in fees; 12 members is safe with a very large margin. Creating a circle costs about 2.25 XLM and each join about 0.8 XLM, almost entirely storage rent for a 180-day TTL (free on testnet). Memory is not reported by the RPC (host test: about 0.4 MB). Details and commands: [`docs/MESURES.md`](docs/MESURES.md).
- The contract has been reviewed adversarially (see [`docs/QA-contrat.md`](docs/QA-contrat.md)) but not by an external auditor.
- **Testnet storage rent varies a lot:** when the testnet's live state exceeds its size target, storage rent rises sharply. On 22 December 2026, simulating `create_circle` asked for about 430 to 510 XLM, above what a transaction's 32-bit fee field can hold, so **creating a circle failed that day**. On 23 December the same simulation asked for about 0.47 XLM, and the live demo created circle #24 on the deployed site. This is a network price effect, not a contract bug, but it can come back: the app then shows an explicit message, and the replayed cycle and existing circles stay readable. A v2 with a shorter storage lifetime was tried during the spike and simulated as more expensive on a fresh deployment, so the contract was left unchanged.
- Phone test: on 22 December 2026 the maintainer ran the guided demo, the invitation flow (QR code, WhatsApp link), installation and offline opening on a physical phone against the live site, and reported that everything worked (self-reported, no recording yet). The Stellar Wallets Kit connection was still not tried with a real browser wallet (the throwaway local account and scripted accounts were).
- No passkey / sponsored-fee onboarding yet (roadmap).

## Contributing

Work happens on short branches and pull requests; see [`CONTRIBUTING.md`](CONTRIBUTING.md). Progress and decisions are logged in [`PROGRESS.md`](PROGRESS.md).

## License

[MIT](LICENSE)
