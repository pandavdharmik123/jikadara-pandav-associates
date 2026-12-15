import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, theme } from 'antd';
import { COLOR_PALETTES } from './utils/constants';

// Layouts and Auth
import MainLayout from './layouts/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';
import AuthSessionWatcher from './components/AuthSessionWatcher';
import LoginPage from './features/Auth/LoginPage';
import ForgotPasswordPage from './features/Auth/ForgotPasswordPage';

import Dashboard from './features/Dashboard/Dashboard';
import ClientRoutes from './features/Clients';
import TaskRoutes from './features/Tasks';
import ExpenseReport from './features/Reports/ExpenseReport';
import UpadList from './features/Upad/UpadList';
import ExcelSheetsPage, { ExcelSheetsRedirect } from './features/ExcelSheets/ExcelSheetsPage';
import AdminUsers from './features/Admin/AdminUsers';
import DocumentTypesAdmin from './features/Admin/DocumentTypesAdmin';
import BackupManager from './features/Admin/BackupManager';
import MobileReleases from './features/Admin/MobileReleases';
import RecycleBin from './features/RecycleBin/RecycleBin';
import UserProfile from './features/Profile/UserProfile';

// Existing Tools
import FontStudio from './features/FontStudio/FontStudio';
import Translator from './features/Translator/Translator';
import AITranslator from './features/AITranslator/AITranslator';
import UniversalConverter from './features/UniversalConverter/UniversalConverter';
import JantriCalculator from './features/JantriCalculator/JantriCalculator';
import RentAgreementCalculator from './features/RentAgreementCalculator/RentAgreementCalculator';
import MortgageStampDutyCalculator from './features/MortgageStampDuty/MortgageStampDutyCalculator';
import InvoiceGenerator from './features/InvoiceGenerator/InvoiceGenerator';
import NumberToWordsConverter from './features/NumberToWordsConverter/NumberToWordsConverter';
import DocumentAI from './features/DocumentAI/DocumentAI';
import PedhinamuBuilder from './features/PedhinamuBuilder/PedhinamuBuilder';
import FormBuilderPage from './features/FormBuilder/FormBuilderPage';
import SurfacyCaseBuilder from './features/SurfacyFiling/SurfacyCaseBuilder';
import MortgageFilingPage from './features/MortgageFiling/MortgageFilingPage';
import KhatabookPage from './features/Khatabook/KhatabookPage';
import KhatabookUserDetailPage from './features/Khatabook/KhatabookUserDetailPage';
// AnyRoR portal integration (temporarily disabled)
// import AnyRoRPortal from './features/AnyRoRPortal/AnyRoRPortal';

// Styles
import './styles/main.scss';

import useAuthStore from './store/authStore';
import { getInitialUserRoute } from './utils/pagePermissions';

// Intercept AI4Bharat transliteration requests.
//
// The upstream host `xlit-api.ai4bharat.org` no longer resolves (NXDOMAIN), so
// every call used to log a network error and the typing aid silently failed.
// Requests are now served by the Google Input Tools API, which is still live.
// The library's analytics endpoint (backend.shoonya.ai4bharat.org) is also
// stubbed so it cannot generate errors or leak typed text.
const originalFetch = window.fetch;

const TRANSLITERATION_LANGUAGES = [
  { LangCode: 'gu', Direction: 'ltr', GoogleFont: 'Noto Sans Gujarati', FallbackFont: 'sans-serif' },
  { LangCode: 'hi', Direction: 'ltr', GoogleFont: 'Noto Sans Devanagari', FallbackFont: 'sans-serif' },
  { LangCode: 'mr', Direction: 'ltr', GoogleFont: 'Noto Sans Devanagari', FallbackFont: 'sans-serif' },
  { LangCode: 'bn', Direction: 'ltr', GoogleFont: 'Noto Sans Bengali', FallbackFont: 'sans-serif' },
  { LangCode: 'ta', Direction: 'ltr', GoogleFont: 'Noto Sans Tamil', FallbackFont: 'sans-serif' },
  { LangCode: 'te', Direction: 'ltr', GoogleFont: 'Noto Sans Telugu', FallbackFont: 'sans-serif' },
  { LangCode: 'kn', Direction: 'ltr', GoogleFont: 'Noto Sans Kannada', FallbackFont: 'sans-serif' },
  { LangCode: 'ml', Direction: 'ltr', GoogleFont: 'Noto Sans Malayalam', FallbackFont: 'sans-serif' },
  { LangCode: 'pa', Direction: 'ltr', GoogleFont: 'Noto Sans Gurmukhi', FallbackFont: 'sans-serif' },
  { LangCode: 'or', Direction: 'ltr', GoogleFont: 'Noto Sans Oriya', FallbackFont: 'sans-serif' },
];

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

