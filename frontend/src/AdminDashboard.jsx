import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './App.css';

export default function AdminDashboard() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState(1);
    const [stats, setStats] = useState({ total_students: 0, active_reservations: 0, today_reservations: 0, total_resources: 0 });
    const [inactiveStudents, setInactiveStudents] = useState([]);

    // --- ÖDEV İÇİN YENİ EKLENEN STATE'LER ---
    const [searchQuery, setSearchQuery] = useState(""); // Arama kelimesi
    const [topStudents, setTopStudents] = useState([]); // En aktif öğrenciler (Aggregate)
    const [minResCount, setMinResCount] = useState(2); // Filtre sayısı (Having)
    const [auditLog, setAuditLog] = useState(null); // Cursor rapor metni
    const [showLogModal, setShowLogModal] = useState(false); // Modal kontrolü

    // Veri Listeleri
    const [reservations, setReservations] = useState([]);
    const [students, setStudents] = useState([]);
    const [allResources, setAllResources] = useState([]);

    // Formlar
    const [newResource, setNewResource] = useState({ library_id: 1, resource_type: "ROOM", resource_no: "" });
    const [newStudent, setNewStudent] = useState({ fname: "", lname: "", phone: "", email: "", password: "", bdate: "" });

    // düzenleme modu için state
    const [editingId, setEditingId] = useState(null);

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

    // GÜNCELLENDİ: Arama durumuna göre endpoint değişiyor
    const fetchStudents = async () => {
        try {
            let url = `${API_URL}/admin/students`;
            // Eğer arama kutusu doluysa Arama Fonksiyonunu çağır
            if (searchQuery.trim().length > 0) {
                url = `${API_URL}/admin/search-students?q=${searchQuery}`;
            }
            const res = await axios.get(url, { headers: { 'Authorization': `Bearer ${token}` } });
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
            setInactiveStudents([]);
        }
    };

    // YENİ: En Aktif Öğrencileri Çek (Aggregate & Having)
    const fetchTopStudents = async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/top-students?min_count=${minResCount}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setTopStudents(res.data);
        } catch (err) { console.error(err); }
    };

    // YENİ: Cursor Logunu Çek
    const fetchAuditLog = async (sid) => {
        try {
            const res = await axios.get(`${API_URL}/admin/student-audit/${sid}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            setAuditLog(res.data.log);
            setShowLogModal(true);
        } catch (err) { alert("Log alınamadı."); }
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

        if (editingId) {
            try {
                await axios.put(`${API_URL}/admin/students/${editingId}`, payload, { headers: { 'Authorization': `Bearer ${token}` } });
                alert("Öğrenci bilgileri güncellendi!");
                resetStudentForm();
                fetchStudents();
            } catch (error) {
                console.error(error);
                alert("Hata: " + (error.response?.data?.detail || "Güncelleme başarısız."));
            }
        }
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
                    else if (Array.isArray(detail)) errorMsg = detail.map(d => `• ${d.loc[1] || 'Alan'}: ${d.msg}`).join("\\n");
                    else errorMsg = JSON.stringify(detail);
                }
                alert("Hata:\\n" + errorMsg);
            }
        }
    };

    // öğrenci sil
    const handleDeleteStudent = async (sid) => {
        if (!window.confirm("DİKKAT: Bu öğrenciyi silmek üzeresiniz. Emin misiniz?")) return;
        try {
            await axios.delete(`${API_URL}/admin/students/${sid}`, { headers: { 'Authorization': `Bearer ${token}` } });
            alert("Öğrenci silindi.");
            if (editingId === sid) resetStudentForm();
            fetchStudents();
            fetchStats();
        } catch (error) {
            alert("Hata: " + error.response?.data?.detail);
        }
    };

    // --- YARDIMCI FONKSİYONLAR ---

    const handleEditClick = (student) => {
        setEditingId(student.sid);
        setNewStudent({
            fname: student.fname,
            lname: student.lname,
            email: student.email,
            phone: student.phone || "",
            bdate: student.bdate || "",
            password: ""
        });
    };

    const resetStudentForm = () => {
        setEditingId(null);
        setNewStudent({ fname: "", lname: "", phone: "", email: "", password: "", bdate: "" });
    };

    // Arama inputu için Debounce etkisi
    useEffect(() => {
        if (activeTab === 4) {
            const delayDebounceFn = setTimeout(() => {
                fetchStudents();
            }, 500);
            return () => clearTimeout(delayDebounceFn);
        }
    }, [searchQuery]);

    // Filtre sayısı değişince Top Students güncelle
    useEffect(() => {
        if (activeTab === 1) fetchTopStudents();
    }, [minResCount]);

    useEffect(() => {
        if (activeTab === 1) {
            fetchStats();
            fetchTopStudents();
            fetchInactiveStudents();
        }
        if (activeTab === 2) fetchAllResources();
        if (activeTab === 3) fetchReservations();
        if (activeTab === 4) {
            fetchStudents();
        }
    }, [activeTab]);

    return (
        <div className="dashboard-container">
            {/* --- LOG MODAL (CURSOR İLE GELEN METİN) --- */}
            {showLogModal && (
                <div className="modal-overlay" onClick={() => setShowLogModal(false)}>
                    <div className="modal-box" onClick={e => e.stopPropagation()} style={{ whiteSpace: 'pre-wrap', textAlign: 'left', maxWidth: '600px' }}>
                        <h3>📜 Öğrenci Detaylı Dökümü (Cursor Log)</h3>
                        <div style={{ background: '#f3f4f6', padding: '15px', borderRadius: '5px', maxHeight: '400px', overflowY: 'auto', fontFamily: 'monospace' }}>
                            {auditLog}
                        </div>
                        <div style={{ marginTop: '15px', textAlign: 'right' }}>
                            <button className="primary-btn" onClick={() => setShowLogModal(false)}>Kapat</button>
                        </div>
                    </div>
                </div>
            )}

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
                    <div className="stats-container" style={{ display: 'block' }}>

                        {/* İstatistik Kartları */}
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

                        {/* YENİ: AGGREGATE & HAVING TABLOSU */}
                        <div className="report-container">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                                <h3 style={{ color: '#d97706' }}>En Aktif Öğrenciler</h3>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <label>En az:</label>
                                    <input
                                        type="number"
                                        value={minResCount}
                                        onChange={(e) => setMinResCount(e.target.value)}
                                        style={{ width: '60px', padding: '5px', borderRadius: '5px', border: '1px solid #ddd' }}
                                    />
                                    <span>rezervasyon</span>
                                </div>
                            </div>

                            <div className="table-responsive">
                                <table className="report-table">
                                    <thead><tr><th>Öğrenci</th><th>Toplam Rezervasyon</th></tr></thead>
                                    <tbody>
                                        {topStudents.map((s, idx) => (
                                            <tr key={idx}>
                                                <td>{s.student_name}</td>
                                                <td style={{ fontWeight: 'bold' }}>{s.total_reservations}</td>
                                            </tr>
                                        ))}
                                        {topStudents.length === 0 && <tr><td colSpan="2">Kriterlere uyan öğrenci yok.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* PASİF ÖĞRENCİLER BÖLÜMÜ (TAŞINDI) */}
                        <h3 style={{ color: '#dc2626', fontSize: '1.1rem', marginTop: '30px', paddingTop: '15px', borderTop: '2px dashed #eee' }}>💤 Pasif Öğrenciler (Hiç Rezervasyon Yapmamış)</h3>
                        <div className="report-container">
                            <div className="table-responsive">
                                <table className="report-table">
                                    <thead style={{ position: 'sticky', top: 0, zIndex: 5, backgroundColor: '#f8f9fa' }}>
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

                {/* --- TAB 3: TÜM REZERVASYONLAR (View Kullanır) --- */}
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

                            {/* YENİ: Başlık ve Arama Kutusu */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                <h3>👥 Kayıtlı Öğrenciler ({students.length})</h3>
                                <input
                                    type="text"
                                    placeholder="🔍 İsim ile ara..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    style={{ padding: '8px', borderRadius: '5px', border: '1px solid #ccc', width: '200px' }}
                                />
                            </div>

                            <div className="table-responsive" style={{ flex: 1, overflowY: 'auto', minHeight: '200px', borderBottom: '1px solid #eee' }}>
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
                                                    {/* BUTON GRUBU: LOG, DÜZENLE VE SİL */}
                                                    <div style={{ display: 'flex', gap: '5px' }}>
                                                        {/* YENİ: LOG BUTONU */}
                                                        <button className="btn-cancel-small" style={{ backgroundColor: '#8b5cf6' }} onClick={() => fetchAuditLog(std.sid)}>
                                                            📜 Log
                                                        </button>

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

                        </div>


                        {/* SAĞ TARAF: FORM */}
                        <div className="report-container" style={{ flex: 1, height: 'fit-content', minWidth: '300px', border: editingId ? '2px solid #3b82f6' : '1px solid #ddd' }}>
                            <h3>{editingId ? "✏️ Öğrenci Düzenle" : "➕ Yeni Öğrenci Ekle"}</h3>

                            <form onSubmit={handleStudentSubmit} className="auth-form" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <div className="input-group"><label>Ad</label><input type="text" value={newStudent.fname} onChange={(e) => setNewStudent({ ...newStudent, fname: e.target.value })} required /></div>
                                <div className="input-group"><label>Soyad</label><input type="text" value={newStudent.lname} onChange={(e) => setNewStudent({ ...newStudent, lname: e.target.value })} required /></div>
                                <div className="input-group"><label>E-Posta</label><input type="email" value={newStudent.email} onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })} required /></div>
                                <div className="input-group"><label>Telefon</label><input type="tel" value={newStudent.phone} onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })} required /></div>
                                <div className="input-group"><label>Doğum Tarihi</label><input type="date" value={newStudent.bdate || ""} onChange={(e) => setNewStudent({ ...newStudent, bdate: e.target.value })} required /></div>

                                <div className="input-group">
                                    <label>Şifre {editingId && <span style={{ fontSize: '0.8rem', color: '#666' }}>(Boş bırakırsanız değişmez)</span>}</label>
                                    <input
                                        type="password"
                                        value={newStudent.password}
                                        onChange={(e) => setNewStudent({ ...newStudent, password: e.target.value })}
                                        required={!editingId}
                                        placeholder={editingId ? "Yeni şifre (opsiyonel)" : ""}
                                    />
                                </div>

                                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                    <button className="primary-btn" style={{ flex: 1 }}>
                                        {editingId ? "Güncelle" : "Öğrenci Oluştur"}
                                    </button>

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
        </div >
    );
}