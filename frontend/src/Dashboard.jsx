import { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

export default function Dashboard({ onLogout }) {
  const [activeTab, setActiveTab] = useState(1); 
  const [selectedLibrary, setSelectedLibrary] = useState("Davutpasa");
  const [selectedType, setSelectedType] = useState("ROOM");
  const [resourceList, setResourceList] = useState([]);
  const [selectedResource, setSelectedResource] = useState(null);
  const [schedule, setSchedule] = useState([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  // --- ÖNERİ SİSTEMİ STATE ---
  const [recommendations, setRecommendations] = useState([]);

  // --- ONAY PENCERESİ İÇİN STATE ---
  const [showModal, setShowModal] = useState(false);
  const [pendingReservation, setPendingReservation] = useState(null);

  // --- RAPORLAMA VE İSTATİSTİK İÇİN STATE ---
  const [myReservations, setMyReservations] = useState([]);
  const [stats, setStats] = useState({
      last_7_days_hours: 0,
      total_reservations: 0,
      upcoming_reservations: 0,
      favorite_library: '-'
  }); 
  const [loadingReport, setLoadingReport] = useState(false);

  // --- PROFİL STATE ---
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Gün Sözlüğü
  const dayTranslations = {
    "Monday": "Pazartesi",
    "Tuesday": "Salı",
    "Wednesday": "Çarşamba",
    "Thursday": "Perşembe",
    "Friday": "Cuma",
    "Saturday": "Cumartesi",
    "Sunday": "Pazar"
  };

  const API_URL = "http://localhost:8000";

  // --- 1. Kaynakları Çek ---
  const fetchResources = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/resources/${selectedLibrary}/${selectedType}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setResourceList(response.data);
      setSelectedResource(null);
      setSchedule([]);
    } catch (error) {
      console.error("Kaynak listesi alınamadı:", error);
    }
  };

  // --- 2. Önerileri Çek ---
  const fetchRecommendations = async () => {
    try {
        const token = localStorage.getItem('token');
        if(!token) {
            console.log("Token yok, öneriler yüklenemiyor");
            setRecommendations([]);
            return;
        }
        const response = await axios.get(`${API_URL}/recommendations`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        console.log("API'den gelen öneriler:", response.data);

        // Backend artık geçmiş saatleri filtreliyor, bu yüzden frontend'de ekstra filtreleme gerekmiyor
        // Ama yine de güvenlik için kontrol edelim
        const now = new Date();
        const filtered = response.data.filter(rec => {
            // Eğer tarih bugün ise ve saat geçmişse filtrele
            if (rec.date) {
                // date artık ISO formatında string (YYYY-MM-DD)
                const recDate = new Date(rec.date);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                recDate.setHours(0, 0, 0, 0);
                
                if (recDate.getTime() === today.getTime()) {
                    // Bugün, saati kontrol et
                    const [h, min] = rec.time.split(':').map(Number);
                    const recTime = new Date();
                    recTime.setHours(h, min, 0, 0);
                    return recTime > now;
                }
            }
            return true; // Bugün değilse veya tarih bilgisi yoksa göster
        });

        console.log("Filtrelenmiş öneriler:", filtered);
        setRecommendations(filtered);
    } catch (error) { 
        console.error("Öneri hatası:", error); 
        setRecommendations([]); // Hata durumunda boş liste
    }
  };

  useEffect(() => {
    fetchResources();
  }, [selectedLibrary, selectedType]);

  // Önerileri sayfa yüklendiğinde ve rezervasyon işlemlerinden sonra çek
  useEffect(() => {
    fetchRecommendations();
  }, []);

  // --- 3. Takvimi Çek ---
  const fetchSchedule = async (resourceId) => {
    if (!resourceId) return;
    setLoadingSchedule(true);
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_URL}/schedule/${resourceId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setSchedule(response.data);
    } catch (error) { console.error("Takvim Hatası:", error); } 
    finally { setLoadingSchedule(false); }
  };

  const handleResourceSelect = (resource) => {
    setSelectedResource(resource);
    fetchSchedule(resource.id);
  };

  const handleSuggestionClick = (rec) => {
      const trDay = dayTranslations[rec.day_name] || rec.day_name;
      alert(`💡 İpucu: ${trDay} günü saat ${rec.time} oldukça sakin görünüyor!\n\nLütfen soldan bir oda seçip takvimde bu saati bulun.`);
  };

  const handleSlotClick = (date, time, status) => {
    if (status === 'FULL') return;
    if (!selectedResource) {
        alert("Lütfen önce bir kaynak seçin.");
        return;
    }
    setPendingReservation({
        date: date,
        time: time,
        resourceName: selectedResource.name,
        resourceId: selectedResource.id
    });
    setShowModal(true);
  };

  const confirmReservation = async () => {
    if (!pendingReservation) return;
    try {
      const token = localStorage.getItem('token');
      const storedId = localStorage.getItem('current_student_id'); 
      const sId = storedId ? parseInt(storedId) : null;
      
      if (!sId) {
        alert("Kullanıcı kimliği bulunamadı! Lütfen çıkış yapıp tekrar girin.");
        return;
      }
      const payload = {
        student_id: sId,
        resource_id: pendingReservation.resourceId,
        reservation_date: pendingReservation.date,
        slot_time: pendingReservation.time
      };
      await axios.post(`${API_URL}/reservations/`, payload, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      alert("✅ Rezervasyon başarıyla oluşturuldu!");
      setShowModal(false);
      setPendingReservation(null);
      fetchSchedule(selectedResource.id); 
      fetchRecommendations();
      fetchStats();
    } catch (error) {
      const msg = error.response?.data?.detail || error.message;
      alert("Hata: " + msg);
      setShowModal(false); 
    }
  };

  const cancelReservation = () => {
    setShowModal(false);
    setPendingReservation(null);
  };

  // --- TAB 2 İŞLEMLERİ ---
  const fetchMyReservations = async () => {
    setLoadingReport(true);
    try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${API_URL}/my-reservations`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        setMyReservations(response.data);
    } catch (error) { console.error(error); } 
    finally { setLoadingReport(false); }
  };

  const fetchStats = async () => {
      try {
          const token = localStorage.getItem('token');
          const response = await axios.get(`${API_URL}/stats`, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          setStats(response.data);
      } catch (error) { console.error(error); }
  };

  useEffect(() => {
    if (activeTab === 2) {
        fetchMyReservations();
        fetchStats(); 
    }
    if (activeTab === 3) fetchProfile();
  }, [activeTab]);

  const handleCancelReservation = async (rid) => {
    if (!window.confirm("Bu rezervasyonu iptal etmek istediğinize emin misiniz?")) return;
    try {
        const token = localStorage.getItem('token');
        await axios.put(`${API_URL}/reservations/${rid}/cancel`, {}, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        alert("✅ Rezervasyon iptal edildi.");
        fetchMyReservations(); 
        fetchStats(); 
        fetchRecommendations();
        setSchedule([]); 
    } catch (error) {
        alert("Hata: " + (error.response?.data?.detail || "İptal edilemedi."));
    }
  };

  const canCancel = (resDate, resTime, status) => {
    if (status !== 'ACTIVE') return false; 
    const [y, m, d] = resDate.split('-').map(Number);
    const [h, min] = resTime.split(':').map(Number);
    const targetDate = new Date(y, m - 1, d, h, min);
    const now = new Date();
    return targetDate > now;
  };

  const fetchProfile = async () => {
      setLoadingProfile(true);
      try {
          const token = localStorage.getItem('token');
          const response = await axios.get(`${API_URL}/profile`, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          setProfile(response.data);
      } catch (error) { console.error("Profil alınamadı", error); } 
      finally { setLoadingProfile(false); }
  };

  return (
    <div className="dashboard-container">
      {/* MODAL */}
      {showModal && pendingReservation && (
        <div className="modal-overlay">
          <div className="modal-box">
            <h3>📝 Rezervasyon Onayı</h3>
            <p>Aşağıdaki rezervasyonu onaylıyor musunuz?</p>
            <div className="modal-details">
              <div>{pendingReservation.resourceName}</div>
              <div>Tarih: {pendingReservation.date}</div>
              <div>Saat: {pendingReservation.time}</div>
            </div>
            <div className="modal-buttons">
              <button className="btn-confirm" onClick={confirmReservation}>✅ Evet, Onayla</button>
              <button className="btn-cancel" onClick={cancelReservation}>❌ Vazgeç</button>
            </div>
          </div>
        </div>
      )}

      {/* --- TOP BAR --- */}
      <div className="top-bar">
        <h2>🎓 Öğrenci Paneli</h2>
        <button onClick={onLogout} className="logout-btn">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>Çıkış Yap</span>
        </button>
      </div>

      <div className="tabs">
        <button className={activeTab === 1 ? "active" : ""} onClick={() => setActiveTab(1)}>📅 Rezervasyon</button>
        <button className={activeTab === 2 ? "active" : ""} onClick={() => setActiveTab(2)}>📊 Çalışma Raporum</button>
        <button className={activeTab === 3 ? "active" : ""} onClick={() => setActiveTab(3)}>👤 Profilim</button>
      </div>

      <div className="tab-content">
        {/* --- TAB 1: REZERVASYON --- */}
        {activeTab === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {/* Hızlı Öneriler Bölümü - Her zaman göster */}
            <div style={{ backgroundColor: '#eef2ff', padding: '12px', borderRadius: '8px', border: '1px solid #c7d2fe', marginBottom: '5px' }}>
                <h4 style={{ margin: '0 0 10px 0', color: '#3730a3', fontSize: '14px', display:'flex', alignItems:'center', gap:'5px' }}>
                     ⚡ En Sakin Saatler (Hızlı Öneriler)
                </h4>
                {recommendations.length > 0 ? (
                    <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '5px' }}>
                        {recommendations.map((rec, idx) => (
                            <div key={idx} onClick={() => handleSuggestionClick(rec)} style={{ minWidth: '100px', backgroundColor: '#fff', border: '1px solid #e0e7ff', borderRadius: '6px', padding: '8px', cursor: 'pointer', textAlign: 'center', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', transition: 'transform 0.1s' }} onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'} onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                                <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>{dayTranslations[rec.day_name] || rec.day_name}</div>
                                <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#4f46e5', margin: '2px 0' }}>{rec.time}</div>
                                <div style={{ fontSize: '10px', color: rec.occupancy === 0 ? '#10b981' : '#f59e0b' }}>{rec.occupancy === 0 ? 'Boş' : `${rec.occupancy} Dolu`}</div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div style={{ padding: '10px', textAlign: 'center', color: '#666', fontSize: '0.9rem' }}>
                        Öneriler yükleniyor veya şu an için öneri bulunmuyor...
                    </div>
                )}
            </div>
            
            <div className="reservation-layout">
              <div className="left-panel">
                <h3>1. Yer Seçimi</h3>
                <div className="filter-group">
                  <label>Kütüphane:</label>
                  <select value={selectedLibrary} onChange={(e) => setSelectedLibrary(e.target.value)}>
                    <option value="Davutpasa">Davutpaşa Kütüphanesi</option>
                    <option value="Yildiz">Yıldız Kütüphanesi</option>
                  </select>
                </div>
                <div className="filter-group">
                  <label>Tür:</label>
                  <div className="radio-group">
                    <label><input type="radio" name="type" value="ROOM" checked={selectedType === "ROOM"} onChange={() => setSelectedType("ROOM")} /> Oda</label>
                    <label><input type="radio" name="type" value="DESK" checked={selectedType === "DESK"} onChange={() => setSelectedType("DESK")} /> Masa</label>
                  </div>
                </div>
                <div className="resource-list">
                  <h4>Müsait Kaynaklar</h4>
                  <div className="scrollable-list-container">
                    <ul>
                      {resourceList.map(res => (
                        <li key={res.id} className={selectedResource?.id === res.id ? "selected" : ""} onClick={() => handleResourceSelect(res)}>{res.name}</li>
                      ))}
                      {resourceList.length === 0 && <li style={{ padding: '15px', color: '#999', textAlign:'center'}}>Kayıt bulunamadı.</li>}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="right-panel">
                <div className="panel-header">
                   <h3>2. Saat Seçimi {selectedResource ? `(${selectedResource.name})` : ""}</h3>
                   {selectedResource && (<button className="refresh-btn" onClick={() => fetchSchedule(selectedResource.id)}>🔄 Yenile</button>)}
                </div>
                {!selectedResource ? ( <div className="placeholder-msg">Lütfen soldan bir oda veya masa seçin.</div> ) : loadingSchedule ? ( <div>Yükleniyor...</div> ) : (
                  <div className="schedule-grid">
                     {schedule.map((dayItem, index) => (
                      <div key={index} className="day-column">
                        <div className="day-header">{dayItem.date}</div>
                        <div className="slots-container">
                          {dayItem.slots.map((slot, sIndex) => {
                            const [y, m, d] = dayItem.date.split('-').map(Number);
                            const [h, min] = slot.time.split(':').map(Number);
                            const slotDate = new Date(y, m - 1, d, h, min);
                            const now = new Date();
                            const isPast = slotDate < now; 

                            // Geçmişse 'empty' veya 'full' sınıfını VERME.
                            // Böylece CSS !important kuralı uygulanmaz, inline stilimiz çalışır.
                            let btnClass = "slot-btn";
                            if (!isPast) {
                                btnClass += (slot.status === 'FULL' ? ' full' : ' empty');
                            }

                            return (
                              <button 
                                key={`${dayItem.date}-${slot.time}`} 
                                className={btnClass} 
                                disabled={isPast || slot.status === 'FULL'} 
                                style={{
                                    backgroundColor: isPast ? '#e5e7eb' : undefined,
                                    color: isPast ? '#9ca3af' : undefined,
                                    cursor: (isPast || slot.status === 'FULL') ? 'not-allowed' : 'pointer',
                                    border: isPast ? '1px solid #d1d5db' : 'none'
                                }}
                                onClick={() => !isPast && handleSlotClick(dayItem.date, slot.time, slot.status)}
                              >
                                {slot.time}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* --- TAB 2: ÇALIŞMA RAPORU --- */}
        {activeTab === 2 && (
            <div className="report-container">
                <h3>📈 Haftalık Özet</h3>
                <div className="stats-container">
                    <div className="stat-card">
                        <div className="stat-title">Son 7 Gün</div>
                        <div className="stat-value">{stats.last_7_days_hours} Saat</div>
                        <div className="stat-desc">Verimli çalışma</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-title">Gelecek</div>
                        <div className="stat-value">{stats.upcoming_reservations}</div>
                        <div className="stat-desc">Planlanmış ders</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-title">Toplam</div>
                        <div className="stat-value">{stats.total_reservations} Saat</div>
                        <div className="stat-desc">Genel toplam</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-title">--</div>
                        <div className="stat-value highlight">{stats.favorite_library}</div>
                        <div className="stat-desc">En çok tercih edilen</div>
                    </div>
                </div>

                <h3>Rezervasyonlarım</h3>
                {loadingReport ? ( <p>Yükleniyor...</p> ) : (
                    <div className="table-responsive">
                        <table className="report-table">
                            <thead>
                                <tr><th>Kütüphane</th><th>Kaynak</th><th>Tarih</th><th>Saat</th><th>Durum</th><th>İşlem</th></tr>
                            </thead>
                            <tbody>
                                {myReservations.length > 0 ? (
                                    myReservations.map((res) => {
                                        const [y, m, d] = res.reservation_date.split('-').map(Number);
                                        const [h, min] = res.slot_time.split(':').map(Number);
                                        const resDateTime = new Date(y, m - 1, d, h, min);
                                        const now = new Date();
                                        
                                        const isPast = resDateTime < now;
                                        const isCancelled = res.status === 'CANCELLED';

                                        let badgeLabel = 'Aktif';
                                        let badgeClass = 'status-active';

                                        if (isCancelled) {
                                            badgeLabel = 'İptal';
                                            badgeClass = 'status-cancelled';
                                        } else if (isPast) {
                                            badgeLabel = 'Tamamlandı';
                                            badgeClass = 'status-completed'; // Gri
                                        }

                                        return (
                                            <tr key={res.rid} className={isCancelled ? 'row-cancelled' : ''}>
                                                <td>{res.library_name}</td>
                                                <td>{res.resource_type === 'ROOM' ? 'Oda' : 'Masa'} {res.resource_no}</td>
                                                <td>{res.reservation_date}</td>
                                                <td>{res.slot_time}</td>
                                                <td>
                                                    <span className={`status-badge ${badgeClass}`}>
                                                        {badgeLabel}
                                                    </span>
                                                </td>
                                                <td>
                                                    {!isPast && !isCancelled && (
                                                        <button className="btn-cancel-small" onClick={() => handleCancelReservation(res.rid)}>İptal Et</button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : ( <tr><td colSpan="6" style={{textAlign:'center', padding:'20px'}}>Henüz hiç rezervasyonunuz yok.</td></tr> )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        )}

        {/* --- TAB 3: PROFİL --- */}
        {activeTab === 3 && (
            <div className="report-container">
                <h3>👤 Kişisel Bilgilerim</h3>
                {loadingProfile ? (
                    <p>Bilgiler yükleniyor...</p>
                ) : profile ? (
                    <div className="stats-container" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                        <div className="stat-card">
                            <div className="stat-title">Ad Soyad</div>
                            <div className="stat-value" style={{fontSize: '1.2rem'}}>{profile.fname} {profile.lname}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">E-Posta</div>
                            <div className="stat-value" style={{fontSize: '1rem'}}>{profile.email}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Telefon</div>
                            <div className="stat-value" style={{fontSize: '1.2rem'}}>{profile.phone || "-"}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-title">Öğrenci No</div>
                            <div className="stat-value" style={{fontSize: '1.5rem', color: '#4f46e5'}}>#{profile.sid}</div>
                        </div>
                    </div>
                ) : ( <p>Profil bilgisi bulunamadı.</p> )}
            </div>
        )}
      </div>
    </div>
  );
}