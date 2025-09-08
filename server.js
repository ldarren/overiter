const express = require('express');
const cors = require('cors');
const path = require('path');
const SGXStockAnalyzer = require('./stockData');

const app = express();
const PORT = process.env.PORT || 3000;
const analyzer = new SGXStockAnalyzer();

// Global variable to track server initialization
let serverReady = false;
let preloadResults = null;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Serve the main app for all page routes
const pageRoutes = ['/', '/rank', '/ranking', '/history', '/individual', '/analysis', '/months', '/calendar'];
pageRoutes.forEach(route => {
    app.get(route, (req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });
});

app.get('/api/stocks', (req, res) => {
    try {
        const stocks = analyzer.getSGXStocks();
        res.json({ stocks });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get stock list' });
    }
});

app.get('/api/analyze/:symbol', async (req, res) => {
    try {
        const { symbol } = req.params;
        const years = parseInt(req.query.years) || 5;
        
        console.log(`Analyzing ${symbol} for ${years} years...`);
        
        const analysis = await analyzer.analyzeDividendRatio(symbol, years);
        res.json(analysis);
    } catch (error) {
        console.error('Analysis error:', error);
        res.status(500).json({ 
            error: 'Failed to analyze stock', 
            message: error.message 
        });
    }
});

app.get('/api/stock-info/:symbol', async (req, res) => {
    try {
        const { symbol } = req.params;
        const stockInfo = await analyzer.getStockInfo(symbol);
        
        if (!stockInfo) {
            return res.status(404).json({ error: 'Stock not found' });
        }
        
        res.json(stockInfo);
    } catch (error) {
        console.error('Stock info error:', error);
        res.status(500).json({ 
            error: 'Failed to get stock info', 
            message: error.message 
        });
    }
});

app.get('/api/dividend-ranking/:market', async (req, res) => {
    try {
        const { market } = req.params;
        console.log(`Loading dividend ranking for ${market}...`);
        
        const ranking = await analyzer.getDividendRanking(market);
        res.json(ranking);
    } catch (error) {
        console.error('Dividend ranking error:', error);
        res.status(500).json({ 
            error: 'Failed to get dividend ranking', 
            message: error.message 
        });
    }
});

// Get dividend months data for specific stocks
app.post('/api/dividend-months', async (req, res) => {
    try {
        const { symbols, market } = req.body;
        
        if (!symbols || !Array.isArray(symbols) || symbols.length === 0) {
            return res.status(400).json({ error: 'No symbols provided' });
        }
        
        console.log(`Fetching dividend months for ${symbols.length} stocks from ${market}...`);
        
        const dividendMonths = {};
        
        // Process stocks in batches to avoid overwhelming the API
        const batchSize = 5;
        for (let i = 0; i < symbols.length; i += batchSize) {
            const batch = symbols.slice(i, i + batchSize);
            const batchPromises = batch.map(async (symbol) => {
                try {
                    const dividendData = await analyzer.getDividendData(symbol, 2); // Get 2 years of data
                    if (dividendData && dividendData.events && dividendData.events.dividends) {
                        const dividends = Object.values(dividendData.events.dividends);
                        // Get the most recent year's dividends
                        const recentDividends = dividends
                            .filter(div => div.date && new Date(div.date).getTime() > Date.now() - 365 * 24 * 60 * 60 * 1000)
                            .map(div => ({
                                date: div.date,
                                amount: div.amount,
                                month: new Date(div.date).getMonth() + 1 // 1-12
                            }));
                        
                        if (recentDividends.length > 0) {
                            dividendMonths[symbol] = recentDividends;
                        }
                    }
                } catch (error) {
                    console.error(`Error fetching dividend data for ${symbol}:`, error);
                    // Continue with other stocks even if one fails
                }
            });
            
            await Promise.all(batchPromises);
            
            // Small delay between batches to be respectful to the API
            if (i + batchSize < symbols.length) {
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }
        
        res.json({
            market,
            dividendMonths,
            processedCount: Object.keys(dividendMonths).length,
            totalRequested: symbols.length
        });
    } catch (error) {
        console.error('Dividend months error:', error);
        res.status(500).json({ 
            error: 'Failed to get dividend months data', 
            message: error.message 
        });
    }
});

// Setup SSE endpoints
analyzer.setupSSEEndpoint(app);

// Add server status endpoint
app.get('/api/server-status', (req, res) => {
    res.json({
        ready: serverReady,
        preloadResults: preloadResults,
        timestamp: new Date().toISOString()
    });
});

// Add endpoint to trigger manual cache refresh
app.post('/api/refresh-cache/:market', async (req, res) => {
    try {
        const { market } = req.params;
        console.log(`Manual cache refresh requested for ${market}`);
        
        const rankings = await analyzer.generateComprehensiveDividendRanking(market);
        await analyzer.saveCachedRankings(market, rankings);
        
        res.json({
            success: true,
            market: market,
            stockCount: rankings.processedCount,
            timestamp: rankings.timestamp
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Start server with smart cache loading
async function startServer() {
    console.log('🚀 Starting Overiter - SGX Dividend Analyzer...');
    
    try {
        // Smart preload - only generate what's needed
        preloadResults = await analyzer.preloadAllMarketRankings();
        serverReady = true;
        
        app.listen(PORT, () => {
            console.log(`\n✅ Server ready on http://localhost:${PORT}`);
            console.log('📈 Available endpoints:');
            console.log('  GET /api/stocks - Get list of SGX stocks');
            console.log('  GET /api/analyze/:symbol - Analyze dividend ratio for a stock');
            console.log('  GET /api/stock-info/:symbol - Get basic stock information');
            console.log('  GET /api/dividend-ranking/:market - Get dividend ranking for a market (cached)');
            console.log('  GET /api/dividend-ranking/stream/:market - SSE stream for real-time updates');
            console.log('  GET /api/server-status - Server and cache status');
            console.log('  POST /api/refresh-cache/:market - Manually refresh market cache');
            
            const successfulMarkets = Object.entries(preloadResults)
                .filter(([, result]) => result.success)
                .map(([market, result]) => `${market}(${result.stockCount})`)
                .join(', ');
            
            console.log(`\n🎯 Markets ready: ${successfulMarkets}`);
            console.log('\n💡 Cache generation commands:');
            console.log('  npm run ranking:cache              # Generate all market caches');
            console.log('  npm run ranking:cache:sgx          # Generate SGX cache only');
            console.log('  npm run ranking:cache:force        # Force regenerate all caches');
            console.log('\n🚀 All dividend rankings served from cache for instant responses!');
        });
        
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
    console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\n🛑 Received SIGINT, shutting down gracefully...');
    process.exit(0);
});

// Start the server
startServer();