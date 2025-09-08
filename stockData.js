const YahooFinance = require('yahoo-finance2').default;
const fs = require('fs');
const fsPromises = require('fs').promises;
const path = require('path');

process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '0';

const yahooFinance = new YahooFinance({ 
    suppressNotices: ['ripHistorical', 'yahooSurvey']
});

// Cache configuration
const CACHE_DIR = path.join(__dirname, 'cache');
const CACHE_FILES = {
    SGX: path.join(CACHE_DIR, 'sgx_rankings.json'),
    NASDAQ: path.join(CACHE_DIR, 'nasdaq_rankings.json'),
    NYSE: path.join(CACHE_DIR, 'nyse_rankings.json'),
    LSE: path.join(CACHE_DIR, 'lse_rankings.json'),
    TSE: path.join(CACHE_DIR, 'tse_rankings.json'),
    HKEX: path.join(CACHE_DIR, 'hkex_rankings.json')
};

class SGXStockAnalyzer {
    constructor() {
        this.sgxStocks = [
            'D05.SI', 'O39.SI', 'U11.SI', 'C6L.SI', 'Z74.SI',
            'Y92.SI', 'S68.SI', 'G13.SI', 'H78.SI', 'C38U.SI',
            'C07.SI', 'BN4.SI', 'F34.SI', 'M44U.SI', 'C52.SI'
        ];
        this.cacheInitialized = false;
        this.initializeCache();
    }

    async initializeCache() {
        try {
            // Ensure cache directory exists
            await fsPromises.mkdir(CACHE_DIR, { recursive: true });
            this.cacheInitialized = true;
            console.log('Cache directory initialized');
        } catch (error) {
            console.error('Failed to initialize cache directory:', error);
        }
    }

    async getHistoricalData(symbol, years = 5) {
        try {
            const endDate = new Date();
            const startDate = new Date();
            startDate.setFullYear(endDate.getFullYear() - years);

            const historicalData = await yahooFinance.chart(symbol, {
                period1: startDate,
                period2: endDate,
                interval: '1mo'
            });

            return historicalData;
        } catch (error) {
            console.error(`Error fetching historical data for ${symbol}:`, error);
            return null;
        }
    }

    async getDividendData(symbol, years = 5) {
        try {
            const endDate = new Date();
            const startDate = new Date();
            startDate.setFullYear(endDate.getFullYear() - years);

            const events = await yahooFinance.chart(symbol, {
                period1: startDate,
                period2: endDate,
                events: 'dividends'
            });

            return events;
        } catch (error) {
            console.error(`Error fetching dividend data for ${symbol}:`, error);
            return [];
        }
    }

    async getStockInfo(symbol) {
        try {
            const quote = await yahooFinance.quote(symbol);
            return {
                symbol: quote.symbol,
                shortName: quote.shortName || quote.longName,
                currency: quote.currency,
                regularMarketPrice: quote.regularMarketPrice
            };
        } catch (error) {
            console.error(`Error fetching stock info for ${symbol}:`, error);
            return null;
        }
    }

    async getProfitData(symbol, years = 5) {
        try {
            const endDate = new Date();
            const startDate = new Date();
            startDate.setFullYear(endDate.getFullYear() - years);

            const fundamentals = await yahooFinance.fundamentalsTimeSeries(symbol, {
                period1: startDate.toISOString().split('T')[0],
                period2: endDate.toISOString().split('T')[0],
                type: 'quarterly',
                module: 'financials'
            }, { validateResult: false });

            return fundamentals;
        } catch (error) {
            console.error(`Error fetching profit data for ${symbol}:`, error);
            return null;
        }
    }

    calculateDividendYield(dividends, prices, profits = []) {
        const results = [];
        
        for (let i = 0; i < prices.length; i++) {
            const priceDate = prices[i].date;
            const price = prices[i].close;
            
            const yearStart = new Date(priceDate.getFullYear(), 0, 1);
            const yearEnd = new Date(priceDate.getFullYear() + 1, 0, 1);
            
            const yearDividends = dividends.filter(div => 
                div.date >= yearStart && div.date < yearEnd
            );
            
            // Find the most recent profit data for this time period
            const relevantProfits = profits.filter(profit => 
                profit.date <= priceDate
            ).sort((a, b) => b.date - a.date);
            
            const netIncome = relevantProfits.length > 0 ? relevantProfits[0].netIncome : null;
            
            const totalDividends = yearDividends.reduce((sum, div) => sum + (div.amount || 0), 0);
            const dividendYield = price > 0 ? (totalDividends / price) * 100 : 0;
            
            results.push({
                date: priceDate,
                price: price,
                dividendYield: dividendYield,
                totalDividends: totalDividends,
                netIncome: netIncome
            });
        }
        
        return results;
    }

