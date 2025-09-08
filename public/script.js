let chart = null;
let selectedStock = '';
let selectedStockInfo = null;
let currentHighlightedIndex = -1;
let validationTimeout = null;
let currentPage = 'dividend-history';
let rankingData = [];
let currentSort = { field: 'yield', direction: 'desc' };
let monthsData = {};
let selectedMonthsStocks = new Set();
let monthsMarketData = {};

// Sidebar toggle function
function toggleSidebar() {
	const sidebar = document.getElementById('sidebar');
	sidebar.classList.toggle('open');
}

// Stock name mapping for better display
const stockNames = {
	'D05.SI': 'DBS Group Holdings Ltd',
	'O39.SI': 'Oversea-Chinese Banking Corp',
	'U11.SI': 'United Overseas Bank Ltd',
	'C6L.SI': 'Singapore Airlines Ltd',
	'Z74.SI': 'Singapore Telecommunications',
	'Y92.SI': 'Thai Beverage PCL',
	'S68.SI': 'Singapore Exchange Ltd',
	'G13.SI': 'Genting Singapore Ltd',
	'H78.SI': 'Hongkong Land Holdings Ltd',
	'C38U.SI': 'CapitaLand Integrated Commercial Trust',
	'C07.SI': 'Jardine Matheson Holdings Ltd',
	'BN4.SI': 'Keppel Ltd',
	'F34.SI': 'Wilmar International Ltd',
	'M44U.SI': 'Mapletree Logistics Trust',
	'C52.SI': 'ComfortDelGro Corporation Ltd'
};

let availableStocks = [];

async function loadStocks() {
	try {
		const response = await fetch('/api/stocks');
		const data = await response.json();
		
		// Store available stocks for searching
		availableStocks = data.stocks.map(stock => ({
			symbol: stock,
			name: stockNames[stock] || stock
		}));
		
		// Initialize search functionality
		initializeStockSearch();
		
	} catch (error) {
		console.error('Error loading stocks:', error);
		showError('Failed to load stock list');
	}
}

function initializeStockSearch() {
	const searchInput = document.getElementById('stockSearch');
	const suggestionsDropdown = document.getElementById('suggestionsDropdown');
	
	// Show suggestions on focus
	searchInput.addEventListener('focus', () => {
		if (searchInput.value.trim() === '') {
			showAllSuggestions();
		} else {
			filterAndShowSuggestions(searchInput.value);
		}
	});
	
	// Filter suggestions on input
	searchInput.addEventListener('input', (e) => {
		const query = e.target.value;
		if (query.trim() === '') {
			showAllSuggestions();
			clearValidation();
		} else {
			filterAndShowSuggestions(query);
			// Debounced validation
			clearTimeout(validationTimeout);
			validationTimeout = setTimeout(() => {
				validateStockSymbol(query);
			}, 3000);
		}
		currentHighlightedIndex = -1;
	});
	
	// Handle keyboard navigation
	searchInput.addEventListener('keydown', (e) => {
		const suggestions = suggestionsDropdown.querySelectorAll('.suggestion-item');
		
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			currentHighlightedIndex = Math.min(currentHighlightedIndex + 1, suggestions.length - 1);
			updateHighlight(suggestions);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			currentHighlightedIndex = Math.max(currentHighlightedIndex - 1, -1);
			updateHighlight(suggestions);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (currentHighlightedIndex >= 0 && suggestions[currentHighlightedIndex]) {
				selectStock(suggestions[currentHighlightedIndex].dataset.symbol);
			}
		} else if (e.key === 'Escape') {
			hideSuggestions();
		}
	});
	
	// Hide suggestions when clicking outside
	document.addEventListener('click', (e) => {
		if (!searchInput.contains(e.target) && !suggestionsDropdown.contains(e.target)) {
			hideSuggestions();
		}
	});
}

function showAllSuggestions() {
	const suggestionsDropdown = document.getElementById('suggestionsDropdown');
	
	suggestionsDropdown.innerHTML = '';
	availableStocks.forEach(stock => {
		const item = createSuggestionItem(stock.symbol, stock.name);
		suggestionsDropdown.appendChild(item);
	});
	
	suggestionsDropdown.classList.add('show');
}

function filterAndShowSuggestions(query) {
	const suggestionsDropdown = document.getElementById('suggestionsDropdown');
	const searchTerm = query.toLowerCase();
	
	// Filter stocks based on symbol or name
	const filteredStocks = availableStocks.filter(stock => 
		stock.symbol.toLowerCase().includes(searchTerm) ||
		stock.name.toLowerCase().includes(searchTerm)
	);
	
	// Add potential direct symbol match (for any stock not in our predefined list)
	if (query.length >= 2 && !filteredStocks.find(s => s.symbol.toLowerCase() === searchTerm)) {
		const potentialSymbol = query.toUpperCase();
		filteredStocks.unshift({
			symbol: potentialSymbol,
			name: `Search for "${potentialSymbol}"`
		});
	}
	
	suggestionsDropdown.innerHTML = '';
	filteredStocks.slice(0, 10).forEach(stock => { // Limit to 10 suggestions
		const item = createSuggestionItem(stock.symbol, stock.name);
		suggestionsDropdown.appendChild(item);
	});
	
	if (filteredStocks.length > 0) {
		suggestionsDropdown.classList.add('show');
	} else {
		hideSuggestions();
	}
}

