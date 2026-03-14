🌿 ColabFlora: Bahçe ve Ekonomi Sistemi
Bu doküman, ColabFlora uygulamasının temelini oluşturan Market, Envanter ve Bahçe (Garden) sistemlerinin Firebase entegrasyonunu ve işleyiş mantığını kapsar.

🚀 Genel Bakış
Uygulama, kullanıcıların Pomodoro seanslarıyla kazandığı Flora birimini kullanarak bir dijital bahçe kurmasını ve yönetmesini sağlar. Sistem, veritabanı tutarlılığını korumak için Firebase Firestore'un "Atomic Transactions" yapısını kullanır.

🛠 Teknik Mimari
1. Economy Service (services/economyService.ts)
Tüm backend mantığı bu servis üzerinden yürütülür:
buyItem: Kullanıcının bakiyesini (totalFlora) kontrol eder. Yeterli bakiye varsa runTransaction ile parayı düşer ve envantere (inventory) ilgili öğeyi ekler.
sellItem: Envanterdeki ürünleri kontrol eder, ürünü düşer ve alış fiyatının %50'sini iade eder.
plantSeed: Tohumu envanterden siler ve bahçeye (users/{uid}/garden) currentExp: 0 ve requiredExp: 2 başlangıç değerleriyle ekler.
waterFlower: Envanterdeki 'Can Suyu' miktarını 1 azaltır ve çiçeğin gelişim seviyesini (Progressive Leveling) hesaplayarak currentLevel günceller.
uprootFlower: Bahçedeki bir slotu temizler (deleteDoc). Bu işlemde herhangi bir iade yapılmaz.
2. State Management (store/useEconomyStore.ts)
Veriler Zustand ile yönetilir ve Firestore ile real-time (anlık) senkronize edilir:
Üçlü Snapshot Dinleyicisi: Profil verileri, Envanter ve Bahçe için ayrı onSnapshot dinleyicileri bulunur.
Su & Tohum Ayrımı: Envanterdeki öğeler type alanına göre otomatik olarak filtrelenir; sular sayaçta, tohumlar ise tohum çantasında listelenir.
🎮 Oyun Dengesi ve Level Sistemi
Çiçeklerin büyümesi Kademeli Zorlaşma (Scaling) mantığına göre tasarlanmıştır. Çiçeklerin her seviye atlaması için gereken "Su" miktarı artar:

Seviye Geçişi	Gereken Su (Exp)
Level 1 → 2	2 Su
Level 2 → 3	4 Su
Level 3 → 4	6 Su
Level 4 → 5	8 Su
Level 5 → 6	Maksimum Seviye
📱 Kullanıcı Arayüzü (UI) Özellikleri
🌸 Bahçe (Garden)
Dinamik İlerleme Çubuğu: Çiçeğin tecrübe puanı currentExp / requiredExp * 100 formülüyle görselleştirilir.
İlerleme Metni: Kullanıcıya net bilgi verilir (Örn: "1 / 4 Su").
Sökme (Uproot): Her çiçeğin yanında bulunan kırmızı çöp kutusu ikonu, onay mekanizmasıyla çalışır ve slotu anında boşaltır.
🛒 Market
Kategori Filtreleme: Tohumlar ve Can Suyu farklı kategorilerde sunulur.
Anlık Bakiye: Satın alma yapıldığı anda üst köşedeki Flora miktarı güncellenir.
🧪 Test ve Doğrulama Adımları
Kazanç: Pomodoro bitirerek Flora kazanıldığını doğrula.
Satın Alma: Marketten tohum ve su al; envantere düştüğünü kontrol et.
Ekme: Bahçeye ekilen çiçeğin 0 / 2 Su ile başladığını gör.
Gelişim: Sulama yaptıkça barın dolduğunu ve hedefe ulaşıldığında level atladığını doğrula.
Sökme: Çiçeği sök ve yerinin tekrar + (boş slot) olduğunu onayla.