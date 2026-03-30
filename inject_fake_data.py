import sqlite3
import random
from datetime import datetime, timedelta
import os

DB_PATH = os.path.join("data", "weather.db")

def inject_fake_data():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Get all unique cities
    cursor.execute("SELECT DISTINCT city FROM daily_weather")
    cities = [row[0] for row in cursor.fetchall()]
    
    if not cities:
        print("No cities found in database. Run collect_data.py first.")
        conn.close()
        return

    today = datetime.now()
    records_added = 0
    
    for city in cities:
        # We'll go back 30 days
        for i in range(1, 31):
            date_str = (today - timedelta(days=i)).strftime('%Y-%m-%d')
            
            # Check if record already exists
            cursor.execute("SELECT 1 FROM daily_weather WHERE city = ? AND date = ?", (city, date_str))
            if not cursor.fetchone():
                temp_max = round(random.uniform(25.0, 42.0), 2)
                temp_min = round(random.uniform(15.0, temp_max - 2.0), 2)
                condition = random.choice(["Clear", "Rain", "Clouds", "Haze"])
                
                cursor.execute(
                    '''INSERT INTO daily_weather (city, date, temp_max, temp_min, condition) 
                       VALUES (?, ?, ?, ?, ?)''',
                    (city, date_str, temp_max, temp_min, condition)
                )
                records_added += 1
                
    conn.commit()
    conn.close()
    print(f"Successfully injected {records_added} fake historical records across {len(cities)} cities.")

if __name__ == "__main__":
    inject_fake_data()
