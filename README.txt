NEKOSTAGE 0.6.0 - visualizer band kartun
by nekonotpoi

APA INI
  Band kartun 5 orang (RIKU drum, KAI gitar, MIRA bass, SORA keyboard, NEKO vokal)
  main di panggung 3D, gerakannya ngikutin lagu kamu. Hasilnya bisa di-export jadi MP4.

ISI FOLDER
  nekostage.exe   mesin app (dibuat dari BUILD.bat, lihat di bawah)
  web\           tampilan app. Boleh diedit tanpa compile ulang: ubah file, lalu refresh browser.
  web\assets\   gambar karakter, alat musik, crowd, panggung
  backend\       source code Rust untuk nekostage.exe
  tools\         script Python untuk motong sheet gambar hijau jadi aset
  media\         lagu yang kamu masukkan (dibuat otomatis)
  projects\      project yang disimpan (dibuat otomatis)
  exports\       hasil video (dibuat otomatis)

BARU DI 0.6.0 (editing lebih gampang)
  Project
  - Project default: app langsung membuka project contoh "testing" (tanpa lagu, masukin lagu sendiri).
    Tombol Baru membuka project kosong di tab baru, project yang lagi dibuka tetap utuh.
    Demo band lama masih ada: tambahkan ?demo di alamat app.
  - Nama project dan nama klip bisa diedit langsung (klik nama project di atas, dobel klik klip).
  Band & panggung
  - Seret kartu personel dari panel Band ke timeline (kapan dia main) atau ke layar panggung
    (di mana dia berdiri). Personel hanya tampil saat ada klipnya di timeline.
  - Panel Posisi di panggung: geser personel kiri/kanan/depan/belakang. Tiap klip bisa punya
    posisi sendiri; pindah posisi pas cut kamera langsung lompat, tanpa kelihatan jalan.
  - Panel Props panggung: geser, sembunyikan dan tampilkan lagi props (disimpan per preset panggung).
  - Klip RIKU sekarang klip biasa; dobel klik untuk buka lajur ketukan (kick/snare/hi-hat/crash).
    Klip tanpa ketukan sendiri main pola dasar otomatis.
  - Klip personel yang ditaruh bersebelahan tetap terpisah (tidak menyatu lagi).
  Kamera & lampu
  - Panel kiri Shot kamera dan Lampu: seret kartu ke timeline. Wide jadi kamera default di bawah
    semua klip (bisa dihapus). Lampu kosong sampai kamu isi sendiri.
  - Panel Kamera (kanan): preset shot + geser manual kiri/kanan, atas/bawah, maju/mundur, zoom.
  - Gerak kamera per klip dengan kecepatan 0.25-3x: dolly in/out, parallax, truck, pan,
    crane naik/turun, arc, zoom pelan, vertigo, handheld, drone.
  - Lajur kurva di bawah Kamera: keyframe gerak manual seperti automation (klik = keyframe,
    tarik naik-turun = nilai, kiri-kanan = waktu, klik kanan = hapus).
  - Klip kamera & lampu bisa diseret dari badannya, dipotong (S / tombol Potong / dobel klik),
    dan menempel rapat dengan klip sebelahnya. Magnet snap tanpa kedip, Shift = geser bebas.
  Audio
  - Seret file audio dari PC langsung ke app. Beberapa stem sekaligus otomatis masuk ke slot
    pemainnya sesuai nama file (drum, bass, gitar, keys/piano, vocal/vox).
  - Baris Audio di atas Confetti, tiap stem punya lajur sendiri dengan nama file dan gelombangnya;
    grup Audio bisa dilipat / dibuka.
  Tampilan
  - Bagian panel bisa dilipat, judulnya tebal dengan ikon.

BARU DI 0.5.6
  - KAI & MIRA: tangan petik di atas pickup dan mengayun melintasi senar; tangan fret pindah posisi
    di neck mengikuti beat (jari di fretboard, telapak di bawah neck, lengan di belakang gitar).
  - RIKU: tangan baru (lengan mulus, kepalan menggenggam stik, bahu keluar dari lubang kaos);
    mukul hi-hat / snare / tom / crash sesuai ketukan, stik naik saat diangkat.
  - NEKO: satu tangan pegang stand dengan lengan serong, tangan lain santai / terangkat saat vokal keras;
    pose berganti halus.
  - Kamera orbit mengayun di depan panggung (tidak lewat belakang backdrop lagi).
  - Panel Edit pose tidak lagi menutupi panggung; muncul hanya dari tombolnya.

BARU DI 0.55
  - Tangan band: lengan kartun dengan lengan baju sesuai outfit, kepalan saat pegang stik / stand.
  - RIKU mukul tom dengan stik, siku keluar ke samping.
  - Mic dan stand mic NEKO 3D, tangannya pegang tiang stand.
  - Tangan crowd keluar dari bahu (tidak melayang lagi).
  - Kamera low angle di depan monitor panggung.
  - Edit pose tangan: tombol 'Edit pose tangan' di panel kiri, seret titik oranye (siku) dan biru (tangan).

PERTAMA KALI (cukup sekali)
  1. Install Rust: buka https://rustup.rs , download rustup-init.exe, jalankan, pilih opsi 1.
     Kalau ditawari Visual Studio Build Tools, setujui (butuh beberapa GB, sekali saja).
  2. Double-click BUILD.bat. Tunggu sampai muncul "Selesai". Muncul nekostage.exe.
  3. Untuk export video: download ffmpeg (https://www.gyan.dev/ffmpeg/builds/ ,
     pilih ffmpeg-release-essentials.zip), ambil bin\ffmpeg.exe, taruh di sebelah nekostage.exe.
  Paling gampang: download NEKOSTAGE-windows.zip dari halaman Releases di GitHub.
  Isinya sudah ada nekostage.exe dan ffmpeg.exe, tinggal extract lalu double-click.

