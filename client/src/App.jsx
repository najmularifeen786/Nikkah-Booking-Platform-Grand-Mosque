import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AdminLayout from './components/layout/AdminLayout';
import ChatbotWidget from './components/chatbot/ChatbotWidget';

import HomePage from './pages/public/HomePage';
import InstructionsPage from './pages/public/InstructionsPage';
import FaqsPage from './pages/public/FaqsPage';
import ContactPage from './pages/public/ContactPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ApplyPage from './pages/applicant/ApplyPage';
import DashboardPage from './pages/applicant/DashboardPage';
import ApplicationTrackingPage from './pages/applicant/ApplicationTrackingPage';

import AdminOverviewPage from './pages/admin/AdminOverviewPage';
import AdminApplicationsPage from './pages/admin/AdminApplicationsPage';
import AdminPaymentsPage from './pages/admin/AdminPaymentsPage';
import AdminDocumentsPage from './pages/admin/AdminDocumentsPage';
import AdminCeremoniesPage from './pages/admin/AdminCeremoniesPage';
import AdminScheduleSettingsPage from './pages/admin/AdminScheduleSettingsPage';
import AdminReportsAuditPage from './pages/admin/AdminReportsAuditPage';
import AdminKnowledgeEscalationsPage from './pages/admin/AdminKnowledgeEscalationsPage';

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col">
            <Navbar />
            <div className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/instructions" element={<InstructionsPage />} />
                <Route path="/faqs" element={<FaqsPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />

                <Route
                  path="/apply"
                  element={
                    <ProtectedRoute allowedRoles={['Applicant']}>
                      <ApplyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['Applicant']}>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/applications/:id"
                  element={
                    <ProtectedRoute allowedRoles={['Applicant', 'Admin']}>
                      <ApplicationTrackingPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['Admin']}>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminOverviewPage />} />
                  <Route path="applications" element={<AdminApplicationsPage />} />
                  <Route path="payments" element={<AdminPaymentsPage />} />
                  <Route path="documents" element={<AdminDocumentsPage />} />
                  <Route path="ceremonies" element={<AdminCeremoniesPage />} />
                  <Route path="schedule" element={<AdminScheduleSettingsPage />} />
                  <Route path="reports" element={<AdminReportsAuditPage />} />
                  <Route path="knowledge" element={<AdminKnowledgeEscalationsPage />} />
                </Route>
              </Routes>
            </div>
            <Footer />
            <ChatbotWidget />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
