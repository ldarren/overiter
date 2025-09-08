# 📈 Overiter - Global Stock Dividend Analyzer

**Overiter** is a comprehensive web application for analyzing dividend yields and stock performance across major global exchanges. Track dividend history, compare yields, and discover high-performing dividend stocks with real-time data and intuitive visualizations.

## 🌟 Features

### 📊 **Multi-Market Coverage**
- **6 Major Exchanges**: SGX, NASDAQ, NYSE, LSE, TSE, HKEX
- **370+ Stocks**: Comprehensive coverage across all supported markets
- **Real-time Data**: Powered by Yahoo Finance API

### 📈 **Dividend Analysis**
- **Historical Charts**: Dividend yield vs. share price over time
- **Multi-year Analysis**: 3, 5, or 10-year historical data
- **Detailed Tables**: Year-by-year dividend breakdowns with net income
- **Yield Calculations**: Accurate dividend yield computations

### 🏆 **Market Rankings**
- **Top 50 Rankings**: Best dividend yields by market
- **Smart Sorting**: Sort by yield, current dividends, or historical performance
- **Performance Indicators**: Visual yield classifications (high/medium/low)
- **Change Tracking**: Dividend increase/decrease indicators

### 🔗 **Advanced Navigation**
- **Clean URLs**: `/rank?market=hkex`, `/history?symbol=d05.si&years=10`
- **Deep Linking**: Share and bookmark any analysis state
- **Browser History**: Full back/forward button support
- **Real-time URL Updates**: URLs sync with user selections

### ⚡ **Performance Optimized**
- **Smart Caching**: 6-hour cache refresh cycle
- **Instant Loading**: Pre-cached market rankings
- **Server-Sent Events**: Real-time data updates
- **Background Processing**: Separate cache generation

## 🚀 Quick Start

### Prerequisites
- **Node.js** 18+ 
- **npm** or **yarn**

### Installation
```bash
git clone https://github.com/your-repo/overiter.git
cd overiter
npm install
```

### Running the Application
```bash
# Start the server (reads from cache)
npm start

# Generate fresh cache data
npm run ranking:cache

# Server will be available at http://localhost:3000
```

## 📋 Available Scripts

### **Server Operations**
```bash
npm start              # Start the web server
npm run dev           # Start with nodemon (development)
```

### **Cache Management**
```bash
npm run ranking:cache              # Generate all market caches
npm run ranking:cache:sgx          # Generate SGX cache only
npm run ranking:cache:nasdaq       # Generate NASDAQ cache only
npm run ranking:cache:nyse         # Generate NYSE cache only
npm run ranking:cache:lse          # Generate LSE cache only
npm run ranking:cache:tse          # Generate TSE cache only
npm run ranking:cache:hkex         # Generate HKEX cache only
npm run ranking:cache:force        # Force regenerate all caches
```

## 🎯 Usage Guide

### **Dividend History Analysis**
1. **Visit**: `http://localhost:3000/history`
2. **Search**: Type stock symbol or company name
3. **Select**: Choose from intelligent suggestions
4. **Analyze**: Click "Analyze" or adjust years (3/5/10)
5. **Results**: View interactive charts and detailed tables

**Example URLs:**
- `http://localhost:3000/history?symbol=d05.si` - DBS analysis
- `http://localhost:3000/history?symbol=aapl&years=10` - Apple 10-year analysis

### **Market Rankings**
1. **Visit**: `http://localhost:3000/` or `http://localhost:3000/rank`
2. **Select Market**: Choose from dropdown (SGX, NASDAQ, NYSE, etc.)
3. **Sort**: Click column headers to sort by yield, dividends, etc.
4. **Navigate**: Click stock names to view detailed analysis

**Example URLs:**
- `http://localhost:3000/?market=hkex` - Hong Kong rankings
- `http://localhost:3000/rank?market=nasdaq` - NASDAQ rankings

## 📊 Supported Markets & Coverage

