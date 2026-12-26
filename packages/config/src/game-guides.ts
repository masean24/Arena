import type { SupportedLocale } from './brand';

export interface GameGuide {
  objective: Record<SupportedLocale, string>;
  controlsDesktop: Record<SupportedLocale, string>;
  controlsMobile: Record<SupportedLocale, string>;
  rules: Record<SupportedLocale, string[]>;
  tip: Record<SupportedLocale, string>;
}

export const GAME_GUIDES: Record<string, GameGuide> = {
  'warmup-blitz': {
    objective: {
      id: 'Cetak skor tertinggi sebelum waktu habis dengan menekan pad yang menyala secepat mungkin.',
      en: 'Score the highest points before the timer ends by hitting each lit target pad as fast as possible.',
    },
    controlsDesktop: {
      id: 'Klik pad yang menyala memakai mouse secepat mungkin.',
      en: 'Click the lit target pad with your mouse as quickly as you can.',
    },
    controlsMobile: {
      id: 'Ketuk langsung pad yang menyala di layar.',
      en: 'Tap the glowing target pad directly on screen.',
    },
    rules: {
      id: [
        'Setiap ronde hanya satu pad target yang aktif; pemain tercepat mendapat poin & langsung memajukan ronde.',
        'Setiap pemain punya 1 warna bonus rahasia yang memberi +50 poin ekstra saat ditekan tepat waktu.',
        'Menekan pad yang salah memutus kombo dan memberi penalti waktu singkat.',
      ],
      en: [
        'Only one target pad lights up each round; the fastest hit earns points and advances the round.',
        'Each player receives a secret bonus color worth +50 extra points whenever they claim it.',
        'Hitting an inactive pad resets your combo streak.',
      ],
    },
    tip: {
      id: 'Jangan asal klik cepat—utamakan warna bonus rahasiamu untuk membangun kombo sambil menyalip skor lawan.',
      en: 'Prioritize accuracy over blind tapping—especially on your secret bonus color to pull ahead.',
    },
  },
  'color-clash': {
    objective: {
      id: 'Habiskan seluruh kartu di tanganmu lebih dulu dari pemain lain dan jangan lupa tekan CLASH!',
      en: 'Play all the cards in your hand before anyone else and remember to call CLASH!',
    },
    controlsDesktop: {
      id: 'Klik kartu valid untuk dimainkan, klik tumpukan deck untuk ambil kartu, dan klik tombol CLASH saat tersisa 1 kartu.',
      en: 'Click a playable card to drop it, click the draw pile to draw, and click CLASH when down to 1 card.',
    },
    controlsMobile: {
      id: 'Ketuk kartu yang menyala di tanganmu atau tombol Draw/CLASH di layar.',
      en: 'Tap a highlighted card in your hand or use the Draw and CLASH buttons.',
    },
    rules: {
      id: [
        'Mainkan kartu yang cocok warna, angka, atau simbol dengan kartu teratas di meja.',
        'Kartu aksi (Skip, Reverse, +2, Wild, Wild +4) mengubah arah, melompati giliran, atau memaksa lawan menarik kartu.',
        'Jika house rule stacking aktif, kamu bisa menumpuk kartu +2 atau +4 untuk melempar hukuman ke pemain berikutnya.',
        'Panggil CLASH saat tersisa 1 kartu agar tidak terkena penalti tambahan kartu.',
      ],
      en: [
        'Match the top discard card by color, number, or symbol—or play a Wild card anytime.',
        'Action cards (Skip, Reverse, +2, Wild, Wild +4) disrupt turn order or force opponents to draw.',
        'When draw stacking is enabled, respond to a +2/+4 with another draw card to pass the penalty forward.',
        'Hit CLASH when holding 1 card so opponents cannot penalize you.',
      ],
    },
    tip: {
      id: 'Simpan kartu Wild untuk momen darurat atau saat lawan tinggal 1–2 kartu untuk membalikkan keadaan.',
      en: 'Save Wild and Draw cards for key moments when an opponent is down to their last two cards.',
    },
  },
  'ludo-classic': {
    objective: {
      id: 'Bawa keempat bidakmu keluar dari markas, kelilingi papan, dan masuk ke segitiga finish lebih dulu.',
      en: 'Race all 4 of your tokens out of base, around the track, and into your home triangle first.',
    },
    controlsDesktop: {
      id: 'Klik tombol lempar dadu saat giliranmu, lalu klik bidak yang menyala untuk melangkah.',
      en: 'Click to roll the dice on your turn, then click a highlighted token to move it.',
    },
    controlsMobile: {
      id: 'Ketuk tombol dadu dan ketuk langsung bidak yang ingin dijalankan.',
      en: 'Tap the dice button and tap the glowing token you want to advance.',
    },
    rules: {
      id: [
        'Angka 6 diperlukan untuk mengeluarkan bidak dari markas sekaligus memberi bonus lempar dadu lagi.',
        'Mendarat di petak lawan (di luar petak bintang) memulangkan bidak lawan ke markas.',
        'Petak bertanda bintang adalah zona aman sehingga bidak tidak bisa ditabrak.',
        'Pemain harus mendapatkan angka pas untuk masuk ke garis finish paling tengah.',
      ],
      en: [
        'Roll a 6 to bring a token out of base and earn an extra dice roll.',
        'Landing on an opponent outside a star space sends their token back to base.',
        'Star spaces are safe zones where tokens cannot be captured.',
        'You need an exact roll to enter the final home triangle.',
      ],
    },
    tip: {
      id: 'Sebar 2 bidak sekaligus dan manfaatkan petak bintang aman agar tidak mudah dipulangkan lawan.',
      en: 'Keep multiple tokens in play and park on star spaces whenever an opponent is trailing behind.',
    },
  },
  'draw-guess': {
    objective: {
      id: 'Gambar kata rahasia agar mudah ditebak saat giliranmu, dan tebak gambar pemain lain secepat mungkin.',
      en: 'Sketch your secret word clearly when drawing, and guess other players’ drawings as fast as you can.',
    },
    controlsDesktop: {
      id: 'Penggambar: seret mouse di kanvas & pilih warna/ukuran kuas. Penebak: ketik jawaban di kolom tebakan lalu Enter.',
      en: 'Drawer: drag on the canvas and pick colors/brush size. Guessers: type your guess and press Enter.',
    },
    controlsMobile: {
      id: 'Penggambar: usap jari di kanvas untuk menggambar. Penebak: gunakan keyboard & ketuk Kirim.',
      en: 'Drawer: draw directly with your finger on the canvas. Guessers: type and tap Send.',
    },
    rules: {
      id: [
        'Setiap ronde ada 1 penggambar yang memilih kata rahasia dalam bahasa room (ID/EN).',
        'Penggambar tidak boleh menulis huruf atau angka kata secara langsung di kanvas.',
        'Semakin cepat menebak benar, semakin besar poin yang diperoleh penebak maupun penggambar.',
      ],
      en: [
        'Each round one player picks a secret word in the room language (ID/EN) and draws it.',
        'Drawers should avoid spelling out letters or writing the answer directly.',
        'Faster correct guesses reward bonus points to both the guesser and the drawer.',
      ],
    },
    tip: {
      id: 'Mulai dari siluet besar yang mudah dikenali dulu sebelum menambahkan detail kecil.',
      en: 'Block out the main silhouette first so players can start narrowing down guesses right away.',
    },
  },
  'mini-golf-3d': {
    objective: {
      id: 'Selesaikan 6 lintasan 3D dengan jumlah pukulan (strokes) paling sedikit dibanding semua lawan.',
      en: 'Complete all 6 low-poly 3D holes in the fewest total strokes across the match.',
    },
    controlsDesktop: {
      id: 'Klik-tahan pada bola, tarik ke belakang untuk mengatur arah & tenaga, lalu lepaskan untuk memukul.',
      en: 'Click and drag back from the ball to aim and set power, then release to putt.',
    },
    controlsMobile: {
      id: 'Sentuh-tahan, tarik jari berlawanan arah target untuk mengatur tenaga, lalu lepas untuk memukul.',
      en: 'Touch, pull back opposite your target line to power up, and release to strike.',
    },
    rules: {
      id: [
        'Semua pemain bermain simultan di lintasan yang sama; posisi bola lawan tampil sebagai ghost transparan.',
        'Bola yang jatuh ke air atau keluar lintasan kembali ke posisi sebelumnya dengan penalti pukulan.',
        'Pemenang ditentukan dari total pukulan terendah setelah semua hole selesai.',
      ],
      en: [
        'Everyone plays each hole simultaneously with opponents rendered as translucent ghosts.',
        'Water hazards and out-of-bounds shots reset the ball with a stroke penalty.',
        'Lowest combined stroke count after hole 6 wins the match.',
      ],
    },
    tip: {
      id: 'Gunakan pantulan dinding untuk melewati rintangan tajam daripada memaksa pukulan lurus terlalu keras.',
      en: 'Bank shots off angled walls give much safer control than full-power straight shots.',
    },
  },
  'knockout-arena-3d': {
    objective: {
      id: 'Bertahan hidup paling lama di arena 3D—jangan sampai jatuh dari Hex Drop atau terdorong keluar Bumper Ring!',
      en: 'Outlast every opponent in the 3D arena—avoid falling through Hex Drop tiles or getting knocked off Bumper Ring!',
    },
    controlsDesktop: {
      id: 'WASD atau Tombol Panah untuk bergerak, Spasi untuk Dash/dorong lawan.',
      en: 'WASD or Arrow keys to move, Spacebar to Dash and bump rivals.',
    },
    controlsMobile: {
      id: 'Gunakan virtual joystick di kiri untuk bergerak dan tombol Dash di kanan.',
      en: 'Use the left virtual joystick to steer and the right Dash button to burst forward.',
    },
    rules: {
      id: [
        'Di Hex Drop, ubin yang diinjak akan retak lalu runtuh beberapa saat kemudian.',
        'Di Bumper Ring, tabrak lawan dengan Dash untuk mendorong mereka keluar arena.',
        'Pemain terakhir yang masih bertahan di atas arena keluar sebagai juara.',
      ],
      en: [
        'In Hex Drop, tiles crack and collapse shortly after anyone steps on them.',
        'In Bumper Ring, time your Dash to knock rivals over the edge.',
        'The last player remaining on the platform takes the crown.',
      ],
    },
    tip: {
      id: 'Simpan Dash untuk menyelamatkan diri di tepi jurang atau memotong jalur lawan yang sedang mendarat.',
      en: 'Save your Dash cooldown for emergency ledge saves or punishing opponents near the rim.',
    },
  },
  undercover: {
    objective: {
      id: 'Temukan dan eliminasi pemain mata-mata (Undercover / Mr. White) lewat petunjuk kata & diskusi bersama.',
      en: 'Uncover and vote out the hidden Undercover / Mr. White players through clever word clues and deduction.',
    },
    controlsDesktop: {
      id: 'Ketik petunjuk 1 kata/frasa di kolom input lalu klik pemain pilihanmu saat fase voting.',
      en: 'Type your clue in the input box during clue turns, then click a suspect during voting.',
    },
    controlsMobile: {
      id: 'Ketuk kolom petunjuk untuk mengirim kata, lalu ketuk kartu pemain untuk memilih tersangka.',
      en: 'Tap the clue input to submit your hint, then tap a player card to cast your vote.',
    },
    rules: {
      id: [
        'Mayoritas pemain (Civilian) mendapat kata rahasia yang sama; Undercover mendapat kata mirip, dan Mr. White tanpa kata.',
        'Setiap pemain memberi petunjuk singkat sesuai giliran tanpa menyebut kata rahasia secara langsung.',
        'Setelah diskusi, pemain dengan suara terbanyak tereliminasi; jika Mr. White tertangkap, ia bisa menebak kata utama untuk mencuri kemenangan.',
      ],
      en: [
        'Civilians share the exact same secret word, Undercover gets a closely related word, and Mr. White receives no word.',
        'Take turns giving one subtle clue related to your word without making it too obvious.',
        'Vote out the top suspect each round; a caught Mr. White gets one final guess at the Civilian word to steal the win.',
      ],
    },
    tip: {
      id: 'Buat petunjuk yang cukup jelas bagi sesama Civilian tapi masih samar agar tidak mudah ditiru Undercover.',
      en: 'Aim for medium-specificity clues—clear enough for allies to trust you, vague enough to keep impostors guessing.',
    },
  },
  'connect-four': {
    objective: {
      id: 'Susun 4 bidak berurutan (Connect 4) atau 5 batu berurutan (Gomoku) secara horizontal, vertikal, atau diagonal.',
      en: 'Be the first to line up 4 discs (Connect 4) or 5 stones (Gomoku) horizontally, vertically, or diagonally.',
    },
    controlsDesktop: {
      id: 'Klik kolom (Connect 4) atau petak papan (Gomoku) untuk menjatuhkan bidakmu.',
      en: 'Click a column (Connect 4) or grid intersection (Gomoku) to drop your piece.',
    },
    controlsMobile: {
      id: 'Ketuk kolom atau petak tujuan langsung pada papan permainan.',
      en: 'Tap your chosen column or board cell directly.',
    },
    rules: {
      id: [
        'Pemain bergantian menjatuhkan satu bidak di setiap giliran.',
        'Pada Connect 4, bidak jatuh ke baris kosong terbawah di kolom yang dipilih.',
        'Pertandingan berakhir seri jika seluruh papan penuh tanpa ada rangkaian pemenang.',
      ],
      en: [
        'Players alternate placing one disc or stone per turn.',
        'In Connect 4, dropped discs settle into the lowest open slot of that column.',
        'If the board fills completely without a winning line, the match ends in a draw.',
      ],
    },
    tip: {
      id: 'Kuasai kolom tengah sejak awal karena membuka jalur kemenangan diagonal terbanyak dan ancaman ganda.',
      en: 'Control the center early—it creates the most diagonal opportunities and double-threat traps.',
    },
  },
  'trivia-arena': {
    objective: {
      id: 'Jawab pertanyaan pilihan ganda secepat dan setepat mungkin untuk memuncaki papan skor kuis.',
      en: 'Answer rapid-fire multiple-choice questions accurately and quickly to top the quiz leaderboard.',
    },
    controlsDesktop: {
      id: 'Klik opsi jawaban A/B/C/D (atau tekan tombol angka 1–4) sebelum timer berakhir.',
      en: 'Click an answer option (or press keys 1–4) before the countdown hits zero.',
    },
    controlsMobile: {
      id: 'Ketuk langsung salah satu kotak jawaban di layar.',
      en: 'Tap your chosen answer card directly on screen.',
    },
    rules: {
      id: [
        'Setiap ronde menampilkan pertanyaan bilingual (ID/EN) dengan batas waktu singkat.',
        'Semakin cepat kamu memilih jawaban benar, semakin besar bonus poin kecepatannya.',
        'Rangkaian jawaban benar beruntun memberi pengali kombo (streak bonus).',
      ],
      en: [
        'Every question runs on a short shared timer in the room language (ID/EN).',
        'Faster correct answers award higher speed bonuses.',
        'Consecutive right answers build a streak multiplier for extra points.',
      ],
    },
    tip: {
      id: 'Eliminasi dua opsi yang paling tidak masuk akal dulu saat timer mulai menipis agar peluang tepat lebih tinggi.',
      en: 'When unsure, quickly rule out the two least likely options to lock in a smart guess before time expires.',
    },
  },
  'capsa-banting': {
    objective: {
      id: 'Habiskan seluruh 13 kartu di tanganmu lebih dulu dengan mengalahkan kombinasi kartu pemain sebelumnya.',
      en: 'Shed all 13 cards in your hand first by beating the previous player’s poker combination.',
    },
    controlsDesktop: {
      id: 'Klik kartu untuk memilih kombinasi, lalu klik Mainkan (atau klik Lewati/Pass jika tidak melawan).',
      en: 'Click cards to select your combo, then click Play (or Pass to skip the trick).',
    },
    controlsMobile: {
      id: 'Ketuk satu atau beberapa kartu di tangan, lalu ketuk tombol Mainkan atau Pass.',
      en: 'Tap cards in your hand to toggle them, then tap Play or Pass.',
    },
    rules: {
      id: [
        'Pemegang kartu 3♦ wajib membuka putaran pertama (termasuk 3♦ dalam kombinasinya).',
        'Urutan nilai: 3 paling rendah hingga 2 paling tinggi; urutan simbol: ♦ < ♣ < ♥ < ♠.',
        'Kombinasi valid meliputi Single, Pair, Triple, dan 5-kartu (Straight, Flush, Full House, Four of a Kind, Straight Flush).',
        'Jika semua pemain lain Pass, pemenang trik bebas membuka kombinasi baru apa saja.',
      ],
      en: [
        'The holder of 3♦ leads the opening turn and must include 3♦ in their first play.',
        'Rank order runs 3 (lowest) up to 2 (highest); suits rank ♦ < ♣ < ♥ < ♠.',
        'Valid plays include Single, Pair, Triple, and 5-card poker hands (Straight, Flush, Full House, Quads, Straight Flush).',
        'If everyone else passes, the last player to play gains control and leads any new combo.',
      ],
    },
    tip: {
      id: 'Susun kartu bernilai kecil ke dalam kombinasi 5 kartu sejak awal dan simpan kartu 2 untuk merebut kendali putaran.',
      en: 'Bundle weak low cards into 5-card combos early and save your 2s to seize lead control late in the round.',
    },
  },
  'chess-classic': {
    objective: {
      id: 'Skakmat (checkmate) raja lawan atau paksa lawan kehabisan waktu sambil menjaga rajamu tetap aman.',
      en: 'Checkmate your opponent’s king (or win on time) while defending your own king.',
    },
    controlsDesktop: {
      id: 'Klik bidak lalu klik petak tujuan yang ditandai (atau seret bidak langsung).',
      en: 'Click a piece and click a highlighted destination square (or drag and drop).',
    },
    controlsMobile: {
      id: 'Ketuk bidak yang ingin digerakkan lalu ketuk petak tujuan yang menyala.',
      en: 'Tap the piece you want to move, then tap a highlighted target square.',
    },
    rules: {
      id: [
        'Putih selalu melangkah pertama; semua aturan resmi berlaku termasuk rokade, en passant, dan promosi pion.',
        'Kamu tidak boleh meninggalkan rajamu dalam posisi skak (terancam).',
        'Stalemate, kekurangan materi, atau pengulangan posisi berakhir remis (draw).',
      ],
      en: [
        'White moves first; full classical rules apply including castling, en passant, and pawn promotion.',
        'Illegal moves that leave your own king in check are blocked.',
        'Stalemate, insufficient material, or threefold repetition ends the game in a draw.',
      ],
    },
    tip: {
      id: 'Kembangkan kuda & gajah, kuasai petak tengah, dan lakukan rokade lebih awal demi keamanan raja.',
      en: 'Develop knights and bishops, contest the center, and castle early to tuck your king to safety.',
    },
  },
  'air-hockey-3d': {
    objective: {
      id: 'Masukkan puck ke gawang lawan lebih banyak dan raih skor target lebih dulu!',
      en: 'Blast the puck into your opponent’s goal and reach the target score first!',
    },
    controlsDesktop: {
      id: 'Gerakkan mouse di area setengah mejamu untuk mengontrol mallet & memukul puck.',
      en: 'Move your mouse inside your half of the rink to glide your mallet and strike the puck.',
    },
    controlsMobile: {
      id: 'Geser jari di layar untuk menggerakkan mallet secara responsif.',
      en: 'Drag your finger across your side of the table to steer your mallet.',
    },
    rules: {
      id: [
        'Mallet hanya bisa bergerak di sisi mejamu sendiri dan tidak dapat melewati garis tengah.',
        'Setiap kali puck masuk gawang, pencetak gol mendapat 1 poin dan puck di-reset ke tengah.',
        'Gunakan sudut pantulan dinding samping untuk mengecoh penjagaan lawan.',
      ],
      en: [
        'Your mallet stays locked to your half of the table and cannot cross the center line.',
        'Each goal scores 1 point and resets the puck for the next face-off.',
        'Use bank angles off the side rails to sneak shots past your rival’s defense.',
      ],
    },
    tip: {
      id: 'Jangan terlalu maju meninggalkan gawang—tahan puck di tengah gawang lalu balas cepat dengan tembakan diagonal.',
      en: 'Guard your goal crease between shots and fire sharp angled bank shots to beat blockers.',
    },
  },
  'domino-gaple': {
    objective: {
      id: 'Habiskan seluruh kartu domino di tanganmu lebih dulu, atau miliki total titik (pips) paling sedikit jika permainan buntu.',
      en: 'Play all your domino tiles before anyone else, or hold the lowest pip total if the board locks.',
    },
    controlsDesktop: {
      id: 'Klik ubin domino yang menyala di tanganmu, lalu pilih sisi kiri atau kanan rantai papan untuk menaruhnya.',
      en: 'Click a playable domino tile in your hand, then choose the left or right chain end to place it.',
    },
    controlsMobile: {
      id: 'Ketuk kartu domino yang valid lalu ketuk tombol Kiri/Kanan pada ujung rantai.',
      en: 'Tap a valid tile and tap the Left or Right end button to connect it.',
    },
    rules: {
      id: [
        'Pemain dengan balak tertinggi (atau kartu pembuka) memulai rantai di tengah meja.',
        'Sambungkan ubin yang memiliki angka titik cocok dengan salah satu ujung terbuka.',
        'Jika tidak ada kartu yang cocok, pemain wajib melewati giliran (Lewat/Pass).',
        'Saat permainan buntu (gaple mati), pemenang adalah pemain dengan jumlah total titik terkecil.',
      ],
      en: [
        'The opening double tile (or highest starting tile) begins the chain in the center.',
        'Match one side of your domino tile to either open end of the board.',
        'If you have no matching tile, you must pass your turn.',
        'If the board blocks completely, the player with the lowest remaining pip sum wins.',
      ],
    },
    tip: {
      id: 'Simpan variasi angka seluas mungkin di tangan dan buang ubin bernilai titik tinggi lebih awal untuk mengamankan tiebreak.',
      en: 'Keep diverse numbers in hand and shed heavy high-pip tiles early in case the game ends in a lock.',
    },
  },
  'werewolf-mini': {
    objective: {
      id: 'Warga Desa harus menemukan & mem-vote semua Werewolf; Werewolf harus menyamai jumlah warga sebelum tertangkap.',
      en: 'Villagers must identify and vote out every Werewolf; Werewolves win by outnumbering or equaling the village.',
    },
    controlsDesktop: {
      id: 'Klik kartu pemain target untuk beraksi di fase Malam (Werewolf/Seer/Doctor) atau voting di fase Siang.',
      en: 'Click a player card to use your Night role ability or cast your Daytime vote.',
    },
    controlsMobile: {
      id: 'Ketuk kartu pemain target lalu ketuk tombol Konfirmasi untuk mengunci pilihanmu.',
      en: 'Tap a player card and confirm your Night action or Day vote.',
    },
    rules: {
      id: [
        'Peran rahasia terbagi menjadi Villager, Werewolf, Seer (penerawang), dan Doctor (pelindung).',
        'Fase Malam: Werewolf memilih mangsa, Seer memeriksa 1 peran pemain, dan Doctor melindungi 1 pemain.',
        'Fase Siang: semua pemain yang masih hidup berdiskusi lalu melakukan voting eliminasi.',
        'Pemain yang tereliminasi tidak dapat beraksi lagi namun tetap bisa menyaksikan jalannya permainan.',
      ],
      en: [
        'Secret roles include Villager, Werewolf, Seer (investigates roles), and Doctor (protects a target).',
        'During Night, Werewolves pick a victim, Seer checks one player, and Doctor guards someone.',
        'During Day, surviving players discuss clues and vote to eliminate a suspect.',
        'Eliminated players spectate until either the village or the pack wins.',
      ],
    },
    tip: {
      id: 'Doctor sebaiknya melindungi pemain yang dicurigai sebagai Seer, dan perhatikan siapa yang terlalu cepat menuduh tanpa bukti.',
      en: 'Protect confirmed allies as Doctor and watch closely for players rushing unbacked accusations.',
    },
  },
  'sambung-kata': {
    objective: {
      id: 'Bertahan paling lama dengan menyambung kata baru yang diawali huruf terakhir (atau suku kata) dari kata sebelumnya.',
      en: 'Survive longest by chaining a valid word starting with the last letter (or syllable) of the previous word.',
    },
    controlsDesktop: {
      id: 'Ketik kata valid di kolom input lalu tekan Enter sebelum timer bom habis.',
      en: 'Type a valid word in the input box and press Enter before the turn timer runs out.',
    },
    controlsMobile: {
      id: 'Ketuk kolom jawaban, ketik kata menggunakan keyboard, lalu ketuk Kirim.',
      en: 'Tap the input box, type your word, and tap Send before time expires.',
    },
    rules: {
      id: [
        'Setiap kata wajib valid sesuai kamus bahasa room (ID/EN) dan belum pernah dipakai di match ini.',
        'Awal kata harus sesuai dengan huruf terakhir dari kata pemain sebelumnya.',
        'Jika timer habis sebelum mengirim kata valid, pemain kehilangan 1 nyawa (atau langsung tereliminasi).',
      ],
      en: [
        'Every word must exist in the room language dictionary (ID/EN) and cannot be repeated.',
        'Your word must begin with the final letter shown from the previous player’s word.',
        'Running out of time costs a life until only one survivor remains.',
      ],
    },
    tip: {
      id: 'Akhiri katamu dengan huruf yang lebih langka agar lawan kesulitan mencari sambungan kata di bawah tekanan waktu.',
      en: 'Try ending your words on trickier letters to put maximum clock pressure on the next player.',
    },
  },
  codenames: {
    objective: {
      id: 'Temukan seluruh kartu agen milik timmu lebih dulu lewat petunjuk 1 kata dari Spymaster tanpa menyentuh Assassin!',
      en: 'Uncover all of your team’s agent cards using your Spymaster’s one-word clues while avoiding the Assassin!',
    },
    controlsDesktop: {
      id: 'Spymaster: ketik 1 kata petunjuk + angka lalu Enter. Operatif: klik kartu di grid 5×5 untuk menebak (atau Lewati).',
      en: 'Spymaster: type a 1-word clue + count and press Enter. Operatives: click 5×5 cards to guess (or End Turn).',
    },
    controlsMobile: {
      id: 'Spymaster: isi petunjuk & angka lalu ketuk Kirim. Operatif: ketuk kartu agen yang ingin dibuka.',
      en: 'Spymaster: enter clue and count then tap Send. Operatives: tap cards directly to reveal them.',
    },
    rules: {
      id: [
        'Dua tim (Merah & Biru) bersaing menemukan seluruh agen mereka di grid 5×5.',
        'Spymaster memberi petunjuk 1 kata beserta jumlah kartu yang terkait tanpa menyebut kata di papan.',
        'Membuka kartu netral atau kartu lawan mengakhiri giliran timmu seketika.',
        'Menyentuh kartu Assassin membuat timmu langsung kalah seketika!',
      ],
      en: [
        'Red and Blue teams race to reveal all their secret agents on the 5×5 word grid.',
        'Spymasters give a single-word clue plus a number indicating how many cards connect to it.',
        'Picking a neutral bystander or opposing agent ends your team’s turn immediately.',
        'Touching the Assassin card causes an instant loss for your team.',
      ],
    },
    tip: {
      id: 'Saat ragu antara dua kata berisiko, berhenti menebak lebih aman daripada memberi giliran atau terkena Assassin.',
      en: 'When unsure about an extra guess, end your turn safely rather than risking an opponent card or the Assassin.',
    },
  },
  congklak: {
    objective: {
      id: 'Kumpulkan biji terbanyak di lumbung (rumah besar) milikmu hingga seluruh lubang kecil di papan kosong.',
      en: 'Collect the most seeds in your storehouse before all small pits on the board run dry.',
    },
    controlsDesktop: {
      id: 'Klik salah satu lubang kecil berisi biji di sisimu untuk menyebar biji searah putaran papan.',
      en: 'Click any non-empty small pit on your side to sow its seeds around the board.',
    },
    controlsMobile: {
      id: 'Ketuk langsung lubang kecil di barismu yang ingin dimainkan.',
      en: 'Tap any active pit on your row to distribute its seeds.',
    },
    rules: {
      id: [
        'Biji disebar satu per satu ke lubang berikutnya melewati lumbung sendiri (lumbung lawan dilewati).',
        'Jika biji terakhir jatuh di lumbung sendiri, kamu mendapat giliran tambahan.',
        'Jika biji terakhir jatuh di lubang berisi di papan, pemain mengambil semua biji di lubang itu dan lanjut menyebar (estafet).',
        'Jika biji terakhir jatuh di lubang kosong di sisimu (tembak), kamu menangkap biji dari lubang seberang milik lawan.',
      ],
      en: [
        'Seeds are sown one by one into subsequent pits including your own store, skipping your opponent’s store.',
        'Landing your last seed in your own store grants another turn immediately.',
        'Landing in an occupied small pit continues the relay by picking up and sowing those seeds.',
        'Landing in an empty pit on your side captures all seeds from the opposite opponent pit.',
      ],
    },
    tip: {
      id: 'Hitung jumlah biji di lubang dekat lumbung agar sering mendarat pas di lumbung dan raih giliran beruntun.',
      en: 'Count pits near your store to chain free extra turns before setting up opposite-pit captures.',
    },
  },
  'karambol-3d': {
    objective: {
      id: 'Masukkan seluruh bidak warna timmu serta Ratu (Queen merah) ke sudut kantong meja sebelum lawan!',
      en: 'Pocket all of your assigned carrom men plus the red Queen before your opponent clears theirs!',
    },
    controlsDesktop: {
      id: 'Geser posisi striker di garis awal, klik-tahan tarik berlawanan arah bidik untuk mengatur tenaga, lalu lepas untuk menembak.',
      en: 'Slide your striker along the baseline, pull back to aim and charge power, then release to flick.',
    },
    controlsMobile: {
      id: 'Geser slider posisi striker, tarik jari ke belakang pada meja 3D untuk membidik, lalu lepas untuk menembak.',
      en: 'Use the baseline slider to position your striker, drag back to aim, and release to shoot.',
    },
    rules: {
      id: [
        'Striker harus selalu dimulai dari garis baseline di sisi mejamu setiap giliran.',
        'Memasukkan bidak milikmu sendiri memberi bonus tembakan tambahan di giliran yang sama.',
        'Ratu (Queen) harus ditutup (cover) dengan memasukkan 1 bidak milikmu pada tembakan berikutnya agar poinnya sah.',
        'Jika striker ikut masuk kantong (foul), kamu terkena penalti pengembalian 1 bidak dan giliran berpindah.',
      ],
      en: [
        'Every shot launches your striker from your side’s baseline.',
        'Pocketing one of your own pieces grants an extra turn immediately.',
        'The red Queen must be covered by pocketing one of your own pieces right afterward.',
        'Pocketing your striker is a foul that returns a penalty piece and ends your turn.',
      ],
    },
    tip: {
      id: 'Manfaatkan pantulan tepi kayu halus untuk membidik kantong sudut yang terhalang langsung oleh bidak lawan.',
      en: 'Use soft cushion rebound shots off the wooden frame to reach blocked corner pockets cleanly.',
    },
  },
};

export function getGameGuide(gameId: string): GameGuide | undefined {
  return GAME_GUIDES[gameId];
}
