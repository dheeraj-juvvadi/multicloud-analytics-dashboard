import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import DashboardPage from './pages/DashboardPage';
import OpportunitiesPage from './pages/OpportunitiesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import DataSourcesPage from './pages/DataSourcesPage';
import useCloudData from './hooks/useCloudData';

export default function App() {
  const cloudData = useCloudData();

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage cloudData={cloudData} />} />
          <Route path="/opportunities" element={<OpportunitiesPage cloudData={cloudData} />} />
          <Route path="/analytics" element={<AnalyticsPage cloudData={cloudData} />} />
          <Route path="/sources" element={<DataSourcesPage cloudData={cloudData} />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
