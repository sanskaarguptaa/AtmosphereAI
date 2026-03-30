import os
import sqlite3
import datetime
import requests
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

DB_PATH = os.path.join("data", "weather.db")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/weather')
def get_weather():
    city = request.args.get('city')
    lat_arg = request.args.get('lat')
    lon_arg = request.args.get('lon')
    
    try:
        lat, lon, name = None, None, None

        if lat_arg and lon_arg:
            lat = lat_arg
            lon = lon_arg
            # Reverse geocoding to get city name
            try:
                lat = float(lat)
                lon = float(lon)
                print(f"DEBUG: Coordinates received: {lat}, {lon}") # Logging
                
                # Use BigDataCloud's free reverse geocoding API
                rev_geo_url = f"https://api.bigdatacloud.net/data/reverse-geocode-client?latitude={lat}&longitude={lon}&localityLanguage=en"
                rev_geo_res = requests.get(rev_geo_url).json()
                
                name = rev_geo_res.get('city') or rev_geo_res.get('locality') or f"Location ({lat:.2f}, {lon:.2f})"
                
            except Exception as e:
                print(f"Reverse Geo Error: {e}")
                # Fallback if reverse geo fails but coords are valid floats
                name = f"Location"
        elif city:
            # Geocode the city
            geo_url = f"https://geocoding-api.open-meteo.com/v1/search?name={city}&count=1&language=en&format=json"
            geo_res = requests.get(geo_url).json()
            
            if not geo_res.get('results'):
                return jsonify({"error": "City not found"}), 404
            
            result = geo_res['results'][0]
            lat = result['latitude']
            lon = result['longitude']
            name = result['name']
        else:
            return jsonify({"error": "City or Coordinates required"}), 400
        
        # Open-Meteo API call
        weather_url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto"
        weather_res = requests.get(weather_url).json()
        
        if 'error' in weather_res:
             return jsonify(weather_res), 400

        return jsonify({
            "city": name,
            "lat": lat,
            "lon": lon,
            "current": weather_res.get('current', {}),
            "daily": weather_res.get('daily', {})
        })
        
    except Exception as e:
        print(f"Error: {e}") # Debug log
        return jsonify({"error": str(e)}), 500

import google.generativeai as genai
from fuzzywuzzy import process

# Configure Gemini API key from environment variable
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
else:
    print("WARNING: GEMINI_API_KEY environment variable not set. Chatbot will use fallback logic.")