function createSuggestionItem(symbol, name) {
	const item = document.createElement('div');
	item.className = 'suggestion-item';
	item.dataset.symbol = symbol;
	
	item.innerHTML = `
		<div class="suggestion-symbol">${symbol}</div>
		<div class="suggestion-name">${name}</div>
	`;
	
	item.addEventListener('click', () => selectStock(symbol));
	
	return item;
}

function updateHighlight(suggestions) {
	suggestions.forEach((item, index) => {
		if (index === currentHighlightedIndex) {
			item.classList.add('highlighted');
		} else {
			item.classList.remove('highlighted');
		}
	});
}

function selectStock(symbol) {
	selectedStock = symbol;
	const searchInput = document.getElementById('stockSearch');
	
	// Clear any pending validation
	clearTimeout(validationTimeout);
	
	// Validate the selected stock immediately
	validateStockSymbol(symbol, true);
	
	// Update URL if we're on dividend history page
	if (currentPage === 'dividend-history') {
		const params = { symbol: symbol };
		const yearsSelect = document.getElementById('yearsSelect');
		const years = yearsSelect ? yearsSelect.value : '5';
		if (years && years !== '5') {
			params.years = years;
		}
		updateURL('dividend-history', params);
	}
	
	hideSuggestions();
}

async function validateStockSymbol(query, isDirectSelection = false) {
	const searchInput = document.getElementById('stockSearch');
	const validationMessage = document.getElementById('validationMessage');
	
	// Extract symbol from query if it contains parentheses
	let symbol = query;
	const symbolMatch = query.match(/\(([^)]+)\)$/);
	if (symbolMatch) {
		symbol = symbolMatch[1];
	} else if (query.length >= 2) {
		// For direct typing, try to find exact match or use uppercase
		const exactMatch = availableStocks.find(stock => 
			stock.symbol.toLowerCase() === query.toLowerCase()
		);
		symbol = exactMatch ? exactMatch.symbol : query.toUpperCase();
	}
	
	if (!symbol || symbol.length < 2) {
		clearValidation();
		return;
	}
	
	// Show validating state
	setValidationState('validating');
	
	try {
		const response = await fetch(`/api/stock-info/${symbol}`);
		
		if (response.ok) {
			const stockInfo = await response.json();
			selectedStock = symbol;
			selectedStockInfo = stockInfo;
			
			// Update search input with proper display name
			const displayName = stockInfo.shortName || stockInfo.longName || stockNames[symbol] || symbol;
			searchInput.value = `${displayName} (${symbol})`;
			
			setValidationState('valid');
		} else {
			selectedStock = '';
			selectedStockInfo = null;
			// Keep the user input, just show red border and toast
			setValidationState('invalid');
			showToast('error', 'Invalid Stock Symbol', `Symbol "${symbol}" not found or not supported by Yahoo Finance`, 4000);
		}
	} catch (error) {
		selectedStock = '';
		selectedStockInfo = null;
		// Keep the user input, just show red border and toast
		setValidationState('invalid');
		showToast('error', 'Validation Error', `Unable to validate symbol "${symbol}". Please check your connection.`, 4000);
	}
}

function setValidationState(state) {
	const searchInput = document.getElementById('stockSearch');
	
	// Clear previous states
	searchInput.classList.remove('validating', 'valid', 'invalid');
	
	if (state) {
		searchInput.classList.add(state);
	}
}

function clearValidation() {
	selectedStock = '';
	selectedStockInfo = null;
	setValidationState();
	clearTimeout(validationTimeout);
}

function hideSuggestions() {
	const suggestionsDropdown = document.getElementById('suggestionsDropdown');
	suggestionsDropdown.classList.remove('show');
	currentHighlightedIndex = -1;
}

// Toast notification system
function showToast(type, title, message, duration = 5000) {
	const toastContainer = document.getElementById('toastContainer');
	const toastId = 'toast-' + Date.now();
	
	const toast = document.createElement('div');
	toast.className = `toast ${type}`;
	toast.id = toastId;
	
	toast.innerHTML = `
		<div class="toast-header">
			<span class="toast-title">${title}</span>
			<button class="toast-close" onclick="removeToast('${toastId}')">&times;</button>
		</div>
		<div class="toast-body">${message}</div>
	`;
	
	toastContainer.appendChild(toast);
	
	// Show toast with animation
	setTimeout(() => {
		toast.classList.add('show');
	}, 100);
	
	// Auto-remove after duration
	setTimeout(() => {
		removeToast(toastId);
	}, duration);
}

function removeToast(toastId) {
	const toast = document.getElementById(toastId);
	if (toast) {
		toast.classList.remove('show');
		setTimeout(() => {
			if (toast.parentNode) {
				toast.parentNode.removeChild(toast);
			}
		}, 300);
	}
}

