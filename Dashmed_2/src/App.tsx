import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { ProtectedRoute, PublicOnlyRoute } from '@/components/auth/protected-route'
import { RequireWorkspace } from '@/components/auth/require-workspace'
import { AppThemeBridge } from '@/components/layout/app-theme-bridge'
import { AppShell } from '@/components/layout/app-shell'
import { useAuthSync } from '@/hooks/use-auth'
import { useWorkspacesSync } from '@/hooks/use-workspaces'
import { CallbackPage } from '@/pages/auth/callback-page'
import { ForgotPasswordPage } from '@/pages/auth/forgot-password-page'
import { GoogleCalendarCallbackPage } from '@/pages/auth/google-calendar-callback-page'
import { LoginPage } from '@/pages/auth/login-page'
import { SignupPage } from '@/pages/auth/signup-page'
import { UpdatePasswordPage } from '@/pages/auth/update-password-page'
import { AiAssistantPage } from '@/pages/dashboard/ai-assistant-page'
import { CalendarPage } from '@/pages/dashboard/calendar-page'
import { ChatPage } from '@/pages/dashboard/chat-page'
import { DashboardPage } from '@/pages/dashboard/dashboard-page'
import { ClientsPage } from '@/pages/dashboard/clients-page'
import { FinancePage } from '@/pages/dashboard/finance-page'
import { SettingsPage } from '@/pages/dashboard/settings-page'
import { SuperAdminPage } from '@/pages/dashboard/super-admin-page'
import { TeamPage } from '@/pages/dashboard/team-page'
import { RequireSuperAdmin } from '@/components/auth/require-super-admin'
import { CreateWorkspacePage } from '@/pages/onboarding/create-workspace-page'

function App() {
  useAuthSync()
  useWorkspacesSync()

  return (
    <BrowserRouter>
      <AppThemeBridge />
      <Routes>
        {/* Auth */}
        <Route
          path="/auth/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/auth/signup"
          element={
            <PublicOnlyRoute>
              <SignupPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/auth/forgot-password"
          element={
            <PublicOnlyRoute>
              <ForgotPasswordPage />
            </PublicOnlyRoute>
          }
        />
        <Route path="/auth/callback" element={<CallbackPage />} />
        <Route path="/auth/google-calendar/callback" element={<GoogleCalendarCallbackPage />} />
        <Route path="/auth/update-password" element={<UpdatePasswordPage />} />

        {/* Onboarding (autenticado, mas sem workspace ainda) */}
        <Route
          path="/onboarding/create-workspace"
          element={
            <ProtectedRoute>
              <CreateWorkspacePage />
            </ProtectedRoute>
          }
        />

        {/* App protegido + com workspace ativo (rotas aninhadas dentro do shell) */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <RequireWorkspace>
                <AppShell />
              </RequireWorkspace>
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="conversas" element={<ChatPage />} />
          <Route path="ia" element={<AiAssistantPage />} />
          <Route path="agenda" element={<CalendarPage />} />
          <Route path="financeiro" element={<FinancePage />} />
          <Route path="clientes" element={<ClientsPage />} />
          <Route path="equipe" element={<TeamPage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route
            path="super-admin"
            element={
              <RequireSuperAdmin>
                <SuperAdminPage />
              </RequireSuperAdmin>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
