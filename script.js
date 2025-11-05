// JavaScript Logic for Movie Explorer App

// NOTE: The API key has been set to a public demo key to prevent the 401 Unauthorized error.
const API_KEY = "6eefaaf1"; 
const BASE_URL = `https://www.omdbapi.com/?apikey=${API_KEY}`; 
const RESULTS_PER_PAGE = 10; 
const MAX_OMDB_PAGES = 10; // Capping total results to 100 to limit API calls

// DOM Element References
const resultsContainer = document.getElementById('resultsContainer');
const searchInput = document.getElementById('searchInput');
const statusMessage = document.getElementById('statusMessage');
const loadMoreBtn = document.getElementById('loadMoreBtn');
const loadingSpinner = document.getElementById('loadingSpinner'); 
const movieModal = document.getElementById('movieModal');
const movieDetailContent = document.getElementById('movieDetailContent');

let currentQuery = '';
let currentType = '';

/**
 * Sets the loading state of the application.
 * @param {boolean} isLoading - True to show spinner, false to hide.
 */
function setLoadingState(isLoading) {
    if (isLoading) {
        loadingSpinner.classList.remove('hidden');
        statusMessage.classList.add('hidden');
        resultsContainer.innerHTML = '';
    } else {
        loadingSpinner.classList.add('hidden');
    }
}

/**
 * Hides the load more button (since all data is fetched at once).
 */
function updateLoadMoreButton() {
    loadMoreBtn.classList.add('hidden');
}

/**
 * Renders the movie cards to the results container.
 * @param {Array<Object>} movies - List of movie objects.
 */
function renderMovies(movies) {
    resultsContainer.innerHTML = '';
    statusMessage.classList.add('hidden');

    // Filter out entries without a valid poster URL
    const filteredMovies = movies.filter(movie => 
        movie.Poster && movie.Poster !== 'N/A' && movie.Poster.startsWith('http')
    );

    if (!filteredMovies || filteredMovies.length === 0) {
        statusMessage.textContent = `No results found with an available poster for "${currentQuery}". Try a different search query.`; 
        statusMessage.classList.remove('hidden');
        updateLoadMoreButton();
        return;
    }

    const movieCardsHtml = filteredMovies.map(movie => {
        // Force HTTPS for poster URL
        const posterUrl = movie.Poster.replace('http:', 'https:');
        
        return `
            <div 
                class="movie-card bg-gray-800 rounded-xl overflow-hidden shadow-2xl hover:shadow-blue-400/50 transition duration-300 transform hover:scale-[1.03] cursor-pointer"
                onclick="openMovieModal('${movie.imdbID}')" 
            >
                <img 
                    src="${posterUrl}" 
                    alt="${movie.Title} Poster" 
                    class="w-full h-72 object-cover rounded-t-xl"
                    onerror="this.closest('.movie-card').remove();"
                >
                <div class="p-4">
                    <h3 class="text-lg font-bold truncate text-white mb-2" title="${movie.Title}">${movie.Title}</h3>
                    <p class="text-sm text-gray-400">
                        <span class="font-medium">${movie.Year}</span> 
                        <span class="uppercase text-xs ml-2 px-2 py-0.5 rounded-full ${movie.Type === 'movie' ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'}">
                            ${movie.Type}
                        </span>
                    </p>
                </div>
            </div>
        `;
    }).join('');

    resultsContainer.insertAdjacentHTML('beforeend', movieCardsHtml);

    updateLoadMoreButton();
}

/**
 * Fetches up to 100 results for a given query and type, handling pagination.
 * @param {string} query - The search term (e.g., 'Action' or 'Matrix').
 * @param {string} type - Optional type filter (e.g., 'movie', 'series').
 */
