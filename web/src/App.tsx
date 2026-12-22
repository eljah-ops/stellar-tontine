import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { ToastProvider } from './components/Toasts'
import { ContractProvider } from './contract'
import { LangProvider } from './i18n'
import { Create } from './screens/Create'
import { Detail } from './screens/Detail'
import { Home } from './screens/Home'
import { Member } from './screens/Member'
import { Demo } from './screens/Demo'
import { Learn } from './screens/Learn'
import { NotFound } from './screens/NotFound'
import { WalletProvider } from './wallet/WalletContext'

const Proofs = lazy(() => import('./screens/Proofs').then((m) => ({ default: m.Proofs })))

export default function App() {
  return (
    <LangProvider>
      <ContractProvider>
        <WalletProvider>
          <ToastProvider>
            <HashRouter>
              <Routes>
                <Route element={<Shell />}>
                  <Route index element={<Home />} />
                  <Route path="decouvrir" element={<Learn />} />
                  <Route path="preuves" element={<Suspense fallback={null}><Proofs /></Suspense>} />
                  <Route path="membre/:address" element={<Member />} />
                  <Route path="demo" element={<Demo />} />
                  <Route path="nouveau" element={<Create />} />
                  <Route path="cercle/:id" element={<Detail />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </HashRouter>
          </ToastProvider>
        </WalletProvider>
      </ContractProvider>
    </LangProvider>
  )
}