async function analyzeStock() {
		const stockSymbol = selectedStock;
		const years = document.getElementById('yearsSelect').value;
		
		if (!stockSymbol) {
				showError('Please select a stock symbol');
				return;
		}

		// Update URL with current selections
		const params = { symbol: stockSymbol };
		if (years && years !== '5') { // Only add years if it's not the default
			params.years = years;
		}
		updateURL('dividend-history', params);

		hideError();
		hideChart();
		hideStockInfo();
		showLoading();
		disableButton(true);

		try {
				const [analysisResponse, infoResponse] = await Promise.all([
						fetch(`/api/analyze/${stockSymbol}?years=${years}`),
						fetch(`/api/stock-info/${stockSymbol}`)
				]);

				if (!analysisResponse.ok || !infoResponse.ok) {
						throw new Error('Failed to fetch stock data');
				}

				const analysisData = await analysisResponse.json();
				const stockInfo = await infoResponse.json();

				displayStockInfo(stockInfo, analysisData);
				createChart(analysisData);
				document.getElementById('analysisSection').style.display = 'flex';
				
		} catch (error) {
				console.error('Error analyzing stock:', error);
				showError(`Error analyzing ${stockSymbol}: ${error.message}`);
		} finally {
				hideLoading();
				disableButton(false);
		}
}

function displayStockInfo(stockInfo, analysisData) {
		const displayName = stockInfo.shortName || stockInfo.longName || stockNames[stockInfo.symbol] || stockInfo.symbol;
		document.getElementById('analyzedStockName').textContent = `${displayName} (${stockInfo.symbol})`;
		
		document.getElementById('currentPrice').textContent = 
				`${stockInfo.currency} ${stockInfo.regularMarketPrice?.toFixed(2) || 'N/A'}`;
		
		const avgYield = analysisData.analysis.reduce((sum, item) => sum + item.dividendYield, 0) / analysisData.analysis.length;
		document.getElementById('avgDividendYield').textContent = `${avgYield.toFixed(2)}%`;
		
		displayDividendTable(analysisData.dividendData, stockInfo.currency, analysisData.profitData);
		document.getElementById('stockStats').style.display = 'flex';
}

function displayDividendTable(dividendData, currency, profitData = []) {
	if (!dividendData || dividendData.length === 0) return;

	// Group dividends by year
	const dividendsByYear = {};
	dividendData.forEach(div => {
		const date = new Date(div.date);
		const year = date.getFullYear();
		if (!dividendsByYear[year]) {
			dividendsByYear[year] = [];
		}
		dividendsByYear[year].push({
			...div,
			month: date.toLocaleString('default', { month: 'long' }),
			dateStr: date.toLocaleDateString()
		});
	});

	// Group profit data by year
	const profitsByYear = {};
	if (profitData && profitData.length > 0) {
		profitData.forEach(profit => {
			const date = new Date(profit.date);
			const year = date.getFullYear();
			if (!profitsByYear[year]) {
				profitsByYear[year] = [];
			}
			profitsByYear[year].push(profit.netIncome);
		});
	}

	// Sort years in descending order
	const sortedYears = Object.keys(dividendsByYear).sort((a, b) => b - a);
	
	const tbody = document.getElementById('dividendTableBody');
	tbody.innerHTML = '';
	
	sortedYears.forEach(year => {
		const yearDividends = dividendsByYear[year];
		const yearTotal = yearDividends.reduce((sum, div) => sum + div.amount, 0);
		
		// Get profit data for this year (sum of quarterly data)
		const yearProfits = profitsByYear[year] || [];
		const yearNetIncome = yearProfits.reduce((sum, profit) => sum + profit, 0);
		
		// Sort dividends by date within the year
		yearDividends.sort((a, b) => new Date(a.date) - new Date(b.date));
		
		yearDividends.forEach((div, index) => {
			const row = document.createElement('tr');
			const date = new Date(div.date);
			const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
			
			if (index === 0) {
				let yearCell = `<div class="year-cell">${year}</div>`;
				if (yearNetIncome > 0) {
					const profitFormatted = (yearNetIncome / 1000000).toFixed(1); // Convert to millions
					yearCell += `<span class="profit-info">Net Income: ${currency} ${profitFormatted}M</span>`;
				}
				yearCell += `<span class="year-total">Dividends: ${currency} ${yearTotal.toFixed(4)}</span>`;
				
				row.innerHTML = `
					<td>${yearCell}</td>
					<td>${dateStr}</td>
					<td>${currency} ${div.amount.toFixed(4)}</td>
				`;
				if (yearDividends.length > 1) {
					row.cells[0].rowSpan = yearDividends.length;
				}
			} else {
				row.innerHTML = `
					<td>${dateStr}</td>
					<td>${currency} ${div.amount.toFixed(4)}</td>
				`;
			}
			tbody.appendChild(row);
		});
	});
}

