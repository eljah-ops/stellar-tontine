import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Les bindings générés vivent hors de web/ (packages/tontine-client) ; on les compile depuis leurs sources,
// avec les dépendances installées dans web/ pour que la CI (npm ci dans web/) n'ait rien d'autre à construire.
export default defineConfig({
  plugins: [react()],
  server: { host: true },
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
