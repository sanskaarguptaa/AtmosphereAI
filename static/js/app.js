// --- Theme Logic ---
const htmlEl = document.documentElement;
const savedTheme = localStorage.getItem('theme');
const systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
if (savedTheme === 'dark' || (!savedTheme && systemDark)) {
    htmlEl.classList.add('dark');
}

document.addEventListener('DOMContentLoaded', () => {
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            htmlEl.classList.toggle('dark');
            const isDark = htmlEl.classList.contains('dark');
            localStorage.setItem('theme', isDark ? 'dark' : 'light');
            
            // Sync Flatpickr theme
            const fpDarkTheme = document.getElementById('flatpickr-dark-theme');
            if (fpDarkTheme) {
                fpDarkTheme.disabled = !isDark;
            }
        });
    }
    
    // Initial sync for Flatpickr theme
    const fpDarkTheme = document.getElementById('flatpickr-dark-theme');
    if (fpDarkTheme) {
        fpDarkTheme.disabled = !htmlEl.classList.contains('dark');
    }
});

const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const locationBtn = document.getElementById('locationBtn');
const weatherCard = document.getElementById('weatherCard');
const loadingScanner = document.getElementById('loadingScanner');
const forecastMini = document.getElementById('forecastMini');

const cityNameEl = document.getElementById('cityName');
const currentDateEl = document.getElementById('currentDate');
const tempEl = document.getElementById('temperature');
const humidityEl = document.getElementById('humidity');
const windSpeedEl = document.getElementById('windSpeed');
const maxTempEl = document.getElementById('maxTemp');
const weatherIconEl = document.getElementById('weatherIcon');

const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const chatMessages = document.getElementById('chatMessages');

// --- Helper Functions ---
function getDayName(dateStr) {
    const date = dateStr ? new Date(dateStr) : new Date();
    return date.toLocaleDateString('en-US', { weekday: 'short' });
}

function getFullDayName() {
    return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

function getWeatherIcon(code) {
    if (code === 0) return '<i class="fa-solid fa-sun"></i>';
    if (code >= 1 && code <= 3) return '<i class="fa-solid fa-cloud-sun"></i>';
    if (code >= 45 && code <= 48) return '<i class="fa-solid fa-smog"></i>';
    if (code >= 51 && code <= 67) return '<i class="fa-solid fa-cloud-rain"></i>';
    if (code >= 71 && code <= 77) return '<i class="fa-solid fa-snowflake"></i>';
    if (code >= 80 && code <= 82) return '<i class="fa-solid fa-cloud-showers-heavy"></i>';
    if (code >= 95) return '<i class="fa-solid fa-bolt"></i>';
    return '<i class="fa-solid fa-cloud"></i>';
}

function toggleLoading(isLoading) {
    if (isLoading) {
        weatherCard.classList.add('hidden');
        weatherCard.classList.remove('flex');
        loadingScanner.classList.remove('hidden');
        loadingScanner.classList.add('flex');
    } else {
        weatherCard.classList.remove('hidden');
        weatherCard.classList.add('flex');
        loadingScanner.classList.add('hidden');
        loadingScanner.classList.remove('flex');
    }
}

// --- API Calls ---

async function fetchWeather(query, isCoords = false) {
    toggleLoading(true);
    try {
        let url = `/api/weather?city=${query}`;
        if (isCoords) {
            url = `/api/weather?lat=${query.lat}&lon=${query.lon}`;
        }

        const response = await fetch(url);
        if (!response.ok) throw new Error('Location not found');
        const data = await response.json();

        updateUI(data);

        // Save to localStorage if valid
        if (data.city && data.city !== "Your Location") {
            localStorage.setItem('lastCity', data.city);
        }

    } catch (error) {
        console.error(error);
        alert('Could not fetch weather data. Please try again.');
    } finally {
        toggleLoading(false);
    }
}

function updateUI(data) {
    cityNameEl.innerText = data.city;
    currentDateEl.innerText = getFullDayName();

    const current = data.current;
    const daily = data.daily;

    tempEl.innerText = Math.round(current.temperature_2m);
    humidityEl.innerText = (current.relative_humidity_2m || '--') + '%';

    // Wind Speed if available
    windSpeedEl.innerText = current.wind_speed_10m ? current.wind_speed_10m + ' km/h' : '-- km/h';

    // Max Temp for today
    if (daily && daily.temperature_2m_max) {
        maxTempEl.innerText = Math.round(daily.temperature_2m_max[0]) + '°';
    }

    weatherIconEl.innerHTML = getWeatherIcon(current.weather_code);

    // Update 7-Day Mini Forecast
    renderForecast(daily);

    // Update Regional Map Center
    if (data.lat && data.lon) {
        currentLat = data.lat;
        currentLon = data.lon;
        const activeOverlay = mapTempBtn.classList.contains('active') ? 'temp' : 'pm2p5';
        updateMapSrc(activeOverlay);
    }
}

function renderForecast(daily) {
    forecastMini.innerHTML = '';
    if (!daily || !daily.time) return;

    // Show up to 7 days
    for (let i = 0; i < Math.min(daily.time.length, 7); i++) {
        const date = daily.time[i];
        const max = Math.round(daily.temperature_2m_max[i]);
        const min = Math.round(daily.temperature_2m_min[i]);
        const code = daily.weather_code[i];

        const div = document.createElement('div');
        div.classList.add('forecast-item');
        div.innerHTML = `
            <span class="day">${i === 0 ? 'Today' : getDayName(date)}</span>
            ${getWeatherIcon(code)}
            <span class="temps">${max}° <span style="font-size:0.8em; opacity:0.7">${min}°</span></span>
        `;
        forecastMini.appendChild(div);
    }
}

// --- Geolocation ---

function useLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                fetchWeather({ lat, lon }, true);
            },
            () => {
                console.error("Geolocation access denied or failed.");
                alert("Location access denied. Please search manually.");
            }
        );
    } else {
        alert("Geolocation is not supported by this browser.");
    }
}

