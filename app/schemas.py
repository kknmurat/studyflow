from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional
from datetime import date, datetime

def turkish_upper(text: str) -> str:
    """
    Türkçe karakterleri doğru şekilde büyük harfe çevirir.
    """
    return (
        text.strip()
            .replace("i", "İ")
            .replace("ı", "I")
            .upper()
    )

# --- ORTAK TEMEL SINIF (BASE) ---
# Hem kayıt olurken hem veri dönerken ortak olan alanlar buradadır.
class StudentBase(BaseModel):
    fname: str = Field(..., min_length=2, description="Ad")
    lname: str = Field(..., min_length=2, description="Soyad")
    phone: str = Field(..., pattern=r"^[5][0-9]{9}", description="5xxxxxxxxx formatında")
    email: EmailStr
    bdate: date 

    @field_validator("fname", "lname", mode="before")
    @classmethod
    def uppercase_name_fields(cls, v):
        if v:
            return turkish_upper(v)
        return v

# --- REQUEST SCHEMAS (İSTEK) ---
# Kullanıcıdan veri alırken kullanılanlar

# Signup işlemi için (Eski adıyla StudentCreate)
# Base'deki her şeyi alır + Şifre ister
class StudentSignup(StudentBase):
    password: str = Field(
        ...,
        min_length=6,
        max_length=14,
        description="Şifre en az 6 karakter olmalı"
    )

# Login işlemi için (Sadece email ve şifre yeterli)
class StudentLogin(BaseModel):
    email: EmailStr
    password: str

# --- RESPONSE SCHEMAS (CEVAP) ---
# Kullanıcıya veri dönerken kullanılanlar (Şifre YOK!)

# Profil bilgisi dönerken (Eski adıyla Student)
# Base'deki her şeyi alır + SID ve Kayıt Tarihi ekler
class StudentResponse(StudentBase):
    sid: int
    register_date: datetime

    # NOT: 'class Config' sildik çünkü artık Raw SQL ile dict dönüyoruz.
    # Pydantic dict verisini otomatik anlar.

# --- KÜTÜPHANE ŞEMALARI ---
class LibraryBase(BaseModel):
    lname: str = Field(..., min_length=3, description="Kütüphane Adı")

class LibraryCreate(LibraryBase):
    pass # Ekstra bir şeye gerek yok, sadece isim yeterli

class LibraryResponse(LibraryBase):
    lid: int
    
    # Not: Raw SQL kullandığımız için Config class'a gerek yok.

# --- KAYNAK (MASA/ODA) ŞEMALARI ---
class ResourceBase(BaseModel):
    resource_type: str = Field(..., pattern="^(DESK|ROOM)$", description="Tür: DESK veya ROOM")
    resource_no: int = Field(..., gt=0, description="Masa veya Oda numarası")

class ResourceCreate(ResourceBase):
    library_id: int # Hangi kütüphaneye ait?

class ResourceResponse(ResourceBase):
    id: int
    library_id: int

# --- REZERVASYON ŞEMALARI ---

class ReservationCreate(BaseModel):
    student_id: int
    resource_id: int
    reservation_date: date
    slot_time: str  # "09:00" gibi string olarak gelecek

# --- schemas.py EN ALTINA EKLE ---

# Öğrenci Güncelleme Şeması (Şifre Opsiyonel)
class StudentUpdate(BaseModel):
    fname: str = Field(..., min_length=2)
    lname: str = Field(..., min_length=2)
    email: EmailStr
    phone: str = Field(..., pattern=r"^[5][0-9]{9}")
    bdate: Optional[date] = None
    password: Optional[str] = None # Eğer boş gelirse şifre değişmez
    
    # İsimleri otomatik büyütmek için validator
    @field_validator("fname", "lname", mode="before")
    @classmethod
    def uppercase_name_fields(cls, v):
        if v:
            return turkish_upper(v)
        return v