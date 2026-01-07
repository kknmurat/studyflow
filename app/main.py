from fastapi import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from . import database, schemas
import psycopg2
from passlib.context import CryptContext
from fastapi import FastAPI, HTTPException, Depends
from jose import JWTError, jwt 
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone
from fastapi.security import OAuth2PasswordBearer
from fastapi.security import OAuth2PasswordRequestForm
from fastapi import status
from apscheduler.schedulers.background import BackgroundScheduler
import os 



load_dotenv()
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM=os.getenv("ALGORITHM")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 60))


app = FastAPI(title="StudyFlow API")



app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


# şifreler hashlenir
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def get_password_hash(password):
    return pwd_context.hash(password)

# şifrenin doğruluğunu kontrol etme
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

# jwt token oluşturma
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire}) # token son kullanma tarihi
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


# tokenin headerda "Authorization: Bearer <token>" formatında geleceğini belirtiyoruz.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

#token kontrolü (Herkes İçin)
def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Oturum geçersiz veya süresi dolmuş.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # token'ı decode et
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        
        user_id: str = payload.get("sid")
        role: str = payload.get("role")
        
        if user_id is None or role is None:
            raise credentials_exception
            
        # token geçerliyse kullanıcı bilgilerini döndür
        return {"id": user_id, "role": role}
        
    except JWTError:
        raise credentials_exception

