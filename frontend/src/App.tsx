import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import Finance from './pages/Finance'
import FindMosque from './pages/FindMosque'
import Members from './pages/Members'
import AdminDashboard from './pages/AdminDashboard'
import ProtectedRoute from './routes/ProtectedRoute'
import Dashboard from './pages/Dashboard'
import IqamahSettings from './pages/IqamahSettings'
import Login from './pages/Login'
import Register from './pages/Register'
import RegisterMosque from './pages/RegisterMosque'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="mosques/new" element={<RegisterMosque />} />
          <Route path="mosques/find" element={<FindMosque />} />
          <Route path="mosques/:mosqueId/finance" element={<Finance />} />
          <Route path="mosques/:mosqueId/members" element={<Members />} />
          <Route path="mosques/:mosqueId/iqamah" element={<IqamahSettings />} />
          <Route path="mosques/:mosqueId/admin" element={<AdminDashboard />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