    async analyzeDividendRatio(symbol, years = 5) {
        try {
            const [historicalData, dividendData, stockInfo, profitData] = await Promise.all([
                this.getHistoricalData(symbol, years),
                this.getDividendData(symbol, years),
                this.getStockInfo(symbol),
                this.getProfitData(symbol, years)
            ]);

            if (!historicalData || !dividendData) {
                throw new Error(`No data available for ${symbol}`);
            }

            const monthlyPrices = historicalData.quotes.map(data => ({
                date: data.date,
                close: data.close
            }));

            const processedDividends = (dividendData.events?.dividends || []).map(div => ({
                date: div.date,
                amount: div.amount
            }));

            // Process net income data
            const processedProfits = [];
            if (profitData && Array.isArray(profitData)) {
                profitData.forEach(item => {
                    if (item.date && item.netIncome) {
                        processedProfits.push({
                            date: new Date(item.date),
                            netIncome: item.netIncome
                        });
                    }
                });
            }
            
            const analysis = this.calculateDividendYield(processedDividends, monthlyPrices, processedProfits);

            return {
                stockInfo,
                analysis,
                dividendData: processedDividends,
                profitData: processedProfits
            };
        } catch (error) {
            console.error(`Error analyzing ${symbol}:`, error);
            throw error;
        }
    }

    getSGXStocks() {
        return this.sgxStocks;
    }

    // Get dividend ranking - checks cache first, generates if needed
    async getDividendRanking(market) {
        try {
            // Try loading from cache first
            const cachedData = await this.loadCachedRankings(market);
            if (cachedData) {
                return cachedData;
            }
            
            // Generate fresh rankings if no cache or expired
            console.log(`Generating fresh dividend ranking for ${market}...`);
            const freshData = await this.generateComprehensiveDividendRanking(market);
            
            // Save to cache
            await this.saveCachedRankings(market, freshData);
            
            return freshData;
            
        } catch (error) {
            console.error(`Error getting dividend ranking for ${market}:`, error);
            throw error;
        }
    }
    
    async getComprehensiveMarketStocks(market) {
        switch (market.toUpperCase()) {
            case 'SGX':
                return await this.getSGXAllStocks();
            case 'NASDAQ':
                return await this.getNASDAQDividendStocks();
            case 'NYSE':
                return await this.getNYSEDividendStocks();
            case 'LSE':
                return await this.getLSEDividendStocks();
            case 'TSE':
                return await this.getTSEDividendStocks();
            case 'HKEX':
                return await this.getHKEXDividendStocks();
            default:
                throw new Error(`Unsupported market: ${market}`);
        }
    }

    async getSGXAllStocks() {
        // Extended SGX stock list - major dividend payers and REITs
        return [
            // Banks
            'D05.SI', 'O39.SI', 'U11.SI', 'Z74.SI',
            // REITs
            'J91U.SI', 'ME8U.SI', 'N2IU.SI', 'M44U.SI', 'C38U.SI', 'J85.SI',
            // Telcos & Utilities
            'Z74.SI', 'S58.SI', 'BN4.SI',
            // Consumer & Retail
            'Y92.SI', 'S68.SI', 'F34.SI', 'C07.SI',
            // Industrial & Transport
            'G13.SI', 'H78.SI', 'C6L.SI', 'C52.SI',
            // Commodities & Resources
            'WJP.SI', 'S56.SI', 'BVA.SI',
            // Healthcare & Tech
            'A17U.SI', 'S63.SI', 'T82U.SI',
            // Additional dividend stocks
            'C41.SI', 'S51.SI', 'E5H.SI', 'U96.SI', 'V03.SI',
            'C31.SI', 'P8A.SI', 'T24.SI', 'U14.SI', 'C09.SI',
            'S20.SI', 'L38.SI', 'F99.SI', 'A26.SI', 'F17.SI'
        ];
    }

