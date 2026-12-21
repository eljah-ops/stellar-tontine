import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Les bindings générés vivent hors de web/ (packages/tontine-client) ; on les compile depuis leurs sources,
// avec les dépendances installées dans web/ pour que la CI (npm ci dans web/) n'ait rien d'autre à construire.
export default defineConfig({
  // VITE_BASE='./' pour un hébergement dans un sous-dossier (GitHub Pages) : le routage par hash évite tout 404.
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: { host: true },
  build: {
    rolldownOptions: {
      output: {
        // le SDK Stellar est découpé en morceaux < 500 kB, chargés après le premier affichage
        codeSplitting: {
          groups: [
            { name: 'stellar-xdr', test: /stellar-sdk[\\/]lib[\\/]esm[\\/]xdr/, priority: 40 },
            { name: 'stellar-base', test: /(stellar-sdk[\\/]lib[\\/]esm[\\/]base|js-xdr|tweetnacl|sodium)/, priority: 30 },
            { name: 'stellar-sdk', test: /node_modules[\\/]@stellar[\\/]stellar-sdk/, priority: 20 },
            { name: 'vendor-net', test: /node_modules[\\/](axios|bignumber\.js|eventsource|urijs|feaxios|toml|buffer|lodash|sha\.js)/, priority: 10 },
          ],
        },
      },
    },
  },
  resolve: {
    alias: [
      { find: /^tontine-client$/, replacement: here('../packages/tontine-client/src/index.ts') },
      { find: /^@stellar\/stellar-sdk\/contract$/, replacement: here('./node_modules/@stellar/stellar-sdk/lib/esm/contract/index.js') },
      { find: /^@stellar\/stellar-sdk\/rpc$/, replacement: here('./node_modules/@stellar/stellar-sdk/lib/esm/rpc/index.js') },
      { find: /^@stellar\/stellar-sdk$/, replacement: here('./node_modules/@stellar/stellar-sdk/lib/esm/index.js') },
      { find: /^buffer$/, replacement: here('./node_modules/buffer/index.js') },
    ],
  },
})
