import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { store } from './lib/store'
import Admin from './pages/Admin'
import Caja from './pages/Caja'
import Cocina from './pages/Cocina'
import Comprobante from './pages/Comprobante'
import Llamador from './pages/Llamador'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Pedir from './pages/Pedir'
import Grupo from './pages/Grupo'
import Pago from './pages/Pago'
import Codigos from './pages/Codigos'
import Locales from './pages/Locales'
import { captureRef } from './lib/referral'

// Link de invitación (?ref=...): se guarda apenas abre la app, en cualquier página.
captureRef()
import { Olvide, Restablecer, Verificar } from './pages/Cuenta'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Dueño y empleados */}
        <Route path="/" element={store.demo ? <Navigate to="/admin" replace /> : <Landing />} />
        <Route path="/login" element={store.demo ? <Navigate to="/admin" replace /> : <Login />} />
        <Route path="/olvide" element={<Olvide />} />
        <Route path="/restablecer" element={<Restablecer />} />
        <Route path="/verificar" element={<Verificar />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/pago/:id" element={<Pago />} />
        <Route path="/admin/codigos" element={<Codigos />} />
        <Route path="/admin/locales" element={<Locales />} />
        <Route path="/caja" element={<Caja />} />
        <Route path="/cocina" element={<Cocina />} />

        {/* Públicas */}
        <Route path="/p/:slug" element={<Pedir />} />
        <Route path="/p/:slug/pedido/:id" element={<Comprobante />} />
        <Route path="/p/:slug/grupo/:id" element={<Grupo />} />
        <Route path="/llamador/:slug" element={<Llamador />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