// --- Chat Functions ---

async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;

    addMessage(text, 'user');
    chatInput.value = '';

    // Get current city context
    const currentCity = cityNameEl.innerText;

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: text,
                contextCity: currentCity
            })
        });
        const data = await response.json();
        addMessage(data.response, 'bot');

        // If the backend detected a new location, implicitly search for it
        if (data.location && data.location.toLowerCase() !== currentCity.toLowerCase() && data.location.toLowerCase() !== "your location") {
            // Wait a moment so the user sees the chat message before the UI updates
            setTimeout(() => {
                cityInput.value = data.location;
                fetchWeather(data.location, false); // pass false since it's a name, not coords
            }, 1000);
        }
    } catch (error) {
        addMessage("Sorry, I'm having trouble connecting to the server.", 'bot');
    }
}

function addMessage(text, sender) {
    const div = document.createElement('div');
    div.classList.add('message', sender);
    div.innerText = text;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// --- Event Listeners ---

searchBtn.addEventListener('click', () => fetchWeather(cityInput.value));
locationBtn.addEventListener('click', useLocation);

cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') fetchWeather(cityInput.value);
});

sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

// Chat Suggestion Pills Logic
const suggestionPills = document.querySelectorAll('.suggestion-pill');
suggestionPills.forEach(pill => {
    pill.addEventListener('click', () => {
        const intent = pill.getAttribute('data-intent');
        const currentCity = cityNameEl.innerText;
        let promptText = "";

        if (intent === 'aqi') {
            promptText = `What is the AQI in ${currentCity}?`;
        } else if (intent === 'history') {
            promptText = `What was the weather yesterday in ${currentCity}?`;
        } else if (intent === 'forecast') {
            promptText = `What is the forecast for tomorrow in ${currentCity}?`;
        }

        if (promptText) {
            chatInput.value = promptText;
            sendMessage();
        }
    });
});

// --- Regional Map Logic ---
const windyMap = document.getElementById('windyMap');
const mapTempBtn = document.getElementById('mapTempBtn');
const mapAqiBtn = document.getElementById('mapAqiBtn');

// Default starting coords (Center of India roughly)
let currentLat = 20.593;
let currentLon = 78.962;

function updateMapSrc(overlay) {
    // overlay can be 'temp', 'pm2p5' (for AQI), 'rain', etc.
    windyMap.src = `https://embed.windy.com/embed.html?type=map&location=coordinates&metricRain=mm&metricTemp=°C&metricWind=km/h&zoom=5&overlay=${overlay}&product=ecmwf&level=surface&lat=${currentLat}&lon=${currentLon}&detailLat=${currentLat}&detailLon=${currentLon}&marker=true&message=true`;
}

mapTempBtn.addEventListener('click', () => {
    mapTempBtn.classList.add('active');
    mapAqiBtn.classList.remove('active');
    updateMapSrc('temp');
});

mapAqiBtn.addEventListener('click', () => {
    mapAqiBtn.classList.add('active');
    mapTempBtn.classList.remove('active');
    updateMapSrc('pm2p5'); // 'pm2p5' is Windy's common Air Quality/Particulate overlay
});


// Initial Load
const lastCity = localStorage.getItem('lastCity');
if (lastCity) {
    fetchWeather(lastCity);
    cityInput.value = lastCity;
} else {
    // Try auto location first, if fails default to Mumbai? 
    // Or just default to Mumbai to avoid annoying prompt immediately?
    // Let's default to Mumbai as it's less intrusive, user can click location button.
    fetchWeather('Mumbai');
}

// --- Database Modal Logic ---
const dbModalBtn = document.getElementById('dbModalBtn');
const dbModal = document.getElementById('dbModal');
const closeDbModalBtn = document.getElementById('closeDbModalBtn');
const dbModalBackdrop = document.getElementById('dbModalBackdrop');

const customSelectBtn = document.getElementById('customSelectBtn');
const customSelectText = document.getElementById('customSelectText');
const customSelectList = document.getElementById('customSelectList');
const customSelectItems = document.getElementById('customSelectItems');
const customSelectIcon = document.getElementById('customSelectIcon');