window.fetch = async function (input) {
  const url = typeof input === 'string' ? input : (input && input.url) ? input.url : '';

  // Analytics/telemetry beacon from @ai4bharat/indic-transliterate. Drop it.
  if (url && url.includes('backend.shoonya.ai4bharat.org')) {
    return new Response(null, { status: 204 });
  }

  if (url && url.includes('xlit-api.ai4bharat.org')) {
    let parsedUrl;
    try {
      parsedUrl = new URL(url, window.location.origin);
    } catch {
      return jsonResponse({ result: [] });
    }

    // Supported-language metadata requested when the input mounts.
    if (parsedUrl.pathname.replace(/\/+$/, '') === '/languages') {
      return jsonResponse(TRANSLITERATION_LANGUAGES);
    }

    const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
    const tlIndex = pathParts.indexOf('tl');
    if (tlIndex !== -1 && pathParts.length > tlIndex + 2) {
      const lang = pathParts[tlIndex + 1];
      const word = decodeURIComponent(pathParts[tlIndex + 2]);

      if (word && word.trim()) {
        try {
          const googleUrl = `https://inputtools.google.com/request?text=${encodeURIComponent(word)}&ime=transliteration_en_${lang}&num=5&cp=0&cs=0&ie=utf-8&oe=utf-8&app=jsapi`;
          const googleResponse = await originalFetch(googleUrl);
          const googleData = await googleResponse.json();

          const suggestions =
            googleData && googleData[0] === 'SUCCESS' && googleData[1] && googleData[1][0]
              ? googleData[1][0][1] || []
              : [];

          return jsonResponse({ result: suggestions });
        } catch {
          // Fall through to an empty suggestion list instead of surfacing a
          // network error to the user.
        }
      }
    }

    // Never pass the dead xlit domain to the network.
    return jsonResponse({ result: [] });
  }

  return originalFetch.apply(this, arguments);
};

// Create a client
// Cached data stays "fresh" for a short while so simply switching tabs/pages
// (or coming back to the browser tab) does not trigger a brand new network
// request every single time. Mutations still invalidate their own query keys,
// so screens refresh immediately after create/update/delete.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

function AppIndexRedirect() {
  const { user } = useAuthStore();
  const target = getInitialUserRoute(user);
  return <Navigate to={target} replace />;
}

