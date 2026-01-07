import psycopg2
from psycopg2 import pool
from psycopg2.extras import RealDictCursor # sonuçları sözlük (dict) olarak almak için
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

try:
    connection_pool = psycopg2.pool.SimpleConnectionPool(
        1, 10,
        dsn=DATABASE_URL
    )
    if connection_pool:
        print("PostgreSQL bağlantı havuzu başarıyla oluşturuldu.")
except (Exception, psycopg2.DatabaseError) as error:
    print("PostgreSQL bağlantı hatası:", error)

def get_db_cursor():
    conn = connection_pool.getconn()
    try:
        # RealDictCursor kullanılıdı
        # Veriyi (1, "Ahmet") yerine {"id": 1, "fname": "Ahmet"} olarak verir.
        cursor = conn.cursor(cursor_factory=RealDictCursor)
        yield conn, cursor
        conn.commit() # İşlem başarılıysa kaydet
    except Exception as e:
        conn.rollback() # Hata varsa geri al
        raise e
    finally:
        cursor.close() # cursor'ı kapat
        connection_pool.putconn(conn) # Bağlantıyı havuza iade et