const dbLoader = document.getElementById('dbLoader');
const dbAnalysisContent = document.getElementById('dbAnalysisContent');
const dbEmptyState = document.getElementById('dbEmptyState');

const dbMaxTemp = document.getElementById('dbMaxTemp');
const dbMinTemp = document.getElementById('dbMinTemp');
const dbHistoryList = document.getElementById('dbHistoryList');

let dbCitiesLoaded = false;

function openDbModal() {
    dbModal.classList.remove('opacity-0', 'pointer-events-none');
    if (!dbCitiesLoaded) {
        fetchDbCities();
    }
}

function closeDbModal() {
    dbModal.classList.add('opacity-0', 'pointer-events-none');
}

if (dbModalBtn) dbModalBtn.addEventListener('click', openDbModal);
if (closeDbModalBtn) closeDbModalBtn.addEventListener('click', closeDbModal);
if (dbModalBackdrop) dbModalBackdrop.addEventListener('click', closeDbModal);

// --- Custom Select Dropdown Logic ---
if (customSelectBtn) {
    customSelectBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = customSelectList.classList.contains('hidden');
        if (isHidden) {
            customSelectList.classList.remove('hidden');
            setTimeout(() => {
                customSelectList.classList.remove('opacity-0', '-translate-y-2');
                customSelectIcon.classList.add('rotate-180');
            }, 10);
        } else {
            closeCustomSelect();
        }
    });
}

function closeCustomSelect() {
    if (customSelectList && !customSelectList.classList.contains('hidden')) {
        customSelectList.classList.add('opacity-0', '-translate-y-2');
        customSelectIcon.classList.remove('rotate-180');
        setTimeout(() => {
            customSelectList.classList.add('hidden');
        }, 200);
    }
}

document.addEventListener('click', (e) => {
    if (customSelectBtn && !customSelectBtn.contains(e.target) && !customSelectList.contains(e.target)) {
        closeCustomSelect();
    }
});

async function fetchDbCities() {
    try {
        const response = await fetch('/api/db/cities');
        if (!response.ok) throw new Error('Failed to fetch cities');
        const data = await response.json();
        
        customSelectItems.innerHTML = '';
        if (data.cities && data.cities.length > 0) {
            customSelectText.textContent = 'Select a city...';
            data.cities.forEach(city => {
                const item = document.createElement('div');
                item.className = 'px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-700/50 cursor-pointer text-slate-700 dark:text-slate-200 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 text-sm font-medium';
                item.textContent = city;
                item.addEventListener('click', () => {
                    customSelectText.textContent = city;
                    closeCustomSelect();
                    fetchCityAnalysis(city);
                });
                customSelectItems.appendChild(item);
            });
            dbCitiesLoaded = true;
        } else {
            customSelectText.textContent = 'No recorded data found';
        }
    } catch (error) {
        console.error('Error fetching db cities', error);
        customSelectText.textContent = 'Error loading cities';
    }
}

async function fetchCityAnalysis(city) {
    if (!city) {
        dbEmptyState.classList.remove('hidden');
        dbAnalysisContent.classList.add('hidden');
        dbAnalysisContent.classList.remove('flex');
        dbLoader.classList.add('hidden');
        dbLoader.classList.remove('flex');
        return;
    }

    // Show loader
    dbEmptyState.classList.add('hidden');
    dbAnalysisContent.classList.add('hidden');
    dbAnalysisContent.classList.remove('flex');
    dbLoader.classList.remove('hidden');
    dbLoader.classList.add('flex');

    try {
        const response = await fetch(`/api/db/analysis?city=${encodeURIComponent(city)}`);
        if (!response.ok) throw new Error('Failed to fetch analysis');
        const data = await response.json();

        if (data.data && data.data.length > 0) {
            renderDbAnalysis(data.data);
            dbLoader.classList.add('hidden');
            dbLoader.classList.remove('flex');
            dbAnalysisContent.classList.remove('hidden');
            dbAnalysisContent.classList.add('flex');
        } else {
            dbLoader.classList.add('hidden');
            dbLoader.classList.remove('flex');
            dbEmptyState.classList.remove('hidden');
            dbEmptyState.innerHTML = '<div class="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 text-2xl mb-4 transition-colors"><i class="fa-solid fa-chart-line"></i></div><p class="text-slate-500 font-medium">No data found for this city.</p>';
        }

    } catch (error) {
        console.error('Error fetching analysis', error);
        dbLoader.classList.add('hidden');
        dbLoader.classList.remove('flex');
        dbEmptyState.classList.remove('hidden');
        dbEmptyState.innerHTML = '<p class="text-red-500 font-medium">Error fetching analysis data.</p>';
    }
}