function createChart(data) {
	const ctx = document.getElementById('dividendChart').getContext('2d');
		
	if (chart) {
		chart.destroy();
	}

	const labels = data.analysis.map(item => 
		item.date ? new Date(item.date).toLocaleDateString() : ''
	);
		
	const dividendYields = data.analysis.map(item => item.dividendYield);
	const prices = data.analysis.map(item => item.price);

	chart = new Chart(ctx, {
		type: 'line',
		data: {
			labels: labels,
			datasets: [
				{
					label: 'Dividend Yield (%)',
					data: dividendYields,
					borderColor: 'rgb(75, 192, 192)',
					backgroundColor: 'rgba(75, 192, 192, 0.2)',
					yAxisID: 'y'
				},
				{
					label: 'Share Price',
					data: prices,
					borderColor: 'rgb(255, 99, 132)',
					backgroundColor: 'rgba(255, 99, 132, 0.2)',
					yAxisID: 'y1'
				}
			]
		},
		options: {
		animation: false,
			responsive: true,
			maintainAspectRatio: false,
			interaction: {
				mode: 'index',
				intersect: false,
			},
			plugins: {
				title: {
					display: true,
					text: 'Dividend Yield vs Share Price Over Time'
				}
			},
			scales: {
				x: {
					display: true,
					title: {
						display: true,
						text: 'Date'
					}
				},
				y: {
					type: 'linear',
					display: true,
					position: 'left',
					title: {
						display: true,
						text: 'Dividend Yield (%)'
					}
				},
				y1: {
					type: 'linear',
					display: true,
					position: 'right',
					title: {
						display: true,
						text: 'Share Price'
					},
					grid: {
						drawOnChartArea: false,
					},
				}
			}
		}
	});
}

function showLoading() {
		document.getElementById('loading').style.display = 'block';
}

function hideLoading() {
		document.getElementById('loading').style.display = 'none';
}

function showError(message) {
		const errorDiv = document.getElementById('error');
		errorDiv.textContent = message;
		errorDiv.style.display = 'block';
}

function hideError() {
		document.getElementById('error').style.display = 'none';
}

function hideChart() {
		document.getElementById('analysisSection').style.display = 'none';
}

function hideStockInfo() {
		document.getElementById('stockStats').style.display = 'none';
}

function disableButton(disabled) {
		document.getElementById('analyzeBtn').disabled = disabled;
}

// Page switching functionality
function initializeNavigation() {
	const navItems = document.querySelectorAll('.nav-item');
	navItems.forEach(item => {
		item.addEventListener('click', (e) => {
			e.preventDefault();
			const targetPage = item.dataset.page;
			
			// Use routing system for navigation
			if (targetPage === 'dividend-ranking') {
				navigateToRanking();
			} else if (targetPage === 'dividend-history') {
				navigateToHistory();
			} else if (targetPage === 'dividend-months') {
				navigateToMonths();
			}
		});
	});
}

// Dividend Ranking functionality
async function loadMarkets() {
	try {
		const select = document.getElementById('marketSelect');
		select.innerHTML = `
			<option value="">Select a market...</option>
			<option value="SGX">Singapore Exchange (SGX)</option>
			<option value="NASDAQ">NASDAQ</option>
			<option value="NYSE">New York Stock Exchange</option>
			<option value="LSE">London Stock Exchange</option>
			<option value="TSE">Tokyo Stock Exchange</option>
			<option value="HKEX">Hong Kong Stock Exchange</option>
		`;
	} catch (error) {
		console.error('Error loading markets:', error);
		showToast('error', 'Loading Error', 'Failed to load market options', 4000);
	}
}

let currentEventSource = null;

async function loadDividendRanking() {
	const marketSelect = document.getElementById('marketSelect');
	const selectedMarket = marketSelect.value;
	
	if (!selectedMarket) {
		showToast('warning', 'Market Selection', 'Please select a market first', 3000);
		return;
	}

	// Update URL with selected market
	updateURL('dividend-ranking', { market: selectedMarket.toLowerCase() });
	
	// Close existing SSE connection
	if (currentEventSource) {
		currentEventSource.close();
		currentEventSource = null;
	}
	
	// Show loading state
	document.getElementById('rankingLoading').style.display = 'block';
	document.getElementById('rankingError').style.display = 'none';
	document.getElementById('rankingSection').style.display = 'none';
	document.getElementById('loadRankingBtn').disabled = true;
	
	try {
		// First, try to get cached data via regular API for faster initial load
		const response = await fetch(`/api/dividend-ranking/${selectedMarket}`);
		
		if (!response.ok) {
			throw new Error(`Failed to load ranking data: ${response.statusText}`);
		}
		
		const data = await response.json();
		rankingData = data.stocks || [];
		
		displayRankingData(selectedMarket, data);
		
		// Then setup SSE for real-time updates
		setupSSEConnection(selectedMarket);
		
	} catch (error) {
		console.error('Error loading dividend ranking:', error);
		document.getElementById('rankingError').textContent = `Error loading ${selectedMarket} ranking: ${error.message}`;
		document.getElementById('rankingError').style.display = 'block';
		showToast('error', 'Ranking Error', `Failed to load ${selectedMarket} dividend ranking`, 5000);
	} finally {
		document.getElementById('rankingLoading').style.display = 'none';
		document.getElementById('loadRankingBtn').disabled = false;
	}
}

