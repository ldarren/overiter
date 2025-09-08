# 🤖 CLAUDE.md - AI Agent Documentation for Overiter

This document provides comprehensive technical documentation for AI agents working with the Overiter dividend analysis application.

## 🏗️ System Architecture

### **Core Components**
- **Server**: `server.js` - Express.js application with routing and API endpoints
- **Analysis Engine**: `stockData.js` - SGXStockAnalyzer class handling all financial data processing
- **Cache System**: `scripts/generate-cache.js` - Standalone cache generation with CLI interface
- **Frontend**: `public/` - Vanilla JavaScript SPA with URL routing
- **Data Storage**: `cache/` - JSON files with market rankings and metadata

### **Data Flow Architecture**
```
Yahoo Finance API → SGXStockAnalyzer → Cache Generation → JSON Files
                                    ↓
Server Startup → Load Cache Files → Serve via API → Frontend Consumption
                                    ↓
Real-time Analysis → Direct API calls → Live data processing
```

## 📁 File Structure & Responsibilities

### **Backend Files**
```
server.js                 # Main server - handles routing, API endpoints, SSE
stockData.js              # Core analysis logic - Yahoo Finance integration
scripts/generate-cache.js # Standalone cache generation with full CLI
```

### **Frontend Files**
```
public/index.html         # Single-page app structure
public/script.js          # Frontend logic, routing, URL management
public/styles.css         # CSS styling and responsive design
```

### **Data Files**
```
cache/sgx_rankings.json   # Singapore Exchange rankings
cache/nasdaq_rankings.json # NASDAQ rankings  
cache/nyse_rankings.json   # NYSE rankings
cache/lse_rankings.json    # London Stock Exchange rankings
cache/tse_rankings.json    # Tokyo Stock Exchange rankings
cache/hkex_rankings.json   # Hong Kong Exchange rankings
```

## 🔧 Key Classes & Methods

### **SGXStockAnalyzer Class (stockData.js)**

#### **Market Stock Lists**
```javascript
getSGXStocks()            // 38 Singapore stocks
getNASDAQStocks()         // 104 NASDAQ stocks  
getNYSEStocks()          // 113 NYSE stocks
getLSEStocks()           // 28 London stocks
getTSEStocks()           // 30 Tokyo stocks
getHKEXStocks()          // 61 Hong Kong stocks
```

#### **Core Analysis Methods**
```javascript
getStockInfo(symbol)                    // Basic stock information from Yahoo Finance
getHistoricalData(symbol, period)      // Historical price data
getDividendData(symbol, period)        // Dividend history data
getProfitData(symbol, period)          // Net income/profit data
analyzeDividendRatio(symbol, years)    // Complete dividend analysis
```

#### **Caching System**
```javascript
generateComprehensiveDividendRanking(market)  // Generate full market ranking
saveCachedRankings(market, data)              // Save rankings to JSON
getCachedRankings(market)                     // Load rankings from JSON
preloadAllMarketRankings()                    // Load all existing caches (no generation)
```

#### **Real-time Features**
```javascript
setupSSEEndpoint(app)                 // Configure Server-Sent Events
```

### **Frontend JavaScript Architecture (script.js)**

#### **URL Routing System**
```javascript
parseRoute()              // Parse current URL path and parameters
updateURL(page, params)   // Update URL without page reload
handleRoute(route)        // Handle route changes and load appropriate content
initializeApp()           // Main initialization with routing
```

#### **Navigation Functions**
```javascript
navigateToStock(symbol)           // Navigate to stock analysis page
navigateToRanking(market)         // Navigate to market ranking page
navigateToHistory(symbol, years)  // Navigate to dividend history page
```

#### **Data Loading**
```javascript
loadStocks()                     // Load available stock list
loadDividendRanking()           // Load market rankings with URL sync
analyzeStock()                  // Perform stock analysis with URL sync
setupSSEConnection(market)      // Setup real-time updates
```

## 🎯 API Endpoints Reference

### **Data Retrieval**
```bash
GET /api/stocks                    # Returns SGX stock list
GET /api/stock-info/:symbol       # Stock information (price, name, currency)
GET /api/analyze/:symbol?years=N  # Complete dividend analysis
GET /api/dividend-ranking/:market # Cached market rankings
GET /api/server-status            # Server status and cache info
```

### **Cache Management**
```bash
POST /api/refresh-cache/:market   # Manual cache refresh for specific market
```

### **Real-time Streams**
```bash
GET /api/dividend-ranking/stream/:market  # SSE stream for live updates
```

### **Static Routes**
```bash
GET /                    # Main app (dividend ranking default)
GET /rank               # Dividend ranking page
GET /ranking            # Dividend ranking page (alias)
GET /history            # Dividend history analysis page
GET /individual         # Dividend history page (alias)
GET /analysis           # Dividend history page (alias)
```

## 🔄 Cache System Details

### **Cache Generation Process**
1. **Standalone Script**: `scripts/generate-cache.js` runs independently
2. **Market Processing**: Each market processed in batches (15 stocks per batch)
3. **Data Collection**: Fetches stock info, dividend data, and net income
4. **JSON Storage**: Results saved to `cache/{market}_rankings.json`
5. **Metadata**: Includes timestamps, counts, and generation flags

### **Cache File Structure**
```json
{
  "market": "SGX",
  "stocks": [
    {
      "symbol": "D05.SI",
      "name": "DBS",
      "currency": "SGD",
      "price": 50.81,
      "thisYearDividend": 2.1,
      "lastYearDividend": 2.11,
      "dividendYield": 4.809,
      "netIncome": 2824000000
    }
  ],
  "totalCount": 42,
  "processedCount": 38,
  "timestamp": "2025-09-07T20:26:07.391Z",
  "cacheGenerated": true
}
```