function renderDbAnalysis(records) {
    dbHistoryList.innerHTML = '';
    
    let maxT = -999;
    let minT = 999;

    records.forEach(rec => {
        // Compute extremes
        // Float conversion
        const tMax = parseFloat(rec.temp_max);
        const tMin = parseFloat(rec.temp_min);
        if (tMax > maxT) maxT = tMax;
        if (tMin < minT) minT = tMin;

        const row = document.createElement('div');
        row.className = "flex justify-between items-center bg-white/50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-700/50 transition-colors";
        
        row.innerHTML = `
            <div class="flex items-center gap-4">
                <div class="w-10 h-10 rounded-full bg-blue-100/50 dark:bg-slate-700 flex items-center justify-center text-blue-500 dark:text-blue-400 text-lg transition-colors">
                    ${getWeatherIcon(parseInt(rec.condition))}
                </div>
                <div>
                    <p class="font-bold text-slate-800 dark:text-slate-200 text-sm transition-colors">${rec.date}</p>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wide transition-colors">Condition: ${getWeatherCodeLabel(parseInt(rec.condition))}</p>
                </div>
            </div>
            <div class="text-right">
                <p class="font-bold text-slate-900 dark:text-slate-100 transition-colors">${rec.temp_max}°</p>
                <p class="text-xs text-slate-500 dark:text-slate-400 transition-colors">${rec.temp_min}°</p>
            </div>
        `;
        dbHistoryList.appendChild(row);
    });

    dbMaxTemp.innerText = maxT !== -999 ? `${maxT}°C` : '--°C';
    dbMinTemp.innerText = minT !== 999 ? `${minT}°C` : '--°C';
}

function getWeatherCodeLabel(code) {
    if (code === 0) return 'Clear';
    if (code >= 1 && code <= 3) return 'Cloudy';
    if (code >= 45 && code <= 48) return 'Foggy';
    if (code >= 51 && code <= 67) return 'Rainy';
    if (code >= 71 && code <= 77) return 'Snow';
    if (code >= 80 && code <= 82) return 'Showers';
    if (code >= 95) return 'Storm';
    return 'Unknown';
}

// --- Graph Modal Logic ---
const graphModalBtn = document.getElementById('graphModalBtn');
const graphModal = document.getElementById('graphModal');
const closeGraphModalBtn = document.getElementById('closeGraphModalBtn');
const graphModalBackdrop = document.getElementById('graphModalBackdrop');

const graphAllCitiesBtn = document.getElementById('graphAllCitiesBtn');
const graphSingleCityBtn = document.getElementById('graphSingleCityBtn');
const graphCitySelectWrapper = document.getElementById('graphCitySelectWrapper');

const graphCityBtn = document.getElementById('graphCityBtn');
const graphCityText = document.getElementById('graphCityText');
const graphCityList = document.getElementById('graphCityList');
const graphCityItems = document.getElementById('graphCityItems');
const graphCityIcon = document.getElementById('graphCityIcon');

const graphDateSelectWrapper = document.getElementById('graphDateSelectWrapper');
const graphDateBtn = document.getElementById('graphDateBtn');
const graphDateText = document.getElementById('graphDateText');
const graphDateList = document.getElementById('graphDateList');
const graphDateItems = document.getElementById('graphDateItems');
const graphDateIcon = document.getElementById('graphDateIcon');

const graphCompareCityBtn = document.getElementById('graphCompareCityBtn');
const graphCompareWrapper = document.getElementById('graphCompareWrapper');
const graphCompareBtn = document.getElementById('graphCompareBtn');
const graphCompareText = document.getElementById('graphCompareText');
const graphCompareIcon = document.getElementById('graphCompareIcon');
const graphCompareList = document.getElementById('graphCompareList');
const graphCompareItems = document.getElementById('graphCompareItems');
const graphCompareSelectAll = document.getElementById('graphCompareSelectAll');
const graphCompareCount = document.getElementById('graphCompareCount');
const compareMetricRadios = document.querySelectorAll('input[name="compareMetric"]');
const compareDateStart = document.getElementById('compareDateStart');
const compareDateEnd = document.getElementById('compareDateEnd');

const graphLoader = document.getElementById('graphLoader');
const graphCanvasContainer = document.getElementById('graphCanvasContainer');
const graphModalContent = document.getElementById('graphModalContent');
const fullscreenGraphBtn = document.getElementById('fullscreenGraphBtn');
const focusGraphBtn = document.getElementById('focusGraphBtn');
const graphHeaderTitle = document.getElementById('graphHeaderTitle');
const graphModeToggles = document.getElementById('graphModeToggles');

let weatherChartInstance = null;
let graphCitiesLoaded = false;
let graphDatesLoaded = false;
let compareDataCache = null;
let selectedCompareCities = new Set();
let isGraphFullscreen = false;
let isGraphFocused = false;
let fpStart = null;
let fpEnd = null;
const CHART_COLORS = [
    '#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', 
    '#06b6d4', '#ec4899', '#f97316', '#14b8a6', '#6366f1', 
    '#84cc16', '#a855f7', '#d946ef', '#22c55e', '#0ea5e9'
];

function openGraphModal() {
    graphModal.classList.remove('opacity-0', 'pointer-events-none');
    // Default to All Cities view
    setGraphMode('all');
}

function closeGraphModal() {
    graphModal.classList.add('opacity-0', 'pointer-events-none');
    
    // Reset focus mode safely upon exit
    if (isGraphFocused && focusGraphBtn) {
        focusGraphBtn.click();
    }
}