function setupSSEConnection(market) {
	// Setup Server-Sent Events for real-time updates
	currentEventSource = new EventSource(`/api/dividend-ranking/stream/${market}`);
	
	currentEventSource.onmessage = function(event) {
		try {
			const message = JSON.parse(event.data);
			
			switch (message.type) {
				case 'initial':
					// Initial data already loaded via regular API
					console.log(`SSE connected for ${market}`);
					break;
				case 'update':
					// Update data with new information
					const updatedData = message.data;
					if (updatedData && updatedData.stocks) {
						rankingData = updatedData.stocks;
						displayRankingData(market, updatedData);
						showToast('info', 'Data Updated', `${market} dividend rankings refreshed`, 3000);
					}
					break;
				case 'error':
					console.error('SSE error:', message.message);
					showToast('error', 'Update Error', message.message, 4000);
					break;
			}
		} catch (error) {
			console.error('Error parsing SSE message:', error);
		}
	};
	
	currentEventSource.onerror = function(event) {
		console.error('SSE connection error:', event);
		showToast('warning', 'Connection Issue', 'Lost connection to server updates', 3000);
		
		// Reconnect after 5 seconds
		setTimeout(() => {
			if (currentEventSource && currentEventSource.readyState === EventSource.CLOSED) {
				console.log('Attempting to reconnect SSE...');
				setupSSEConnection(market);
			}
		}, 5000);
	};
	
	currentEventSource.onopen = function(event) {
		console.log(`SSE connection opened for ${market}`);
	};
}

function displayRankingData(market, data) {
	// Update header
	document.getElementById('marketTitle').textContent = `Top 50 ${market} Dividend Stocks`;
	document.getElementById('totalStocks').textContent = rankingData.length;
	
	// Calculate average yield
	const avgYield = rankingData.reduce((sum, stock) => sum + (stock.dividendYield || 0), 0) / rankingData.length;
	document.getElementById('avgMarketYield').textContent = `${avgYield.toFixed(2)}%`;
	
	// Sort and limit to top 50
	sortRankingData();
	
	// Show ranking section
	document.getElementById('rankingSection').style.display = 'block';
}

function sortRankingData() {
	const sortField = currentSort.field;
	const sortDirection = currentSort.direction;
	
	rankingData.sort((a, b) => {
		let aValue, bValue;
		
		switch (sortField) {
			case 'yield':
				aValue = a.dividendYield || 0;
				bValue = b.dividendYield || 0;
				break;
			case 'thisYear':
				aValue = a.thisYearDividend || 0;
				bValue = b.thisYearDividend || 0;
				break;
			case 'lastYear':
				aValue = a.lastYearDividend || 0;
				bValue = b.lastYearDividend || 0;
				break;
			default:
				return 0;
		}
		
		if (sortDirection === 'desc') {
			return bValue - aValue;
		} else {
			return aValue - bValue;
		}
	});
	
	// Limit to top 50 and render
	const top50 = rankingData.slice(0, 50);
	renderRankingTable(top50);
}

function renderRankingTable(stocks) {
	const tbody = document.getElementById('rankingTableBody');
	tbody.innerHTML = '';
	
	stocks.forEach((stock, index) => {
		const rank = index + 1;
		const row = document.createElement('tr');
		
		// Rank badge styling
		let rankBadgeClass = 'default';
		if (rank <= 3) rankBadgeClass = 'top-3';
		else if (rank <= 10) rankBadgeClass = 'top-10';
		
		// Yield styling
		let yieldClass = 'yield-low';
		if (stock.dividendYield >= 5) yieldClass = 'yield-high';
		else if (stock.dividendYield >= 3) yieldClass = 'yield-medium';
		
		// Calculate dividend change
		const dividendChange = stock.thisYearDividend - stock.lastYearDividend;
		const changeClass = dividendChange > 0 ? 'positive' : dividendChange < 0 ? 'negative' : '';
		const changeSymbol = dividendChange > 0 ? '↗' : dividendChange < 0 ? '↘' : '→';
		
		row.innerHTML = `
			<td class="rank-col">
				<span class="rank-badge ${rankBadgeClass}">${rank}</span>
			</td>
			<td class="stock-col">
				<div class="stock-info">
					<div class="stock-name">
						<a href="?symbol=${stock.symbol}" class="stock-link" onclick="navigateToStock('${stock.symbol}'); return false;">
							${stock.name} (${stock.symbol})
						</a>
					</div>
					<div class="stock-details">
						<div class="stock-price">Price: ${stock.currency} ${stock.price?.toFixed(2) || 'N/A'}</div>
						${stock.netIncome ? `<div class="stock-profit">Net Income: ${stock.currency} ${(stock.netIncome / 1000000).toFixed(1)}M</div>` : ''}
					</div>
				</div>
			</td>
			<td class="dividend-col">
				<span class="dividend-value">${stock.currency} ${stock.thisYearDividend?.toFixed(4) || '0.0000'}</span>
			</td>
			<td class="dividend-col">
				<span class="dividend-value">${stock.currency} ${stock.lastYearDividend?.toFixed(4) || '0.0000'}</span>
				${dividendChange !== 0 ? `<br><small class="dividend-change ${changeClass}">${changeSymbol} ${Math.abs(dividendChange).toFixed(4)}</small>` : ''}
			</td>
			<td class="yield-col">
				<span class="yield-value ${yieldClass}">${stock.dividendYield?.toFixed(2) || '0.00'}%</span>
			</td>
		`;
		
		tbody.appendChild(row);
	});
}

