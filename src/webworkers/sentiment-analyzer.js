/**
 * Sentiment Analysis Web Worker
 * Analyzes code comments and naming for emotional content
 * Optimized with pre-compiled regex patterns
 */

class SentimentAnalyzer {
  constructor() {
    // Pre-compiled regex patterns for better performance
    this.emotionPatterns = {
      anger: [
        /\b(fix|bug|broken|wrong|stupid|idiot|crap|shit|damn|hate)\b/gi,
        /!!!+/,
        /\bTODO\b.*\b(urgent|ASAP|now)\b/gi
      ],
      frustration: [
        /\b(hack|workaround|temporary|quick fix|dirty)\b/gi,
        /\.\.\./,
        /\b(sigh|ugh|meh)\b/gi
      ],
      confidence: [
        /\b(elegant|beautiful|perfect|clever|optimized|efficient)\b/gi,
        /\b(proven|tested|verified)\b/gi
      ],
      uncertainty: [
        /\b(maybe|perhaps|might|could|should|hopefully)\b/gi,
        /\b(I think|not sure|probably)\b/gi,
        /\?\s*$/
      ],
      joy: [
        /\b(yay|awesome|great|nice|love|happy)\b/gi,
        /<3/,
        /(^_^)|(\(o_o\))/g
      ]
    };
    
    this.namingPatterns = {
      chaotic: [/^\w{20,}$/, /^[A-Z]{5,}$/, /^\d+_\w+$/],
      clear: [/^[a-z][a-zA-Z0-9]*$/, /^[a-z]+[A-Z][a-zA-Z0-9]*$/],
      abbreviated: [/^[a-z]{1,2}\d*$/, /^tmp\d*$/, /^var\d*$/]
    };
    
    // Cache for analyzed texts to avoid re-analysis
    this.analysisCache = new Map();
    this.CACHE_MAX_SIZE = 500;
  }

  analyzeText(text) {
    // Check cache first
    const cacheKey = text.substring(0, 100); // Use first 100 chars as key
    if (this.analysisCache.has(cacheKey)) {
      return this.cloneEmotions(this.analysisCache.get(cacheKey));
    }
    
    const emotions = {
      anger: 0,
      frustration: 0,
      confidence: 0,
      uncertainty: 0,
      joy: 0,
      neutral: 1
    };
    
    // Analyze emotion patterns
    for (const [emotion, patterns] of Object.entries(this.emotionPatterns)) {
      patterns.forEach(pattern => {
        // Reset lastIndex for global regex
        pattern.lastIndex = 0;
        const matches = text.match(pattern);
        if (matches) {
          emotions[emotion] += matches.length * 0.3;
          emotions.neutral -= matches.length * 0.1;
        }
      });
    }
    
    // Normalize scores
    const total = Object.values(emotions).reduce((sum, val) => sum + val, 0);
    if (total > 0) {
      for (const key in emotions) {
        emotions[key] = Math.min(1, emotions[key] / total);
      }
    }
    
    // Cache result
    if (this.analysisCache.size >= this.CACHE_MAX_SIZE) {
      // Remove oldest entry
      const firstKey = this.analysisCache.keys().next().value;
      this.analysisCache.delete(firstKey);
    }
    this.analysisCache.set(cacheKey, this.cloneEmotions(emotions));
    
    return emotions;
  }
  
  cloneEmotions(emotions) {
    return { ...emotions };
  }

  analyzeNaming(name) {
    let quality = 'clear';
    let score = 1;
    
    for (const [type, patterns] of Object.entries(this.namingPatterns)) {
      patterns.forEach(pattern => {
        if (pattern.test(name)) {
          quality = type;
          if (type === 'chaotic') score = 0.3;
          if (type === 'abbreviated') score = 0.6;
        }
      });
    }
    
    return { quality, score, name };
  }