if (graphModalBtn) graphModalBtn.addEventListener('click', openGraphModal);
if (closeGraphModalBtn) closeGraphModalBtn.addEventListener('click', closeGraphModal);
if (graphModalBackdrop) graphModalBackdrop.addEventListener('click', closeGraphModal);

if (fullscreenGraphBtn) {
    fullscreenGraphBtn.addEventListener('click', () => {
        isGraphFullscreen = !isGraphFullscreen;
        if (isGraphFullscreen) {
            graphModalContent.classList.remove('w-[95%]', 'md:w-[800px]', 'max-h-[90vh]', 'rounded-[2rem]', 'scale-95');
            graphModalContent.classList.add('w-full', 'h-full', 'max-h-screen', 'rounded-none', 'scale-100');
            fullscreenGraphBtn.innerHTML = '<i class="fa-solid fa-compress text-lg"></i>';
        } else {
            graphModalContent.classList.add('w-[95%]', 'md:w-[800px]', 'max-h-[90vh]', 'rounded-[2rem]', 'scale-95');
            graphModalContent.classList.remove('w-full', 'h-full', 'max-h-screen', 'rounded-none', 'scale-100');
            fullscreenGraphBtn.innerHTML = '<i class="fa-solid fa-expand text-lg"></i>';
        }
        
        setTimeout(() => {
            if (weatherChartInstance) weatherChartInstance.resize();
        }, 310);
    });
}

if (focusGraphBtn) {
    focusGraphBtn.addEventListener('click', () => {
        isGraphFocused = !isGraphFocused;
        
        const elementsToToggle = [
            graphHeaderTitle,
            graphModeToggles,
            graphCitySelectWrapper,
            graphDateSelectWrapper,
            graphCompareWrapper
        ];
        
        if (isGraphFocused) {
            focusGraphBtn.classList.add('text-blue-500', 'bg-blue-50', 'dark:bg-blue-900/30');
            focusGraphBtn.classList.remove('text-slate-400');
            
            elementsToToggle.forEach(el => {
                if(el && !el.classList.contains('hidden')) {
                    el.dataset.wasVisible = 'true';
                    el.classList.add('hidden');
                } else if(el) {
                    el.dataset.wasVisible = 'false';
                }
            });
        } else {
            focusGraphBtn.classList.remove('text-blue-500', 'bg-blue-50', 'dark:bg-blue-900/30');
            focusGraphBtn.classList.add('text-slate-400');
            
            elementsToToggle.forEach(el => {
                if(el && el.dataset.wasVisible === 'true') {
                    el.classList.remove('hidden');
                }
            });
        }
        
        setTimeout(() => {
            if (weatherChartInstance) weatherChartInstance.resize();
        }, 50);
    });
}

function setGraphMode(mode) {
    const activeClass = "flex-1 py-2 px-2 md:px-4 rounded-xl text-xs md:text-sm font-bold shadow-sm transition-colors bg-blue-500 text-white border border-blue-600";
    const inactiveClass = "flex-1 py-2 px-2 md:px-4 rounded-xl text-xs md:text-sm font-bold shadow-sm transition-colors bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700";

    // Reset styles
    graphAllCitiesBtn.className = inactiveClass;
    graphSingleCityBtn.className = inactiveClass;
    graphCompareCityBtn.className = inactiveClass;
    graphCitySelectWrapper.classList.add('hidden');
    graphDateSelectWrapper.classList.add('hidden');
    graphCompareWrapper.classList.add('hidden');
    destroyChart(); 

    if (mode === 'all') {
        graphAllCitiesBtn.className = activeClass;
        graphDateSelectWrapper.classList.remove('hidden');
        if (!graphDatesLoaded) {
            fetchGraphDates();
        } else {
            fetchAllCitiesGraph(graphDateText.textContent === 'Latest' ? null : graphDateText.textContent);
        }
    } else if (mode === 'compare') {
        graphCompareCityBtn.className = activeClass;
        graphCompareWrapper.classList.remove('hidden');
        if (!compareDataCache) {
            fetchCompareHistory();
        } else {
            renderCompareGraph();
        }
    } else {
        graphSingleCityBtn.className = activeClass;
        graphCitySelectWrapper.classList.remove('hidden');
        if (!graphCitiesLoaded) {
            fetchGraphCities();
        }
    }
}

if (graphAllCitiesBtn) graphAllCitiesBtn.addEventListener('click', () => setGraphMode('all'));
if (graphSingleCityBtn) graphSingleCityBtn.addEventListener('click', () => setGraphMode('single'));
if (graphCompareCityBtn) graphCompareCityBtn.addEventListener('click', () => setGraphMode('compare'));

// Compare Metric Event Listeners
compareMetricRadios.forEach(radio => radio.addEventListener('change', () => {
    if (graphCompareWrapper && !graphCompareWrapper.classList.contains('hidden')) {
        renderCompareGraph();
    }
}));

