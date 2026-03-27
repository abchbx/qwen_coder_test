/**
 * Main Renderer Script
 * Coordinates all components of the Code DNA visualization
 */

class CodeDNAApp {
  constructor() {
    this.ws = null;
    this.dnaRenderer = null;
    this.parserWorker = null;
    this.sentimentWorker = null;
    this.codeHistory = [];
    this.currentHistoryIndex = -1;
    this.debounceTimer = null;
    
    this.init();
  }

  init() {
    // Initialize workers
    this.initWorkers();
    
    // Initialize renderer
    const container = document.getElementById('canvas-container');
    if (container) {
      this.dnaRenderer = new DNARenderer(container);
    }
    
    // Setup event listeners
    this.setupEventListeners();
    
    // Connect to WebSocket server
    this.connectWebSocket();
    
    // Hide loading screen
    setTimeout(() => {
      document.getElementById('loading').classList.add('hidden');
    }, 1000);
    
    console.log('🧬 Code DNA initialized');
  }

  initWorkers() {
    // AST Parser Worker
    try {
      this.parserWorker = new Worker('ast-parser.js');
      this.parserWorker.onmessage = (e) => this.handleParserMessage(e);
    } catch (err) {
      console.warn('Parser worker not available, using main thread');
    }

    // Sentiment Analyzer Worker
    try {
      this.sentimentWorker = new Worker('sentiment-analyzer.js');
      this.sentimentWorker.onmessage = (e) => this.handleSentimentMessage(e);
    } catch (err) {
      console.warn('Sentiment worker not available, using main thread');
    }
  }

