#!/usr/bin/env node

/**
 * Dividend Rankings Cache Generator
 * 
 * This script generates and caches dividend rankings for all supported markets.
 * It can be run independently of the main server for better performance and
 * separation of concerns.
 * 
 * Usage:
 *   node scripts/generate-cache.js [options]
 *   npm run ranking:cache [options]
 * 
 * Options:
 *   --market <market>    Generate cache for specific market only (SGX, NASDAQ, NYSE, LSE, TSE, HKEX)
 *   --force             Force regeneration even if cache is fresh
 *   --quiet             Suppress detailed output
 *   --help              Show this help message
 */

const SGXStockAnalyzer = require('../stockData');
const fs = require('fs').promises;
const path = require('path');

class CacheGenerator {
    constructor() {
        this.analyzer = new SGXStockAnalyzer();
        this.options = this.parseArguments();
    }

    parseArguments() {
        const args = process.argv.slice(2);
        const options = {
            market: null,
            force: false,
            quiet: false,
            help: false
        };

        for (let i = 0; i < args.length; i++) {
            switch (args[i]) {
                case '--market':
                    options.market = args[++i]?.toUpperCase();
                    break;
                case '--force':
                    options.force = true;
                    break;
                case '--quiet':
                    options.quiet = true;
                    break;
                case '--help':
                case '-h':
                    options.help = true;
                    break;
            }
        }

        return options;
    }

    showHelp() {
        console.log(`
Dividend Rankings Cache Generator

Usage:
  node scripts/generate-cache.js [options]
  npm run ranking:cache [options]

Options:
  --market <market>    Generate cache for specific market only
                      (SGX, NASDAQ, NYSE, LSE, TSE, HKEX)
  --force             Force regeneration even if cache is fresh
  --quiet             Suppress detailed output
  --help, -h          Show this help message

Examples:
  npm run ranking:cache                    # Generate cache for all markets
  npm run ranking:cache -- --market SGX   # Generate cache for SGX only
  npm run ranking:cache -- --force        # Force regenerate all caches
        `);
    }

    log(message, force = false) {
        if (!this.options.quiet || force) {
            console.log(message);
        }
    }

    async checkCacheAge(market) {
        try {
            const cacheFile = path.join(__dirname, '../cache', `${market.toLowerCase()}_rankings.json`);
            const stats = await fs.stat(cacheFile);
            const ageHours = (Date.now() - stats.mtime.getTime()) / (1000 * 60 * 60);
            return { exists: true, ageHours };
        } catch (error) {
            return { exists: false, ageHours: Infinity };
        }
    }

    async generateForMarket(market) {
        this.log(`\n=== Generating ${market} Rankings ===`);
        const startTime = Date.now();

        try {
            // Check if cache is fresh (unless --force)
            if (!this.options.force) {
                const { exists, ageHours } = await this.checkCacheAge(market);
                if (exists && ageHours < 6) {
                    this.log(`✅ ${market} cache is fresh (${ageHours.toFixed(1)}h old), skipping`);
                    return { market, success: true, skipped: true, ageHours };
                }
            }

            const rankings = await this.analyzer.generateComprehensiveDividendRanking(market);
            await this.analyzer.saveCachedRankings(market, rankings);

            const duration = (Date.now() - startTime) / 1000;
            this.log(`✅ ${market} completed: ${rankings.processedCount}/${rankings.totalCount} stocks in ${duration.toFixed(1)}s`);

            return {
                market,
                success: true,
                stockCount: rankings.processedCount,
                totalCount: rankings.totalCount,
                duration,
                skipped: false
            };

        } catch (error) {
            const duration = (Date.now() - startTime) / 1000;
            this.log(`❌ ${market} failed after ${duration.toFixed(1)}s: ${error.message}`);
            
            return {
                market,
                success: false,
                error: error.message,
                duration,
                skipped: false
            };
        }
    }

    async run() {
        if (this.options.help) {
            this.showHelp();
            return;
        }

        const startTime = Date.now();
        this.log('🚀 Starting dividend rankings cache generation...', true);

        // Determine which markets to process
        const allMarkets = ['SGX', 'NASDAQ', 'NYSE', 'LSE', 'TSE', 'HKEX'];
        const markets = this.options.market ? [this.options.market] : allMarkets;

        // Validate market selection
        if (this.options.market && !allMarkets.includes(this.options.market)) {
            console.error(`❌ Invalid market: ${this.options.market}`);
            console.error(`Available markets: ${allMarkets.join(', ')}`);
            process.exit(1);
        }

        this.log(`📊 Processing ${markets.length} market${markets.length > 1 ? 's' : ''}: ${markets.join(', ')}`, true);

        // Process each market
        const results = {};
        for (const market of markets) {
            results[market] = await this.generateForMarket(market);
        }

        // Summary
        const totalDuration = (Date.now() - startTime) / 1000;
        const successful = Object.values(results).filter(r => r.success);
        const failed = Object.values(results).filter(r => !r.success);
        const skipped = Object.values(results).filter(r => r.skipped);

        this.log('\n📈 Cache Generation Summary:', true);
        this.log(`⏱️  Total time: ${totalDuration.toFixed(1)}s`, true);
        this.log(`✅ Successful: ${successful.length}`, true);
        this.log(`⏭️  Skipped (fresh): ${skipped.length}`, true);
        this.log(`❌ Failed: ${failed.length}`, true);

        if (successful.length > 0) {
            const totalStocks = successful.reduce((sum, r) => sum + (r.stockCount || 0), 0);
            this.log(`📊 Total stocks processed: ${totalStocks}`, true);
        }

        if (failed.length > 0) {
            this.log('\n❌ Failed markets:', true);
            failed.forEach(result => {
                this.log(`   ${result.market}: ${result.error}`, true);
            });
        }

        // Exit with appropriate code
        const exitCode = failed.length > 0 ? 1 : 0;
        this.log(`\n${exitCode === 0 ? '🎉' : '⚠️'} Cache generation ${exitCode === 0 ? 'completed successfully' : 'completed with errors'}!`, true);
        
        process.exit(exitCode);
    }
}

// Run the cache generator
const generator = new CacheGenerator();
generator.run().catch(error => {
    console.error('💥 Fatal error:', error);
    process.exit(1);
});