// Graph City Dropdown logic
if (graphCityBtn) {
    graphCityBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = graphCityList.classList.contains('hidden');
        if (isHidden) {
            graphCityList.classList.remove('hidden');
            setTimeout(() => {
                graphCityList.classList.remove('opacity-0', '-translate-y-2');
                graphCityIcon.classList.add('rotate-180');
            }, 10);
        } else {
            closeGraphCitySelect();
        }
    });
}

function closeGraphCitySelect() {
    if (graphCityList && !graphCityList.classList.contains('hidden')) {
        graphCityList.classList.add('opacity-0', '-translate-y-2');
        graphCityIcon.classList.remove('rotate-180');
        setTimeout(() => {
            graphCityList.classList.add('hidden');
        }, 200);
    }
}

document.addEventListener('click', (e) => {
    if (graphCityBtn && !graphCityBtn.contains(e.target) && !graphCityList.contains(e.target)) {
        closeGraphCitySelect();
    }
    if (graphDateBtn && !graphDateBtn.contains(e.target) && !graphDateList.contains(e.target)) {
        closeGraphDateSelect();
    }
    if (graphCompareBtn && !graphCompareBtn.contains(e.target) && !graphCompareList.contains(e.target)) {
        closeGraphCompareSelect();
    }
});

// Graph Compare Dropdown logic
if (graphCompareBtn) {
    graphCompareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = graphCompareList.classList.contains('hidden');
        if (isHidden) {
            graphCompareList.classList.remove('hidden');
            setTimeout(() => {
                graphCompareList.classList.remove('opacity-0', '-translate-y-2');
                graphCompareIcon.classList.add('rotate-180');
            }, 10);
        } else {
            closeGraphCompareSelect();
        }
    });
}

function closeGraphCompareSelect() {
    if (graphCompareList && !graphCompareList.classList.contains('hidden')) {
        graphCompareList.classList.add('opacity-0', '-translate-y-2');
        graphCompareIcon.classList.remove('rotate-180');
        setTimeout(() => {
            graphCompareList.classList.add('hidden');
        }, 200);
    }
}

// Compare Date Restrictors via Flatpickr
function applyCompareDateConstraints() {
    if (!fpStart || !fpEnd) return;
    
    const startVal = compareDateStart.value;
    const endVal = compareDateEnd.value;
    
    if (!startVal) return;
    
    const startDate = new Date(startVal);
    const maxEndDate = new Date(startDate);
    maxEndDate.setDate(startDate.getDate() + 9); // Allow 10 days total
    
    const maxEndDateStr = maxEndDate.toISOString().split('T')[0];
    
    // Set Flatpickr dynamic constraints natively
    fpEnd.set('minDate', startVal);
    fpEnd.set('maxDate', maxEndDateStr);
    
    if (endVal < startVal || endVal > maxEndDateStr) {
        fpEnd.setDate(maxEndDateStr);
    }
}

// Removes old native listeners, Flatpickr onChange will handle everything securely.
// Graph Date Dropdown logic
if (graphDateBtn) {
    graphDateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = graphDateList.classList.contains('hidden');
        if (isHidden) {
            graphDateList.classList.remove('hidden');
            setTimeout(() => {
                graphDateList.classList.remove('opacity-0', '-translate-y-2');
                graphDateIcon.classList.add('rotate-180');
            }, 10);
        } else {
            closeGraphDateSelect();
        }
    });
}

function closeGraphDateSelect() {
    if (graphDateList && !graphDateList.classList.contains('hidden')) {
        graphDateList.classList.add('opacity-0', '-translate-y-2');
        graphDateIcon.classList.remove('rotate-180');
        setTimeout(() => {
            graphDateList.classList.add('hidden');
        }, 200);
    }
}

async function fetchGraphDates() {
    try {
        const response = await fetch('/api/db/dates');
        const data = await response.json();
        
        graphDateItems.innerHTML = '';
        if (data.dates && data.dates.length > 0) {
            graphDateText.textContent = data.dates[0]; // Set newest date as default text
            data.dates.forEach(date => {
                const item = document.createElement('div');
                item.className = 'px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-700/50 cursor-pointer text-slate-700 dark:text-slate-200 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 text-sm font-medium';
                item.textContent = date;
                item.addEventListener('click', () => {
                    graphDateText.textContent = date;
                    closeGraphDateSelect();
                    fetchAllCitiesGraph(date);
                });
                graphDateItems.appendChild(item);
            });
            graphDatesLoaded = true;
            // Fetch graph for the newest date immediately
            fetchAllCitiesGraph(data.dates[0]);
        } else {
            graphDateText.textContent = 'No dates found';
            fetchAllCitiesGraph();
        }
    } catch (error) {
        console.error('Error fetching graph dates', error);
        graphDateText.textContent = 'Error';
    }
}