@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.json
    message = data.get('message', '').lower()
    context_city = data.get('contextCity')
    
    # 1. Use Gemini if available for a more intelligent response
    if GEMINI_API_KEY:
        try:
            # Craft a prompt that asks Gemini to identify the location and provide a response
            today_date = datetime.date.today().isoformat()
            prompt = f"""
You are a helpful and friendly weather assistant. Today's date is: {today_date}
The user is currently viewing weather for: {context_city}
The user asked: "{message}"

Please respond naturally to the user's query. 
1. If they ask about the weather in a specific city/location, identify that location.
2. IF they ask about weather for a specific PAST date (e.g., "yesterday", "last week", "on March 10th"), 
   figure out the exact past date in YYYY-MM-DD format based on today's date. 
3. Respond in JSON format with three keys:
   - "response": Your natural language response (if you don't have real data, say you'll check). 
   - "location": The city name, or null if none.
   - "date": The YYYY-MM-DD date if they asked about a specific past date, or null otherwise.

JSON:
"""
            model = genai.GenerativeModel('gemini-1.5-flash')
            response = model.generate_content(prompt)
            
            # Try to parse the JSON output from Gemini
            import json
            import re
            
            # Extract JSON block if Gemini adds markdown formatting
            response_text = response.text
            json_match = re.search(r'```json\s*(.*?)\s*```', response_text, re.DOTALL)
            if json_match:
                json_str = json_match.group(1)
            else:
                json_str = response_text # Try parsing it raw
                
            # If the model returns something that isn't JSON, we'll hit the except block and fall back
            try:
                result = json.loads(json_str)
                bot_response = result.get("response", "I'm not sure how to answer that.")
                found_location = result.get("location")
                found_date = result.get("date")
                
                # Check DB if a past date is requested
                if found_location and str(found_location).strip().lower() != "null" and found_date and str(found_date).strip().lower() != "null":
                    try:
                        conn = get_db_connection()
                        row = conn.execute('SELECT * FROM daily_weather WHERE city COLLATE NOCASE = ? AND date = ?', (str(found_location).strip(), str(found_date).strip())).fetchone()
                        conn.close()
                        if row:
                            bot_response = f"On {found_date} in {found_location.title()}, it was {row['condition']}. Max: {row['temp_max']}°C, Min: {row['temp_min']}°C."
                        else:
                            bot_response = f"I'm sorry, I don't have weather data for {found_location.title()} on {found_date} in my database."
                    except Exception as db_e:
                        print(f"DB Error checking past date: {db_e}")

                # If Gemini found a location, let's verify it and maybe get real data
                if found_location and str(found_location).strip().lower() != "null":
                    # We'll rely on the frontend to fetch the actual current/future weather for this location 
                    # OR we just return the DB response if it was a past date
                    return jsonify({
                        "response": bot_response,
                        "location": str(found_location).strip().title()
                    })
                else:
                    return jsonify({
                        "response": bot_response
                    })
            except json.JSONDecodeError:
                # If Gemini didn't return valid JSON, just return its raw text
                return jsonify({
                    "response": response.text.replace('```json','').replace('```','')
                })
                
        except Exception as e:
            print(f"Gemini API Error: {e}")
            # Fall through to the old logic if Gemini fails
            pass
            
    # --- FALLBACK LOGIC (Fuzzy Matching/Regex) ---
    # 1. Detect City using Fuzzy Matching
    cities = [
        "Mumbai", "Delhi", "Bengaluru", "Chennai", "Kolkata", "Hyderabad", "Pune", "Ahmedabad", "Jaipur", "Surat"
    ]
    
    found_city = None
    best_match = process.extractOne(message, cities)
    if best_match and best_match[1] > 80: 
         found_city = best_match[0]
         
    if not found_city:
        import re
        match = re.search(r'\b(in|at|for)\s+([a-zA-Z\s]+)', message)
        if match:
            potential = match.group(2).strip()
            
            # Clean leading noises
            for prefix in ["tomorrow in ", "today in ", "yesterday in ", "weather in ", "tomorrow at ", "today at "]:
                if potential.lower().startswith(prefix):
                    potential = potential[len(prefix):].strip()

            # Remove trailing words like " on", " yesterday", etc. that regex might capture
            for noise in [" on", " yesterday", " today", " tomorrow", " weather", " aqi", "?", "."]:
                if potential.lower().endswith(noise):
                    potential = potential[:-len(noise)].strip()
                    
            if potential.lower() not in ["tomorrow", "today", "yesterday", "aqi", "weather"]:
                found_city = potential.title() 

    # NEW: Check if the user just typed a short city name (1-3 words) with no keywords
    if not found_city:
        words = set(message.strip().split())
        ignore = {"hello", "hi", "hey", "weather", "aqi", "forecast", "yesterday", "tomorrow", "today", "now", "current", "temp", "how", "what", "is", "the", "in", "at", "for", "please", "tell", "me", "show", "give", "thanks"}
        if 0 < len(words) <= 3 and not (words & ignore):
            found_city = message.title()

    if not found_city:
         if context_city and "location" not in context_city.lower():
             found_city = context_city

    if not found_city:
         return jsonify({"response": "I didn't catch which city you mean. You can say 'in Paris' or 'at Tokyo'."})

    intents = {
        "aqi": ["pollution", "aqi", "air quality", "smoke", "dust", "breathe"],
        "history": ["yesterday", "past", "last", "was"],
        "forecast": ["tomorrow", "future", "will", "next"],
        "current": ["today", "now", "current", "weather", "temp", "how"]
    }
    
    detected_intent = "current" 
    
    if any(word in message for word in intents["aqi"]):
        detected_intent = "aqi"
    elif any(word in message for word in intents["history"]):
        detected_intent = "history"
    elif any(word in message for word in intents["forecast"]):
        detected_intent = "forecast"
        
    if detected_intent == "aqi":
        try:
            geo_url = f"https://geocoding-api.open-meteo.com/v1/search?name={found_city}&count=1&language=en&format=json"
            geo_res = requests.get(geo_url).json()
            lat = geo_res['results'][0]['latitude']
            lon = geo_res['results'][0]['longitude']
            
            aqi_url = f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat}&longitude={lon}&current=european_aqi,pm2_5,pm10"
            aqi_res = requests.get(aqi_url).json()
            
            curr = aqi_res.get('current', {})
            aqi = curr.get('european_aqi', 0)
            pm25 = curr.get('pm2_5', 0)
            
            status = "Good"
            if aqi > 20: status = "Fair"
            if aqi > 40: status = "Moderate"
            if aqi > 60: status = "Poor"
            if aqi > 80: status = "Very Poor"
            if aqi > 100: status = "Extremely Poor"
            
            return jsonify({
                "response": f"Air Quality in {found_city} is {status} (AQI: {aqi}). PM2.5 level is {pm25} µg/m³.",
                "location": found_city
            })
            
        except Exception as e:
            return jsonify({"response": "Sorry, I couldn't get the air quality data right now."})

    elif detected_intent == "history":
        import re
        today = datetime.date.today()
        target_date = today - datetime.timedelta(days=1)
        
        # basic extraction of YYYY-MM-DD
        date_match = re.search(r'(\d{4}-\d{2}-\d{2})', message)
        if date_match:
            date_str = date_match.group(1)
        else:
            date_str = target_date.isoformat()
        
        conn = get_db_connection()
        row = conn.execute('SELECT * FROM daily_weather WHERE city COLLATE NOCASE = ? AND date = ?', (found_city, date_str)).fetchone()
        conn.close()
        
        if row:
             return jsonify({
                "response": f"On {date_str} in {found_city}, it was {row['condition']}. Max: {row['temp_max']}°C, Min: {row['temp_min']}°C.",
                "location": found_city
            })
        else:
             return jsonify({"response": f"I don't have existing records for {date_str} in {found_city}."})
             
    else: 
        try:
            geo_url = f"https://geocoding-api.open-meteo.com/v1/search?name={found_city}&count=1&language=en&format=json"
            geo_res = requests.get(geo_url).json()
            lat = geo_res['results'][0]['latitude']
            lon = geo_res['results'][0]['longitude']
            
            weather_url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto"
            weather_res = requests.get(weather_url).json()
            
            daily = weather_res.get('daily', {})
            
            idx = 1 if detected_intent == "forecast" else 0
            day_label = "Tomorrow" if detected_intent == "forecast" else "Today"
            
            max_t = daily['temperature_2m_max'][idx]
            min_t = daily['temperature_2m_min'][idx]
            rain = daily['precipitation_sum'][idx]
            rain_msg = "Chance of rain." if rain > 0 else "Dry conditions."
            
            return jsonify({
                "response": f"Weather for {found_city} ({day_label}): High {max_t}°C, Low {min_t}°C. {rain_msg}",
                "location": found_city
            })

        except Exception as e:
            print(f"Error: {e}")
            return jsonify({"response": "I couldn't fetch the forecast for that location."})

