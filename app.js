class EBookApp {
    constructor() {
        this.currentChapter = 1;
        this.currentSection = 1;
        this.totalChapters = 3;
        this.readingStreak = 0;
        this.lastReadDate = null;
        this.isOnline = navigator.onLine;
        this.deferredPrompt = null;
        this.chapterProgress = {
            1: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 6 },
            2: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 5 },
            3: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 4 }
        };
        this.totalReadingTime = 0;
        this.sessionStartTime = Date.now();
        this.isChapterPage = window.location.pathname.includes('chapter');
        this.currentPage = this.getCurrentPageFromURL();

        this.initializeApp();
    }

    initializeApp() {
        this.loadUserData();
        this.setupEventListeners();
        this.updateUI();
        this.startReadingSession();
        this.checkInstallPrompt();

        // Check offline availability on startup
        if (!this.isOnline) {
            console.log('App started offline');
            this.checkOfflineAvailability();
        }

        if (this.isChapterPage) {
            this.setupChapterNavigation();
            this.setupReadingObserver();
        }

        // Check if running as PWA
        if (this.isPWA()) {
            console.log('Running as PWA');
            const installBtn = document.getElementById('installBtn');
            if (installBtn) {
                installBtn.style.display = 'none';
            }
        }
    }

    getCurrentPageFromURL() {
        const path = window.location.pathname;
        if (path.includes('chapter1.html')) return 1;
        if (path.includes('chapter2.html')) return 2;
        if (path.includes('chapter3.html')) return 3;
        return 1;
    }

    loadUserData() {
        // Load reading progress from localStorage
        const savedStreak = localStorage.getItem('ebook_readingStreak');
        const savedLastRead = localStorage.getItem('ebook_lastReadDate');
        const savedTheme = localStorage.getItem('ebook_theme');
        const savedReadingTime = localStorage.getItem('ebook_totalReadingTime');
        const savedProgress = localStorage.getItem('ebook_chapterProgress');

        if (savedStreak) this.readingStreak = parseInt(savedStreak);
        if (savedLastRead) this.lastReadDate = new Date(savedLastRead);
        if (savedTheme) this.setTheme(savedTheme);
        if (savedReadingTime) this.totalReadingTime = parseInt(savedReadingTime);

        if (savedProgress) {
            const progressData = JSON.parse(savedProgress);
            for (const chapter in progressData) {
                if (this.chapterProgress[chapter]) {
                    this.chapterProgress[chapter].readSections = new Set(progressData[chapter].readSections || []);
                    this.chapterProgress[chapter].lastRead = progressData[chapter].lastRead ? new Date(progressData[chapter].lastRead) : null;
                    this.chapterProgress[chapter].progress = progressData[chapter].progress || 0;
                }
            }
        }

        this.updateStreak();
    }

    saveUserData() {
        localStorage.setItem('ebook_readingStreak', this.readingStreak);
        localStorage.setItem('ebook_lastReadDate', new Date().toISOString());
        localStorage.setItem('ebook_totalReadingTime', this.totalReadingTime);

        // Save chapter progress
        const progressToSave = {};
        for (const chapter in this.chapterProgress) {
            progressToSave[chapter] = {
                readSections: Array.from(this.chapterProgress[chapter].readSections),
                lastRead: this.chapterProgress[chapter].lastRead ? this.chapterProgress[chapter].lastRead.toISOString() : null,
                progress: this.chapterProgress[chapter].progress
            };
        }
        localStorage.setItem('ebook_chapterProgress', JSON.stringify(progressToSave));
    }

    updateStreak() {
        const today = new Date().toDateString();

        if (!this.lastReadDate) {
            // First time reading
            this.readingStreak = 1;
            this.lastReadDate = new Date();
        } else {
            const lastRead = new Date(this.lastReadDate).toDateString();
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);

            if (today === lastRead) {
                // Already read today, keep streak
                return;
            } else if (today === new Date(yesterday).toDateString()) {
                // Read yesterday, increment streak
                this.readingStreak++;
            } else {
                // Streak broken
                this.readingStreak = 1;
            }
        }

        this.lastReadDate = new Date();
        this.saveUserData();
    }

    setupEventListeners() {
        // Theme toggle
        const themeToggle = document.getElementById('themeToggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => this.toggleTheme());
        }

        // Install button
        const installBtn = document.getElementById('installBtn');
        if (installBtn) {
            installBtn.addEventListener('click', () => this.installApp());
        }

        // Clear progress
        const clearBtn = document.getElementById('clearProgress');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clearProgress());
        }

        // Continue reading
        const continueBtn = document.getElementById('continueReading');
        if (continueBtn) {
            continueBtn.addEventListener('click', () => this.continueReading());
        }

        // Online/offline detection
        window.addEventListener('online', () => this.updateOnlineStatus(true));
        window.addEventListener('offline', () => this.updateOnlineStatus(false));

        // Before unload - save reading time
        window.addEventListener('beforeunload', () => {
            this.saveReadingTime();
        });

        // Visibility change - track reading time
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.saveReadingTime();
            } else {
                this.sessionStartTime = Date.now();
            }
        });
    }

    setupChapterNavigation() {
        // Sidebar toggle
        const menuToggle = document.getElementById('menuToggle');
        const closeSidebar = document.getElementById('closeSidebar');
        const sidebar = document.getElementById('sidebar');

        if (menuToggle && sidebar) {
            menuToggle.addEventListener('click', () => {
                sidebar.classList.add('open');
            });
        }

        if (closeSidebar && sidebar) {
            closeSidebar.addEventListener('click', () => {
                sidebar.classList.remove('open');
            });
        }

        // Click outside sidebar to close
        document.addEventListener('click', (e) => {
            if (sidebar && sidebar.classList.contains('open') &&
                !sidebar.contains(e.target) &&
                !menuToggle.contains(e.target)) {
                sidebar.classList.remove('open');
            }
        });

        // Table of Contents links
        document.querySelectorAll('.toc-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const sectionId = e.target.getAttribute('href').substring(1);
                this.goToSection(sectionId);

                // Close sidebar on mobile
                if (window.innerWidth < 768 && sidebar) {
                    sidebar.classList.remove('open');
                }
            });
        });

        // Section navigation
        const prevSectionBtn = document.getElementById('prevSection');
        const nextSectionBtn = document.getElementById('nextSection');

        if (prevSectionBtn) {
            prevSectionBtn.addEventListener('click', () => this.navigateSection(-1));
        }

        if (nextSectionBtn) {
            nextSectionBtn.addEventListener('click', () => this.navigateSection(1));
        }

        // Chapter navigation - UPDATED FOR OFFLINE
        const prevChapterBtn = document.getElementById('prevChapter');
        const nextChapterBtn = document.getElementById('nextChapter');

        if (prevChapterBtn) {
            prevChapterBtn.addEventListener('click', () => this.navigateChapter(-1));
        }

        if (nextChapterBtn) {
            nextChapterBtn.addEventListener('click', () => this.navigateChapter(1));
        }

        // Mark chapter complete
        const markCompleteBtn = document.getElementById('markComplete');
        if (markCompleteBtn) {
            markCompleteBtn.addEventListener('click', () => this.markChapterComplete());
        }
    }

    setupReadingObserver() {
        const options = {
            root: null,
            rootMargin: '0px',
            threshold: 0.5
        };

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const sectionId = entry.target.id;
                    const sectionNumber = parseInt(sectionId.replace('section', ''));

                    // Mark section as read
                    this.markSectionAsRead(this.currentPage, sectionNumber);

                    // Update current section
                    this.currentSection = sectionNumber;
                    this.updateUI();
                }
            });
        }, options);

        // Observe all sections for current chapter
        const totalSections = this.chapterProgress[this.currentPage].totalSections;
        for (let i = 1; i <= totalSections; i++) {
            const section = document.getElementById(`section${i}`);
            if (section) {
                observer.observe(section);
            }
        }
    }

    markSectionAsRead(chapter, section) {
        if (!this.chapterProgress[chapter].readSections.has(section)) {
            this.chapterProgress[chapter].readSections.add(section);

            // Update progress percentage
            const total = this.chapterProgress[chapter].totalSections;
            const read = this.chapterProgress[chapter].readSections.size;
            this.chapterProgress[chapter].progress = Math.round((read / total) * 100);

            // Update last read time
            this.chapterProgress[chapter].lastRead = new Date();

            this.saveUserData();
            this.showProgressToast(`Progress: ${this.chapterProgress[chapter].progress}%`);
        }
    }

    markChapterComplete() {
        const chapter = this.currentPage;
        const totalSections = this.chapterProgress[chapter].totalSections;

        // Mark all sections as read
        for (let i = 1; i <= totalSections; i++) {
            this.chapterProgress[chapter].readSections.add(i);
        }

        this.chapterProgress[chapter].progress = 100;
        this.chapterProgress[chapter].lastRead = new Date();

        this.saveUserData();
        this.showProgressToast('Chapter marked as complete! 🎉');
        this.updateUI();
    }

    updateUI() {
        // Update time
        this.updateTime();

        // Update online status
        this.updateOnlineStatus(this.isOnline);

        // Update streak counter
        const streakDays = document.getElementById('streakDays');
        if (streakDays) {
            streakDays.textContent = this.readingStreak;
        }

        const currentStreak = document.getElementById('currentStreak');
        if (currentStreak) {
            currentStreak.textContent = `${this.readingStreak} days`;
        }

        if (this.isChapterPage) {
            this.updateChapterUI();
        } else {
            this.updateHomeUI();
        }
    }

    updateChapterUI() {
        const chapter = this.currentPage;
        const progress = this.chapterProgress[chapter];

        // Update section numbers
        const currentSectionEl = document.getElementById('currentSectionNumber');
        const totalSectionsEl = document.getElementById('totalSections');

        if (currentSectionEl) currentSectionEl.textContent = this.currentSection;
        if (totalSectionsEl) totalSectionsEl.textContent = progress.totalSections;

        // Update progress bar
        const progressFill = document.getElementById('chapterProgressFill');
        const progressText = document.getElementById('chapterProgressText');

        if (progressFill) {
            progressFill.style.width = `${progress.progress}%`;
        }

        if (progressText) {
            progressText.textContent = `${progress.progress}% read`;
        }

        // Update active section in TOC
        document.querySelectorAll('.toc-link').forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#section${this.currentSection}`) {
                link.classList.add('active');
            }
        });

        // Update navigation buttons
        const prevBtn = document.getElementById('prevSection');
        const nextBtn = document.getElementById('nextSection');

        if (prevBtn) prevBtn.disabled = this.currentSection <= 1;
        if (nextBtn) nextBtn.disabled = this.currentSection >= progress.totalSections;
    }

    updateHomeUI() {
        // Update chapter progress badges
        for (let i = 1; i <= this.totalChapters; i++) {
            const progressBadge = document.getElementById(`chap${i}Progress`);
            const lastReadEl = document.getElementById(`chap${i}LastRead`);

            if (progressBadge) {
                progressBadge.textContent = `${this.chapterProgress[i].progress}%`;
            }

            if (lastReadEl && this.chapterProgress[i].lastRead) {
                lastReadEl.textContent = this.formatRelativeTime(this.chapterProgress[i].lastRead);
            }
        }

        // Update total reading time
        const readingTimeEl = document.getElementById('readingTime');
        const totalReadingEl = document.getElementById('totalReading');

        if (readingTimeEl) {
            readingTimeEl.textContent = Math.round(this.totalReadingTime / 60);
        }

        if (totalReadingEl) {
            totalReadingEl.textContent = `${Math.round(this.totalReadingTime / 60)} min`;
        }

        // Update total completion
        const totalCompletionEl = document.getElementById('totalCompletion');
        if (totalCompletionEl) {
            let totalProgress = 0;
            for (let i = 1; i <= this.totalChapters; i++) {
                totalProgress += this.chapterProgress[i].progress;
            }
            const averageProgress = Math.round(totalProgress / this.totalChapters);
            totalCompletionEl.textContent = `${averageProgress}%`;
        }

        // Update last active
        const lastActiveEl = document.getElementById('lastActive');
        if (lastActiveEl && this.lastReadDate) {
            lastActiveEl.textContent = this.formatRelativeTime(this.lastReadDate);
        }

        // Update pages read
        const pagesReadEl = document.getElementById('pagesRead');
        if (pagesReadEl) {
            let totalRead = 0;
            for (let i = 1; i <= this.totalChapters; i++) {
                totalRead += this.chapterProgress[i].readSections.size;
            }
            pagesReadEl.textContent = totalRead;
        }
    }

    formatRelativeTime(date) {
        const now = new Date();
        const diff = now - date;
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days < 7) return `${days}d ago`;
        return date.toLocaleDateString();
    }

    updateTime() {
        const updateClock = () => {
            const now = new Date();
            const timeEl = document.getElementById('currentTime');
            if (timeEl) {
                timeEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }
        };

        updateClock();
        setInterval(updateClock, 60000);
    }

    updateOnlineStatus(online) {
        this.isOnline = online;
        const offlineStatus = document.getElementById('offlineStatus');
        const offlineNotification = document.getElementById('offlineNotification');

        if (online) {
            if (offlineStatus) {
                offlineStatus.innerHTML = '<span class="status-dot"></span> Online';
                offlineStatus.classList.remove('offline');
            }
            if (offlineNotification) {
                offlineNotification.classList.remove('show');
            }
            
            // Clear any offline warning
            const offlineWarning = document.getElementById('offlineWarning');
            if (offlineWarning) {
                offlineWarning.style.display = 'none';
            }
            
            console.log('Back online!');
            
        } else {
            if (offlineStatus) {
                offlineStatus.innerHTML = '<span class="status-dot"></span> Offline';
                offlineStatus.classList.add('offline');
            }
            if (offlineNotification) {
                offlineNotification.classList.add('show');
                setTimeout(() => {
                    offlineNotification.classList.remove('show');
                }, 5000);
            }
            
            // Show offline warning on chapter pages
            if (this.isChapterPage) {
                this.showOfflineWarning();
            }
            
            console.log('Went offline');
        }
    }

    navigateSection(direction) {
        const chapter = this.currentPage;
        const totalSections = this.chapterProgress[chapter].totalSections;
        const newSection = this.currentSection + direction;

        if (newSection >= 1 && newSection <= totalSections) {
            this.currentSection = newSection;
            this.updateUI();

            // Scroll to section
            const section = document.getElementById(`section${this.currentSection}`);
            if (section) {
                section.scrollIntoView({ behavior: 'smooth' });
            }
        }
    }

    // ============ UPDATED OFFLINE NAVIGATION METHODS ============
    
    navigateChapter(direction) {
        const newChapter = this.currentPage + direction;

        if (newChapter >= 1 && newChapter <= this.totalChapters) {
            // Determine the URL based on chapter number
            let url = '';
            switch(newChapter) {
                case 1: url = 'chapter1.html'; break;
                case 2: url = 'chapter2.html'; break;
                case 3: url = 'chapter3.html'; break;
                default: url = 'index.html';
            }
            
            // Check if we're offline
            if (!this.isOnline) {
                this.checkIfCached(url)
                    .then(isCached => {
                        if (isCached) {
                            console.log('Chapter cached, navigating offline:', url);
                            window.location.href = url;
                        } else {
                            this.showProgressToast('⚠️ This chapter is not available offline. Please connect to internet first.');
                        }
                    })
                    .catch(() => {
                        this.showProgressToast('⚠️ This chapter is not available offline.');
                    });
            } else {
                window.location.href = url;
            }
        } else if (newChapter < 1) {
            // Going to home page
            window.location.href = 'index.html';
        } else {
            // Beyond last chapter
            window.location.href = 'index.html';
        }
    }

    // New method to check if content is cached
    checkIfCached(url) {
        return new Promise((resolve, reject) => {
            if ('caches' in window) {
                caches.match(url)
                    .then(response => {
                        resolve(!!response);
                    })
                    .catch(() => {
                        resolve(false);
                    });
            } else {
                resolve(false);
            }
        });
    }

    // Check offline availability on startup
    checkOfflineAvailability() {
        const currentPath = window.location.pathname;
        const filename = currentPath.split('/').pop() || 'index.html';
        
        // Skip check for home page and offline page
        if (filename === 'index.html' || filename === 'offline.html') {
            return;
        }
        
        this.checkIfCached(`./${filename}`)
            .then(isCached => {
                if (!isCached) {
                    console.log('Current page not cached, redirecting to offline page');
                    window.location.href = 'offline.html';
                } else {
                    console.log('Current page is cached, showing offline warning');
                    this.showOfflineWarning();
                }
            });
    }

    // Show offline warning on chapter pages
    showOfflineWarning() {
        // Create or show offline warning element
        let warning = document.getElementById('offlineWarning');
        
        if (!warning) {
            warning = document.createElement('div');
            warning.id = 'offlineWarning';
            warning.style.cssText = `
                position: fixed;
                top: 80px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(255, 193, 7, 0.9);
                color: #856404;
                padding: 12px 20px;
                border-radius: 8px;
                z-index: 9999;
                font-weight: 500;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                text-align: center;
                max-width: 90%;
                animation: slideDown 0.3s ease;
            `;
            warning.innerHTML = '⚠️ You are viewing cached content. Some features may be limited.';
            document.body.appendChild(warning);
            
            // Add CSS animation
            const style = document.createElement('style');
            style.textContent = `
                @keyframes slideDown {
                    from { top: 60px; opacity: 0; }
                    to { top: 80px; opacity: 1; }
                }
            `;
            document.head.appendChild(style);
            
            // Auto-hide after 10 seconds
            setTimeout(() => {
                if (warning) {
                    warning.style.opacity = '0';
                    warning.style.transition = 'opacity 0.5s ease';
                    setTimeout(() => {
                        if (warning && warning.parentNode) {
                            warning.parentNode.removeChild(warning);
                        }
                    }, 500);
                }
            }, 10000);
        }
    }

    continueReading() {
        // Find the chapter with the highest progress that's not 100%
        let continueChapter = 1;
        let highestProgress = 0;

        for (let i = 1; i <= this.totalChapters; i++) {
            if (this.chapterProgress[i].progress < 100 && this.chapterProgress[i].progress > highestProgress) {
                highestProgress = this.chapterProgress[i].progress;
                continueChapter = i;
            }
        }

        // Determine URL
        let url = '';
        switch(continueChapter) {
            case 1: url = 'chapter1.html'; break;
            case 2: url = 'chapter2.html'; break;
            case 3: url = 'chapter3.html'; break;
        }
        
        // Check offline availability
        if (!this.isOnline && url) {
            this.checkIfCached(url)
                .then(isCached => {
                    if (isCached) {
                        window.location.href = url;
                    } else {
                        this.showProgressToast('⚠️ Chapter not available offline. Please connect to internet.');
                    }
                })
                .catch(() => {
                    this.showProgressToast('⚠️ Unable to load chapter offline.');
                });
        } else if (url) {
            window.location.href = url;
        } else {
            window.location.href = 'index.html';
        }
    }

    goToSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) {
            section.scrollIntoView({ behavior: 'smooth' });

            // Update current section
            const sectionNumber = parseInt(sectionId.replace('section', ''));
            this.currentSection = sectionNumber;
            this.updateUI();
        }
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

        this.setTheme(newTheme);

        // Update button text
        const themeToggle = document.getElementById('themeToggle');
        if (themeToggle) {
            themeToggle.innerHTML = newTheme === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode';
        }
    }

    setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('ebook_theme', theme);
    }

    clearProgress() {
        if (confirm('Are you sure you want to clear all reading progress and streaks?')) {
            localStorage.removeItem('ebook_readingStreak');
            localStorage.removeItem('ebook_lastReadDate');
            localStorage.removeItem('ebook_totalReadingTime');
            localStorage.removeItem('ebook_chapterProgress');
            localStorage.removeItem('ebook_theme');

            // Reset to defaults
            this.readingStreak = 0;
            this.lastReadDate = null;
            this.totalReadingTime = 0;

            this.chapterProgress = {
                1: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 6 },
                2: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 5 },
                3: { readSections: new Set(), lastRead: null, progress: 0, totalSections: 4 }
            };

            this.saveUserData();
            this.updateUI();

            // Reset theme to light
            this.setTheme('light');
            const themeToggle = document.getElementById('themeToggle');
            if (themeToggle) {
                themeToggle.innerHTML = '🌙 Dark Mode';
            }

            this.showProgressToast('All progress cleared!');
        }
    }

    startReadingSession() {
        this.updateStreak();
        this.sessionStartTime = Date.now();
    }

    saveReadingTime() {
        const sessionTime = Date.now() - this.sessionStartTime;
        this.totalReadingTime += Math.floor(sessionTime / 1000); // Convert to seconds
        this.saveUserData();
        this.sessionStartTime = Date.now();
    }

    checkInstallPrompt() {
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;

            // Show install button
            const installBtn = document.getElementById('installBtn');
            if (installBtn) {
                installBtn.style.display = 'flex';
                installBtn.style.alignItems = 'center';
                installBtn.style.gap = '0.5rem';
                installBtn.innerHTML = '📱 Install App';
            }

            // Show notification about installation
            setTimeout(() => {
                this.showProgressToast('App can be installed for offline use');
            }, 3000);
        });

        // Check if app is already installed
        window.addEventListener('appinstalled', (evt) => {
            console.log('App was installed');
            const installBtn = document.getElementById('installBtn');
            if (installBtn) {
                installBtn.style.display = 'none';
            }
            this.showProgressToast('App installed successfully!');
        });
    }

    async installApp() {
        if (!this.deferredPrompt) {
            alert('App is already installed or cannot be installed on this browser.');
            return;
        }

        // Show prompt
        this.deferredPrompt.prompt();

        // Wait for user response
        const { outcome } = await this.deferredPrompt.userChoice;

        if (outcome === 'accepted') {
            console.log('User accepted the install prompt');
            const installBtn = document.getElementById('installBtn');
            if (installBtn) {
                installBtn.style.display = 'none';
            }
            this.showProgressToast('App installation started!');
        } else {
            console.log('User dismissed the install prompt');
            this.showProgressToast('You can install later from menu');
        }

        this.deferredPrompt = null;
    }

    isPWA() {
        return window.matchMedia('(display-mode: standalone)').matches ||
            window.navigator.standalone === true;
    }

    showProgressToast(message) {
        const toast = document.getElementById('progressToast');
        const toastMessage = document.getElementById('toastMessage');

        if (toast && toastMessage) {
            toastMessage.textContent = message;
            toast.classList.add('show');

            setTimeout(() => {
                toast.classList.remove('show');
            }, 3000);
        } else {
            // Fallback toast if element doesn't exist
            console.log('Toast:', message);
            alert(message);
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.ebookApp = new EBookApp();

    // Initialize MathJax if available
    if (window.MathJax) {
        setTimeout(() => {
            window.MathJax.typesetPromise();
        }, 1000);
    }
});

// Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        navigator.serviceWorker.register('sw.js')
            .then(function(registration) {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);

                // Check for updates
                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    console.log('ServiceWorker update found!');

                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            // New content available
                            if (window.ebookApp && window.ebookApp.showProgressToast) {
                                window.ebookApp.showProgressToast('New version available! Reload to update.');
                            }
                        }
                    });
                });
            })
            .catch(function(err) {
                console.log('ServiceWorker registration failed: ', err);
            });
    });
}

// Add iOS PWA detection
if (window.navigator.standalone === true) {
    document.documentElement.classList.add('ios-pwa');
}