async function fetchGraphCities() {
    try {
        const response = await fetch('/api/db/cities');
        const data = await response.json();
        
        graphCityItems.innerHTML = '';
        if (data.cities && data.cities.length > 0) {
            graphCityText.textContent = 'Select a city...';
            data.cities.forEach(city => {
                const item = document.createElement('div');
                item.className = 'px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-700/50 cursor-pointer text-slate-700 dark:text-slate-200 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 text-sm font-medium';
                item.textContent = city;
                item.addEventListener('click', () => {
                    graphCityText.textContent = city;
                    closeGraphCitySelect();
                    fetchSingleCityGraph(city);
                });
                graphCityItems.appendChild(item);
            });
            graphCitiesLoaded = true;
        } else {
            graphCityText.textContent = 'No recorded data found';
        }
    } catch (error) {
        console.error('Error fetching graph cities', error);
        graphCityText.textContent = 'Error loading cities';
    }
}

async function fetchAllCitiesGraph(date = null) {
    showGraphLoader();
    try {
        const url = date && date !== 'Latest' ? `/api/db/all_latest?date=${encodeURIComponent(date)}` : '/api/db/all_latest';
        const response = await fetch(url);
        const data = await response.json();
        if (data && data.data && data.data.length > 0) {
            const labels = data.data.map(d => d.city);
            const maxTemps = data.data.map(d => parseFloat(d.temp_max));
            const minTemps = data.data.map(d => parseFloat(d.temp_min));
            
            renderChart('bar', labels, [
                { label: 'Max Temp (°C)', data: maxTemps, backgroundColor: '#3b82f6' },
                { label: 'Min Temp (°C)', data: minTemps, backgroundColor: '#6366f1' }
            ], `All Cities Overview (${data.date})`);
        } else {
            destroyChart();
        }
    } catch(err) {
        console.error("Error fetching all cities graph", err);
    }
    hideGraphLoader();
}

async function fetchSingleCityGraph(city) {
    showGraphLoader();
    try {
        const response = await fetch(`/api/db/analysis?city=${encodeURIComponent(city)}`);
        const data = await response.json();
        if (data && data.data && data.data.length > 0) {
            // Reverse so oldest is first
            const records = data.data.slice().reverse(); 
            const labels = records.map(d => d.date);
            const maxTemps = records.map(d => parseFloat(d.temp_max));
            const minTemps = records.map(d => parseFloat(d.temp_min));
            
            renderChart('line', labels, [
                { label: 'Max Temp (°C)', data: maxTemps, borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.1)', fill: true, tension: 0.3 },
                { label: 'Min Temp (°C)', data: minTemps, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true, tension: 0.3 }
            ], `Temperature History for ${city}`);
        } else {
            destroyChart();
        }
    } catch(err) {
        console.error("Error fetching single city graph", err);
    }
    hideGraphLoader();
}

// Graph Comparison Fetching & Rendering Logic
async function fetchCompareHistory() {
    showGraphLoader();
    try {
        const response = await fetch('/api/db/all_history');
        const payload = await response.json();
        
        if (payload && payload.data) {
            compareDataCache = payload.data;
            
            // Deduce earliest/latest 10-day span safely from raw timeline cache
            let globalDates = new Set();
            Object.values(compareDataCache).forEach(records => records.forEach(r => globalDates.add(r.date)));
            const sortedGlobal = Array.from(globalDates).sort();
            
            if (sortedGlobal.length > 0 && compareDateStart && compareDateEnd) {
                const maxDateStr = sortedGlobal[sortedGlobal.length - 1];
                let startIdx = sortedGlobal.indexOf(maxDateStr) - 9; // 10 days array bounding back
                if (startIdx < 0) startIdx = 0;
                const minDateStr = sortedGlobal[startIdx];
                
                // Initialize Flatpickr strictly
                const fpConfig = {
                    dateFormat: "Y-m-d",
                    disableMobile: "true", // Use custom UI even on mobile
                    onChange: () => {
                        applyCompareDateConstraints();
                        renderCompareGraph();
                    }
                };

                if (!fpStart) {
                    fpStart = flatpickr("#compareDateStart", {
                        ...fpConfig,
                        defaultDate: minDateStr,
                    });
                } else {
                    fpStart.setDate(minDateStr);
                }
                
                if (!fpEnd) {
                    fpEnd = flatpickr("#compareDateEnd", {
                        ...fpConfig,
                        defaultDate: maxDateStr,
                    });
                } else {
                    fpEnd.setDate(maxDateStr);
                }
                
                applyCompareDateConstraints();
            }

            // Sync container click to open pickers
            const dateContainer = document.querySelector('#graphCompareWrapper .flex.items-center.cursor-pointer');
            if (dateContainer) {
                dateContainer.addEventListener('click', (e) => {
                    // If clicking the container background, open the start picker as default
                    if (e.target === dateContainer && fpStart) {
                        fpStart.open();
                    }
                });
            }
            
            populateCompareCitiesList();
            renderCompareGraph();
        }
    } catch(err) {
        console.error("Error fetching compare history graph", err);
    }
    hideGraphLoader();
}

