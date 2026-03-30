# AtmosphereAI - Advanced Weather Dashboard

AtmosphereAI is a modern, high-performance weather visualization platform that combines real-time weather tracking, historical data analysis, and AI-powered meteorological assistance. 

## 🚀 Key Features

### 1. Modern UI/UX
- **Full-Width Glassmorphism Design**: A sleek, responsive dashboard built with a premium glass-blur aesthetic.
- **Dynamic Dark Mode**: Seamlessly toggle between Light and Dark themes.
- **Responsive Layout**: Optimized for both desktop and mobile viewing with a grid-based structure.

### 2. Graphical Analysis & Insights
- **Standalone Graph Modal**: A dedicated interface for deep-diving into historical temperature trends using **Chart.js**.
- **Three Visualization Modes**:
  - **All Cities**: Bar chart comparing temperature extremes across all tracked cities for a specific date.
  - **Single City**: Chronological line chart tracking temperature shifts for any selected city.
  - **Compare Cities**: Multi-line comparison tool allowing users to pit up to 50+ cities against each other on a single timeline.
- **Timeline Controls**: 
  - Precision Date Range selection.
  - Modern Date Pickers integrated with **Flatpickr**.
  - **Focus Mode**: A "Zen mode" toggle that hides all controls to maximize the visual rendering area.
  - **Fullscreen Toggle**: View large-scale comparisons in a full-monitor canvas.

### 3. Historical Database Analysis
- **SQLite Integration**: Persistent storage of daily weather records (Max/Min Temp, Conditions, Dates).
- **Data Table Modal**: A clean, sortable view of all past records with the ability to filter by specific cities.
- **Extreme Calculation**: Automatic calculation of high/low extremes for any selected historical set.

### 4. AtmosphereAI Chatbot
- **Gemini-Powered Intelligence**: Integrated AI chatbot providing context-aware weather advice and general assistance.
- **Responsive Interface**: Dedicated chat card with auto-scrolling and glass-styled message bubbles.
- **Smart Fallback**: If an API key is not provided, the system intelligently parses intents like "aqi", "tomorrow", or "yesterday" using fuzzy matching.

### 5. Regional Overview Map
- **Interactive Global Map**: Wind, Temperature, and AQI layers embedded directly via Windy's interactive map interface.

---

## 🏗️ Architecture & Frameworks

### Frontend (User Interface)
- **HTML5 & Semantic HTML**: For structural integrity and SEO.
- **Tailwind CSS**: Custom utility-first styling for the glass-blur theme and responsive grid layout.
- **Vanilla JavaScript**: Core logic for real-time updates, DOM manipulation, and state management.
- **Chart.js**: High-performance library for rendering various data modes.
- **Flatpickr**: Modern date library used for precision timeline filtering.
- **FontAwesome**: Iconic font library.

### Backend (Server Layer)
- **Flask (Python)**: The primary web server handling all routing and dynamic JSON API endpoints.
- **SQLite3**: Lightweight but powerful SQL database for storing climate history.

### External APIs
- **Open-Meteo API**: Primary source for current conditions, hourly forecasts, and AQI data. (No API key required)
- **BigDataCloud API**: Free dynamic reverse geocoding API.
- **Google Gemini API**: Advanced LLM integration for the intelligent AtmosphereAI Chatbot.

### Data Collection Scripts
- **`collect_data.py`** & **`inject_fake_data.py`**: Automated scripts to populate the local `data/weather.db` SQLite database with realistic historical entries.

---

## 🛰️ API Endpoints Used

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/weather` | `GET` | Fetches real-time weather and forecast via Open-Meteo. |
| `/api/chat` | `POST` | Processes user queries through the Gemini AI model or local regex fallback logic. |
| `/api/db/cities` | `GET` | Retrieves a list of cities present in the database. |
| `/api/db/dates` | `GET` | Retrieves all unique recording dates for global comparisons. |
| `/api/db/analysis` | `GET` | Returns full historical history and extremes for a specific city. |
| `/api/db/all_latest` | `GET` | Provides latest (or date-specified) comparison data for all cities. |
| `/api/db/all_history`| `GET` | Optimized payload of all historical records for multi-city comparisons. |

---

## 🛠️ Installation & Setup

1. **Clone the Repository**
   ```bash
   git clone <your-repo-url>
   cd AtmosphereAI
   ```

2. **Install Dependencies**
   ```bash
   pip install flask requests google-generativeai fuzzywuzzy python-Levenshtein
   ```
   *Note: If `python-Levenshtein` requires C++ build tools, you can just install `fuzzywuzzy` without it, though it might be slower.*

3. **Configure API Keys (Optional)**
   - To enable intelligent chatbot responses, Set `GEMINI_API_KEY` as an environment variable in your terminal before running.
     - On Windows PowerShell: `$env:GEMINI_API_KEY="your-api-key"`
     - On Mac/Linux: `export GEMINI_API_KEY="your-api-key"`

4. **Initialize Database**
   ```bash
   python collect_data.py
   ```
   *(Optional)* Run `python inject_fake_data.py` to fill the database with 30 days of mock data for testing.

5. **Run the Application**
   ```bash
   python app.py
   ```
   Access the dashboard at `http://127.0.0.1:5001`.

---

## 👨‍💻 Developed Enhancements
- Restructured entire app into a modern full-width layout with a Glassmorphism theme.
- Implemented persistent Dark Mode.
- Created robust SQLite storage and retrieval layer for historical tracking.
- Built-from-scratch Graph Modal with 3 distinct visualization modes using Chart.js.
- Added Fullscreen, Focus Mode, and Flatpickr date range integration for premium UX.
- Developed intelligent AI-assisted Chatbot logic with robust manual fallbacks.