  analyzeCode(code) {
    const lines = code.split('\n');
    const results = {
      overall: {
        anger: 0,
        frustration: 0,
        confidence: 0,
        uncertainty: 0,
        joy: 0
      },
      comments: [],
      names: [],
      spikes: [] // DNA spike indicators
    };
    
    lines.forEach((line, index) => {
      // Analyze comments
      const commentMatch = line.match(/(\/\/.*$|#.*$|\/\*[\s\S]*?\*\/)/m);
      if (commentMatch) {
        const comment = commentMatch[0];
        const emotions = this.analyzeText(comment);
        
        results.comments.push({
          line: index,
          text: comment,
          emotions
        });
        
        // Aggregate emotions
        for (const emotion in emotions) {
          results.overall[emotion] += emotions[emotion];
        }
        
        // Detect spikes (strong negative emotions)
        if (emotions.anger > 0.5 || emotions.frustration > 0.5) {
          results.spikes.push({
            line: index,
            type: emotions.anger > emotions.frustration ? 'anger' : 'frustration',
            intensity: Math.max(emotions.anger, emotions.frustration)
          });
        }
      }
      
      // Analyze variable/function names
      const nameMatches = line.match(/\b(const|let|var|function|def|fn)\s+(\w+)/g);
      if (nameMatches) {
        nameMatches.forEach(match => {
          const name = match.split(/\s+/)[1];
          const analysis = this.analyzeNaming(name);
          results.names.push({
            line: index,
            ...analysis
          });
          
          if (analysis.quality === 'chaotic') {
            results.overall.frustration += 0.2;
          }
        });
      }
    });
    
    // Normalize overall scores
    const lineCount = Math.max(1, lines.length);
    for (const emotion in results.overall) {
      results.overall[emotion] = Math.min(1, results.overall[emotion] / lineCount);
    }
    
    // Determine dominant emotion
    const dominantEmotion = Object.entries(results.overall)
      .filter(([_, v]) => v > 0.1)
      .sort((a, b) => b[1] - a[1])[0];
    
    results.dominantEmotion = dominantEmotion ? dominantEmotion[0] : 'neutral';
    results.goldenRatio = results.overall.confidence > 0.5 && 
                          results.overall.joy > 0.3 &&
                          results.overall.anger < 0.2;
    
    return results;
  }

  getDNAModifiers(sentiment) {
    const modifiers = {
      spikes: [],
      goldenRatio: false,
      lesions: [],
      pulse: 'normal'
    };
    
    // Add spikes for angry/frustrated comments
    sentiment.spikes.forEach(spike => {
      modifiers.spikes.push({
        position: spike.line,
        height: spike.intensity * 2,
        type: spike.type
      });
    });
    
    // Golden ratio for elegant code
    if (sentiment.goldenRatio) {
      modifiers.goldenRatio = true;
    }
    
    // Lesions for hacky/temporary code
    sentiment.comments.forEach(comment => {
      if (comment.emotions.frustration > 0.4) {
        modifiers.lesions.push({
          position: comment.line,
          size: comment.emotions.frustration
        });
      }
    });
    
    // Pulse based on overall emotion
    if (sentiment.overall.anger > 0.3) {
      modifiers.pulse = 'fast';
    } else if (sentiment.overall.joy > 0.3) {
      modifiers.pulse = 'smooth';
    }
    
    return modifiers;
  }
}

// Worker message handling
self.onmessage = function(e) {
  const { type, code } = e.data;
  
  const analyzer = new SentimentAnalyzer();
  
  switch (type) {
    case 'analyze':
      const sentiment = analyzer.analyzeCode(code);
      const modifiers = analyzer.getDNAModifiers(sentiment);
      
      self.postMessage({
        type: 'sentiment_result',
        sentiment,
        modifiers,
        timestamp: Date.now()
      });
      break;
      
    case 'analyze_text':
      const textSentiment = analyzer.analyzeText(code);
      
      self.postMessage({
        type: 'text_sentiment_result',
        sentiment: textSentiment,
        timestamp: Date.now()
      });
      break;
  }
};
