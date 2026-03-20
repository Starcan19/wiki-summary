document.getElementById('summarize').addEventListener('click', async () => {
  const loading = document.getElementById('loading');
  const btn = document.getElementById('summarize');
  
  loading.style.display = 'block';
  btn.disabled = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab.url.includes('wikipedia.org')) {
      throw new Error('Lütfen bir Wikipedia sayfası açın!');
    }

    showStatus('İçerik alınıyor...', 'success');

    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: getWikipediaContent
    });

    const content = result.result;
    
    if (!content) {
      throw new Error('İçerik alınamadı');
    }
    
    if (!content.content || content.content.trim().length < 10) {
      throw new Error('Sayfa içeriği çok kısa veya boş');
    }
    
    showStatus('Özet oluşturuluyor...', 'success');
    const summary = localSummarize(content.content, content.title);
    
    showStatus('PDF hazırlanıyor...', 'success');
    createPDF(content.title, summary, content.imageUrl);
    
    showStatus('PDF oluşturuldu!', 'success');
  } catch (error) {
    console.error('Hata:', error);
    showStatus('Hata: ' + error.message, 'error');
  } finally {
    loading.style.display = 'none';
    btn.disabled = false;
  }
});

function getWikipediaContent() {
  // Kaynak referans numaralarını kaldır: [1], [2], [12] vb.
  function cleanText(text) {
    return text.replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
  }
  
  const title = document.querySelector('h1.firstHeading')?.innerText || 
                document.querySelector('h1')?.innerText || 
                'Wikipedia';
  
  // Farklı seçicileri dene
  let paragraphs = Array.from(document.querySelectorAll('.mw-parser-output > p'))
    .map(p => cleanText(p.innerText))
    .filter(text => text.length > 20);
  
  // Eğer paragraf bulunamazsa, diğer seçicileri dene
  if (paragraphs.length === 0) {
    paragraphs = Array.from(document.querySelectorAll('#mw-content-text p, .mw-body-content p'))
      .map(p => cleanText(p.innerText))
      .filter(text => text.length > 20);
  }
  
  // Hala bulunamazsa, tüm metni al
  if (paragraphs.length === 0) {
    const allText = document.querySelector('.mw-parser-output, #mw-content-text, .mw-body-content')?.innerText || '';
    paragraphs = [cleanText(allText)].filter(text => text.length > 20);
  }
  
  const firstImage = document.querySelector('.infobox img, .thumbimage, .mw-file-description img');
  let imageUrl = null;
  
  if (firstImage) {
    imageUrl = firstImage.src;
    if (imageUrl.includes('/thumb/')) {
      imageUrl = imageUrl.replace(/\/thumb(\/.*?)\/\d+px-.*$/, '$1');
    }
  }
  
  return {
    title,
    content: paragraphs.join('\n\n'),
    imageUrl
  };
}

// Yerel Özetleme Algoritması - Optimize Edilmiş
const STOP_WORDS = new Set([
  'için', 'olan', 'olarak', 've', 'ile', 'bir', 'bu', 'şu',
  'o', 'biz', 'siz', 'onlar', 'ben', 'sen', 'kendi', 'her', 'bazı', 'tüm',
  'çok', 'daha', 'en', 'gibi', 'kadar', 'sonra', 'önce', 'arasında', 'üzerinde',
  'altında', 'içinde', 'dışında', 'yani', 'çünkü', 'ancak', 'fakat', 'ama',
  'ise', 'de', 'da', 'ki', 'mi', 'mı', 'mu', 'mü', 'the', 'and', 'for',
  'that', 'this', 'with', 'from', 'have', 'been', 'were', 'was', 'are', 'is'
]);

function extractWords(text) {
  return text.toLowerCase()
    .replace(/[^\wçğıöşüâîû]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3);
}

function calculateWordFrequency(words) {
  const freq = {};
  for (const word of words) {
    if (!STOP_WORDS.has(word)) {
      freq[word] = (freq[word] || 0) + 1;
    }
  }
  return freq;
}

function scoreSentence(sentence, wordFreq, titleWords, index, totalSentences) {
  const words = extractWords(sentence);
  if (words.length === 0) return { score: 0, penalty: true };
  
  let score = 0;
  for (const word of words) {
    if (wordFreq[word]) score += wordFreq[word];
  }
  score /= words.length;
  
  // Başlık ilişkisi bonusu
  for (const tw of titleWords) {
    if (tw.length > 3 && sentence.toLowerCase().includes(tw)) {
      score *= 1.5;
    }
  }
  
  // İlk cümleler bonusu
  if (index < 3) score *= 1.3;
  
  // Uzunluk cezası
  if (words.length < 5 || words.length > 40) score *= 0.7;
  
  return { score, words: words.length };
}

