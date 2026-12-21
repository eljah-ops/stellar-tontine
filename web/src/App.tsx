import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { ToastProvider } from './components/Toasts'
import { ContractProvider } from './contract'
import { LangProvider } from './i18n'
import { Create } from './screens/Create'
import { Detail } from './screens/Detail'
import { Home } from './screens/Home'
import { Member } from './screens/Member'
import { Proofs } from './screens/Proofs'
import { Learn } from './screens/Learn'
import { NotFound } from './screens/NotFound'
import { WalletProvider } from './wallet/WalletContext'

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
                  <Route path="preuves" element={<Proofs />} />
                  <Route path="membre/:address" element={<Member />} />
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