# sadece admin yetkisi gereken Yerler İçin
def get_current_admin(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(
            status_code=403, # 403 Forbidden: Yasak Bölge
            detail="Bu işlemi yapmak için Yönetici (Admin) yetkisi gerekiyor."
        )
    return current_user

def update_past_reservations():
    conn = None
    try:
        # DÜZELTME YAPILDI: 'pool' değil, 'connection_pool' kullanıyoruz
        conn = database.connection_pool.getconn()
        cursor = conn.cursor()
        
        # SQL Sorgusu (Aynı kalıyor)
        query = """
            UPDATE reservations
            SET status = 'COMPLETED'
            WHERE status = 'ACTIVE'
            AND (
                reservation_date < CURRENT_DATE
                OR 
                (reservation_date = CURRENT_DATE AND slot_time < CURRENT_TIME)
            );
        """
        
        cursor.execute(query)
        updated_count = cursor.rowcount
        conn.commit()
        
        if updated_count > 0:
            print(f"🕒 [Zamanlayıcı] {updated_count} adet geçmiş rezervasyon 'COMPLETED' olarak güncellendi.")
        
        cursor.close()
        
    except Exception as e:
        print(f"[Zamanlayıcı Hatası]: {e}")
        
    finally:
        # BAĞLANTIYI İADE EDERKEN DE DOĞRU İSMİ KULLAN
        if conn:
            database.connection_pool.putconn(conn)

@app.on_event("startup")
def start_scheduler():
    scheduler = BackgroundScheduler()
    
    # Fonksiyonu ekle: 'interval' (aralık), minutes=60 (her saat başı)
    # Test etmek için minutes=1 yapıp deneyebilirsin.
    scheduler.add_job(update_past_reservations, 'interval', minutes=60)
    
    scheduler.start()
    print("✅ Zamanlayıcı başlatıldı (Geçmiş kayıtlar her saat kontrol edilecek).")

    # Uygulama başlar başlamaz bir kere çalışsın ki açılışta temizlesin
    update_past_reservations()



# --- 2. SIGNUP (Kayıt Ol) ENDPOINT ---
@app.post("/signup", response_model=schemas.StudentResponse)
def signup_student(student: schemas.StudentSignup, db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx

    # Adım A: Şifreyi güvenli hale getir (Hashle)
    hashed_password = get_password_hash(student.password)

    try:
        # sql sorgusu hazırlama
        # returning komutu çok önemli kayıt biter bitmez bize oluşan id'yi geri verir.
        # bu sayede tekrar select yapıp id yi aramaya gerek kalmaz.
        query = """
        INSERT INTO students (fname, lname, phone, email, bdate, password_hash)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING sid, fname, lname, phone, email, bdate, register_date;
        """

        # veritabanına ekle
        cursor.execute(query, (
            student.fname,
            student.lname,
            student.phone,
            student.email,
            student.bdate,
            hashed_password 
        ))
        
        # yeni eklenen öğrenciyi al
        new_student = cursor.fetchone()
        
        # database.py içindeki yapı sayesinde işlem bitince otomatik COMMIT edilir.
        return new_student

    except psycopg2.IntegrityError as e:
        # aynı email veya telefon varsa hata fırlatır
        # database.py otomatik rollback yapar.
        error_msg = str(e.pgerror) #pgerror ile hatayı metne çevir
        
        # hangi alanda hata olduğunu kontrol edip döndürmek için
        if "students_email_key" in error_msg:
            raise HTTPException(status_code=400, detail="Bu email adresi zaten sistemde kayıtlı.")
        elif "students_phone_key" in error_msg:
             raise HTTPException(status_code=400, detail="Bu telefon numarası zaten sistemde kayıtlı.")
        elif "phone_check" in error_msg:
             raise HTTPException(status_code=400, detail="Telefon numarası 5 ile başlamalı ve 10 haneli olmalı.")
        else:
            # başka bir veritabanı hatası
            print("DB Hatası:", error_msg) # loglara yaz
            raise HTTPException(status_code=500, detail="Sunucu taraflı bir kayıt hatası oluştu.")
        

@app.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx

    # swagger'da username olarak email kullanıyoruz
    user_email = form_data.username.lower().strip()
    user_password = form_data.password



    # önce students Tablosunda Ara

    cursor.execute("""
        SELECT sid, fname, email, password_hash 
        FROM students 
        WHERE email = %s
    """, (user_email,))
    
    student = cursor.fetchone()

    if student and verify_password(user_password, student['password_hash']):
        access_token = create_access_token(
            data={
                "sid": str(student['sid']),
                "role": "student",
                "name": student['fname']
            }
        )
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "role": "student",
            "name": student["fname"]
            
            
            
            }
    
    # admins tablosunda Ara
    cursor.execute("""
        SELECT id, full_name, email, password_hash 
        FROM admins 
        WHERE email = %s
    """, (user_email,))
    
    admin = cursor.fetchone()

    if admin and verify_password(user_password, admin['password_hash']):
        access_token = create_access_token(
            data={
                "sid": str(admin['id']),
                "role": "admin",
                "name": admin['full_name']
            }
        )
        return {

            "access_token": access_token,
            "token_type": "bearer",
            "role": "admin",
            "name": admin['full_name']
            

            }


    raise HTTPException(status_code=401, detail="Hatalı email veya şifre")


# rezervasyon oluşturma endpoint
@app.post("/reservations/", status_code=201)
def create_reservation(reservation: schemas.ReservationCreate, db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx


    insert_query = """
        INSERT INTO reservations (student_id, resource_id, reservation_date, slot_time, status)
        VALUES (%s, %s, %s, %s::time, 'ACTIVE')
        RETURNING rid;
    """
    
    try:
        cursor.execute(insert_query, (
            reservation.student_id,
            reservation.resource_id,
            reservation.reservation_date,
            reservation.slot_time
        ))
        
        row = cursor.fetchone()
        new_id = row['rid']
        conn.commit()
        
        return {"message": "Rezervasyon başarılı", "rid": new_id}
        
    except Exception as e:
        conn.rollback() # hata olursa işlemi geri al
        error_msg = str(e) #hatyı metne çevr
        
        print(f"Veritabanı Hatası: {error_msg}") # hatayı logda görüntüle


        
        # hünlük limit hatası yakalama
        if "Günlük ODA rezervasyon limitiniz" in error_msg:
            raise HTTPException(
                status_code=400, 
                detail="Günlük ODA rezervasyon limitiniz (3 adet) dolmuştur. Daha fazla saat seçemezsiniz."
            )

        # çakışma hatası yakalama
        elif "Çakışma var" in error_msg:
            raise HTTPException(
                status_code=400, 
                detail="Seçtiğiniz saatte zaten başka bir rezervasyonunuz var."
            )
            
        # 3. Durum: Beklenmedik Hata
        else:
            raise HTTPException(
                status_code=500, 
                detail="Sunucu hatası oluştu. Lütfen tekrar deneyin."
            )


@app.post("/resources", response_model=schemas.ResourceResponse)
def create_resource(
    resource: schemas.ResourceCreate, 
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    
    try:
        query = """
        INSERT INTO resources (library_id, resource_type, resource_no)
        VALUES (%s, %s, %s)
        RETURNING id, library_id, resource_type, resource_no;
        """
        cursor.execute(query, (
            resource.library_id, 
            resource.resource_type, 
            resource.resource_no
        ))
        
        new_resource = cursor.fetchone()
        return new_resource

    except psycopg2.IntegrityError as e:
        conn.rollback()
        error_msg = str(e.pgerror)
        
        # eğer olmayan bir kütüphane idsi girilirse foreign key hatası verir
        if "foreign key constraint" in error_msg:
             raise HTTPException(status_code=400, detail="Belirtilen ID'ye sahip bir kütüphane bulunamadı.")
        # aynı kütüphanede aynı numara varsa örn 1 nolu masadan 2 tane olamaz
        elif "unique constraint" in error_msg or "duplicate key" in error_msg:
             raise HTTPException(status_code=400, detail="Bu kütüphanede bu numaralı kaynak zaten var.")
        else:
            print("DB Hatası:", error_msg)
            raise HTTPException(status_code=500, detail="Kaynak eklenirken veritabanı hatası oluştu.")
        

@app.get("/libraries", response_model=list[schemas.LibraryResponse])
def get_libraries(db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx
    cursor.execute("SELECT * FROM libraries ORDER BY lid;")
    libraries = cursor.fetchall()
    return libraries

@app.get("/resources/{library_name}/{resource_type}")
def get_resources_by_filter(library_name: str, resource_type: str, db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx 


    print(f"Aranan Kütüphane: '{library_name}'")
    print(f"Aranan Tür: '{resource_type}'")


    query = """
        SELECT 
            r.id,
            CONCAT(r.resource_type, ' ', r.resource_no) AS name,
            r.resource_type AS type,
            l.lname AS location
        FROM resources r
        JOIN libraries l ON r.library_id = l.lid
        WHERE 
            unaccent(l.lname) ILIKE unaccent(%s)
            AND 
            r.resource_type::text ILIKE %s
        ORDER BY r.id
    """


    search_library = f"%{library_name}%"
    search_type = f"{resource_type}"

    cursor.execute(query, (search_library, search_type))
    
    resources = cursor.fetchall()
    

    print(f"Bulunan kayıt sayısı: {len(resources)}")
    
    return resources

@app.get("/schedule/{resource_id}")
def get_schedule(resource_id: int, db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx 
    
    
    print(f"Takvim istenen Resource ID: {resource_id}")

    sql_query = """
        WITH date_series AS (
            SELECT CURRENT_DATE + i AS generated_date FROM generate_series(0, 6) i
        ),
        time_series AS (
            SELECT generate_series(8, 23) AS start_hour
        ),
        all_slots AS (
            SELECT d.generated_date, make_time(start_hour, 0, 0) AS slot_time
            FROM date_series d CROSS JOIN time_series
        )
        SELECT 
            s.generated_date::text,
            TO_CHAR(s.slot_time, 'HH24:MI') as slot_time_str,
            CASE 
                -- DÜZELTİLEN SATIR BURASI (r.id -> r.rid)
                WHEN r.rid IS NOT NULL THEN 'FULL' 
                ELSE 'EMPTY' 
            END AS status
        FROM all_slots s
        LEFT JOIN reservations r ON 
            r.resource_id = %(rid)s 
            AND r.reservation_date = s.generated_date 
            AND r.slot_time = s.slot_time 
            AND r.status = 'ACTIVE'
        ORDER BY s.generated_date, s.slot_time;
    """
    
    cursor.execute(sql_query, {'rid': resource_id})
    rows = cursor.fetchall()
    
    schedule_map = {}
    for row in rows:
        d_key = row['generated_date']
        if d_key not in schedule_map:
            schedule_map[d_key] = [] 
        schedule_map[d_key].append({
            "time": row['slot_time_str'],
            "status": row['status']
        })
    
    response_data = []
    for d, slots in schedule_map.items():
        response_data.append({"date": d, "slots": slots})
        
    return response_data


@app.get("/my-reservations")
def get_my_reservations(
    current_user: dict = Depends(get_current_user), # Token'dan kim olduğunu anlıyoruz
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    user_id = current_user["id"] # Token'dan gelen 'sid'


    query = """
        SELECT 
            r.rid, 
            r.reservation_date, 
            TO_CHAR(r.slot_time, 'HH24:MI') as slot_time, 
            r.status,
            res.resource_type, 
            res.resource_no,
            l.lname as library_name
        FROM reservations r
        JOIN resources res ON r.resource_id = res.id
        JOIN libraries l ON res.library_id = l.lid
        WHERE r.student_id = %s
        ORDER BY r.reservation_date DESC, r.slot_time DESC;
    """
    
    cursor.execute(query, (user_id,))
    reservations = cursor.fetchall()
    
    return reservations

@app.put("/reservations/{rid}/cancel")
def cancel_reservation(
    rid: int, 
    current_user: dict = Depends(get_current_user),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    user_id = current_user["id"]

    check_query = """
        SELECT status FROM reservations 
        WHERE rid = %s AND student_id = %s
    """
    cursor.execute(check_query, (rid, user_id))
    record = cursor.fetchone()

    if not record:
        raise HTTPException(status_code=404, detail="Rezervasyon bulunamadı veya size ait değil.")
    
    if record['status'] == 'CANCELLED':
        raise HTTPException(status_code=400, detail="Bu rezervasyon zaten iptal edilmiş.")

    update_query = """
        UPDATE reservations 
        SET status = 'CANCELLED' 
        WHERE rid = %s 
        RETURNING rid;
    """
    cursor.execute(update_query, (rid,))
    updated_row = cursor.fetchone()
    conn.commit()

    if updated_row:
        return {"message": "Rezervasyon başarıyla iptal edildi."}
    else:
        raise HTTPException(status_code=500, detail="İptal işlemi başarısız oldu.")

# Öğrenci paneli için istatistikler
@app.get("/stats")
def get_user_dashboard_stats(
    current_user: dict = Depends(get_current_user),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    user_id = current_user["id"]
    
 
    # o gün dahil son 7 gündeki aktif rezervasyon sayısı geriye dönük 
    query_last_7_days = """
        SELECT COUNT(*) as count 
        FROM reservations 
        WHERE student_id = %s 
          AND status = 'ACTIVE'
          AND reservation_date >= CURRENT_DATE - 7
    """
    cursor.execute(query_last_7_days, (user_id,))
    last_7_days_count = cursor.fetchone()['count']

    #  Toplam rezervasyon sayısı 
    query_total = """
        SELECT COUNT(*) as count 
        FROM reservations 
        WHERE student_id = %s 
          AND status != 'CANCELLED'
    """
    cursor.execute(query_total, (user_id,))
    total_count = cursor.fetchone()['count']


    query_upcoming = """
        SELECT COUNT(*) as count 
        FROM reservations 
        WHERE student_id = %s 
          AND status = 'ACTIVE'
          AND reservation_date >= CURRENT_DATE
    """
    cursor.execute(query_upcoming, (user_id,))
    upcoming_count = cursor.fetchone()['count']

    # en çok tercih edilen kütüphane 
    # Kütüphane isimlerine göre gruplayıp en çok geçeni bul
    query_favorite = """
        SELECT l.lname, COUNT(*) as usage_count
        FROM reservations r
        JOIN resources res ON r.resource_id = res.id
        JOIN libraries l ON res.library_id = l.lid
        WHERE r.student_id = %s AND r.status = 'ACTIVE'
        GROUP BY l.lname
        ORDER BY usage_count DESC
        LIMIT 1
    """
    cursor.execute(query_favorite, (user_id,))
    fav_result = cursor.fetchone()
    
    # Eğer hiç rezervasyonu yoksa  "Henüz Yok" 
    favorite_place = fav_result['lname'] if fav_result else "Henüz Yok"

    return {
        "last_7_days_hours": last_7_days_count,  # her rezervasyon 1 saat olduğu için count = saat
        "total_reservations": total_count,
        "upcoming_reservations": upcoming_count,
        "favorite_library": favorite_place
    }

# Bu endpoint, önümüzdeki 5 gün içindeki en az yoğun (en az rezervasyon yapılmış) saatleri bulur.

@app.get("/recommendations")
def get_recommendations(db_ctx = Depends(database.get_db_cursor)):
    conn, cursor = db_ctx

    # önümüzdeki 5 gün için tüm rezervasyonları çek
    # Sadece 'ACTIVE' rezervasyonları say
    query = """
        SELECT reservation_date, slot_time, COUNT(*) as occupancy
        FROM reservations
        WHERE reservation_date >= CURRENT_DATE 
          AND reservation_date <= CURRENT_DATE + 5
          AND status = 'ACTIVE'
        GROUP BY reservation_date, slot_time
    """
    cursor.execute(query)
    busy_slots = cursor.fetchall()

    # Veritabanı sonucunu hızlı arama yapabilmek için bir Python dict çevir
    # Örnek -> {'2025-10-27_09:00:00': 5 kişi var, ...}
    occupancy_map = {}
    for row in busy_slots:
        # tarih ve saati birleştirip benzersiz anahtar oluştur
        key = f"{row['reservation_date']}_{row['slot_time']}" 
        occupancy_map[key] = row['occupancy']

    # olası tüm saatleri döngüyle oluşturup doluluk kontrolü
    recommendations = []
    
    today = datetime.now().date()
    now = datetime.now()
    
    # Kütüphane Çalışma Saatleri Ayarı 
    start_hour = 8  
    end_hour = 23    
  
    for day_offset in range(5): 
        target_date = today + timedelta(days=day_offset)
        
        # O günün saatlerini tarıyoruz
        for hour in range(start_hour, end_hour):
            # Saati '09:00:00' formatına getiriyoruz (DB formatıyla eşleşmesi için)
            time_str_db = f"{hour:02d}:00:00"
            display_time = f"{hour:02d}:00" # Kullanıcıya göstereceğimiz sade format
            
            # Bugün ise ve saat geçmişse, bu öneriyi atla
            if day_offset == 0:
                rec_datetime = datetime.combine(target_date, datetime.strptime(time_str_db, "%H:%M:%S").time())
                if rec_datetime < now:
                    continue  # Geçmiş saatleri atla
            
            # Anahtarı oluşturup map'te var mı diye bakıyoruz
            key = f"{target_date}_{time_str_db}"
            
            # Eğer map'te varsa o saatteki yoğunluğu al, yoksa 0 (yani bomboş)
            count = occupancy_map.get(key, 0)
            
            recommendations.append({
                "date": target_date.isoformat(),  # ISO formatında string (YYYY-MM-DD)
                "date_str": target_date.strftime("%d.%m.%Y"), # tarih stringi
                "day_name": target_date.strftime("%A"),       # gün ismi (Monday vb.)
                "time": display_time,
                "occupancy": count # o saatte kaç kişi var
            })

    # Önerileri sıralama
    # sıralama önceliği: 1. Doluluk Sayısı (Azdan çoğa), 2. Tarih (Yakından uzağa)
    recommendations.sort(key=lambda x: (x['occupancy'], x['date']))

    print(f"[ÖNERİLER] Toplam {len(recommendations)} öneri oluşturuldu, ilk 5'i döndürülüyor")
    
    # ilk 5 öneriyi döndür
    return recommendations[:5]



@app.get("/profile")
def get_my_profile(
    current_user: dict = Depends(get_current_user), 
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    user_id = current_user["id"]
    
    # Kullanıcının kişisel bilgileri
    query = """
        SELECT sid, fname, lname, email, phone, bdate, register_date 
        FROM students 
        WHERE sid = %s
    """
    cursor.execute(query, (user_id,))
    profile = cursor.fetchone()
    
    if not profile:
        raise HTTPException(status_code=404, detail="Kullanıcı profili bulunamadı.")
        
    return profile


# admin paneli istatistikleri
@app.get("/admin/stats")
def get_admin_stats(
    current_admin: dict = Depends(get_current_admin), # sadece admin
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    
    # toplam öğrenci sayısı
    cursor.execute("SELECT COUNT(*) as count FROM students")
    total_students = cursor.fetchone()['count']
    
    # toplam aktif rezervasyon
    cursor.execute("SELECT COUNT(*) as count FROM reservations WHERE status = 'ACTIVE'")
    active_reservations = cursor.fetchone()['count']
    
    # bugünkü rezervasyon sayısı
    cursor.execute("SELECT COUNT(*) as count FROM reservations WHERE reservation_date = CURRENT_DATE")
    today_reservations = cursor.fetchone()['count']
    
    # toplam masa/oda sayısı
    cursor.execute("SELECT COUNT(*) as count FROM resources")
    total_resources = cursor.fetchone()['count']

    return {
        "total_students": total_students,
        "active_reservations": active_reservations,
        "today_reservations": today_reservations,
        "total_resources": total_resources
    }

# 2. tüm rezervasyonları listele
@app.get("/admin/reservations")
def get_all_reservations(
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    cursor.execute("SELECT * FROM view_admin_reservations ORDER BY reservation_date DESC, slot_time DESC")
    return cursor.fetchall()


# rezervasyon silme (admin)
@app.delete("/admin/reservations/{rid}")
def delete_reservation_admin(
    rid: int,
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    

    query = "UPDATE reservations SET status = 'CANCELLED' WHERE rid = %s RETURNING rid"
    
    cursor.execute(query, (rid,))
    updated_row = cursor.fetchone()
    conn.commit()
    
    if not updated_row:
        raise HTTPException(status_code=404, detail="Rezervasyon bulunamadı.")
        
    return {"message": "Rezervasyon admin tarafından iptal edildi."}


# tüm öğrencileri listele (admin)
@app.get("/admin/students")
def get_all_students_admin(
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
   
    query = "SELECT sid, fname, lname, email, phone, register_date FROM students ORDER BY sid DESC"
    cursor.execute(query)
    return cursor.fetchall()

# öğrenci ekleme (admin)
@app.post("/admin/students")
def add_student_admin(
    student: schemas.StudentSignup, 
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    hashed_password = get_password_hash(student.password)
    
    try:
        query = """
        INSERT INTO students (fname, lname, phone, email, bdate, password_hash)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING sid, fname, lname;
        """
        cursor.execute(query, (
            student.fname, student.lname, student.phone, student.email, student.bdate, hashed_password
        ))
        new_student = cursor.fetchone()
        conn.commit()
        return new_student
    except psycopg2.IntegrityError as e:
        conn.rollback()
        raise HTTPException(status_code=400, detail="Bu email veya telefon zaten kayıtlı.")

# öğrenci silme (admin)
@app.delete("/admin/students/{sid}")
def delete_student_admin(
    sid: int,
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    
    try:
        # Önce öğrencinin aktif rezervasyonu var mı kontrol et
        cursor.execute("SELECT COUNT(*) as count FROM reservations WHERE student_id = %s AND status = 'ACTIVE'", (sid,))
        reservation_count = cursor.fetchone()['count']
        
        if reservation_count > 0:
            raise HTTPException(status_code=400, detail="Öğrencinin aktif rezervasyonu vardır. Önce rezervasyonları iptal ediniz.")
        
        # Öğrenciyi sil
        cursor.execute("DELETE FROM students WHERE sid = %s RETURNING sid", (sid,))
        deleted = cursor.fetchone()
        conn.commit()
        
        if not deleted:
            raise HTTPException(status_code=404, detail="Öğrenci bulunamadı.")
        
        return {"message": "Öğrenci silindi."}
        
    except HTTPException:
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Öğrenci silinirken bir hata oluştu.")



# tüm kaynakları listele (admin)
@app.get("/admin/resources")
def get_all_resources_admin(
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    query = """
        SELECT r.id, r.resource_type, r.resource_no, l.lname as library_name
        FROM resources r
        JOIN libraries l ON r.library_id = l.lid
        ORDER BY r.id DESC
    """
    cursor.execute(query)
    return cursor.fetchall()

# kaynak silme (admin)
@app.delete("/resources/{resource_id}")
def delete_resource_admin(
    resource_id: int,
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    # Önce bu kaynağa ait rezervasyonları sileriz
    cursor.execute("DELETE FROM reservations WHERE resource_id = %s", (resource_id,))
    
    # Sonra kaynağı sil
    cursor.execute("DELETE FROM resources WHERE id = %s RETURNING id", (resource_id,))
    deleted = cursor.fetchone()
    conn.commit()
    
    if not deleted:
        raise HTTPException(status_code=404, detail="Kaynak bulunamadı.")
        
    return {"message": "Kaynak silindi."}

# öğrenci güncelleme (admin)
@app.put("/admin/students/{sid}")
def update_student_admin(
    sid: int,
    student_data: schemas.StudentUpdate,
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx

    # şifre gönderilmiş mi kontrol et boş string veya None değilse
    if student_data.password and len(student_data.password.strip()) > 0:
        # şifre varsa hashle ve güncelle
        hashed_password = get_password_hash(student_data.password)
        query = """
            UPDATE students 
            SET fname=%s, lname=%s, email=%s, phone=%s, bdate=%s, password_hash=%s
            WHERE sid=%s
        """
        params = (student_data.fname, student_data.lname, student_data.email, student_data.phone, student_data.bdate, hashed_password, sid)
    else:
        # şifre yoksa eski şifre kalsın
        query = """
            UPDATE students 
            SET fname=%s, lname=%s, email=%s, phone=%s, bdate=%s
            WHERE sid=%s
        """
        params = (student_data.fname, student_data.lname, student_data.email, student_data.phone, student_data.bdate, sid)

    try:
        cursor.execute(query, params)
        conn.commit()
        return {"message": "Öğrenci bilgileri güncellendi."}
    except psycopg2.IntegrityError:
        conn.rollback()
        raise HTTPException(status_code=400, detail="Bu e-posta veya telefon başka bir öğrenciye ait.")
        
# aktif olmayan öğrencileri listele (admin)
@app.get("/admin/reports/inactive-students")
def get_inactive_students(
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    
    # EXCEPT KULLANIMI:
    # 1. Sorgu: Tüm öğrencilerin ID, Ad, Soyad, Email bilgisi
    # EXCEPT (FARK)
    # 2. Sorgu: Rezervasyon tablosunda kaydı olan öğrencilerin bilgisi
    # NOT: EXCEPT otomatik olarak DISTINCT uygular, ama ikinci sorguda da DISTINCT kullanmak daha net
    query = """
        SELECT sid, fname, lname, email, phone 
        FROM students
        
        EXCEPT
        
        SELECT DISTINCT s.sid, s.fname, s.lname, s.email, s.phone
        FROM students s
        INNER JOIN reservations r ON s.sid = r.student_id
        
        ORDER BY sid
    """
    
    try:
        cursor.execute(query)
        result = cursor.fetchall()
        return result
    except Exception as e:
        print(f"[HATA] Pasif öğrenciler sorgusu başarısız: {e}")
        raise HTTPException(status_code=500, detail="Pasif öğrenciler listelenirken bir hata oluştu.")

@app.get("/admin/search-students")
def search_students_sql(
    q: str, # Arayüzden gelen değer
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    # sp_search_students fonksiyonunu çağırıyoruz
    cursor.execute("SELECT * FROM sp_search_students(%s)", (q,))
    return cursor.fetchall()

@app.get("/admin/top-students")
def get_top_students_sql(
    min_count: int = 2, # Varsayılan olarak en az 2 rezervasyon yapanlar
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    # sp_get_top_students fonksiyonunu çağırıyoruz
    cursor.execute("SELECT * FROM sp_get_top_students(%s)", (min_count,))
    return cursor.fetchall()

@app.get("/admin/student-audit/{sid}")
def get_student_audit_log(
    sid: int,
    current_admin: dict = Depends(get_current_admin),
    db_ctx = Depends(database.get_db_cursor)
):
    conn, cursor = db_ctx
    # sp_student_audit_log fonksiyonunu çağırıyoruz (Cursor içerir)
    cursor.execute("SELECT sp_student_audit_log(%s)", (sid,))
    result = cursor.fetchone()
    # Fonksiyon tek bir text alanı dönüyor
    return {"log": result['sp_student_audit_log'] if result else "Kayıt yok."}