function localSummarize(text, title) {
  const sentences = text
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 15);
  
  if (sentences.length === 0) {
    return text.substring(0, 1200);
  }
  
  const words = extractWords(text);
  const wordFreq = calculateWordFrequency(words);
  const titleWords = title.toLowerCase().split(/\s+/);
  
  const scoredSentences = sentences.map((sentence, index) => {
    const { score, words: wordCount, penalty } = scoreSentence(
      sentence, wordFreq, titleWords, index, sentences.length
    );
    return { sentence, score, index, penalty };
  }).filter(s => !s.penalty);
  
  // En yüksek skorlu cümleleri seç
  scoredSentences.sort((a, b) => b.score - a.score);
  
  // A4 sayfasını dolduracak şekilde daha uzun özet
  const maxSentences = Math.min(25, Math.max(8, Math.floor(sentences.length * 0.6)));
  const selected = scoredSentences.slice(0, maxSentences);
  
  // Orijinal sıraya göre sırala
  selected.sort((a, b) => a.index - b.index);
  
  let summary = selected.map(s => s.sentence).join(' ');
  
  // A4 sayfasını iyi doldurmak için uzunluk kontrolü - cümleleri tam kes
  if (summary.length > 1800) {
    // Tam cümle bulana kadar geri git
    let cutIndex = 1800;
    while (cutIndex > 0 && !/[.!?]\s/.test(summary.charAt(cutIndex))) {
      cutIndex--;
    }
    // Eğer noktalama bulduysa orada kes, yoksa orijinal uzunluğu kullan
    if (cutIndex > 0) {
      summary = summary.substring(0, cutIndex + 1);
    }
  }
  
  // Başlık ekle
  if (!summary.startsWith(title)) {
    summary = `${title}, ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
  }
  
  return summary;
}

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = `status ${type}`;
  setTimeout(() => {
    status.textContent = '';
    status.className = 'status';
  }, 3000);
}

function createPDF(title, summary, imageUrl) {
  const imageHtml = imageUrl ? `
    <div class="image-container">
      <img src="${imageUrl}" alt="${title}" onerror="this.style.display='none'" crossorigin="anonymous">
    </div>
  ` : '';
  
  const formattedSummary = summary
    .split(/(?<=[.!?])\s+/)
    .reduce((acc, sentence, i) => {
      if (i % 3 === 0 && i > 0) {
        return acc + '</p><p>' + sentence + ' ';
      }
      return acc + sentence + ' ';
    }, '<p>')
    .trim();
  
  const finalHtml = formattedSummary.endsWith('</p>') ? formattedSummary : formattedSummary + '</p>';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    @page { 
      size: A4; 
      margin: 0;
    }
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body { 
      font-family: 'Georgia', 'Times New Roman', serif; 
      line-height: 1.8;
      width: 210mm;
      height: 297mm;
      margin: 0 auto;
      padding: 20mm;
      background: white;
      color: #333;
    }
    .page-container {
      height: 257mm;
      display: flex;
      flex-direction: column;
    }
    .header {
      text-align: center;
      margin-bottom: 20px;
      padding-bottom: 15px;
      border-bottom: 2px solid #333;
    }
    h1 { 
      color: #1a1a1a;
      font-size: 28px;
      font-weight: 700;
      margin-bottom: 10px;
      letter-spacing: -0.5px;
    }
    .meta { 
      color: #666; 
      font-size: 12px;
      font-family: 'Arial', sans-serif;
      display: flex;
      justify-content: center;
      gap: 15px;
      margin-top: 8px;
    }
    .meta-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .image-container {
      text-align: center;
      margin: 20px 0;
    }
    .image-container img {
      max-width: 100%;
      max-height: 150px;
      border: 1px solid #ddd;
      padding: 5px;
      background: white;
    }
    .article-content {
      flex: 1;
      text-align: justify;
      hyphens: auto;
    }
    .article-content p {
      margin-bottom: 15px;
      font-size: 13px;
      line-height: 1.8;
      text-indent: 20px;
    }
    .article-content p:first-of-type {
      font-size: 14px;
      font-weight: 500;
    }
    .article-content p:first-of-type::first-letter {
      font-size: 42px;
      font-weight: bold;
      float: left;
      line-height: 1;
      margin: 0 8px 0 0;
      color: #333;
    }
    .footer { 
      margin-top: 20px;
      padding-top: 15px;
      text-align: center; 
      color: #999; 
      font-size: 10px;
      font-family: 'Arial', sans-serif;
      border-top: 1px solid #ddd;
    }
    .print-button {
      background: #333;
      color: white;
      border: none;
      padding: 15px 35px;
      font-size: 16px;
      cursor: pointer;
      border-radius: 5px;
      margin: 20px auto;
      display: block;
      font-weight: 600;
      font-family: 'Arial', sans-serif;
      box-shadow: 0 4px 15px rgba(0,0,0,0.2);
      transition: all 0.3s ease;
    }
    .print-button:hover {
      background: #000;
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(0,0,0,0.3);
    }
    @media print {
      body { 
        padding: 15mm;
      }
      .print-button { 
        display: none !important; 
      }
    }
  </style>
</head>
<body>
  <button class="print-button" onclick="window.print()">
    PDF Olarak Kaydet (Ctrl+P)
  </button>
  
  <div class="page-container">
    <div class="header">
      <h1>${title}</h1>
      <div class="meta">
        <span class="meta-item">${new Date().toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
        <span class="meta-item">Yerel Özetleme</span>
        <span class="meta-item">Wikipedia Özeti</span>
      </div>
    </div>
    
    ${imageHtml}
    
    <div class="article-content">
      ${finalHtml}
    </div>
    
    <div class="footer">
      <p>Bu özet Wikipedia içeriğinden yerel algoritma kullanılarak oluşturulmuştur.</p>
      <p>${new Date().getFullYear()} Wikipedia Summarizer</p>
    </div>
  </div>
  
  <script>
    document.addEventListener('DOMContentLoaded', function() {
      const button = document.querySelector('.print-button');
      if (button) {
        button.addEventListener('click', function() {
          window.print();
        });
      }
    });
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const newWindow = window.open(url, '_blank');
  
  if (!newWindow) {
    alert('Pop-up engellendi! Lütfen tarayıcı ayarlarından pop-up izni verin.');
  }
}