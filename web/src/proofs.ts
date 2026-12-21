/**
 * Preuves on-chain citées dans PROGRESS.md, docs/QA-contrat.md et docs/QA-final.md (copie en dur).
 * Chaque hash est une transaction réelle du testnet ; la page « Preuves » peut la relire en direct via le RPC.
 * Ne jamais ajouter ici un hash qui n'a pas été vu dans ces documents.
 */
export interface Proof {
  group: 'demo' | 'twelve' | 'qa'
  /** Clé de dictionnaire i18n (proof.<id>) pour le libellé. */
  id: string
  hash: string
}

export const WASM_HASH = '4f458e7dc588005d47abff4cd93bee6d1fe9a77b8cca9411952adea01a712500'
export const DEPLOY_TX = '42632185cd9efa7b2d403df48bcc269c5eba2c5c549eabc0d9e753feb6bcbeb9'

export const PROOFS: Proof[] = [
  // npm run demo (3 membres, défaut volontaire couvert par la caution)
  { group: 'demo', id: 'demo_create', hash: '11b80c0d97cc7227364c5f8948c5f7256957950b8e55eb5375465e46f1957621' },
  { group: 'demo', id: 'demo_default', hash: '24299ec24004275f15c9f1cd7574224950847cba67071572a0e082b721ca5fb8' },
  { group: 'demo', id: 'demo_claim', hash: 'a29dc36f142f6dc77eca554921102e6d21f997bd4dc7770fe45af805b3ab91fe' },
  // pire cas : 12 membres, personne ne paie
  { group: 'twelve', id: 'twelve_create', hash: '8201c7a793f2457f8038fe54db17026ce5ec459c75cfd6b707ef769605ad24ac' },
  { group: 'twelve', id: 'twelve_start', hash: 'fdcd8b337b4595353ebdb698276b1a6b60050a33477093cb4a029e05f9d0decc' },
  { group: 'twelve', id: 'twelve_settle', hash: '894ade16705b7e44e611c15b0b2d77847f75d02842387cfe98598ba2cdbb55ec' },
  // cycle rejoué par la QA depuis l'interface réelle (XLM, 3 comptes locaux)
  { group: 'qa', id: 'qa_create', hash: '49c3e074fb57145b4fa8bf7865dcf355166576fc0913597c423cb571a320ba5b' },
  { group: 'qa', id: 'qa_join', hash: '6000850c2ad4511c47b994d9629052966ba8e7e977bbdf82588505ab455aa205' },
  { group: 'qa', id: 'qa_start', hash: 'e30a1413a45eb0864344241396dbbea6b4d60769333a926edb3b7c7f803182e5' },
  { group: 'qa', id: 'qa_default', hash: 'ab3f7f7f0ecce53d1c154a4d3d599339964bc27f5d844899f65d3ed0062ccafd' },
  { group: 'qa', id: 'qa_end', hash: 'df92997080ac33aa0f3ecdc15948da847598632cbff823de80d68c39b30984cd' },
  { group: 'qa', id: 'qa_claim', hash: '59c3eed1cdff4899b605be5bbd9b7c30d93b57b59c127bfda05545622cbbb0bd' },
]
