import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom'; // Yönlendirme için
import { jwtDecode } from "jwt-decode"; // Token okumak için
import './App.css';
import ytuBgImage from './assets/ytu-bg.jpg';

function Login() {
  const navigate = useNavigate(); // Sayfa değiştiren fonksiyon
  const [isLoginView, setIsLoginView] = useState(true);

  // --- STATE TANIMLARI ---
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  
  const [signupData, setSignupData] = useState({
    fname: "", lname: "", phone: "", email: "", password: "", bdate: ""
  });

  // Input değişimleri
  const handleInputChange = (e, type) => {
    const { name, value } = e.target;
    if (type === 'login') {
      setLoginData({ ...loginData, [name]: value });
    } else {
      setSignupData({ ...signupData, [name]: value });
    }
  };

  const toggleView = () => {
    setIsLoginView(!isLoginView);
    setLoginData({ email: "", password: "" });
    setSignupData({ fname: "", lname: "", phone: "", email: "", password: "", bdate: "" });
  };

  // --- FORM GÖNDERME ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    const API_URL = "http://localhost:8000";

    try {
      if (isLoginView) {
        // --- LOGIN İŞLEMİ ---
        const formData = new FormData();
        formData.append('username', loginData.email); 
        formData.append('password', loginData.password);

        const response = await axios.post(`${API_URL}/login`, formData);

        if (response.data.access_token) {
          const token = response.data.access_token;
          
          // 1. Token'ı kaydet
          localStorage.setItem('token', token);
          
          // 2. Token'ı çöz (Role bilgisini al)
          const decodedToken = jwtDecode(token);
          console.log("Çözülen Token:", decodedToken);

          if (decodedToken.sid) {
            localStorage.setItem('current_student_id', decodedToken.sid);
          }

          // 3. Role göre yönlendirme yap
          if (decodedToken.role === 'admin') {
            alert("Admin girişi başarılı!");
            navigate('/admin'); // Admin sayfasına git
          } else {
            alert("Öğrenci girişi başarılı!");
            // Token içindeki 'sub' genelde ID'dir.
            navigate(`/home/${decodedToken.sid}`); // Örn: /home/101 sayfasına git
          }
        }

      } else {
        // --- SIGNUP İŞLEMİ ---
        const payload = {
            ...signupData,
            bdate: signupData.bdate === "" ? null : signupData.bdate
        };

        const response = await axios.post(`${API_URL}/signup`, payload);
        
        if (response.status === 201 || response.status === 200) {
          alert("Kayıt Başarılı! Şimdi giriş yapabilirsiniz.");
          toggleView(); 
        }
      }

    } catch (error) {
      if (error.response) {
        alert("Hata: " + (error.response.data.detail || "İşlem başarısız"));
      } else {
        console.error("Hata:", error);
        alert("Sunucuya bağlanılamadı!");
      }
    }
  };

  // --- JSX (Görünüm aynı) ---
  return (
    <div className="landing-container">
      <div className="left-side" style={{ backgroundImage: `url(${ytuBgImage})` }}>
        <div className="image-overlay">
          <h2>YTÜ Bilgisayar Mühendisliği</h2>
          <p>Kütüphane Rezervasyon Sistemi</p>
        </div>
      </div>

      <div className="right-side">
        <div className="form-box">
          <h1>{isLoginView ? 'Giriş Yap' : 'Aramıza Katıl'}</h1>
          <p className="subtitle">
            {isLoginView ? 'Hesabınıza devam edin' : 'Formu doldurarak kayıt olun'}
          </p>

          {isLoginView ? (
            <form className="auth-form" onSubmit={handleSubmit}>
              <div className="input-group">
                <label>E-posta</label>
                <input type="email" name="email" value={loginData.email} onChange={(e) => handleInputChange(e, 'login')} placeholder="ornek@ytu.edu.tr" required />
              </div>
              <div className="input-group">
                <label>Şifre</label>
                <input type="password" name="password" value={loginData.password} onChange={(e) => handleInputChange(e, 'login')} placeholder="********" required />
              </div>
              <button className="primary-btn">Giriş Yap</button>
            </form>
          ) : (
            // Signup formu (Senin kodunun aynısı, yer kaplamasın diye kısalttım ama sen tam halini koru)
             <form className="auth-form" onSubmit={handleSubmit}>
               {/* ... Buradaki tüm signup inputlarını koru ... */}
               {/* ÖRNEK İÇİN KISALTTIM, SENİN KODUN AYNI KALSIN */}
               <div className="row-group">
                  <div className="input-group"><label>Ad</label><input type="text" name="fname" value={signupData.fname} onChange={(e)=>handleInputChange(e,'signup')} required/></div>
                  <div className="input-group"><label>Soyad</label><input type="text" name="lname" value={signupData.lname} onChange={(e)=>handleInputChange(e,'signup')} required/></div>
               </div>
               {/* ... Diğer inputlar ... */}
               <div className="input-group"><label>Telefon</label><input type="tel" name="phone" value={signupData.phone} onChange={(e)=>handleInputChange(e,'signup')} required/></div>
               <div className="input-group"><label>E-posta</label><input type="email" name="email" value={signupData.email} onChange={(e)=>handleInputChange(e,'signup')} required/></div>
               <div className="input-group"><label>Doğum Tarihi</label><input type="date" name="bdate" value={signupData.bdate} onChange={(e)=>handleInputChange(e,'signup')}/></div>
               <div className="input-group"><label>Şifre</label><input type="password" name="password" value={signupData.password} onChange={(e)=>handleInputChange(e,'signup')} required/></div>
               <button className="primary-btn">Kayıt Ol</button>
             </form>
          )}

          <div className="switch-box">
            <p>
              {isLoginView ? "Hesabınız yok mu?" : "Zaten hesabınız var mı?"}
              <span onClick={toggleView} className="switch-link">
                {isLoginView ? "Kayıt Olun" : "Giriş Yapın"}
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;