export default function App() {
  // Global State
  const themeMode = 'light'; // Kept light as default per original
  const [activeColor, setActiveColor] = useState(() => localStorage.getItem('font-conv-accent') || 'indigo');
  const [studioText, setStudioText] = useState('');

  const currentAccentColor = COLOR_PALETTES[activeColor]?.primary || '#6366f1';
  const { defaultAlgorithm, darkAlgorithm } = theme;

  useEffect(() => {
    document.body.className = 'light-theme';
    document.documentElement.setAttribute('data-theme', themeMode);
    document.documentElement.style.setProperty('--accent-color', currentAccentColor);
    localStorage.setItem('font-conv-accent', activeColor);
  }, [activeColor, currentAccentColor, themeMode]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        theme={{
          algorithm: themeMode === 'dark' ? darkAlgorithm : defaultAlgorithm,
          token: {
            colorPrimary: currentAccentColor,
            fontFamily: '"Inter", "Anek Gujarati", system-ui, sans-serif',
            colorBgContainer: themeMode === 'dark' ? '#141414' : '#ffffff',
            colorBgElevated: themeMode === 'dark' ? '#1f1f1f' : '#ffffff',
            borderRadius: 8,
            boxShadowSecondary: themeMode === 'dark'
              ? '0 6px 16px 0 rgba(0, 0, 0, 0.4), 0 3px 6px -4px rgba(0, 0, 0, 0.2), 0 9px 28px 8px rgba(0, 0, 0, 0.3)'
              : '0 6px 16px 0 rgba(0, 0, 0, 0.08), 0 3px 6px -4px rgba(0, 0, 0, 0.12), 0 9px 28px 8px rgba(0, 0, 0, 0.05)',
          },
          components: {
            Layout: {
              headerBg: themeMode === 'dark' ? '#0d1117' : '#ffffff',
              bodyBg: themeMode === 'dark' ? '#000000' : '#f8fafc',
              siderBg: themeMode === 'dark' ? '#0d1117' : '#f8fafc',
            },
            Card: {
              headerBg: themeMode === 'dark' ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.02)',
            }
          }
        }}
      >
        <BrowserRouter>
          <AuthSessionWatcher />
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/app" element={<MainLayout themeMode={themeMode} currentAccentColor={currentAccentColor} />}>
                {/* Redirect /app to role/user specific initial route */}
                <Route index element={<AppIndexRedirect />} />
                
                {/* Advocate Modules with Page Access Checks */}
                <Route element={<ProtectedRoute pageKey="/app/dashboard" />}>
                  <Route path="dashboard" element={<Dashboard />} />
                </Route>

                <Route element={<ProtectedRoute pageKey="/app/clients" />}>
                  <Route path="clients/*" element={<ClientRoutes />} />
                </Route>

                <Route element={<ProtectedRoute pageKey="/app/tasks" />}>
                  <Route path="tasks/*" element={<TaskRoutes />} />
                </Route>

                <Route path="excel-sheets">
                  <Route index element={<ExcelSheetsRedirect />} />
                  <Route element={<ProtectedRoute pageKey="/app/office-expenses" />}>
                    <Route path="office-reports" element={<ExcelSheetsPage />} />
                  </Route>
                  <Route element={<ProtectedRoute pageKey="/app/nondh-status" />}>
                    <Route path="nondh-status" element={<ExcelSheetsPage />} />
                  </Route>
                  <Route element={<ProtectedRoute pageKey="/app/verabill" />}>
                    <Route path="verabill" element={<ExcelSheetsPage />} />
                  </Route>
                  <Route element={<ProtectedRoute pageKey="/app/notary-hisab" />}>
                    <Route path="notary-hisab" element={<ExcelSheetsPage />} />
                  </Route>
                </Route>

                {/* Keep old bookmarks and permission routes working. */}
                <Route path="nondh-status" element={<Navigate to="/app/excel-sheets/nondh-status" replace />} />
                <Route path="office-expenses" element={<Navigate to="/app/excel-sheets/office-reports" replace />} />
                <Route path="verabill" element={<Navigate to="/app/excel-sheets/verabill" replace />} />
                <Route path="notary-hisab" element={<Navigate to="/app/excel-sheets/notary-hisab" replace />} />

                <Route element={<ProtectedRoute pageKey="/app/reports" />}>
                  <Route path="reports" element={<ExpenseReport />} />
                </Route>

                <Route element={<ProtectedRoute pageKey="/app/upad" />}>
                  <Route path="upad" element={<UpadList />} />
                </Route>

                <Route element={<ProtectedRoute pageKey="/app/khatabook" />}>
                  <Route path="khatabook" element={<KhatabookPage />} />
                  <Route path="khatabook/:id" element={<KhatabookUserDetailPage />} />
                </Route>

                <Route path="profile" element={<UserProfile />} />
                
                {/* Admin Only Route */}
                <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                  <Route path="admin/users" element={<AdminUsers />} />
                  <Route path="admin/backup" element={<BackupManager />} />
                  <Route path="admin/mobile-updates" element={<MobileReleases />} />
                </Route>

                {/* Document Types Route */}
                <Route element={<ProtectedRoute pageKey="/app/admin/document-types" />}>
                  <Route path="admin/document-types" element={<DocumentTypesAdmin />} />
                </Route>

                {/* Recycle Bin Route */}
                <Route element={<ProtectedRoute pageKey="/app/recycle-bin" />}>
                  <Route path="recycle-bin" element={<RecycleBin />} />
                </Route>

                {/* AnyRoR Government Portal (temporarily disabled)
                <Route path="anyror" element={<AnyRoRPortal />} />
                */}

                {/* Tools with Individual Page Checks */}
                <Route path="tools">
                  <Route element={<ProtectedRoute pageKey="/app/tools/studio" />}>
                    <Route path="studio" element={
                      <FontStudio
                        themeMode={themeMode}
                        currentAccentColor={currentAccentColor}
                        activeColor={activeColor}
                        setActiveColor={setActiveColor}
                        text={studioText}
                        setText={setStudioText}
                      />
                    } />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/translator" />}>
                    <Route path="translator" element={<Translator themeMode={themeMode} currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/ai-translator" />}>
                    <Route path="ai-translator" element={<AITranslator currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/universal" />}>
                    <Route path="universal" element={<UniversalConverter themeMode={themeMode} currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/jantri" />}>
                    <Route path="jantri" element={<JantriCalculator themeMode={themeMode} currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/rent_agreement" />}>
                    <Route path="rent_agreement" element={<RentAgreementCalculator themeMode={themeMode} currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/mortgage_stamp_duty" />}>
                    <Route path="mortgage_stamp_duty" element={<MortgageStampDutyCalculator themeMode={themeMode} currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/invoice" />}>
                    <Route path="invoice" element={<InvoiceGenerator currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/number_to_words" />}>
                    <Route path="number_to_words" element={<NumberToWordsConverter currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/document-ai" />}>
                    <Route path="document-ai" element={<DocumentAI />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/pedhinamu" />}>
                    <Route path="pedhinamu" element={<PedhinamuBuilder currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/surfacy-filing" />}>
                    <Route path="surfacy-filing" element={<SurfacyCaseBuilder currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/mortgage-filing" />}>
                    <Route path="mortgage-filing" element={<MortgageFilingPage currentAccentColor={currentAccentColor} />} />
                  </Route>

                  <Route element={<ProtectedRoute pageKey="/app/tools/form-builder" />}>
                    <Route
                      path="form-builder"
                      element={<Navigate to="/app/tools/form-builder/pan-new-application" replace />}
                    />
                    <Route path="form-builder/:formKey" element={<FormBuilderPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>

            {/* Direct alias for Pedhinamu */}
            <Route path="/pedhinamu/create" element={<Navigate to="/app/tools/pedhinamu" replace />} />

            {/* Default Redirect */}
            <Route path="*" element={<AppIndexRedirect />} />
          </Routes>
        </BrowserRouter>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
