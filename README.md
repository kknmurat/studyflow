# StudyFlow - Library Reservation System

StudyFlow is a comprehensive library seat and study room reservation system designed for university campuses. It enables students to efficiently book resources while providing administrators with powerful tools to manage assets and analyze usage data.

![StudyFlow](https://via.placeholder.com/800x400?text=StudyFlow+Project+Preview)

## About the Project

This project addresses the challenge of fair resource distribution in high-traffic university libraries. It allows students to reserve tables and study rooms under specific logic constraints (e.g., quotas, time limits) and features an "Automatic Scheduler" that manages reservation statuses in real-time.

## Key Features

###For Students
- **Easy Booking:** Seamlessly reserve tables or study rooms across multiple campus libraries (e.g., Davutpaşa, Yıldız).
- **Smart Recommendations:** Uses algorithms to suggest the "Quietest Hours" for the next 5 days based on historical and current occupancy.
- **Dashboard:** View upcoming reservations, remaining quotas, and personal usage statistics.
- **Conflict Prevention:** The system automatically prevents overlapping bookings or rule violations.

### For Administrators
- **Resource Management:** Add or remove libraries, tables, and rooms dynamically.
- **User & Reservation Oversight:** View all active students and reservations; cancel bookings if necessary.
- **Analytics:** Access real-time data on library occupancy, most popular resources, and total daily usage.

### ⚙️ System Features
- **Background Scheduler:** An automated service checks hourly to update past reservations to `COMPLETED` status.
- **Security:** Full JWT-based authentication with encrypted password storage.
- **Data Integrity:** Strict foreign key constraints and transactional operations ensure data consistency.

## System Logic & Business Rules

StudyFlow implements complex real-world logic to ensure fair usage:

- **Operational Hours:** The system accepts reservations between **08:00** and **23:00**.
- **Resource Pools:**
  - Each library (e.g., Davutpaşa, Yıldız) is initialized with **20 tables** and **10 study rooms**.
- **Reservation Slots:** All bookings are made in **1-hour slots**.
- **Usage Limits:**
  - **Tables:** No daily limit. Students can book as many hours as they need, provided the slots are available.
  - **Study Rooms:** Strictly limited to **3 hours per day** per student to prevent monopoly.
- **Concurrency Rules:**
  - A student cannot reserve a table and a room for the same time slot.
  - A student cannot have multiple reservations for the exact same resource and time.
- **Data Constraints:**
  - A library containing resources cannot be deleted.
  - A resource (table/room) with active history cannot be deleted.
  - A student with **Active** reservations cannot be deleted from the system until reservations are cancelled.

## Technology Stack

This project is built using a modern Full-Stack architecture:

### Backend
- **Python & FastAPI:** High-performance, async-ready REST API framework.
- **PostgreSQL:** Primary relational database for robust data integrity.
- **Psycopg2:** Efficient database adapter for Python.
- **APScheduler:** Handles background tasks (auto-completing expired reservations).
- **JWT & Passlib:** Secure token-based authentication and Bcrypt password hashing.

### Frontend
- **React.js:** Component-based UI library.
- **Vite:** Next-generation frontend tooling for fast builds.
- **Axios:** Promise-based HTTP client for API communication.
- **React Router:** For seamless single-page application navigation.

## Installation & Setup

Follow these steps to run the project locally.

### Prerequisites
- Python 3.9+
- Node.js 18+
- PostgreSQL

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/studyflow.git
cd studyflow
```

### 2. Backend Setup
Navigate to the root directory (where `app` folder is located):

```bash
# Create virtual environment
python -m venv .venv
# Activate (Windows)
.venv\Scripts\activate
# Activate (Mac/Linux)
# source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

**Configuration:**
Create a `.env` file in the root directory with your database credentials:
```env
DB_NAME=studyflow
DB_USER=postgres
DB_PASSWORD=yourpassword
DB_HOST=localhost
DB_PORT=5432
SECRET_KEY=your_secret_key_here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

**Database Initialization:**
Create a database named `studyflow` in PostgreSQL. You can verify the tables by checking `database.py` or importing the provided SQL dump if available.

**Run the Server:**
```bash
uvicorn app.main:app --reload
```
The API will run at `http://127.0.0.1:8000`.  
Swagger UI is available at `http://127.0.0.1:8000/docs`.

### 3. Frontend Setup
Open a new terminal and navigate to the `frontend` folder:

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```
The application will usually run at `http://localhost:5173`.

## Usage

1. **Register:** Create a new student account.
2. **Login:** Access your dashboard.
3. **Book:** Select a library (e.g., Davutpaşa), choose a type (Table/Room), and pick a time slot.
4. **Manage:** View your active reservations in the "My Reservations" tab. Cancel if needed.

## 📄 License

This project is licensed under the [MIT License](LICENSE).