async function fetchAllResults(query, type = '') {
    setLoadingState(true);

    // Function to handle exponential backoff and retry for API calls
    const fetchWithRetry = async (url, retries = 3) => {
        for (let i = 0; i < retries; i++) {
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                return await response.json();
            } catch (error) {
                if (i === retries - 1) throw error;
                // Exponential backoff: 1s, 2s, 4s delay
                await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, i)));
            }
        }
    };

    try {
        let initialUrl = `${BASE_URL}&s=${encodeURIComponent(query)}&page=1`;
        if (type) {
            initialUrl += `&type=${encodeURIComponent(type)}`;
        }
        
        const data = await fetchWithRetry(initialUrl);
        
        if (data.Response !== 'True' || !data.Search) {
            statusMessage.textContent = data.Error || `No results found for "${query}".`;
            statusMessage.classList.remove('hidden');
            return;
        }
        
        const totalResults = parseInt(data.totalResults, 10);
        let allMovies = data.Search;
        
        // Calculate max pages to fetch, capped at MAX_OMDB_PAGES (10 pages = 100 results)
        const maxPages = Math.min(MAX_OMDB_PAGES, Math.ceil(totalResults / RESULTS_PER_PAGE));
        
        if (maxPages > 1) {
            const fetchPromises = [];
            for (let page = 2; page <= maxPages; page++) {
                let pageUrl = `${BASE_URL}&s=${encodeURIComponent(query)}&page=${page}`;
                if (type) {
                    pageUrl += `&type=${encodeURIComponent(type)}`;
                }
                // Queue up the fetch promises
                fetchPromises.push(fetchWithRetry(pageUrl)); 
            }
            
            const remainingResponses = await Promise.all(fetchPromises);
            
            remainingResponses.forEach(res => {
                if (res.Response === 'True' && res.Search) {
                    allMovies = allMovies.concat(res.Search);
                }
            });
        }

        renderMovies(allMovies);

    } catch (error) {
        console.error("API Fetch Error:", error);
        statusMessage.textContent = 'Failed to fetch data. This may be due to an invalid API key (401 error) or a network connection issue. Try a different query or update the API key.';
        statusMessage.classList.remove('hidden');
    } finally {
        setLoadingState(false);
    }
}

/**
 * Closes the movie detail modal and restores body scroll.
 */
function closeMovieModal() {
    movieModal.classList.add('hidden');
    movieDetailContent.innerHTML = '';
    document.body.style.overflow = 'auto';
}

/**
 * Closes the modal if the user clicks the dark background (backdrop).
 * @param {Event} event - The click event.
 */
function handleBackdropClick(event) {
    if (event.target === movieModal) {
        closeMovieModal();
    }
}

/**
 * Displays a loading state inside the modal.
 */
function renderModalLoading() {
    movieDetailContent.innerHTML = `
        <div class="flex flex-col items-center justify-center py-20 text-blue-400">
            <div class="loading-ring mb-4"></div>
            <p class="text-xl font-semibold">Loading movie details...</p>
        </div>
    `;
}

/**
 * Renders the detailed movie data inside the modal.
 * @param {Object} movie - The full movie detail object.
 */