TEMPLATE BAWAAN
  Sejak 0.6.0 app membuka web\templates\default_project.json (lihat BARU DI 0.6.0).
  Demo lama (buka dengan ?demo) memuat project "template_band" (tanpa lagu), 160 BPM,
  kamera sudah diarahkan per bar (intro SORA-KAI-MIRA, NEKO masuk saat vokal, RIKU saat drum masuk,
  chorus pakai wide + crash + confetti, momen a cappella close up NEKO, outro orbit).
  Repo ini tidak menyertakan lagu: masukin lagu sendiri lewat AUTO atau STEMS, lalu "Deteksi beat otomatis".
  File template: web\templates\template_band.json (dibuat ulang oleh tools\make_template.py).

CARA PAKAI
  1. Double-click nekostage.exe. Jendela hitam muncul dan browser kebuka otomatis.
     Jangan tutup jendela hitamnya selama app dipakai.
  2. AUTO: klik "Pilih file..." di panel Audio, pilih lagu (mp3, wav, flac, ogg, m4a).
     Ketukan drum, tempo, bagian main tiap pemain, kamera dan efek langsung diisi ke timeline.
  3. STEMS: klik tombol STEMS di atas, lalu isi file per pemain (drum, gitar, bass,
     keyboard, vokal). Tiap pemain digerakkan track-nya sendiri, lebih akurat dari AUTO.
  4. Atur outfit pemain (panel kiri), crowd, efek panggung, kamera (otomatis atau manual).
  5. Simpan / Buka untuk project. Export video untuk bikin MP4 (16:9 atau 9:16 Shorts).

TIMELINE (bawah, kayak video editor)
  Baris     : Audio · RIKU Drum (kick, snare, hi-hat, crash) · KAI Gitar · MIRA Bass · SORA Keyboard
              · NEKO Vokal · Kamera · Efek (confetti)
  Aturan    : pemain cuma gerak di bagian yang ada kotak "main"/"nyanyi" di barisnya.
              RIKU gerak kalau ada ketukan drum di dekat situ.
  Deteksi beat otomatis : isi ulang seluruh timeline dari lagu (ketukan, bagian main, kamera, efek).
  Klik di baris drum/efek        tambah ketukan / confetti
  Seret di baris pemain           bikin bagian main baru
  Seret kotak / ujung kotak       geser / ubah panjang
  Klik kanan (atau Alt+klik)      hapus
  Dobel klik di baris kamera      potong klip kamera jadi dua, lalu pilih shot & pemain di toolbar
  Kamera otomatis                 isi ulang jalur kamera saja
  Scroll = geser, Ctrl+scroll = zoom, Seluruh lagu = lihat semua, Ctrl+Z = undo, Delete = hapus pilihan
  Snap ke ketukan                 semua yang digeser nempel ke grid 1/16

JALUR EFEK (bawah kamera)
  Warna lampu    : klip warna per bagian lagu. Klik klip lalu pilih warna di toolbar,
                   atau klik warna di panel kanan (mengubah klip di posisi playhead). Dobel klik = potong.
  Confetti       : klik = tambah ledakan confetti
  Strobe / Asap  : seret = bagian di mana strobe (ikut snare) / asap nyala
  Energi crowd   : klik = tambah titik, seret titik naik/turun = crowd makin heboh/santai, klik kanan = hapus
  Klip kamera    : toolbar punya pilihan transisi per klip (cut / halus)

IMPORT
  Import gambar sendiri (panel kiri): sheet latar hijau dari prompt doc -> dipotong otomatis.
    Jenis: ekspresi wajah 3x3, outfit 1 set, outfit 3 kolom, gitar/bass, crowd 2x4.
    Disimpan di web\assets\custom (pakai nekostage.exe) dan muncul di pilihan dengan tanda bintang.
  Import MIDI (toolbar timeline): file .mid dari FL Studio/DAW. Tiap track bisa jadi drum RIKU
    (peta General MIDI) atau bagian main pemain lain. Pas 100% sama not di DAW.

PANGGUNG & ALAT
  Panggung: FESTIVAL, CLUB, IDOL ARENA (crowd & warna lampu ikut menyesuaikan).
  Crowd: FESTIVAL, IDOL FANS, METAL. Tiap pemain bisa ganti outfit (7 pilihan) dan alat:
  drum 4 gaya, gitar 5, bass 4, keyboard 4 (termasuk keytar & grand piano), mic 4.

EXPORT
  Resolusi 720p / 1080p / Shorts 1080x1920 / 1440p / 4K, 30 atau 60 fps.
  Isi "Dari" dan "Sampai" untuk export sebagian lagu (mis. 0:51 sampai 1:18 untuk Shorts).
  Mode 9:16 otomatis menjaga pemain tetap di tengah.

TOMBOL
  Spasi              play / pause
  Klik timeline      loncat ke detik itu
  Klik pemain        kamera fokus ke pemain itu (mode manual)

KALAU ADA MASALAH
  - Browser nggak kebuka: buka manual alamat yang tertulis di jendela hitam (http://127.0.0.1:7777/).
  - Export gagal: cek ffmpeg.exe ada di sebelah nekostage.exe.
  - Ketukan kurang pas di AUTO: pakai mode STEMS dengan track drum terpisah.