    async getNASDAQDividendStocks() {
        // Comprehensive NASDAQ dividend stocks
        return [
            // Tech Giants with dividends
            'AAPL', 'MSFT', 'GOOGL', 'META', 'NVDA', 'ADBE', 'CRM', 'INTC', 'CSCO', 'QCOM',
            'AVGO', 'TXN', 'AMD', 'MU', 'AMAT', 'LRCX', 'KLAC', 'MCHP', 'SWKS', 'MXIM',
            // Consumer & Retail
            'AMZN', 'TSLA', 'NFLX', 'SBUX', 'COST', 'WBA', 'DLTR', 'ULTA', 'LULU', 'ROST',
            // Healthcare & Biotech
            'JNJ', 'PFE', 'ABT', 'TMO', 'UNH', 'ABBV', 'BMY', 'LLY', 'MRK', 'AMGN',
            'GILD', 'BIIB', 'REGN', 'VRTX', 'ILMN', 'INCY', 'CELG', 'ALXN', 'BMRN', 'SGEN',
            // Financial Services
            'JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'AXP', 'BLK', 'SCHW', 'USB',
            // Consumer Staples
            'PEP', 'KO', 'WMT', 'PG', 'KMB', 'CL', 'GIS', 'K', 'CPB', 'HSY',
            // Energy & Utilities
            'XOM', 'CVX', 'COP', 'EOG', 'SLB', 'OXY', 'PSX', 'VLO', 'MPC', 'KMI',
            // Telecommunications
            'VZ', 'T', 'TMUS', 'CMCSA', 'DIS', 'NFLX', 'CHTR', 'DISH', 'SIRI', 'LBTYA',
            // Industrial & Transportation
            'CAT', 'DE', 'MMM', 'GE', 'BA', 'HON', 'UPS', 'FDX', 'LMT', 'RTX',
            // Real Estate & REITs
            'AMT', 'PLD', 'CCI', 'EQIX', 'PSA', 'EXR', 'AVB', 'EQR', 'UDR', 'CPT'
        ];
    }

    async getNYSEDividendStocks() {
        // Comprehensive NYSE dividend stocks
        return [
            // Blue Chip Dividend Aristocrats
            'BRK-B', 'JNJ', 'WMT', 'PG', 'KO', 'PEP', 'MCD', 'IBM', 'MMM', 'CAT',
            'GE', 'BA', 'DD', 'AXP', 'GS', 'WBA', 'CVS', 'UPS', 'FDX', 'HON',
            'UTX', 'LMT', 'RTX', 'NOC', 'F', 'GM', 'T', 'VZ', 'SO', 'NEE',
            // Banks & Financial
            'JPM', 'BAC', 'WFC', 'C', 'USB', 'PNC', 'TFC', 'COF', 'MTB', 'KEY',
            'RF', 'HBAN', 'FITB', 'CMA', 'ZION', 'CFG', 'PBCT', 'SNV', 'SIVB', 'EWBC',
            // Energy Sector
            'XOM', 'CVX', 'COP', 'EOG', 'SLB', 'OXY', 'PSX', 'VLO', 'MPC', 'KMI',
            'WMB', 'OKE', 'EPD', 'ET', 'ETP', 'ETE', 'SEP', 'PAA', 'MPLX', 'WES',
            // Utilities
            'NEE', 'SO', 'DUK', 'D', 'EXC', 'AEP', 'SRE', 'PEG', 'ED', 'FE',
            'ES', 'ETR', 'CMS', 'CNP', 'NI', 'LNT', 'ATO', 'WEC', 'DTE', 'PPL',
            // Consumer Staples
            'WMT', 'PG', 'KO', 'PEP', 'COST', 'TGT', 'HD', 'LOW', 'KR', 'SYY',
            // Healthcare
            'JNJ', 'PFE', 'ABT', 'MRK', 'BMY', 'LLY', 'TMO', 'DHR', 'UNH', 'CVS',
            // REITs
            'AMT', 'PLD', 'CCI', 'EQIX', 'PSA', 'EXR', 'AVB', 'EQR', 'UDR', 'CPT'
        ];
    }