### **Cache Management Commands**
```bash
npm run ranking:cache                # Generate all markets
npm run ranking:cache:sgx           # SGX only
npm run ranking:cache:nasdaq        # NASDAQ only
npm run ranking:cache:nyse          # NYSE only
npm run ranking:cache:lse           # LSE only
npm run ranking:cache:tse           # TSE only
npm run ranking:cache:hkex          # HKEX only
npm run ranking:cache:force         # Force regenerate all
```

### **Smart Cache Logic**
- **Age Check**: Only regenerates caches older than 6 hours
- **Skip Fresh**: Automatically skips fresh caches to save time
- **Error Handling**: Continues processing other markets if one fails
- **Progress Reporting**: Detailed console output with timing information

## 🌐 URL Routing System

### **Route Mapping**
```javascript
const routes = {
  '/': 'dividend-ranking',
  '/rank': 'dividend-ranking', 
  '/ranking': 'dividend-ranking',
  '/history': 'dividend-history',
  '/individual': 'dividend-history',
  '/analysis': 'dividend-history'
};
```

### **Parameter Handling**
- **symbol**: Stock symbol for analysis (e.g., `d05.si`)
- **market**: Market code for rankings (e.g., `hkex`, `nasdaq`)
- **years**: Analysis period (3, 5, or 10 years)

### **URL Examples**
```bash
/history?symbol=d05.si&years=10      # DBS 10-year analysis
/rank?market=hkex                    # Hong Kong rankings
/?market=nasdaq                      # NASDAQ rankings (home page)
```

## 🔧 Development Guidelines

### **Adding New Markets**
1. **Stock List**: Add `getNewMarketStocks()` method to `stockData.js`
2. **Cache Scripts**: Update market arrays in `scripts/generate-cache.js`
3. **Frontend**: Add dropdown option in `public/script.js` loadMarkets()
4. **Server**: Ensure market is included in cache loading logic
5. **Testing**: Run `npm run ranking:cache:newmarket` to test

### **Modifying Analysis Logic**
- **Core Logic**: Modify `analyzeDividendRatio()` in `stockData.js`
- **Data Processing**: Update dividend/profit calculation logic
- **Frontend Display**: Modify chart creation and table display in `script.js`
- **Cache Structure**: Update cache file format if data structure changes

### **URL Routing Changes**
- **Route Addition**: Update routes object in `parseRoute()` function
- **Parameter Handling**: Modify `handleRoute()` for new parameters
- **Server Routes**: Add new paths to `pageRoutes` array in `server.js`
- **Navigation**: Update navigation functions for new routes

## 🛠️ Common Tasks for AI Agents

### **Cache Management**
```bash
# Check cache status
curl http://localhost:3000/api/server-status

# Generate specific market cache
npm run ranking:cache:sgx

# Force regenerate all caches
npm run ranking:cache:force
```

### **Testing API Endpoints**
```bash
# Test stock information
curl http://localhost:3000/api/stock-info/D05.SI

# Test dividend analysis
curl http://localhost:3000/api/analyze/D05.SI?years=5

# Test market rankings
curl http://localhost:3000/api/dividend-ranking/SGX
```

### **Debugging Server Issues**
```bash
# Check server status
curl http://localhost:3000/api/server-status

# Kill processes on port 3000
lsof -ti:3000 | xargs kill -9

# Restart server
npm start
```

### **Frontend Development**
- **URL Testing**: Test routing with different URL patterns
- **Parameter Sync**: Verify URL updates when user changes selections
- **SSE Testing**: Monitor real-time updates via browser network tab
- **Cache Loading**: Verify markets load correctly on page load

## 🔍 Error Handling & Troubleshooting

### **Common Yahoo Finance Errors**
- **"No data found, symbol may be delisted"**: Normal for some stocks, skip automatically
- **"Cannot read properties of undefined"**: Stock data unavailable, handle gracefully
- **SSL/TLS errors**: Set `NODE_TLS_REJECT_UNAUTHORIZED=0` environment variable

### **Cache-related Issues**
- **Empty cache files**: Run cache generation scripts
- **Stale data**: Check cache timestamps and regenerate if needed
- **Missing markets**: Verify all market caches exist in `cache/` directory

### **Frontend Routing Issues**
- **URL not updating**: Check `updateURL()` function calls in event handlers
- **Page not loading**: Verify route mapping in `parseRoute()` function
- **Parameters not working**: Check parameter extraction in `handleRoute()`

## 📊 Performance Considerations

### **Server Startup**
- **Fast Loading**: Server only reads existing cache files (no generation)
- **Memory Usage**: Cache files loaded into memory for fast API responses
- **Network**: No external API calls during startup

### **Cache Generation**
- **Batch Processing**: 15 stocks per batch to avoid rate limiting
- **Error Recovery**: Continue processing if individual stocks fail
- **Time Optimization**: Skip fresh caches to reduce generation time

### **Frontend Performance**
- **No Framework**: Vanilla JavaScript for minimal overhead
- **Real-time Updates**: SSE for efficient data streaming
- **URL Management**: History API for smooth navigation

## 🔐 Security & Best Practices

### **API Security**
- **CORS Enabled**: Cross-origin requests supported
- **No Authentication**: Public API (add auth if needed)
- **Rate Limiting**: Consider adding rate limiting for production

### **Data Privacy**
- **Public Data**: Only uses publicly available financial data
- **No User Data**: No personal information collected or stored
- **Cache Security**: JSON files contain only public market data

### **Environment Configuration**
- **Environment Variables**: Use `.env` file for configuration
- **Port Configuration**: Default 3000, configurable via `PORT` env var
- **TLS Configuration**: Required for Yahoo Finance API access

---

**This documentation should be sufficient for AI agents to understand, modify, and extend the Overiter application effectively.**