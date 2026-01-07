import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { jwtDecode } from "jwt-decode";
import Dashboard from './Dashboard'; // Dashboard'u burada kullanacağız

export default function StudentHome() {
    const { id } = useParams(); // URL'den gelen ID (Örn: "1001")
    const navigate = useNavigate();
    const [isAuthorized, setIsAuthorized] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem('token');

        // 1. Token yoksa Login'e at
        if (!token) {
            navigate('/');
            return;
        }

        try {
            const decodedToken = jwtDecode(token);
            const loggedInUserId = decodedToken.sid; // Token'daki gerçek ID

            // 2. KİMLİK KONTROLÜ (GÜVENLİK DUVARI)
            // URL'deki ID ile Token'daki ID eşleşiyor mu?
            // (String karşılaştırması yapmak güvenlidir)
            if (loggedInUserId.toString() !== id.toString()) {
                alert("Erişim Engellendi! Kendi sayfanıza yönlendiriliyorsunuz.");
                
                // Kullanıcıyı zorla kendi ID'sinin olduğu sayfaya at
                navigate(`/home/${loggedInUserId}`);
            } else {
                // Her şey yolunda, içeri al
                setIsAuthorized(true);
            }

        } catch (error) {
            console.error("Token hatası:", error);
            localStorage.removeItem('token');
            navigate('/');
        }

    }, [id, navigate]);

    // Yetki kontrolü bitene kadar bekle (Loading veya boş div)
    if (!isAuthorized) {
        return <div>Yetki kontrolü yapılıyor...</div>;
    }

    // Yetki tamamsa Dashboard'u göster
    // Dashboard'a logout fonksiyonunu prop olarak geçiyoruz
    return (
        <div>
            {/* Dashboard bileşenini buraya çağırıyoruz */}
            {/* id'yi de prop olarak gönderebiliriz ama Dashboard zaten token'dan okumalı */}
            <Dashboard onLogout={() => {
                localStorage.removeItem('token');
                navigate('/');
            }} />
        </div>
    );
}