    async getLSEDividendStocks() {
        // Major LSE dividend stocks
        return [
            'SHEL.L', 'AZN.L', 'BP.L', 'HSBA.L', 'ULVR.L', 'DGE.L', 'VOD.L', 'GSK.L', 'LLOY.L', 'BARC.L',
            'RIO.L', 'BHP.L', 'AAL.L', 'GLEN.L', 'PRU.L', 'AV.L', 'LGEN.L', 'NG.L', 'BT-A.L', 'SSE.L',
            'CNA.L', 'IMB.L', 'BATS.L', 'RB.L', 'REL.L', 'RTO.L', 'TSCO.L', 'MRW.L', 'LAND.L', 'NXT.L'
        ];
    }

    async getTSEDividendStocks() {
        // Major TSE dividend stocks
        return [
            '7203.T', '8306.T', '9984.T', '6098.T', '4063.T', '8411.T', '9432.T', '4502.T', '8058.T', '2914.T',
            '9983.T', '6758.T', '7267.T', '8316.T', '6861.T', '6954.T', '4755.T', '6752.T', '6501.T', '7751.T',
            '8035.T', '8001.T', '2802.T', '4519.T', '4507.T', '3382.T', '8604.T', '8308.T', '8354.T', '7013.T'
        ];
    }

    async getHKEXDividendStocks() {
        // Major HKEX dividend stocks (Hong Kong Stock Exchange)
        return [
            // Banks & Finance
            '0005.HK', '0011.HK', '0023.HK', '0388.HK', '0939.HK', '1398.HK', '3988.HK', '2388.HK', '2318.HK', '0002.HK',
            // Utilities & Infrastructure
            '0002.HK', '0003.HK', '0006.HK', '0836.HK', '1038.HK', '1109.HK', '1113.HK', '2388.HK',
            // Property & REITs
            '0012.HK', '0016.HK', '0017.HK', '0083.HK', '0101.HK', '0823.HK', '1972.HK', '2007.HK',
            // Conglomerates & Trading
            '0001.HK', '0019.HK', '0066.HK', '0144.HK', '0200.HK', '0267.HK', '0293.HK',
            // Energy & Resources
            '0386.HK', '0857.HK', '0883.HK', '1088.HK', '1193.HK', '2333.HK', '2628.HK',
            // Technology & Telecom
            '0700.HK', '0728.HK', '0762.HK', '0941.HK', '1299.HK', '3690.HK', '9988.HK',
            // Consumer & Retail
            '0027.HK', '0151.HK', '0291.HK', '0322.HK', '0330.HK', '0345.HK', '0868.HK', '1044.HK',
            // Healthcare & Pharmaceuticals
            '1177.HK', '1093.HK', '1347.HK', '2269.HK', '3692.HK', '6060.HK'
        ];
    }