  setupEventListeners() {
    const editor = document.getElementById('code-editor');
    if (editor) {
      editor.addEventListener('input', (e) => this.onCodeChange(e));
    }

    const timeSlider = document.getElementById('time-slider');
    if (timeSlider) {
      timeSlider.addEventListener('input', (e) => this.onTimeTravel(e));
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Ctrl+Z for undo/time travel back
      if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        this.timeTravelBack();
      }
      // Ctrl+Y for redo/time travel forward
      if (e.ctrlKey && e.key === 'y') {
        e.preventDefault();
        this.timeTravelForward();
      }
    });
  }

  connectWebSocket() {
    const wsUrl = `ws://localhost:8765`;
    
    try {
      this.ws = new WebSocket(wsUrl);
      
      this.ws.onopen = () => {
        console.log('✅ Connected to Code DNA server');
        this.updateConnectionStatus(true);
        
        // Send initial code
        const editor = document.getElementById('code-editor');
        if (editor && editor.value) {
          this.sendCodeToServer(editor.value);
        }
      };
      
      this.ws.onclose = () => {
        console.log('❌ Disconnected from server');
        this.updateConnectionStatus(false);
        
        // Attempt reconnection
        setTimeout(() => this.connectWebSocket(), 3000);
      };
      
      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.updateConnectionStatus(false);
      };
      
      this.ws.onmessage = (e) => this.handleServerMessage(e);
    } catch (err) {
      console.error('Failed to connect:', err);
      this.updateConnectionStatus(false);
    }
  }

  updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connection-status');
    if (statusEl) {
      statusEl.textContent = connected ? '● Connected' : '● Disconnected';
      statusEl.className = connected ? 'status-connected' : 'status-disconnected';
    }
  }

  onCodeChange(event) {
    const code = event.target.value;
    
    // Debounce analysis
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.analyzeCode(code);
      this.sendCodeToServer(code);
    }, 300);
    
    // Update line count
    const lines = code.split('\n').length;
    document.getElementById('stat-lines').textContent = lines;
  }

  analyzeCode(code) {
    // Send to parser worker
    if (this.parserWorker) {
      this.parserWorker.postMessage({ type: 'parse', code });
    } else {
      // Fallback: parse in main thread
      const parser = new SimpleASTParser();
      const dnaStrands = parser.parseCode(code);
      const health = parser.analyzeHealth(dnaStrands);
      this.updateVisualization(dnaStrands, health);
    }

    // Send to sentiment worker
    if (this.sentimentWorker) {
      this.sentimentWorker.postMessage({ type: 'analyze', code });
    }
  }

  handleParserMessage(event) {
    const { type, dnaStrands, health, language } = event.data;
    
    if (type === 'parse_result') {
      this.updateVisualization(dnaStrands, health, language);
    }
  }

  handleSentimentMessage(event) {
    const { type, sentiment, modifiers } = event.data;
    
    if (type === 'sentiment_result') {
      this.updateEmotions(sentiment);
      
      // Re-render DNA with sentiment modifiers
      if (this.currentStrands && this.currentHealth) {
        this.dnaRenderer.renderDNA(
          this.currentStrands,
          this.currentHealth,
          sentiment
        );
      }
    }
  }

  handleServerMessage(event) {
    try {
      const data = JSON.parse(event.data);
      
      switch (data.type) {
        case 'file_change':
          // Update editor if needed
          break;
          
        case 'history_response':
          this.codeHistory = data.history;
          this.updateTimeSlider();
          break;
          
        case 'time_travel_response':
          this.loadHistoricalVersion(data.content, data.index);
          break;
      }
    } catch (e) {
      console.error('Error parsing server message:', e);
    }
  }

  updateVisualization(strands, health, language) {
    this.currentStrands = strands;
    this.currentHealth = health;
    
    // Get current sentiment if available
    let sentiment = null;
    if (this.currentSentiment) {
      sentiment = this.currentSentiment;
    }
    
    // Render DNA
    if (this.dnaRenderer) {
      this.dnaRenderer.renderDNA(strands, health, sentiment);
      this.dnaRenderer.updateHealthVisuals(health);
    }
    
    // Update stats
    document.getElementById('stat-strands').textContent = strands.length;
    if (language) {
      document.getElementById('stat-language').textContent = 
        language.charAt(0).toUpperCase() + language.slice(1);
    }
    
    // Record history
    this.recordHistory();
  }

  updateEmotions(sentiment) {
    this.currentSentiment = sentiment;
    
    if (this.dnaRenderer) {
      this.dnaRenderer.updateEmotions(sentiment);
    }
  }

  recordHistory() {
    const editor = document.getElementById('code-editor');
    if (!editor) return;
    
    const code = editor.value;
    
    // Only record if different from last entry
    if (this.codeHistory.length > 0 && 
        this.codeHistory[this.codeHistory.length - 1] === code) {
      return;
    }
    
    this.codeHistory.push(code);
    this.currentHistoryIndex = this.codeHistory.length - 1;
    this.updateTimeSlider();
  }

  updateTimeSlider() {
    const slider = document.getElementById('time-slider');
    const label = document.getElementById('time-label');
    
    if (!slider) return;
    
    slider.max = Math.max(1, this.codeHistory.length - 1);
    slider.value = this.currentHistoryIndex >= 0 ? this.currentHistoryIndex : 0;
    
    if (this.currentHistoryIndex === this.codeHistory.length - 1) {
      label.textContent = 'Current version';
    } else {
      const versionsBack = this.codeHistory.length - 1 - this.currentHistoryIndex;
      label.textContent = `${versionsBack} version${versionsBack !== 1 ? 's' : ''} ago`;
    }
  }

  onTimeTravel(event) {
    const index = parseInt(event.target.value);
    this.navigateToHistory(index);
  }

  navigateToHistory(index) {
    if (index < 0 || index >= this.codeHistory.length) return;
    
    const editor = document.getElementById('code-editor');
    if (!editor) return;
    
    editor.value = this.codeHistory[index];
    this.currentHistoryIndex = index;
    this.updateTimeSlider();
    
    // Trigger analysis
    this.analyzeCode(editor.value);
  }

  timeTravelBack() {
    if (this.currentHistoryIndex > 0) {
      this.navigateToHistory(this.currentHistoryIndex - 1);
    }
  }

  timeTravelForward() {
    if (this.currentHistoryIndex < this.codeHistory.length - 1) {
      this.navigateToHistory(this.currentHistoryIndex + 1);
    }
  }

  loadHistoricalVersion(content, index) {
    const editor = document.getElementById('code-editor');
    if (!editor) return;
    
    editor.value = content;
    this.currentHistoryIndex = index;
    this.analyzeCode(content);
    this.updateTimeSlider();
  }

  sendCodeToServer(code) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'code_update',
        content: code,
        timestamp: Date.now()
      }));
    }
  }

  destroy() {
    if (this.ws) {
      this.ws.close();
    }
    if (this.parserWorker) {
      this.parserWorker.terminate();
    }
    if (this.sentimentWorker) {
      this.sentimentWorker.terminate();
    }
    if (this.dnaRenderer) {
      this.dnaRenderer.destroy();
    }
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.codeDNAApp = new CodeDNAApp();
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
  if (window.codeDNAApp) {
    window.codeDNAApp.destroy();
  }
});
