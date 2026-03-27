/**
 * AST Parser Web Worker
 * Parses code and converts to DNA structure
 * Optimized with pre-compiled regex patterns and caching
 */

// Simple AST-like parser for JavaScript (can be extended)
class SimpleASTParser {
  constructor() {
    this.dnaMapping = {
      'function': { type: 'AT', name: 'Function', color: '#4A90D9' },
      'class': { type: 'AT', name: 'Class', color: '#5BA3E8' },
      'loop': { type: 'GC', name: 'Loop', color: '#7CB342' },
      'for': { type: 'GC', name: 'For Loop', color: '#8BC34A' },
      'while': { type: 'GC', name: 'While Loop', color: '#9CCC65' },
      'if': { type: 'CG', name: 'Condition', color: '#FFA726' },
      'switch': { type: 'CG', name: 'Switch', color: '#FFB74D' },
      'try': { type: 'CG', name: 'Try-Catch', color: '#FFCC80' },
      'variable': { type: 'TA', name: 'Variable', color: '#AB47BC' },
      'const': { type: 'TA', name: 'Constant', color: '#BA68C8' },
      'let': { type: 'TA', name: 'Let', color: '#CE93D8' },
      'var': { type: 'TA', name: 'Var', color: '#E1BEE7' },
      'import': { type: 'TA', name: 'Import', color: '#26A69A' },
      'return': { type: 'AT', name: 'Return', color: '#5CA6A0' },
      'arrow': { type: 'AT', name: 'Arrow Function', color: '#4DB6AC' }
    };
    
    // Pre-compiled regex patterns for better performance
    this.languagePatterns = {
      javascript: [/function\s+\w+/, /class\s+\w+/, /=>/, /\b(const|let|var)\s+\w+/, /\b(if|else|switch|case)\b/, /\b(for|while|do)\b/, /\b(return)\b/, /\b(import|export)\b/, /\b(try|catch|finally)\b/],
      python: [/def\s+\w+/, /class\s+\w+/, /\bif\s+.+:$/, /\bfor\s+.+\bin\b/, /\bwhile\s+.+:$/, /\breturn\b/, /\bimport\s+\w+/, /\btry\s*:/, /\bexcept\b/],
      rust: [/fn\s+\w+/, /struct\s+\w+/, /impl\s+\w+/, /\blet\s+/, /\bif\s+.+\{/, /\bfor\s+.+\bin\b/, /\bwhile\s+.+\{/, /\bmatch\s+/]
    };
    
    // Pre-compiled construct detection patterns
    this.constructPatterns = {};
    for (const key of Object.keys(this.dnaMapping)) {
      this.constructPatterns[key] = new RegExp(`\\b${key}\\b`);
    }
    
    // Cache for parsed results
    this.parseCache = new Map();
    this.CACHE_MAX_SIZE = 100;
  }

  detectLanguage(code) {
    let scores = { javascript: 0, python: 0, rust: 0 };
    
    // Check file extension hints first
    if (typeof self !== 'undefined' && self.location) {
      // Browser context
    }
    
    // Pattern matching
    this.languagePatterns.javascript.forEach(p => {
      if (p.test(code)) scores.javascript++;
    });
    this.languagePatterns.python.forEach(p => {
      if (p.test(code)) scores.python++;
    });
    this.languagePatterns.rust.forEach(p => {
      if (p.test(code)) scores.rust++;
    });
    
    const maxLang = Object.entries(scores).reduce((a, b) => 
      b[1] > a[1] ? b : a, ['javascript', 0])[0];
    
    return maxLang;
  }

  parseCode(code, language = 'javascript') {
    // Check cache first
    const cacheKey = code.substring(0, 200); // Use first 200 chars as key
    if (this.parseCache.has(cacheKey)) {
      return this.parseCache.get(cacheKey).slice(); // Return a copy
    }
    
    const lines = code.split('\n');
    const dnaStrands = [];
    let depth = 0;
    let position = 0;
    
    // Pre-compile brace matching regexes
    const openBraceRegex = /{/g;
    const closeBraceRegex = /}/g;
    
    lines.forEach((line, lineIndex) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) {
        position++;
        return;
      }
      
      // Detect nesting depth using cached regex
      const openBraces = (line.match(openBraceRegex) || []).length;
      const closeBraces = (line.match(closeBraceRegex) || []).length;
      depth = Math.max(0, depth + openBraces - closeBraces);
      
      // Identify code constructs using pre-compiled patterns
      let construct = null;
      
      for (const [key, pattern] of Object.entries(this.constructPatterns)) {
        pattern.lastIndex = 0; // Reset for global regex
        if (pattern.test(trimmed)) {
          construct = { ...this.dnaMapping[key] };
          break;
        }
      }
      
      // Default to variable if no construct found
      if (!construct) {
        if (trimmed.includes('=')) {
          construct = this.dnaMapping['variable'];
        } else if (trimmed.length > 0) {
          construct = { type: 'TA', name: 'Statement', color: '#9E9E9E' };
        }
      }
      
      if (construct) {
        dnaStrands.push({
          ...construct,
          line: lineIndex,
          depth: depth,
          position: position++,
          content: trimmed.substring(0, 50),
          complexity: this.calculateComplexity(trimmed)
        });
      }
    });
    
    // Cache result
    if (this.parseCache.size >= this.CACHE_MAX_SIZE) {
      const firstKey = this.parseCache.keys().next().value;
      this.parseCache.delete(firstKey);
    }
    this.parseCache.set(cacheKey, dnaStrands);
    
    return dnaStrands;
  }