@app.route('/api/db/cities')
def get_db_cities():
    try:
        conn = get_db_connection()
        rows = conn.execute('SELECT DISTINCT city FROM daily_weather ORDER BY city').fetchall()
        conn.close()
        cities = [row['city'] for row in rows]
        return jsonify({"cities": cities})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/db/analysis')
def get_db_analysis():
    city = request.args.get('city')
    if not city:
        return jsonify({"error": "City required"}), 400
    try:
        conn = get_db_connection()
        rows = conn.execute('SELECT * FROM daily_weather WHERE city COLLATE NOCASE = ? ORDER BY date DESC', (city,)).fetchall()
        conn.close()
        data = [{"date": r['date'], "temp_max": r['temp_max'], "temp_min": r['temp_min'], "condition": r['condition']} for r in rows]
        return jsonify({"city": city, "data": data})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/db/dates')
def get_db_dates():
    try:
        conn = get_db_connection()
        rows = conn.execute('SELECT DISTINCT date FROM daily_weather ORDER BY date DESC').fetchall()
        conn.close()
        dates = [row['date'] for row in rows]
        return jsonify({"dates": dates})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/db/all_latest')
def get_db_all_latest():
    try:
        date_param = request.args.get('date')
        conn = get_db_connection()
        
        target_date = date_param
        if not target_date:
            row = conn.execute('SELECT MAX(date) as max_date FROM daily_weather').fetchone()
            target_date = row['max_date'] if row else None
        
        if not target_date:
            conn.close()
            return jsonify({"data": [], "date": None})
            
        rows = conn.execute('SELECT city, temp_max, temp_min FROM daily_weather WHERE date = ? ORDER BY city', (target_date,)).fetchall()
        conn.close()
        
        data = [{"city": r['city'], "temp_max": r['temp_max'], "temp_min": r['temp_min']} for r in rows]
        return jsonify({"data": data, "date": target_date})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/db/all_history')
def get_db_all_history():
    try:
        conn = get_db_connection()
        rows = conn.execute('SELECT city, date, temp_max, temp_min FROM daily_weather ORDER BY date ASC').fetchall()
        conn.close()
        
        data = {}
        for r in rows:
            c = r['city']
            if c not in data:
                data[c] = []
            data[c].append({"date": r['date'], "temp_max": r['temp_max'], "temp_min": r['temp_min']})
            
        return jsonify({"data": data})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5001)
