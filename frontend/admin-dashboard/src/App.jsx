import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import AdminLogin from './components/AdminLogin.jsx';
import { adminLogin } from './services/api-client.js';
import AppRoutes from './routes/AppRoutes.jsx';

export default function App() {
  return (
    <BrowserRouter>
      {adminLogin && !sessionStorage.getItem('adminToken') ? <AdminLogin /> : <AppRoutes />}
      <Toaster position="bottom-right" richColors closeButton />
    </BrowserRouter>
  );
}