| Exchange | Code | Stocks | Description |
|----------|------|--------|-------------|
| **SGX** | SGX | 38 | Singapore Exchange |
| **NASDAQ** | NASDAQ | 104 | US Tech-focused Exchange |
| **NYSE** | NYSE | 113 | New York Stock Exchange |
| **LSE** | LSE | 28 | London Stock Exchange |
| **TSE** | TSE | 30 | Tokyo Stock Exchange |
| **HKEX** | HKEX | 61 | Hong Kong Exchange |

## 🏗️ Architecture

### **Frontend**
- **Vanilla JavaScript**: No framework dependencies
- **Chart.js**: Interactive dividend yield charts
- **Responsive Design**: Mobile-friendly interface
- **Real-time Updates**: SSE for live data streaming

### **Backend**
- **Node.js + Express**: Lightweight server
- **Yahoo Finance 2**: Reliable financial data API
- **JSON Caching**: File-based caching system
- **CORS Enabled**: Cross-origin requests supported

### **Data Flow**
1. **Cache Generation**: `scripts/generate-cache.js` → JSON files
2. **Server Startup**: Reads existing cache files (no generation)
3. **API Requests**: Real-time data for individual analysis
4. **Frontend**: Consumes cached rankings + live analysis data

## 🔧 Configuration

### **Environment Variables**
```bash
PORT=3000                    # Server port (default: 3000)
NODE_TLS_REJECT_UNAUTHORIZED=0   # Required for Yahoo Finance API
```

### **Cache Settings**
- **Refresh Interval**: 6 hours (configurable in `generate-cache.js`)
- **Storage Location**: `./cache/` directory
- **File Format**: JSON with metadata and timestamps

## 🛠️ Development

### **Project Structure**
```
overiter/
├── server.js              # Main server file
├── stockData.js           # Core analysis logic
├── scripts/
│   └── generate-cache.js  # Standalone cache generator
├── cache/                 # JSON cache files
│   ├── sgx_rankings.json
│   ├── nasdaq_rankings.json
│   └── ...
├── public/                # Frontend assets
│   ├── index.html
│   ├── script.js
│   └── styles.css
└── package.json
```

### **Key Components**
- **SGXStockAnalyzer**: Core class handling all analysis
- **URL Routing**: Frontend routing with parameter sync
- **SSE Streams**: Real-time data updates
- **Smart Caching**: Efficient data management

### **Adding New Markets**
1. Add stock list to `stockData.js` (e.g., `getNewMarketStocks()`)
2. Update market arrays in cache generation
3. Add dropdown option in `public/script.js`
4. Test with `npm run ranking:cache:newmarket`

## 📡 API Endpoints

### **Data Endpoints**
```bash
GET /api/stocks                           # SGX stock list
GET /api/stock-info/:symbol              # Basic stock information  
GET /api/analyze/:symbol?years=5         # Dividend analysis
GET /api/dividend-ranking/:market        # Cached market rankings
GET /api/server-status                   # Server and cache status
```

### **Cache Management**
```bash
POST /api/refresh-cache/:market          # Manual cache refresh
```

### **Real-time Streams**
```bash
GET /api/dividend-ranking/stream/:market # SSE for live updates
```

## 🔍 Troubleshooting

### **Common Issues**

**Cache Not Loading**
```bash
# Generate missing caches
npm run ranking:cache

# Check cache status
curl http://localhost:3000/api/server-status
```

**Yahoo Finance Errors**
```bash
# Some stocks may be delisted - this is normal
# Check logs for "No data found, symbol may be delisted"
# Cache generation will skip failed stocks automatically
```

**Port Already in Use**
```bash
# Kill existing processes
lsof -ti:3000 | xargs kill -9
npm start
```

## 🤝 Contributing

1. **Fork** the repository
2. **Create** feature branch (`git checkout -b feature/amazing-feature`)
3. **Commit** changes (`git commit -m 'Add amazing feature'`)
4. **Push** to branch (`git push origin feature/amazing-feature`)
5. **Open** Pull Request

## 📄 License

This project is licensed under the **MIT License** - see the LICENSE file for details.

## 🙋 Support

- **Issues**: [GitHub Issues](https://github.com/your-repo/overiter/issues)
- **Documentation**: This README and `CLAUDE.md`
- **API Status**: `http://localhost:3000/api/server-status`

---

**Made with ❤️ for dividend investors worldwide**