// Table sorting functionality
function initializeTableSorting() {
	const sortableHeaders = document.querySelectorAll('.ranking-table th.sortable');
	sortableHeaders.forEach(header => {
		header.addEventListener('click', () => {
			const sortField = header.dataset.sort;
			
			// Toggle sort direction if same field, otherwise default to desc
			if (currentSort.field === sortField) {
				currentSort.direction = currentSort.direction === 'desc' ? 'asc' : 'desc';
			} else {
				currentSort.field = sortField;
				currentSort.direction = 'desc';
			}
			
			// Update header styling
			sortableHeaders.forEach(h => {
				h.classList.remove('active', 'asc', 'desc');
			});
			header.classList.add('active', currentSort.direction);
			
			// Re-sort and render
			sortRankingData();
		});
	});
}

// URL routing system
function parseRoute() {
	const path = window.location.pathname;
	const urlParams = new URLSearchParams(window.location.search);
	
	// Route mapping
	const routes = {
		'/': 'dividend-ranking',
		'/rank': 'dividend-ranking', 
		'/ranking': 'dividend-ranking',
		'/history': 'dividend-history',
		'/individual': 'dividend-history',
		'/analysis': 'dividend-history',
		'/months': 'dividend-months',
		'/calendar': 'dividend-months'
	};
	
	// Determine page from path
	let targetPage = routes[path] || 'dividend-ranking';
	
	return {
		page: targetPage,
		params: {
			symbol: urlParams.get('symbol'),
			market: urlParams.get('market'),
			years: urlParams.get('years')
		}
	};
}

function updateURL(page, params = {}) {
	// Map page names to URL paths
	const pagePaths = {
		'dividend-ranking': '/',
		'dividend-history': '/history',
		'dividend-months': '/months'
	};
	
	const path = pagePaths[page] || '/';
	const searchParams = new URLSearchParams();
	
	// Add parameters to URL
	Object.entries(params).forEach(([key, value]) => {
		if (value) {
			searchParams.set(key, value);
		}
	});
	
	const queryString = searchParams.toString();
	const newUrl = path + (queryString ? `?${queryString}` : '');
	
	// Update URL without page reload
	window.history.pushState({ page, params }, '', newUrl);
}

// Initialize the app with comprehensive URL routing support
function initializeApp() {
	// Initialize components first
	loadStocks();
	initializeNavigation();
	initializeTableSorting();
	initializeParameterHandlers();
	
	// Parse current route
	const route = parseRoute();
	console.log('Initializing with route:', route);
	
	// Handle routing
	handleRoute(route);
}

// Initialize event handlers for parameter changes
function initializeParameterHandlers() {
	// Handle years selection changes
	const yearsSelect = document.getElementById('yearsSelect');
	if (yearsSelect) {
		yearsSelect.addEventListener('change', () => {
			// Only update URL if we have a selected stock
			if (selectedStock) {
				const params = { symbol: selectedStock };
				const years = yearsSelect.value;
				if (years && years !== '5') { // Only add years if it's not the default
					params.years = years;
				}
				updateURL('dividend-history', params);
			}
		});
	}
	
	// Handle market selection changes  
	const marketSelect = document.getElementById('marketSelect');
	if (marketSelect) {
		marketSelect.addEventListener('change', () => {
			const selectedMarket = marketSelect.value;
			if (selectedMarket) {
				updateURL('dividend-ranking', { market: selectedMarket.toLowerCase() });
			} else {
				// Clear market parameter if no market selected
				updateURL('dividend-ranking', {});
			}
		});
	}
}

function handleRoute(route) {
	const { page, params } = route;
	
	// Switch to the appropriate page
	switchPage(page);
	
	// Handle page-specific parameters
	if (page === 'dividend-history' && params.symbol) {
		// Auto-fill and analyze the symbol for dividend history
		setTimeout(() => {
			selectStock(params.symbol.toUpperCase());
			if (params.years) {
				const yearsSelect = document.getElementById('yearsSelect');
				if (yearsSelect) {
					yearsSelect.value = params.years;
				}
			}
			analyzeStock();
		}, 500);
	} else if (page === 'dividend-ranking' && params.market) {
		// Auto-select and load the market for dividend ranking
		setTimeout(() => {
			const marketSelect = document.getElementById('marketSelect');
			if (marketSelect) {
				marketSelect.value = params.market.toUpperCase();
				loadDividendRanking();
			}
		}, 500);
	} else if (page === 'dividend-ranking') {
		// Just load markets for dividend ranking
		setTimeout(() => {
			loadMarkets();
		}, 100);
	} else if (page === 'dividend-months') {
		// Load markets for dividend months page
		setTimeout(() => {
			loadMonthsMarkets();
		}, 100);
	}
}

// Function to navigate to individual stock analysis
function navigateToStock(symbol) {
	// Update URL and navigate to dividend history page
	updateURL('dividend-history', { symbol: symbol });
	
	// Handle the route
	handleRoute({
		page: 'dividend-history',
		params: { symbol: symbol }
	});
}

// Handle browser back/forward buttons
window.addEventListener('popstate', function(event) {
	const route = parseRoute();
	handleRoute(route);
});

