# Wikipedia PDF Summarizer

Wikipedia sayfalarini A4 formatinda ozetleyip PDF'e donusturen Chrome eklentisi.

## Ozellikler

- **API Bagimliligi Yok** - Tamamen yerel islem
- Wikipedia sayfalarini otomatik ozetler
- A4 formatinda PDF ciktisi
- Cümle skorlamasi ile akıllı özetleme
- Wikipedia resmi otomatik eklenir
- Basit ve hizli
- Ucretsiz ve acik kaynak

## Yerel Özetleme Algoritması

Eklenti, OpenRouter API yerine yerel bir algoritma kullanır:
- Kelime frekans analizi
- Cümle skorlaması
- Başlık ilişkisi bonusu
- Stop words filtreleme
- Pozisyon bazlı öncelik

## Kurulum

1. `chrome://extensions/` adresine git
2. "Gelistirici modu"nu ac
3. "Paketlenmemis eklenti yukle"
4. Bu klasoru sec

## Kullanim

1. Wikipedia sayfasi ac
2. Eklenti simgesine tikla
3. "Ozetle ve PDF Olustur" butonuna bas
4. Yerel algoritma ile ozet olusacak
5. "PDF Olarak Kaydet" butonuna tikla veya Ctrl+P

## Teknik Detaylar

- Manifest V3 uyumlu
- Yerel JavaScript islemi
- Dinamik PDF olusturma
- Gorsel destek (Wikipedia resimleri)
- Otomatik metin formatlama

## Gizlilik

- Hicbir veri disari gonderilmez
- API key gerekmez
- Internet baglantisi sadece Wikipedia sayfalarini okumak icin kullanilir
- Tum islem tarayicida yerel olarak gerceklesir

## Dosya Yapisi

```
wiki-summary/
├── manifest.json      # Eklenti ayarlari
├── popup.html         # Arayuz
├── popup.js          # Ana mantik ve algoritma
├── styles.css        # Stiller
├── icon.png          # Eklenti ikonu
├── README.md         # Bu dosya
└── policy.md         # Gizlilik politikasi
</parameter>
</write_to_file>