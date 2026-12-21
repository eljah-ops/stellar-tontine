import { HashRouter, Route, Routes } from 'react-router-dom'
import { Shell } from './components/Shell'
import { ToastProvider } from './components/Toasts'
import { ContractProvider } from './contract'
import { Create } from './screens/Create'
import { Detail } from './screens/Detail'
import { Home } from './screens/Home'
import { NotFound } from './screens/NotFound'
import { WalletProvider } from './wallet/WalletContext'

export default function App() {
  return (
    <ContractProvider>
      <WalletProvider>
        <ToastProvider>
          <HashRouter>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<Home />} />
                <Route path="nouveau" element={<Create />} />
                <Route path="cercle/:id" element={<Detail />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </HashRouter>
        </ToastProvider>
      </WalletProvider>
    </ContractProvider>
  )
}