// Update navigation to use routing
function switchPage(pageId) {
	// Hide current page
	const currentPageElement = document.querySelector('.page.active');
	if (currentPageElement) {
		currentPageElement.classList.remove('active');
	}
	
	// Show target page
	const targetPageElement = document.getElementById(pageId + '-page');
	if (targetPageElement) {
		targetPageElement.classList.add('active');
	}
	
	// Update navigation
	document.querySelectorAll('.nav-item').forEach(item => {
		item.classList.remove('active');
	});
	const targetNavItem = document.querySelector(`[data-page="${pageId}"]`);
	if (targetNavItem) {
		targetNavItem.classList.add('active');
	}
	
	currentPage = pageId;
	
	// Cleanup previous page resources
	if (currentEventSource) {
		currentEventSource.close();
		currentEventSource = null;
	}
}

// Add navigation helper functions
function navigateToRanking(market = null) {
	const params = market ? { market: market } : {};
	updateURL('dividend-ranking', params);
	handleRoute({
		page: 'dividend-ranking',
		params: params
	});
}

function navigateToHistory(symbol = null, years = null) {
	const params = {};
	if (symbol) params.symbol = symbol;
	if (years) params.years = years;
	
	updateURL('dividend-history', params);
	handleRoute({
		page: 'dividend-history',
		params: params
	});
}

function navigateToMonths() {
	updateURL('dividend-months');
	handleRoute({
		page: 'dividend-months',
		params: {}
	});
}

// Dividend Months Page Functions
async function loadMonthsMarkets() {
	try {
		const marketSelect = document.getElementById('monthsMarketSelect');
		if (!marketSelect) return;

		// Available markets
		const markets = [
			{ code: 'SGX', name: 'Singapore Exchange' },
			{ code: 'NASDAQ', name: 'NASDAQ' },
			{ code: 'NYSE', name: 'New York Stock Exchange' },
			{ code: 'LSE', name: 'London Stock Exchange' },
			{ code: 'TSE', name: 'Tokyo Stock Exchange' },
			{ code: 'HKEX', name: 'Hong Kong Exchange' }
		];

		marketSelect.innerHTML = '<option value="">Select a market</option>';
		
		markets.forEach(market => {
			const option = document.createElement('option');
			option.value = market.code;
			option.textContent = `${market.code} - ${market.name}`;
			marketSelect.appendChild(option);
		});

		// Add change event listener
		marketSelect.addEventListener('change', loadMonthsStocks);
	} catch (error) {
		console.error('Error loading markets:', error);
	}
}

async function loadMonthsStocks() {
	const marketSelect = document.getElementById('monthsMarketSelect');
	const stocksList = document.getElementById('monthsStocksList');
	
	if (!marketSelect || !stocksList) return;
	
	const selectedMarket = marketSelect.value;
	if (!selectedMarket) {
		stocksList.innerHTML = '<p class="placeholder">Select a market to view stocks</p>';
		// Clear calendar and data when no market selected
		selectedMonthsStocks.clear();
		monthsData = {};
		monthsMarketData = {};
		generateCalendar();
		return;
	}

	try {
		stocksList.innerHTML = '<p class="placeholder">Loading stocks...</p>';
		
		// Clear previous market data when changing markets
		selectedMonthsStocks.clear();
		monthsData = {};
		monthsMarketData = {};
		generateCalendar(); // Clear calendar immediately
		
		// Fetch cached rankings to get stock list
		const response = await fetch(`/api/dividend-ranking/${selectedMarket}`);
		const data = await response.json();
		
		if (data.stocks && data.stocks.length > 0) {
			stocksList.innerHTML = '';
			// monthsMarketData will be populated in the forEach loop below
			
			data.stocks.forEach(stock => {
				// Store stock data for yield calculation
				monthsMarketData[stock.symbol] = {
					name: stock.name || stock.symbol,
					dividendYield: stock.dividendYield || 0,
					price: stock.price || 0
				};
				
				const stockItem = document.createElement('div');
				stockItem.className = 'stock-item';
				stockItem.id = `stock-item-${stock.symbol}`;
				stockItem.innerHTML = `
					<label class="stock-checkbox">
						<input type="checkbox" value="${stock.symbol}" onchange="toggleStockSelection('${stock.symbol}')">
						<span class="stock-info">
							<span class="stock-symbol">${stock.symbol}</span>
							<span class="stock-name">${stock.name || stock.symbol}</span>
							<span class="stock-yield">${stock.dividendYield ? stock.dividendYield.toFixed(2) + '%' : 'N/A'}</span>
						</span>
					</label>
				`;
				stocksList.appendChild(stockItem);
			});
		} else {
			stocksList.innerHTML = '<p class="placeholder">No stocks available for this market</p>';
		}
	} catch (error) {
		console.error('Error loading stocks:', error);
		stocksList.innerHTML = '<p class="placeholder error">Error loading stocks</p>';
	}
}

function toggleStockSelection(symbol) {
	if (selectedMonthsStocks.has(symbol)) {
		selectedMonthsStocks.delete(symbol);
	} else {
		selectedMonthsStocks.add(symbol);
	}
	
	updateDividendCalendar();
}

