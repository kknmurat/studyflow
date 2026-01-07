import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './App.css';

export default function AdminDashboard() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState(1);
    const [stats, setStats] = useState({ total_students: 0, active_reservations: 0, today_reservations: 0, total_resources: 0 });
    const [inactiveStudents, setInactiveStudents] = useState([]);

    // Veri Listeleri
    const [reservations, setReservations] = useState([]);
    const [students, setStudents] = useState([]);
    const [allResources, setAllResources] = useState([]);

    // Formlar
    const [newResource, setNewResource] = useState({ library_id: 1, resource_type: "ROOM", resource_no: "" });
    const [newStudent, setNewStudent] = useState({ fname: "", lname: "", phone: "", email: "", password: "", bdate: "" });

    // düzenleme modu için state
    const [editingId, setEditingId] = useState(null); // null ise ekleme modu, doluysa düzenleme

    const API_URL = "http://localhost:8000";
    const token = localStorage.getItem('token');

    // Çıkış
    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('current_student_id');
        navigate('/');
    };

    // --- API ÇAĞRILARI ---
    const fetchStats = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/stats`, { headers: { 'Authorization': `Bearer ${token}` } });
            setStats(res.data);
        } catch (err) { console.error(err); }
    };

    const fetchReservations = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/reservations`, { headers: { 'Authorization': `Bearer ${token}` } });
            setReservations(res.data);
        } catch (err) { console.error(err); }
    };

    const fetchStudents = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/students`, { headers: { 'Authorization': `Bearer ${token}` } });
            setStudents(res.data);
        } catch (err) { console.error(err); }
    };

    const fetchAllResources = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/resources`, { headers: { 'Authorization': `Bearer ${token}` } });
            setAllResources(res.data);
        } catch (err) { console.error(err); }
    };
    const fetchInactiveStudents = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/reports/inactive-students`, { headers: { 'Authorization': `Bearer ${token}` } });
            setInactiveStudents(res.data || []);
        } catch (err) {
            console.error("Pasif öğrenciler yüklenirken hata:", err);
            setInactiveStudents([]); // Hata durumunda boş liste göster
            // Hata mesajını kullanıcıya göstermek isterseniz:
            // alert("Pasif öğrenciler yüklenirken bir hata oluştu: " + (err.response?.data?.detail || err.message));
        }
    };
    // --- İŞLEMLER ---

    // kaynak ekle
    const handleAddResource = async (e) => {
        e.preventDefault();
        try {
            await axios.post(`${API_URL}/resources`, newResource, { headers: { 'Authorization': `Bearer ${token}` } });
            alert("Kaynak başarıyla eklendi!");
            setNewResource({ ...newResource, resource_no: "" });
            fetchAllResources();
            fetchStats();
        } catch (error) {
            alert("Hata: " + (error.response?.data?.detail || "Ekleme başarısız."));
        }
    };
    // kaynak sil
    const handleDeleteResource = async (id) => {
        if (!window.confirm("Bu odayı/masayı silmek istediğinize emin misiniz?")) return;
        try {
            await axios.delete(`${API_URL}/resources/${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
            alert("Kaynak silindi.");
            fetchAllResources();
            fetchStats();
        } catch (error) {
            alert("Hata: " + error.response?.data?.detail);
        }
    };
    // rezervasyon sil
    const handleDeleteReservation = async (rid) => {
        if (!window.confirm("Bu rezervasyonu iptal etmek istediğinize emin misiniz?")) return;
        try {
            await axios.delete(`${API_URL}/admin/reservations/${rid}`, { headers: { 'Authorization': `Bearer ${token}` } });
            alert("Rezervasyon iptal edildi.");
            fetchReservations();
            fetchStats();
        } catch (error) {
            alert("Hata: " + error.response?.data?.detail);
        }
    };

    // öğrenci ekle/güncelle
    const handleStudentSubmit = async (e) => {
        e.preventDefault();
        const payload = { ...newStudent, bdate: newStudent.bdate === "" ? null : newStudent.bdate };

        // Eğer düzenleme modundaysa put isteği
        if (editingId) {
            try {
                await axios.put(`${API_URL}/admin/students/${editingId}`, payload, { headers: { 'Authorization': `Bearer ${token}` } });
                alert("Öğrenci bilgileri güncellendi!");
                resetStudentForm(); // formu temizle ve ekleme moduna dön
                fetchStudents();
            } catch (error) {
                console.error(error);
                alert("Hata: " + (error.response?.data?.detail || "Güncelleme başarısız."));
            }
        }
        // ekleme modundaysa post isteği
        else {
            try {
                await axios.post(`${API_URL}/admin/students`, payload, { headers: { 'Authorization': `Bearer ${token}` } });
                alert("Öğrenci başarıyla oluşturuldu!");
                resetStudentForm();
                fetchStudents();
                fetchStats();
            } catch (error) {
                console.error("Hata Detayı:", error.response);
                let errorMsg = "Öğrenci eklenemedi.";
                if (error.response?.data?.detail) {
                    const detail = error.response.data.detail;
                    if (typeof detail === "string") errorMsg = detail;
                    else if (Array.isArray(detail)) errorMsg = detail.map(d => `• ${d.loc[1] || 'Alan'}: ${d.msg}`).join("\n");
                    else errorMsg = JSON.stringify(detail);
                }
                alert("Hata:\n" + errorMsg);
            }
        }
    };

    // öğrenci sil
    const handleDeleteStudent = async (sid) => {
        if (!window.confirm("DİKKAT: Bu öğrenciyi silmek üzeresiniz. Emin misiniz?")) return;
        try {
            await axios.delete(`${API_URL}/admin/students/${sid}`, { headers: { 'Authorization': `Bearer ${token}` } });
            alert("Öğrenci silindi.");
            // Eğer silinen öğrenci o an düzenleniyorsa formu temizle
            if (editingId === sid) resetStudentForm();
            fetchStudents();
            fetchStats();
        } catch (error) {
            alert("Hata: " + error.response?.data?.detail);
        }
    };

    // --- YARDIMCI FONKSİYONLAR ---

    // düzenle butonuna basınca formu doldur
    const handleEditClick = (student) => {
        setEditingId(student.sid);
        setNewStudent({
            fname: student.fname,
            lname: student.lname,
            email: student.email,
            phone: student.phone || "",
            bdate: student.bdate || "",
            password: "" // şifre hashli olduğu için boş bırak
        });
    };

    // formu sıfırla ve ekleme moduna dön
    const resetStudentForm = () => {
        setEditingId(null);
        setNewStudent({ fname: "", lname: "", phone: "", email: "", password: "", bdate: "" });
    };

    useEffect(() => {
        if (activeTab === 1) {
            fetchStats();
        }
        if (activeTab === 2) fetchAllResources();
        if (activeTab === 3) fetchReservations();
        if (activeTab === 4) {
            fetchStudents();
            fetchInactiveStudents();
        }
    }, [activeTab]);

    return (
        <div className="dashboard-container">
            {/* ÜST BAR */}
            <div className="top-bar" style={{ borderBottom: '4px solid #4f46e5' }}>
                <h2 style={{ color: '#4f46e5' }}>🛡️ Yönetici Paneli</h2>
                <button onClick={handleLogout} className="logout-btn">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                        <polyline points="16 17 21 12 16 7"></polyline>
                        <line x1="21" y1="12" x2="9" y2="12"></line>
                    </svg>
                    <span>Çıkış Yap</span>
                </button>
            </div>

            <div className="tabs">
                <button className={activeTab === 1 ? "active" : ""} onClick={() => setActiveTab(1)}>📊 Genel Bakış</button>
                <button className={activeTab === 2 ? "active" : ""} onClick={() => setActiveTab(2)}>🏢 Kaynak Yönetimi</button>
                <button className={activeTab === 3 ? "active" : ""} onClick={() => setActiveTab(3)}>📅 Tüm Rezervasyonlar</button>
                <button className={activeTab === 4 ? "active" : ""} onClick={() => setActiveTab(4)}>👥 Öğrenci Yönetimi</button>
            </div>

            <div className="tab-content">

                {/* --- TAB 1: GENEL BAKIŞ --- */}
                {activeTab === 1 && (

                    <div className="stats-container" style={{ display: 'block' }}> {/* Grid yerine block yaptık ki aşağıya tablo sığsın */}

                        {/* İstatistik Kartları (Yan yana) */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
                            <div className="stat-card">
                                <div className="stat-title">Toplam Öğrenci</div>
                                <div className="stat-value">{stats.total_students}</div>
                                <div className="stat-desc">Sistemdeki kayıtlı kişi</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-title">Aktif Rezervasyon</div>
                                <div className="stat-value highlight">{stats.active_reservations}</div>
                                <div className="stat-desc">Şu an geçerli olan</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-title">Bugünkü İşlem</div>
                                <div className="stat-value">{stats.today_reservations}</div>
                                <div className="stat-desc">Bugün yapılanlar</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-title">Toplam Kaynak</div>
                                <div className="stat-value">{stats.total_resources}</div>
                                <div className="stat-desc">Oda ve Masa sayısı</div>
                            </div>
                        </div>



                    </div>
                )}

                {/* --- TAB 2: KAYNAK YÖNETİMİ --- */}
                {activeTab === 2 && (
                    <div style={{ display: 'flex', gap: '20px', height: 'calc(100vh - 200px)', alignItems: 'flex-start' }}>
                        <div className="report-container" style={{ flex: 2, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
                            <h3>🏢 Mevcut Kaynaklar ({allResources.length})</h3>
                            <div className="table-responsive" style={{ flex: 1, overflowY: 'auto' }}>
                                <table className="report-table">
                                    <thead style={{ position: 'sticky', top: 0, zIndex: 5, backgroundColor: '#f8f9fa' }}>
                                        <tr><th>Kütüphane</th><th>Tür</th><th>İsim/No</th><th>İşlem</th></tr>
                                    </thead>
                                    <tbody>
                                        {allResources.map((res) => (
                                            <tr key={res.id}>
                                                <td>{res.library_name}</td>
                                                <td><span className={`status-badge`} style={{ backgroundColor: res.resource_type === 'ROOM' ? '#e0f2fe' : '#f3e8ff', color: '#333' }}>{res.resource_type === 'ROOM' ? 'Oda' : 'Masa'}</span></td>
                                                <td style={{ fontWeight: 'bold' }}>{res.resource_no}</td>
                                                <td>
                                                    <button className="btn-cancel-small" onClick={() => handleDeleteResource(res.id)} style={{ backgroundColor: '#ef4444' }}>Sil</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="report-container" style={{ flex: 1, height: 'fit-content', minWidth: '300px' }}>
                            <h3>➕ Yeni Kaynak Ekle</h3>
                            <form onSubmit={handleAddResource} className="auth-form" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                <div className="input-group"><label>Kütüphane Seçin</label><select className="custom-select" value={newResource.library_id} onChange={(e) => setNewResource({ ...newResource, library_id: e.target.value })}><option value={1}>Davutpaşa Kütüphanesi</option><option value={2}>Yıldız Kütüphanesi</option></select></div>
                                <div className="input-group"><label>Kaynak Türü</label><select className="custom-select" value={newResource.resource_type} onChange={(e) => setNewResource({ ...newResource, resource_type: e.target.value })}><option value="ROOM">Oda (Toplantı/Grup)</option><option value="DESK">Masa (Bireysel)</option></select></div>
                                <div className="input-group"><label>Numara / İsim</label><input type="text" value={newResource.resource_no} onChange={(e) => setNewResource({ ...newResource, resource_no: e.target.value })} required placeholder="Örn: 101" /></div>
                                <button className="primary-btn" style={{ marginTop: '10px' }}>Sisteme Ekle</button>
                            </form>
                        </div>
                    </div>
                )}

                {/* --- TAB 3: TÜM REZERVASYONLAR --- */}
                {activeTab === 3 && (
                    <div className="report-container">
                        <h3>Sistemdeki Son 100 Rezervasyon</h3>
                        <div className="table-responsive">
                            <table className="report-table">
                                <thead>
                                    <tr><th>Öğrenci</th><th>Kütüphane</th><th>Yer</th><th>Tarih / Saat</th><th>Durum</th><th>Telefon</th><th>İşlem</th></tr>
                                </thead>
                                <tbody>
                                    {reservations.map((res) => {
                                        const [y, m, d] = res.reservation_date.split('-').map(Number);
                                        const [h, min] = res.slot_time.split(':').map(Number);
                                        const resDateTime = new Date(y, m - 1, d, h, min);
                                        const now = new Date();
                                        const isPast = resDateTime < now;
                                        const isCancelled = res.status === 'CANCELLED';
                                        let badgeLabel = 'Aktif'; let badgeClass = 'status-active';
                                        if (isCancelled) { badgeLabel = 'İptal'; badgeClass = 'status-cancelled'; }
                                        else if (isPast) { badgeLabel = 'Tamamlandı'; badgeClass = 'status-completed'; }
                                        return (
                                            <tr key={res.rid} style={{ opacity: isCancelled ? 0.5 : 1 }}>
                                                <td><div style={{ fontWeight: 'bold' }}>{res.fname} {res.lname}</div></td>
                                                <td>{res.library_name}</td>
                                                <td>{res.resource_type === 'ROOM' ? 'Oda' : 'Masa'} {res.resource_no}</td>
                                                <td>{res.reservation_date} <br /><span style={{ fontSize: '0.85rem', color: '#666' }}>{res.slot_time}</span></td>
                                                <td><span className={`status-badge ${badgeClass}`}>{badgeLabel}</span></td>
                                                <td>{res.phone || '-'}</td>
                                                <td>
                                                    {!isCancelled && !isPast && (
                                                        <button className="btn-cancel-small" onClick={() => handleDeleteReservation(res.rid)} style={{ backgroundColor: '#dc2626' }}>Sil / İptal</button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* --- TAB 4: ÖĞRENCİ YÖNETİMİ --- */}
                {activeTab === 4 && (
                    <div style={{ display: 'flex', gap: '20px', height: 'calc(100vh - 200px)', alignItems: 'flex-start' }}>
                        <div className="report-container" style={{ flex: 2, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
                            <h3>👥 Kayıtlı Öğrenciler ({students.length})</h3>
                            <div className="table-responsive" style={{ flex: 1, overflowY: 'auto' }}>
                                <table className="report-table">
                                    <thead style={{ position: 'sticky', top: 0, zIndex: 5, backgroundColor: '#f8f9fa' }}>
                                        <tr><th>ID</th><th>Ad Soyad</th><th>E-Posta</th><th>Telefon</th><th>İşlem</th></tr>
                                    </thead>
                                    <tbody>
                                        {students.map((std) => (
                                            <tr key={std.sid} style={{ backgroundColor: editingId === std.sid ? '#eff6ff' : 'transparent' }}>
                                                <td style={{ color: '#4f46e5', fontWeight: 'bold' }}>#{std.sid}</td>
                                                <td>{std.fname} {std.lname}</td>
                                                <td>{std.email}</td>
                                                <td>{std.phone}</td>
                                                <td>
                                                    {/* BUTON GRUBU: DÜZENLE VE SİL */}
                                                    <div style={{ display: 'flex', gap: '5px' }}>
                                                        <button
                                                            className="btn-cancel-small"
                                                            style={{ backgroundColor: '#3b82f6', fontSize: '0.8rem' }}
                                                            onClick={() => handleEditClick(std)}
                                                        >
                                                            Düzenle
                                                        </button>
                                                        <button
                                                            className="btn-cancel-small"
                                                            style={{ backgroundColor: '#ef4444', fontSize: '0.8rem' }}
                                                            onClick={() => handleDeleteStudent(std.sid)}
                                                        >
                                                            Sil
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* PASİF ÖĞRENCİLER BÖLÜMÜ */}
                            <div style={{ marginTop: '20px', paddingTop: '15px', borderTop: '2px dashed #eee' }}>
                                <h3 style={{ color: '#dc2626', fontSize: '1.1rem' }}>💤 Pasif Öğrenciler (Hiç Rezervasyon Yapmamış)</h3>
                                <div className="table-responsive" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                    <table className="report-table">
                                        <thead>
                                            <tr>
                                                <th>ID</th>
                                                <th>Ad Soyad</th>
                                                <th>E-Posta</th>
                                                <th>Telefon</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {inactiveStudents.length > 0 ? (
                                                inactiveStudents.map((std) => (
                                                    <tr key={std.sid}>
                                                        <td>#{std.sid}</td>
                                                        <td>{std.fname} {std.lname}</td>
                                                        <td>{std.email}</td>
                                                        <td>{std.phone}</td>
                                                    </tr>
                                                ))
                                            ) : (
                                                <tr><td colSpan="4" style={{ textAlign: 'center' }}>Tüm öğrenciler aktif! 🎉</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* SAĞ TARAF: FORM (DİNAMİK OLARAK DEĞİŞECEK) */}
                        <div className="report-container" style={{ flex: 1, height: 'fit-content', minWidth: '300px', border: editingId ? '2px solid #3b82f6' : '1px solid #ddd' }}>
                            {/* Başlık Duruma Göre Değişir */}
                            <h3>{editingId ? "✏️ Öğrenci Düzenle" : "➕ Yeni Öğrenci Ekle"}</h3>

                            <form onSubmit={handleStudentSubmit} className="auth-form" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <div className="input-group"><label>Ad</label><input type="text" value={newStudent.fname} onChange={(e) => setNewStudent({ ...newStudent, fname: e.target.value })} required /></div>
                                <div className="input-group"><label>Soyad</label><input type="text" value={newStudent.lname} onChange={(e) => setNewStudent({ ...newStudent, lname: e.target.value })} required /></div>
                                <div className="input-group"><label>E-Posta</label><input type="email" value={newStudent.email} onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })} required /></div>
                                <div className="input-group"><label>Telefon</label><input type="tel" value={newStudent.phone} onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })} required /></div>
                                <div className="input-group"><label>Doğum Tarihi</label><input type="date" value={newStudent.bdate || ""} onChange={(e) => setNewStudent({ ...newStudent, bdate: e.target.value })} required /></div>

                                {/* Şifre Alanı: Düzenlerken Opsiyonel */}
                                <div className="input-group">
                                    <label>Şifre {editingId && <span style={{ fontSize: '0.8rem', color: '#666' }}>(Boş bırakırsanız değişmez)</span>}</label>
                                    <input
                                        type="password"
                                        value={newStudent.password}
                                        onChange={(e) => setNewStudent({ ...newStudent, password: e.target.value })}
                                        required={!editingId} // Sadece yeni eklerken zorunlu
                                        placeholder={editingId ? "Yeni şifre (opsiyonel)" : ""}
                                    />
                                </div>

                                {/* Butonlar */}
                                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                    <button className="primary-btn" style={{ flex: 1 }}>
                                        {editingId ? "Güncelle" : "Öğrenci Oluştur"}
                                    </button>

                                    {/* Düzenleme modundaysak İptal butonu göster */}
                                    {editingId && (
                                        <button type="button" onClick={resetStudentForm} className="btn-cancel-small" style={{ backgroundColor: '#9ca3af', flex: 1, fontSize: '1rem' }}>
                                            İptal
                                        </button>
                                    )}
                                </div>

                            </form>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}