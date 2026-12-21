/** Signataire courant, partagé entre le fournisseur de portefeuille et le client de chaîne. */
export interface Signer {
  address: string
  /** Signe une transaction (XDR) et renvoie le XDR signé. */
  signTransaction: (xdr: string, networkPassphrase: string) => Promise<string>
}

let current: Signer | null = null
export const setSigner = (s: Signer | null) => {
  current = s
}
export const getSigner = () => current
