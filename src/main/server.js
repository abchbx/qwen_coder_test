const WebSocket = require('ws');
const chokidar = require('chokidar');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8765;
const wss = new WebSocket.Server({ port: PORT });

console.log(`🧬 Code DNA Server starting on port ${PORT}...`);

// Store connected clients
const clients = new Set();

// File watcher for real-time updates
const watcher = chokidar.watch('.', {
  ignored: /node_modules|\.git/,
  persistent: true,
  ignoreInitial: false
});

// History tracking for time travel
const codeHistory = new Map();
const MAX_HISTORY = 100;

function recordHistory(filePath, content) {
  if (!codeHistory.has(filePath)) {
    codeHistory.set(filePath, []);
  }
  const history = codeHistory.get(filePath);
  history.push({
    timestamp: Date.now(),
    content: content
  });
  // Keep only last N entries
  if (history.length > MAX_HISTORY) {
    history.shift();
  }
}

function getHistory(filePath, index) {
  const history = codeHistory.get(filePath);
  if (!history) return null;
  if (index === -1) return history[history.length - 1];
  return history[index] || null;
}

function getFileHistory(filePath) {
  return codeHistory.get(filePath) || [];
}

// Broadcast to all connected clients
function broadcast(data) {
  const message = JSON.stringify(data);
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Handle file changes
watcher.on('all', (event, filePath) => {
  if (filePath.endsWith('.js') || filePath.endsWith('.py') || 
      filePath.endsWith('.rs') || filePath.endsWith('.ts') ||
      filePath.endsWith('.json') || filePath.endsWith('.html')) {
    
    if (event === 'change' || event === 'add') {
      fs.readFile(filePath, 'utf8', (err, content) => {
        if (err) return;
        
        recordHistory(filePath, content);
        
        broadcast({
          type: 'file_change',
          event: event,
          path: filePath,
          content: content,
          timestamp: Date.now()
        });
      });
    } else if (event === 'unlink') {
      broadcast({
        type: 'file_delete',
        path: filePath,
        timestamp: Date.now()
      });
      codeHistory.delete(filePath);
    }
  }
});

wss.on('connection', (ws) => {
  console.log('🔌 Client connected');
  clients.add(ws);

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      switch (data.type) {
        case 'get_history':
          const history = getFileHistory(data.path);
          ws.send(JSON.stringify({
            type: 'history_response',
            path: data.path,
            history: history
          }));
          break;
          
        case 'time_travel':
          const historical = getHistory(data.path, data.index);
          if (historical) {
            ws.send(JSON.stringify({
              type: 'time_travel_response',
              path: data.path,
              content: historical.content,
              timestamp: historical.timestamp,
              index: data.index
            }));
          }
          break;
          
        case 'analyze_sentiment':
          // Forward sentiment analysis request
          broadcast({
            type: 'sentiment_request',
            path: data.path,
            content: data.content
          });
          break;
          
        case 'health_check':
          ws.send(JSON.stringify({
            type: 'health_response',
            status: 'ok',
            clients: clients.size,
            files: codeHistory.size
          }));
          break;
      }
    } catch (e) {
      console.error('Error parsing message:', e);
    }
  });

  ws.on('close', () => {
    console.log('🔌 Client disconnected');
    clients.delete(ws);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    clients.delete(ws);
  });
});

// Initial scan of existing files
setTimeout(() => {
  const initialFiles = [];
  codeHistory.forEach((history, filePath) => {
    if (history.length > 0) {
      initialFiles.push({
        path: filePath,
        content: history[history.length - 1].content
      });
    }
  });
  
  broadcast({
    type: 'initial_state',
    files: initialFiles
  });
}, 1000);

console.log(`🚀 Code DNA Server ready!`);
console.log(`📁 Watching for file changes...`);
console.log(`🌐 WebSocket: ws://localhost:${PORT}`);