  calculateComplexity(line) {
    let complexity = 1;
    
    // Increase complexity for nested conditions
    const conditionals = (line.match(this.conditionalsRegex) || []).length;
    complexity += conditionals * 2;
    
    // Increase for loops
    const loops = (line.match(this.loopsRegex) || []).length;
    complexity += loops * 3;
    
    // Increase for function calls
    const calls = (line.match(this.functionCallRegex) || []).length;
    complexity += calls * 0.5;
    
    return Math.min(complexity, 10);
  }
  
  // Pre-compiled regex patterns for complexity calculation
  get conditionalsRegex() {
    if (!this._conditionalsRegex) {
      this._conditionalsRegex = /\b(if|else|switch|case|&&|\|\|)\b/g;
    }
    return this._conditionalsRegex;
  }
  
  get loopsRegex() {
    if (!this._loopsRegex) {
      this._loopsRegex = /\b(for|while|do)\b/g;
    }
    return this._loopsRegex;
  }
  
  get functionCallRegex() {
    if (!this._functionCallRegex) {
      this._functionCallRegex = /\w+\s*\(/g;
    }
    return this._functionCallRegex;
  }

  analyzeHealth(dnaStrands) {
    if (dnaStrands.length === 0) return { score: 100, status: 'healthy' };
    
    const avgComplexity = dnaStrands.reduce((sum, s) => sum + s.complexity, 0) / dnaStrands.length;
    const maxDepth = Math.max(...dnaStrands.map(s => s.depth));
    
    let score = 100;
    let issues = [];
    
    // Penalize high complexity
    if (avgComplexity > 5) {
      score -= (avgComplexity - 5) * 10;
      issues.push('High cyclomatic complexity');
    }
    
    // Penalize deep nesting
    if (maxDepth > 5) {
      score -= (maxDepth - 5) * 5;
      issues.push('Deep nesting detected');
    }
    
    // Penalize very long lines
    const longLines = dnaStrands.filter(s => s.content.length > 80).length;
    if (longLines > dnaStrands.length * 0.2) {
      score -= 10;
      issues.push('Many long lines');
    }
    
    score = Math.max(0, Math.min(100, score));
    
    let status = 'healthy';
    if (score < 70) status = 'warning';
    if (score < 40) status = 'critical';
    
    return {
      score: Math.round(score),
      status,
      issues,
      avgComplexity: parseFloat(avgComplexity.toFixed(2)),
      maxDepth
    };
  }

  getDNAColor(healthStatus, baseColor) {
    switch (healthStatus) {
      case 'critical':
        return '#FF5252'; // Red
      case 'warning':
        return '#FFC107'; // Yellow
      default:
        return baseColor;
    }
  }
}

// Worker message handling
self.onmessage = function(e) {
  const { type, code, language } = e.data;
  
  const parser = new SimpleASTParser();
  
  switch (type) {
    case 'parse':
      const lang = language || parser.detectLanguage(code);
      const dnaStrands = parser.parseCode(code, lang);
      const health = parser.analyzeHealth(dnaStrands);
      
      self.postMessage({
        type: 'parse_result',
        dnaStrands,
        health,
        language: lang,
        timestamp: Date.now()
      });
      break;
      
    case 'analyze':
      const analyzedStrands = parser.parseCode(code, language);
      const analyzedHealth = parser.analyzeHealth(analyzedStrands);
      
      self.postMessage({
        type: 'analysis_result',
        health: analyzedHealth,
        strands: analyzedStrands,
        timestamp: Date.now()
      });
      break;
  }
};
