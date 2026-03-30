import sqlite3
import requests
import datetime
import os
import time

DB_PATH = os.path.join("data", "weather.db")

CITIES = [
    "Mumbai", "Delhi", "Bengaluru", "Chennai", "Kolkata", "Hyderabad", "Pune", "Ahmedabad", "Jaipur", "Surat",
    "Indore", "Bhopal", "Nagpur", "Nashik", "Aurangabad", "Thane", "Navi Mumbai", "Vadodara", "Rajkot", "Gandhinagar",
    "Udaipur", "Jodhpur", "Kota", "Chandigarh", "Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Dehradun", "Haridwar",
    "Rishikesh", "Noida", "Greater Noida", "Ghaziabad", "Faridabad", "Gurugram", "Meerut", "Agra", "Kanpur", "Lucknow",
    "Prayagraj", "Varanasi", "Patna", "Ranchi", "Jamshedpur", "Dhanbad", "Bhubaneswar", "Cuttack", "Puri", "Rourkela"
]

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS daily_weather (
            city TEXT,
            date TEXT,
            temp_max REAL,
            temp_min REAL,
            condition TEXT,
            PRIMARY KEY (city, date)
        )
    ''')
    conn.commit()
    conn.close()

def fetch_and_store(date_obj=None):
    if date_obj is None:
        date_obj = datetime.date.today() - datetime.timedelta(days=1) # Default to Yesterday if fetching for history
    
    date_str = date_obj.isoformat()
    print(f"Collecting data for {date_str}...")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    for city in CITIES:
        try:
            # Geocode
            geo_url = f"https://geocoding-api.open-meteo.com/v1/search?name={city}&count=1&language=en&format=json"
            geo_res = requests.get(geo_url).json()
            if not geo_res.get('results'):
                print(f"Skipping {city}: details not found")
                continue

            lat = geo_res['results'][0]['latitude']
            lon = geo_res['results'][0]['longitude']
            
            # Fetch Historical/Forecast
            # Open-Meteo allows 'past_days' for forecast endpoint or 'archive' endpoint
            # We want specific date. 
            weather_url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&start_date={date_str}&end_date={date_str}&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto"
            
            res = requests.get(weather_url).json()
            daily = res.get('daily', {})
            
            if not daily or not daily.get('temperature_2m_max'):
                 print(f"No data for {city}")
                 continue
                 
            t_max = daily['temperature_2m_max'][0]
            t_min = daily['temperature_2m_min'][0]
            code = str(daily['weather_code'][0])
            
            c.execute('''
                INSERT OR REPLACE INTO daily_weather (city, date, temp_max, temp_min, condition)
                VALUES (?, ?, ?, ?, ?)
            ''', (city, date_str, t_max, t_min, code))
            
            print(f"Stored {city}: {t_max}/{t_min}")
            
            # Rate limit politeness
            time.sleep(0.2)
            
        except Exception as e:
            print(f"Error {city}: {e}")

    conn.commit()
    conn.close()
    print("Data collection complete.")

if __name__ == "__main__":
    init_db()
    # For demonstration, let's fetch Yesterday's data so the chatbot has something to talk about immediately
    fetch_and_store()