function selectAllStocks() {
	const checkboxes = document.querySelectorAll('#monthsStocksList input[type="checkbox"]');
	checkboxes.forEach(checkbox => {
		checkbox.checked = true;
		selectedMonthsStocks.add(checkbox.value);
	});
	updateDividendCalendar();
}

function clearAllStocks() {
	const checkboxes = document.querySelectorAll('#monthsStocksList input[type="checkbox"]');
	checkboxes.forEach(checkbox => {
		checkbox.checked = false;
	});
	selectedMonthsStocks.clear();
	generateCalendar();
}

async function updateDividendCalendar() {
	if (selectedMonthsStocks.size === 0) {
		generateCalendar();
		return;
	}

	const marketSelect = document.getElementById('monthsMarketSelect');
	const market = marketSelect.value;
	
	if (!market) return;

	try {
		document.getElementById('monthsLoading').style.display = 'block';
		
		const response = await fetch('/api/dividend-months', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				symbols: Array.from(selectedMonthsStocks),
				market: market
			})
		});

		const data = await response.json();
		monthsData = data.dividendMonths;
		
		generateCalendar();
		
	} catch (error) {
		console.error('Error fetching dividend data:', error);
		document.getElementById('monthsError').style.display = 'block';
		document.getElementById('monthsError').textContent = 'Error loading dividend data';
	} finally {
		document.getElementById('monthsLoading').style.display = 'none';
	}
}

function generateCalendar() {
	const calendarContainer = document.getElementById('dividendCalendar');
	if (!calendarContainer) return;

	const months = [
		'January', 'February', 'March', 'April', 'May', 'June',
		'July', 'August', 'September', 'October', 'November', 'December'
	];

	const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // February with 29 days

	calendarContainer.innerHTML = '';

	months.forEach((month, monthIndex) => {
		const monthContainer = document.createElement('div');
		monthContainer.className = 'month-container';
		
		const monthHeader = document.createElement('div');
		monthHeader.className = 'month-header';
		monthHeader.textContent = month;
		monthContainer.appendChild(monthHeader);

		const daysGrid = document.createElement('div');
		daysGrid.className = 'days-grid';

		for (let day = 1; day <= daysInMonth[monthIndex]; day++) {
			const dayElement = document.createElement('div');
			dayElement.className = 'day-cell';
			dayElement.textContent = day;

			// Check if any selected stocks have dividends in this month/day
			const dividendsOnThisDay = [];
			Object.entries(monthsData).forEach(([symbol, dividends]) => {
				dividends.forEach(dividend => {
					const dividendDate = new Date(dividend.date);
					if (dividendDate.getMonth() === monthIndex && dividendDate.getDate() === day) {
						dividendsOnThisDay.push({ symbol, ...dividend });
					}
				});
			});

			if (dividendsOnThisDay.length > 0) {
				dayElement.classList.add('has-dividend');
				
				// Create tooltip with dividend yield information
				const tooltipLines = dividendsOnThisDay.map(d => {
					const stockData = monthsMarketData[d.symbol];
					const yieldInfo = stockData && stockData.dividendYield 
						? `${stockData.dividendYield.toFixed(2)}%` 
						: 'N/A';
					return `${d.symbol}: ${yieldInfo} yield`;
				});
				dayElement.title = tooltipLines.join('\n');
				
				// Add click handler to scroll to stock in list
				dayElement.addEventListener('click', () => {
					if (dividendsOnThisDay.length === 1) {
						// Single stock - scroll to it
						scrollToStock(dividendsOnThisDay[0].symbol);
					} else {
						// Multiple stocks - show them in console or could create a popup
						console.log('Multiple stocks with dividends on this day:', dividendsOnThisDay.map(d => d.symbol));
						// For now, scroll to the first one
						scrollToStock(dividendsOnThisDay[0].symbol);
					}
				});
				
				// Add cursor pointer style
				dayElement.style.cursor = 'pointer';
			}

			daysGrid.appendChild(dayElement);
		}

		monthContainer.appendChild(daysGrid);
		calendarContainer.appendChild(monthContainer);
	});
}

function scrollToStock(symbol) {
	const stockElement = document.getElementById(`stock-item-${symbol}`);
	if (stockElement) {
		// Scroll the stock list container to show the stock
		const stocksList = document.getElementById('monthsStocksList');
		if (stocksList) {
			const elementTop = stockElement.offsetTop;
			const containerTop = stocksList.scrollTop;
			const containerHeight = stocksList.clientHeight;
			const elementHeight = stockElement.clientHeight;
			
			// Check if element is not fully visible
			if (elementTop < containerTop || elementTop + elementHeight > containerTop + containerHeight) {
				// Scroll to center the element
				stocksList.scrollTop = elementTop - (containerHeight / 2) + (elementHeight / 2);
			}
			
			// Highlight the stock temporarily
			stockElement.style.backgroundColor = '#e3f2fd';
			stockElement.style.transition = 'background-color 0.3s ease';
			
			setTimeout(() => {
				stockElement.style.backgroundColor = '';
				setTimeout(() => {
					stockElement.style.transition = '';
				}, 300);
			}, 1500);
		}
	}
}

// Run initialization
initializeApp();