    getMarketStocks(market) {
        // Backward compatibility - return smaller list for immediate response
        switch (market.toUpperCase()) {
            case 'SGX':
                return this.sgxStocks;
            case 'NASDAQ':
                return ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'META', 'NVDA', 'NFLX', 'ADBE', 'CRM'];
            case 'NYSE':
                return ['BRK-B', 'JNJ', 'WMT', 'PG', 'KO', 'PEP', 'MCD', 'IBM', 'MMM', 'CAT'];
            case 'LSE':
                return ['SHEL.L', 'AZN.L', 'BP.L', 'HSBA.L', 'ULVR.L'];
            case 'TSE':
                return ['7203.T', '8306.T', '9984.T', '6098.T', '4063.T'];
            case 'HKEX':
                return ['0005.HK', '0011.HK', '0700.HK', '1398.HK', '3988.HK'];
            default:
                throw new Error(`Unsupported market: ${market}`);
        }
    }
    // Load cached rankings from JSON file
    async loadCachedRankings(market) {
        try {
            const cacheFile = CACHE_FILES[market.toUpperCase()];
            if (!cacheFile) {
                throw new Error(`No cache file defined for market: ${market}`);
            }
            
            const data = await fsPromises.readFile(cacheFile, 'utf8');
            const cachedData = JSON.parse(data);
            
            // Check if cache is still valid (less than 24 hours old)
            const cacheAge = Date.now() - new Date(cachedData.timestamp).getTime();
            const maxAge = 24 * 60 * 60 * 1000; // 24 hours
            
            if (cacheAge > maxAge) {
                console.log(`Cache expired for ${market}, age: ${Math.round(cacheAge / (60 * 60 * 1000))} hours`);
                return null;
            }
            
            console.log(`Loaded cached rankings for ${market}, ${cachedData.stocks.length} stocks`);
            return cachedData;
            
        } catch (error) {
            console.log(`No valid cache found for ${market}:`, error.message);
            return null;
        }
    }

    // Save rankings to JSON cache file
    async saveCachedRankings(market, data) {
        try {
            const cacheFile = CACHE_FILES[market.toUpperCase()];
            if (!cacheFile) {
                throw new Error(`No cache file defined for market: ${market}`);
            }
            
            await fsPromises.writeFile(cacheFile, JSON.stringify(data, null, 2));
            console.log(`Saved rankings cache for ${market}, ${data.stocks.length} stocks`);
            
        } catch (error) {
            console.error(`Failed to save cache for ${market}:`, error);
        }
    }

    // Generate comprehensive dividend ranking for all stocks in market
    async generateComprehensiveDividendRanking(market) {
        try {
            console.log(`Generating comprehensive dividend ranking for ${market}...`);
            
            // Get comprehensive stock list
            const marketStocks = await this.getComprehensiveMarketStocks(market);
            
            if (!marketStocks || marketStocks.length === 0) {
                throw new Error(`Market ${market} not supported or no stocks available`);
            }
            
            console.log(`Processing ${marketStocks.length} stocks for ${market}`);
            
            // Process stocks in batches with optimized batch size
            const batchSize = 15; // Increased batch size for better performance
            const stocks = [];
            let processed = 0;
            
            for (let i = 0; i < marketStocks.length; i += batchSize) {
                const batch = marketStocks.slice(i, i + batchSize);
                const batchNum = Math.floor(i/batchSize) + 1;
                const totalBatches = Math.ceil(marketStocks.length/batchSize);
                
                console.log(`Processing batch ${batchNum}/${totalBatches} (${batch.length} stocks)`);
                
                const batchPromises = batch.map(async (symbol) => {
                    try {
                        const [stockInfo, analysis] = await Promise.all([
                            this.getStockInfo(symbol),
                            this.analyzeDividendRatio(symbol, 2) // Use 2 years for faster processing
                        ]);
                        
                        if (!stockInfo || !analysis) {
                            return null;
                        }
                        
                        // Calculate dividend data
                        const currentYear = new Date().getFullYear();
                        const lastYear = currentYear - 1;
                        
                        const thisYearDividends = analysis.dividendData.filter(div => 
                            new Date(div.date).getFullYear() === currentYear
                        );
                        const lastYearDividends = analysis.dividendData.filter(div => 
                            new Date(div.date).getFullYear() === lastYear
                        );
                        
                        const thisYearTotal = thisYearDividends.reduce((sum, div) => sum + div.amount, 0);
                        const lastYearTotal = lastYearDividends.reduce((sum, div) => sum + div.amount, 0);
                        
                        // Calculate average dividend yield
                        const avgYield = analysis.analysis.length > 0 
                            ? analysis.analysis.reduce((sum, item) => sum + item.dividendYield, 0) / analysis.analysis.length
                            : 0;
                        
                        // Get latest net income from profit data
                        const latestProfit = analysis.profitData && analysis.profitData.length > 0 
                            ? analysis.profitData[analysis.profitData.length - 1].netIncome
                            : null;
                        
                        processed++;
                        if (processed % 50 === 0) {
                            console.log(`Processed ${processed}/${marketStocks.length} stocks`);
                        }
                        
                        return {
                            symbol: symbol,
                            name: stockInfo.shortName || stockInfo.longName || symbol,
                            currency: stockInfo.currency || 'USD',
                            price: stockInfo.regularMarketPrice,
                            thisYearDividend: thisYearTotal,
                            lastYearDividend: lastYearTotal,
                            dividendYield: avgYield,
                            netIncome: latestProfit
                        };
                        
                    } catch (error) {
                        // Only log non-delisting errors to reduce noise
                        if (!error.message.includes('may be delisted') && !error.message.includes('No data found')) {
                            console.warn(`Error processing ${symbol}:`, error.message);
                        }
                        return null;
                    }
                });
                
                const batchResults = await Promise.all(batchPromises);
                const validResults = batchResults.filter(stock => stock !== null);
                stocks.push(...validResults);
                
                // Shorter delay between batches for better performance
                if (i + batchSize < marketStocks.length) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
            }
            
            // Sort by dividend yield (highest first)
            stocks.sort((a, b) => b.dividendYield - a.dividendYield);
            
            console.log(`Successfully processed ${stocks.length}/${marketStocks.length} stocks for ${market}`);
            
            return {
                market: market,
                stocks: stocks,
                totalCount: marketStocks.length,
                processedCount: stocks.length,
                timestamp: new Date().toISOString(),
                cacheGenerated: true
            };
            
        } catch (error) {
            console.error(`Error generating comprehensive dividend ranking for ${market}:`, error);
            throw error;
        }
    }

    // Load existing market rankings from cache - called during server startup
    async preloadAllMarketRankings() {
        const markets = ['SGX', 'NASDAQ', 'NYSE', 'LSE', 'TSE', 'HKEX'];
        const results = {};
        
        console.log('📂 Loading existing market rankings from cache...');
        
        for (const market of markets) {
            try {
                const cacheFile = path.join(__dirname, 'cache', `${market.toLowerCase()}_rankings.json`);
                
                // Check if cache file exists
                if (fs.existsSync(cacheFile)) {
                    const stats = fs.statSync(cacheFile);
                    const ageHours = (Date.now() - stats.mtime.getTime()) / (1000 * 60 * 60);
                    
                    try {
                        const cachedData = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
                        const stockCount = cachedData.processedCount || cachedData.stocks?.length || 0;
                        
                        console.log(`✅ ${market} loaded from cache: ${stockCount} stocks (${ageHours.toFixed(1)}h old)`);
                        
                        results[market] = {
                            success: true,
                            stockCount: stockCount,
                            fromCache: true,
                            ageHours: ageHours
                        };
                    } catch (parseError) {
                        console.log(`⚠️  ${market} cache file corrupted, skipping`);
                        results[market] = {
                            success: false,
                            error: 'Cache file corrupted',
                            fromCache: false
                        };
                    }
                } else {
                    console.log(`⚠️  ${market} cache not found, will be generated on first request`);
                    results[market] = {
                        success: false,
                        error: 'Cache file not found',
                        fromCache: false
                    };
                }
                
            } catch (error) {
                console.error(`❌ Failed to load ${market} cache:`, error.message);
                results[market] = {
                    success: false,
                    error: error.message,
                    fromCache: false
                };
            }
        }
        
        const loadedMarkets = Object.values(results).filter(r => r.success);
        const totalStocks = loadedMarkets.reduce((sum, r) => sum + r.stockCount, 0);
        
        console.log(`\n📊 Cache load summary: ${loadedMarkets.length}/${markets.length} markets loaded, ${totalStocks} total stocks`);
        console.log(`💡 To generate missing caches, run: npm run ranking:cache`);
        
        return results;
    }

    // Server-Sent Events endpoint for real-time updates
    setupSSEEndpoint(app) {
        app.get('/api/dividend-ranking/stream/:market', (req, res) => {
            const { market } = req.params;
            
            // Set SSE headers
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'Cache-Control'
            });
            
            // Send initial cached data
            this.loadCachedRankings(market)
                .then(cachedData => {
                    if (cachedData) {
                        res.write(`data: ${JSON.stringify({
                            type: 'initial',
                            data: cachedData
                        })}\n\n`);
                    }
                })
                .catch(error => {
                    res.write(`data: ${JSON.stringify({
                        type: 'error',
                        message: error.message
                    })}\n\n`);
                });
            
            // Send periodic updates (every 5 minutes)
            const updateInterval = setInterval(async () => {
                try {
                    const cachedData = await this.loadCachedRankings(market);
                    if (cachedData) {
                        res.write(`data: ${JSON.stringify({
                            type: 'update',
                            data: cachedData,
                            timestamp: new Date().toISOString()
                        })}\n\n`);
                    }
                } catch (error) {
                    res.write(`data: ${JSON.stringify({
                        type: 'error',
                        message: error.message
                    })}\n\n`);
                }
            }, 5 * 60 * 1000); // 5 minutes
            
            // Clean up on client disconnect
            req.on('close', () => {
                clearInterval(updateInterval);
            });
            
            req.on('error', () => {
                clearInterval(updateInterval);
            });
        });
        
        console.log('SSE endpoints configured for dividend ranking streams');
    }
}

module.exports = SGXStockAnalyzer;