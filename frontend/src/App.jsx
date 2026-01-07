import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './Login'; // Az önce ayırdığımız dosya
import AdminDashboard from './AdminDashboard';
import StudentHome from './StudentHome';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Ana sayfa açılınca Login'e git */}
        <Route path="/" element={<Login />} />
        
        {/* Admin Yolu */}
        <Route path="/admin" element={<AdminDashboard />} />
        
        {/* Öğrenci Yolu (ID parametresi alacak) */}
        <Route path="/home/:id" element={<StudentHome />} />
        
        {/* Yanlış bir yere giderse Login'e at */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;