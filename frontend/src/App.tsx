import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { AppShell } from './components/layout/AppShell'

import { LandingPage } from './pages/LandingPage'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { VaultPage } from './pages/VaultPage'
import { AddKnowledgePage } from './pages/AddKnowledgePage'
import { KnowledgeDetailPage } from './pages/KnowledgeDetailPage'
import { AssistantPage } from './pages/AssistantPage'
import { SearchPage } from './pages/SearchPage'
import { ComparePage } from './pages/ComparePage'
import { ConnectionsPage } from './pages/ConnectionsPage'
import { DuplicatesPage } from './pages/DuplicatesPage'
import { CollectionsPage } from './pages/CollectionsPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { SettingsPage } from './pages/SettingsPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/vault" element={<VaultPage />} />
                <Route path="/vault/:id" element={<KnowledgeDetailPage />} />
                <Route path="/add" element={<AddKnowledgePage />} />
                <Route path="/assistant" element={<AssistantPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/connections" element={<ConnectionsPage />} />
                <Route path="/duplicates" element={<DuplicatesPage />} />
                <Route path="/collections" element={<CollectionsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
