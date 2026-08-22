import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useEffect } from 'react';
import Layout from './components/layout/Layout';
import DashboardPage from './pages/DashboardPage';
import OpportunitiesPage from './pages/OpportunitiesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import DataSourcesPage from './pages/DataSourcesPage';
import useCloudData from './hooks/useCloudData';
import ErrorBoundary from './ErrorBoundary';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  const cloudData = useCloudData();

  useEffect(() => {
    document.documentElement.classList.add('font-sans');
  }, []);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ErrorBoundary>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage cloudData={cloudData} />} />
            <Route path="/opportunities" element={<OpportunitiesPage cloudData={cloudData} />} />
            <Route path="/analytics" element={<AnalyticsPage cloudData={cloudData} />} />
            <Route path="/sources" element={<DataSourcesPage cloudData={cloudData} />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
