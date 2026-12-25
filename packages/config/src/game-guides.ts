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
};

export function getGameGuide(gameId: string): GameGuide | undefined {
  return GAME_GUIDES[gameId];
}