function populateCompareCitiesList() {
    if (!compareDataCache) return;
    
    graphCompareItems.innerHTML = '';
    const cities = Object.keys(compareDataCache).sort();
    
    cities.forEach(city => {
        const label = document.createElement('label');
        label.className = 'flex items-center gap-3 px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/50 cursor-pointer rounded-lg transition-colors group';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = city;
        checkbox.className = 'rounded border-slate-300 text-blue-500 focus:ring-blue-500 cursor-pointer w-4 h-4 compare-city-cb';
        
        const text = document.createElement('span');
        text.className = 'text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-slate-100 transition-colors';
        text.textContent = city;
        
        checkbox.addEventListener('change', (e) => {
            if (e.target.checked) selectedCompareCities.add(city);
            else selectedCompareCities.delete(city);
            
            updateCompareSelectUI();
            renderCompareGraph();
        });
        
        label.appendChild(checkbox);
        label.appendChild(text);
        graphCompareItems.appendChild(label);
    });

    graphCompareSelectAll.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const allCbs = document.querySelectorAll('.compare-city-cb');
        if (isChecked) {
            cities.forEach(c => selectedCompareCities.add(c));
            allCbs.forEach(cb => cb.checked = true);
        } else {
            selectedCompareCities.clear();
            allCbs.forEach(cb => cb.checked = false);
        }
        updateCompareSelectUI();
        renderCompareGraph();
    });
}

function updateCompareSelectUI() {
    const total = Object.keys(compareDataCache || {}).length;
    const selected = selectedCompareCities.size;
    
    graphCompareCount.textContent = `${selected} selected`;
    graphCompareSelectAll.checked = (selected === total && total > 0);
    
    if (selected === 0) {
        graphCompareText.textContent = "Select Cities...";
    } else if (selected === total) {
        graphCompareText.textContent = `All Cities (${selected})`;
    } else if (selected <= 2) {
        graphCompareText.textContent = Array.from(selectedCompareCities).join(', ');
    } else {
        graphCompareText.textContent = `${selected} Cities Selected`;
    }
}

function renderCompareGraph() {
    destroyChart();
    if (!compareDataCache || selectedCompareCities.size === 0) return;

    const metric = document.querySelector('input[name="compareMetric"]:checked').value;
    const startDate = compareDateStart ? compareDateStart.value : '1900-01-01';
    const endDate = compareDateEnd ? compareDateEnd.value : '2100-01-01';
    
    // Find absolute union of all dates across selected cities, strictly bounding to date span
    let allDates = new Set();
    selectedCompareCities.forEach(city => {
        const records = compareDataCache[city];
        if (records) {
            records.forEach(r => {
                if (r.date >= startDate && r.date <= endDate) {
                    allDates.add(r.date);
                }
            });
        }
    });
    
    const datesArray = Array.from(allDates).sort();
    const datasets = [];
    
    let colorIdx = 0;
    selectedCompareCities.forEach(city => {
        const records = compareDataCache[city] || [];
        // Map dates chronologically
        const dataPoints = datesArray.map(d => {
            const entry = records.find(r => r.date === d);
            if (!entry) return null; // Gap in data
            
            const max = parseFloat(entry.temp_max);
            const min = parseFloat(entry.temp_min);
            if (metric === 'max') return max;
            if (metric === 'min') return min;
            return parseFloat(((max + min) / 2).toFixed(1)); // avg
        });
        
        const color = CHART_COLORS[colorIdx % CHART_COLORS.length];
        datasets.push({
            label: city,
            data: dataPoints,
            borderColor: color,
            backgroundColor: color,
            borderWidth: 2,
            tension: 0.3,
            fill: false,
            spanGaps: true
        });
        colorIdx++;
    });

    let metricLabel = metric === 'max' ? 'Max Temp' : (metric === 'min' ? 'Min Temp' : 'Average Temp');
    renderChart('line', datesArray, datasets, `Comparing ${metricLabel} (${selectedCompareCities.size} cities)`);
}

function showGraphLoader() {
    graphCanvasContainer.classList.add('hidden');
    graphLoader.classList.remove('hidden');
    graphLoader.classList.add('flex');
}

function hideGraphLoader() {
    graphLoader.classList.add('hidden');
    graphLoader.classList.remove('flex');
    graphCanvasContainer.classList.remove('hidden');
}

function destroyChart() {
    if (weatherChartInstance) {
        weatherChartInstance.destroy();
        weatherChartInstance = null;
    }
}

function renderChart(type, labels, datasets, title) {
    destroyChart();
    
    const ctx = document.getElementById('weatherChart').getContext('2d');
    const isDark = document.documentElement.classList.contains('dark');
    const textColor = isDark ? '#cbd5e1' : '#334155'; // slate-300 vs slate-700
    const gridColor = isDark ? 'rgba(51, 65, 85, 0.5)' : 'rgba(226, 232, 240, 0.8)'; // slate-700 vs slate-200

    Chart.defaults.color = textColor;
    Chart.defaults.font.family = "'Inter', sans-serif";

    weatherChartInstance = new Chart(ctx, {
        type: type,
        data: {
            labels: labels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: title,
                    color: textColor,
                    font: { size: 16, weight: 'bold' }
                },
                legend: {
                    labels: { color: textColor }
                }
            },
            scales: {
                x: {
                    grid: { color: gridColor },
                    ticks: { color: textColor }
                },
                y: {
                    grid: { color: gridColor },
                    ticks: { color: textColor }
                }
            }
        }
    });
}