function renderMovieDetail(movie) {
    const posterUrl = movie.Poster && movie.Poster !== 'N/A' 
        ? movie.Poster.replace('http:', 'https:') 
        : 'https://placehold.co/300x450/1f2937/d1d5db?text=No+Poster';
        
    const renderRatings = (ratings) => {
        if (!ratings || ratings.length === 0 || ratings === 'N/A') return '<p class="text-gray-400">No official ratings available.</p>';
        return ratings.map(r => `
            <span class="inline-block bg-gray-700 text-sm font-medium rounded-full px-3 py-1 mr-2 mb-2">
                ${r.Source}: <span class="text-blue-400 font-bold">${r.Value}</span>
            </span>
        `).join('');
    };
    
    const renderChips = (label, value, className = 'bg-gray-700') => {
        if (!value || value === 'N/A') return '';
        return `
            <div class="text-sm px-4 py-2 rounded-full ${className} text-white font-medium shadow-md">
                <span class="font-bold">${label}:</span> ${value}
            </div>
        `;
    };

    movieDetailContent.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 pt-6">
            <div class="md:col-span-1 flex justify-center">
                <img src="${posterUrl}" alt="${movie.Title} Poster" 
                    class="w-full max-w-xs md:max-w-none h-auto rounded-lg shadow-xl" 
                    onerror="this.src='https://placehold.co/300x450/1f2937/d1d5db?text=No+Poster';"
                />
            </div>
            
            <div class="md:col-span-2">
                <h2 class="text-4xl font-extrabold text-blue-400 mb-2">${movie.Title}</h2>
                <p class="text-xl text-gray-300 font-light mb-4">
                    ${movie.Year} | ${movie.Rated && movie.Rated !== 'N/A' ? movie.Rated : 'Unrated'} | ${movie.Runtime && movie.Runtime !== 'N/A' ? movie.Runtime : 'N/A'}
                </p>
                
                <p class="text-gray-300 leading-relaxed mb-6">${movie.Plot && movie.Plot !== 'N/A' ? movie.Plot : 'Plot summary is not available.'}</p>

                <div class="flex flex-wrap gap-3 mb-6">
                    ${renderChips('Genre', movie.Genre)}
                    ${renderChips('Country', movie.Country)}
                    ${renderChips('Language', movie.Language)}
                    ${renderChips('Box Office', movie.BoxOffice, 'bg-green-600')}
                    ${renderChips('IMDB Rating', movie.imdbRating, 'bg-yellow-600')}
                </div>

                <div class="space-y-4">
                    <p>
                        <span class="font-bold text-gray-200">Director:</span> 
                        <span class="text-blue-300">${movie.Director && movie.Director !== 'N/A' ? movie.Director : 'N/A'}</span>
                    </p>
                    <p>
                        <span class="font-bold text-gray-200">Writers:</span> 
                        <span class="text-gray-300">${movie.Writer && movie.Writer !== 'N/A' ? movie.Writer : 'N/A'}</span>
                    </p>
                    <p>
                        <span class="font-bold text-gray-200">Actors:</span> 
                        <span class="text-gray-300">${movie.Actors && movie.Actors !== 'N/A' ? movie.Actors : 'N/A'}</span>
                    </p>
                </div>

                <hr class="border-gray-700 my-6">

                <h3 class="text-2xl font-bold text-white mb-3">External Ratings</h3>
                <div class="flex flex-wrap">
                    ${renderRatings(movie.Ratings)}
                </div>
            </div>
        </div>
    `;
}

/**
 * Opens the modal and fetches detailed data for a given IMDB ID.
 * @param {string} imdbID - The unique IMDB identifier.
 */
async function openMovieModal(imdbID) {
    movieModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderModalLoading();

    try {
        const detailUrl = `${BASE_URL}&i=${imdbID}&plot=full`; 
        const response = await fetch(detailUrl);
        const movieData = await response.json();

        if (movieData.Response === 'True') {
            renderMovieDetail(movieData);
        } else {
            movieDetailContent.innerHTML = `<div class="text-center py-10 text-xl text-red-400">${movieData.Error || 'Failed to load detailed information.'}</div>`;
        }
    } catch (error) {
        console.error('Error fetching movie details:', error);
        movieDetailContent.innerHTML = `<div class="text-center py-10 text-xl text-red-400">Network error. Could not fetch details.</div>`;
    }
}

/**
 * Initiates a search based on the input field's value.
 */
function handleSearch() {
    const query = searchInput.value.trim();

    if (query === '') {
        // If search is empty, go back to Trending/Initial state
        document.getElementById('trendingFilter').click();
        return;
    }
    
    currentQuery = query;
    currentType = ''; // Clear type filter for a general search

    // Deselect all category buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('bg-blue-600', 'hover:bg-blue-700');
        btn.classList.add('bg-gray-700', 'hover:bg-gray-600');
    });
    
    fetchAllResults(currentQuery, currentType); 
}

/**
 * Initiates a search based on a category filter button.
 * @param {HTMLElement} element - The button element clicked.
 * @param {string} query - The query to search for (e.g., 'Action').
 */
function handleCategory(element, query) {
    // Deselect all category buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('bg-blue-600', 'hover:bg-blue-700');
        btn.classList.add('bg-gray-700', 'hover:bg-gray-600');
    });
    
    // Select the clicked button
    element.classList.remove('bg-gray-700', 'hover:bg-gray-600');
    element.classList.add('bg-blue-600', 'hover:bg-blue-700');

    currentQuery = query;
    currentType = ''; // Default to no type filter for categories

    searchInput.value = '';

    fetchAllResults(currentQuery, currentType);
}

/**
 * Runs on initial page load to start the application with trending movies.
 */
function initialLoad() {
    // We use window.onload to ensure all elements are loaded before attempting to click the button.
    document.getElementById('trendingFilter').click();
}

window.onload = initialLoad;

// Expose functions globally for use in HTML onclick attributes
window.handleSearch = handleSearch;
window.handleCategory = handleCategory;
window.openMovieModal = openMovieModal;
window.closeMovieModal = closeMovieModal;
window.handleBackdropClick = handleBackdropClick;