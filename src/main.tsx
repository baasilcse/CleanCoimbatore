import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { PublicLayout, RoleGate, SafeReturn, SignedLayout } from './app/Layout';
import { Provider, useStore } from './app/store';
import {
  Inbox,
  Login,
  Profile,
  Register,
  RenderFailure,
  Selector,
} from './features/account';
import {
  AdminComplaint,
  AdminComplaints,
  AdminHome,
} from './features/adminComplaints';
import {
  AdminSchedules,
  Monitoring,
  Resources,
} from './features/adminManagement';
import { AdminRoutes, Analytics, SettingsPage } from './features/adminTools';
import {
  CitizenForm,
  CitizenHome,
  CitizenReceipt,
  CitizenReports,
  Rewards,
} from './features/citizen';
import {
  EmployeeHistory,
  EmployeeHome,
  EmployeeRoute,
  EmployeeSchedule,
  EmployeeTask,
} from './features/employee';
import './styles/global.css';

class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <RenderFailure /> : this.props.children;
  }
}
function Missing() {
  const { person } = useStore();
  return person ? (
    <SignedLayout />
  ) : (
    <PublicLayout>
      <SafeReturn missing />
    </PublicLayout>
  );
}
function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicLayout>
            <Selector />
          </PublicLayout>
        }
      />
      <Route
        path="/login/:role"
        element={
          <PublicLayout>
            <Login />
          </PublicLayout>
        }
      />
      <Route
        path="/register"
        element={
          <PublicLayout>
            <Register />
          </PublicLayout>
        }
      />
      <Route element={<SignedLayout />}>
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/profile" element={<Profile />} />
        <Route element={<RoleGate role="citizen" />}>
          <Route path="/citizen" element={<CitizenHome />} />
          <Route path="/citizen/report" element={<CitizenForm />} />
          <Route path="/citizen/reports" element={<CitizenReports />} />
          <Route path="/citizen/reports/:id" element={<CitizenReceipt />} />
          <Route path="/citizen/rewards" element={<Rewards />} />
        </Route>
        <Route element={<RoleGate role="employee" />}>
          <Route path="/employee" element={<EmployeeHome />} />
          <Route path="/employee/tasks/:id" element={<EmployeeTask />} />
          <Route path="/employee/route" element={<EmployeeRoute />} />
          <Route path="/employee/schedule" element={<EmployeeSchedule />} />
          <Route path="/employee/history" element={<EmployeeHistory />} />
        </Route>
        <Route element={<RoleGate role="admin" />}>
          <Route path="/admin" element={<AdminHome />} />
          <Route path="/admin/complaints" element={<AdminComplaints />} />
          <Route path="/admin/complaints/:id" element={<AdminComplaint />} />
          <Route path="/admin/monitoring" element={<Monitoring />} />
          <Route
            path="/admin/employees"
            element={<Resources key="employees" kind="employees" />}
          />
          <Route
            path="/admin/vehicles"
            element={<Resources key="vehicles" kind="vehicles" />}
          />
          <Route path="/admin/schedules" element={<AdminSchedules />} />
          <Route path="/admin/routes" element={<AdminRoutes />} />
          <Route path="/admin/analytics" element={<Analytics />} />
          <Route path="/admin/settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route element={<Missing />}>
        <Route path="*" element={<SafeReturn missing />} />
      </Route>
    </Routes>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider>
      <BrowserRouter>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </BrowserRouter>
    </Provider>
  </StrictMode>,
);
