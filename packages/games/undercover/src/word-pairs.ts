export interface UndercoverWordPair {
  id: string;
  category: { id: string; en: string };
  civilian: { id: string; en: string };
  undercover: { id: string; en: string };
  cluesCivilian: { id: string[]; en: string[] };
  cluesUndercover: { id: string[]; en: string[] };
}

export const WORD_PAIRS: UndercoverWordPair[] = [
  // ===== MAKANAN / FOOD (10) =====
  {
    id: 'nasi-goreng-mie-goreng',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Nasi Goreng', en: 'Fried Rice' },
    undercover: { id: 'Mie Goreng', en: 'Fried Noodles' },
    cluesCivilian: {
      id: ['Pakai wajan panas', 'Enak ditambah kerupuk', 'Sering ada telur mata sapi', 'Wangi kecap manis', 'Butiran gurih saat disantap'],
      en: ['Cooked in a hot wok', 'Great with crispy crackers', 'Often topped with a sunny egg', 'Sweet soy sauce aroma', 'Small savory grains on the spoon'],
    },
    cluesUndercover: {
      id: ['Dimasak di wajan panas', 'Bisa pakai sumpit', 'Kenal bumbu sachet malam', 'Enak ditambah acar', 'Tekstur panjang dan kenyal'],
      en: ['Tossed in a hot wok', 'Easy to eat with chopsticks', 'Late-night comfort classic', 'Nice with pickled veggies', 'Long and chewy strands'],
    },
  },
  {
    id: 'kopi-teh',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Kopi', en: 'Coffee' },
    undercover: { id: 'Teh', en: 'Tea' },
    cluesCivilian: {
      id: ['Teman lembur malam', 'Aroma biji sangrai kuat', 'Ada versi hitam pekat', 'Biasa diseduh di kafe', 'Cocok untuk menahan kantuk'],
      en: ['Late-night work companion', 'Strong roasted aroma', 'Can be served dark and bold', 'Popular morning pick-me-up', 'Helps keep you wide awake'],
    },
    cluesUndercover: {
      id: ['Nikmat hangat atau dingin', 'Aroma daun wangi menenangkan', 'Cocok dengan irisan lemon', 'Sering disajikan sore hari', 'Bisa diseduh pakai kantong kertas'],
      en: ['Good served hot or iced', 'Calming floral leaf aroma', 'Pairs nicely with lemon slices', 'Classic afternoon sip', 'Often steeped in a small pouch'],
    },
  },
  {
    id: 'bakso-soto',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Bakso', en: 'Meatball Soup' },
    undercover: { id: 'Soto', en: 'Chicken Soup' },
    cluesCivilian: {
      id: ['Kuah kaldu hangat gurih', 'Sering keliling pakai gerobak', 'Enak tambah sambal dan cuka', 'Ada tekstur bulat kenyal', 'Teman pas saat hujan turun'],
      en: ['Warm savory broth', 'Classic street cart favorite', 'Better with chili and vinegar', 'Round bouncy bites inside', 'Comfort dish on rainy days'],
    },
    cluesUndercover: {
      id: ['Kuah harum rempah kuning', 'Enak diberi perasan jeruk nipis', 'Sajian hangat pakai koya gurih', 'Ditemani irisan kol dan tauge', 'Biasa disantap dengan nasi hangat'],
      en: ['Fragrant spiced golden broth', 'Brightened with a squeeze of lime', 'Served with crispy savory flakes', 'Full of shredded greens and sprouts', 'Often paired with steamed rice'],
    },
  },
  {
    id: 'pizza-burger',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Pizza', en: 'Pizza' },
    undercover: { id: 'Burger', en: 'Burger' },
    cluesCivilian: {
      id: ['Dipanggang di oven panas', 'Sering pesan untuk makan ramai', 'Bentuk potongan segitiga', 'Keju leleh di bagian atas', 'Dikirim dalam kotak datar'],
      en: ['Baked in a hot oven', 'Classic sharing meal with friends', 'Cut into triangular wedges', 'Melted cheese spread on top', 'Delivered in a flat cardboard box'],
    },
    cluesUndercover: {
      id: ['Menu cepat saji favorit', 'Dimakan langsung pakai tangan', 'Susunan roti berlapis tebal', 'Ada daun selada segar di dalam', 'Biasa ditemani kentang renyah'],
      en: ['Popular fast-food staple', 'Eaten straight with both hands', 'Tall stacked layers to bite', 'Crisp lettuce tucked inside', 'Usually comes with crispy fries'],
    },
  },
  {
    id: 'es-krim-gelato',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Es Krim', en: 'Ice Cream' },
    undercover: { id: 'Gelato', en: 'Gelato' },
    cluesCivilian: {
      id: ['Penutup manis bersuhu beku', 'Cepat meleleh di bawah matahari', 'Banyak dijual di minimarket', 'Enak disajikan di atas cone', 'Favorit anak-anak saat siang'],
      en: ['Frozen sweet dessert', 'Melts fast under warm sun', 'Easy to find at convenience stores', 'Fun to lick off a waffle cone', 'Kids favorite on hot afternoons'],
    },
    cluesUndercover: {
      id: ['Hidangan dingin asal Italia', 'Disajikan dengan sendok spatula', 'Tekstur terasa sangat padat lembut', 'Warna-warni di etalase kaca', 'Punya rasa buah yang tajam segar'],
      en: ['Chilled Italian-style treat', 'Scooped flat with a little paddle', 'Very dense and silky texture', 'Displayed in colorful glass tubs', 'Punchy fresh fruit flavors'],
    },
  },
  {
    id: 'cokelat-karamel',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Cokelat', en: 'Chocolate' },
    undercover: { id: 'Karamel', en: 'Caramel' },
    cluesCivilian: {
      id: ['Rasa manis sedikit pahit', 'Sering jadi hadiah hari spesial', 'Berbentuk batang kotak rapi', 'Mudah lumer saat digenggam', 'Populer untuk isian kue ulang tahun'],
      en: ['Sweet with a subtle bitter note', 'Popular gift on special days', 'Sold in neat breakable bars', 'Softens quickly in your palm', 'Classic birthday cake flavor'],
    },
    cluesUndercover: {
      id: ['Warna keemasan mengkilap', 'Tekstur kental dan agak lengket', 'Dibuat dari gula yang dipanaskan', 'Sering disiram di atas puding', 'Cocok untuk teman popcorn bioskop'],
      en: ['Glossy golden amber color', 'Thick and slightly sticky', 'Made by slowly heating sugar', 'Drizzled smoothly over custard', 'Famous coating for movie popcorn'],
    },
  },
  {
    id: 'pisang-mangga',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Pisang', en: 'Banana' },
    undercover: { id: 'Mangga', en: 'Mango' },
    cluesCivilian: {
      id: ['Kulit kuning mudah dikupas', 'Camilan cepat sebelum olahraga', 'Enak digoreng dengan tepung', 'Bentuknya panjang agak melengkung', 'Tumbuh bergerombol dalam satu tandan'],
      en: ['Yellow peel opens effortlessly', 'Quick energy snack before workouts', 'Tasty when fried in batter', 'Long and slightly curved shape', 'Grows hanging in a bunch'],
    },
    cluesUndercover: {
      id: ['Buah tropis wangi manis segar', 'Punya satu biji besar pipih', 'Enak dibuat jus atau rujak', 'Sering muncul saat musim kemarau', 'Daging buah berwarna oranye terang'],
      en: ['Fragrant sweet tropical fruit', 'Contains one large flat pit', 'Great blended into smoothies', 'Peaks during sunny dry season', 'Bright golden-orange flesh'],
    },
  },
  {
    id: 'roti-donat',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Roti', en: 'Bread' },
    undercover: { id: 'Donat', en: 'Donut' },
    cluesCivilian: {
      id: ['Cocok untuk menu sarapan cepat', 'Bisa diberi selai atau keju', 'Aroma panggang toko sangat harum', 'Biasa dijual dalam kemasan tawar', 'Bagian dalam empuk berserat'],
      en: ['Easy staple for quick breakfasts', 'Pairs with jam or cheese', 'Wonderful fresh bakery smell', 'Often sold sliced in a loaf', 'Soft airy crumb inside'],
    },
    cluesUndercover: {
      id: ['Camilan manis berlubang di tengah', 'Sering diberi taburan meses warna', 'Populer sebagai teman minum hangat', 'Adonan lembut digoreng keemasan', 'Sering dibawa satu kotak penuh'],
      en: ['Sweet ring with a hole inside', 'Often topped with colorful sprinkles', 'Classic companion to hot drinks', 'Soft dough fried golden brown', 'Usually shared from a dozen box'],
    },
  },
  {
    id: 'sate-rendang',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Sate', en: 'Satay' },
    undercover: { id: 'Rendang', en: 'Rendang' },
    cluesCivilian: {
      id: ['Ditusuk rapi pakai lidi bambu', 'Aroma asap arang bikin lapar', 'Disajikan dengan bumbu kacang kental', 'Sering dimakan pakai lontong', 'Paling ramai dicari malam hari'],
      en: ['Skewered neatly on thin sticks', 'Smoky charcoal scent wakes appetite', 'Served with rich peanut sauce', 'Commonly eaten with rice cakes', 'Iconic evening street dish'],
    },
    cluesUndercover: {
      id: ['Dimasak lama hingga bumbu meresap', 'Warna gelap penuh rempah wangi', 'Daging sangat empuk saat disobek', 'Tahan disimpan sampai beberapa hari', 'Sajian wajib saat lebaran tiba'],
      en: ['Slow-cooked until sauce thickens', 'Dark deeply spiced exterior', 'Tender meat that pulls apart easily', 'Keeps well for several days', 'Must-have feast dish on holidays'],
    },
  },
  {
    id: 'sushi-ramen',
    category: { id: 'Makanan', en: 'Food' },
    civilian: { id: 'Sushi', en: 'Sushi' },
    undercover: { id: 'Ramen', en: 'Ramen' },
    cluesCivilian: {
      id: ['Kuliner khas Jepang yang populer', 'Bentuk kecil cukup sekali suap', 'Sering dibungkus lembaran gelap', 'Ditemani saus asin dan hijau pedas', 'Disajikan dingin tanpa kuah panas'],
      en: ['Famous dish from Japan', 'Bite-sized neat pieces', 'Often wrapped in dark seaweed', 'Eaten with salty dip and sharp paste', 'Served cool without steaming broth'],
    },
    cluesUndercover: {
      id: ['Sajian mangkuk besar mengepul panas', 'Kuah gurih kaya rasa kaldu', 'Ada topping telur setengah matang', 'Menyeruput kuahnya terasa nikmat', 'Cocok disantap saat udara dingin'],
      en: ['Steaming big bowl meal', 'Rich deeply flavored savory broth', 'Topped with a jammy soft egg', 'Loud slurping is appreciated', 'Ideal dinner on chilly nights'],
    },
  },

  // ===== HEWAN / ANIMAL (8) =====
  {
    id: 'kucing-anjing',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Kucing', en: 'Cat' },
    undercover: { id: 'Anjing', en: 'Dog' },
    cluesCivilian: {
      id: ['Hewan peliharaan berbulu menggemaskan', 'Suka tidur lama di tempat hangat', 'Sering menjilati tubuh sendiri', 'Punya kumis halus di pipi', 'Pandai melompat ke atas lemari'],
      en: ['Popular fluffy household pet', 'Loves napping in sunny spots', 'Grooms itself constantly', 'Sensitive whiskers near its cheeks', 'Climbs high onto shelves silently'],
    },
    cluesUndercover: {
      id: ['Sahabat setia penjaga rumah', 'Sangat senang diajak jalan sore', 'Menggoyangkan ekor saat gembira', 'Punya penciuman luar biasa tajam', 'Pandai mengikuti perintah pemilik'],
      en: ['Loyal guardian of the home', 'Gets thrilled for daily walks', 'Wags excitedly when greeting you', 'Remarkably sharp sense of smell', 'Loves learning fun tricks'],
    },
  },
  {
    id: 'harimau-singa',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Harimau', en: 'Tiger' },
    undercover: { id: 'Singa', en: 'Lion' },
    cluesCivilian: {
      id: ['Predator besar berbulu belang khas', 'Lebih suka berburu sendirian', 'Pandai berenang di sungai tenang', 'Cakar tajam dan lari cepat', 'Hidup tersembunyi di hutan lebat'],
      en: ['Big predator with striped coat', 'Prefers hunting all alone', 'Surprisingly strong swimmer', 'Sharp claws and sudden sprints', 'Stalks quietly through dense jungle'],
    },
    cluesUndercover: {
      id: ['Hidup berkelompok di padang luas', 'Pejantan punya surai lebat gagah', 'Suara auman terdengar sangat jauh', 'Sering dijuluki penguasa sabana', 'Gemar bersantai di bawah pohon'],
      en: ['Lives socially in a family group', 'Males wear a thick dramatic mane', 'Deep roar echoes for miles', 'Often called ruler of the savanna', 'Rests for hours in grassy shade'],
    },
  },
  {
    id: 'lumba-paus',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Lumba-lumba', en: 'Dolphin' },
    undercover: { id: 'Paus', en: 'Whale' },
    cluesCivilian: {
      id: ['Mamalia laut cerdas dan ramah', 'Suka melompat bermain di ombak', 'Sering berenang mengikuti kapal', 'Berkomunikasi dengan bunyi klik', 'Sering tampil akrobatik di air'],
      en: ['Smart friendly ocean mammal', 'Playfully leaps through waves', 'Known to race beside boats', 'Uses rapid clicks to communicate', 'Famous for graceful water flips'],
    },
    cluesUndercover: {
      id: ['Ukuran tubuh raksasa di samudra', 'Menyemburkan air dari atas kepala', 'Menyanyikan suara rendah jarak jauh', 'Migrasi melintasi lautan luas', 'Harus naik ke permukaan untuk napas'],
      en: ['Colossal giant of the open sea', 'Sprays a tall mist from its blowhole', 'Low songs travel across oceans', 'Migrates thousands of miles yearly', 'Surfaces slowly to draw breath'],
    },
  },
  {
    id: 'elang-burung-hantu',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Elang', en: 'Eagle' },
    undercover: { id: 'Burung Hantu', en: 'Owl' },
    cluesCivilian: {
      id: ['Penglihatan sangat tajam dari langit', 'Terbang melayang tinggi di siang hari', 'Paruh bengkok kokoh pemangsa', 'Sayap lebar gagah membentang', 'Membuat sarang di puncak tebing'],
      en: ['Incredible daylight eyesight from afar', 'Soars effortlessly high overhead', 'Strong hooked beak for hunting', 'Wide majestic wingspan', 'Builds nests atop high cliffs'],
    },
    cluesUndercover: {
      id: ['Paling aktif berburu saat gelap', 'Kepala bisa berputar sangat jauh', 'Terbang hampir tanpa suara kepakan', 'Mata bulat besar menghadap depan', 'Sering dikaitkan dengan kisah misteri'],
      en: ['Active hunter after sunset', 'Turns its head almost backwards', 'Flies silently through dark trees', 'Big round forward-facing eyes', 'Classic symbol of quiet wisdom'],
    },
  },
  {
    id: 'kupu-lebah',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Kupu-kupu', en: 'Butterfly' },
    undercover: { id: 'Lebah', en: 'Bee' },
    cluesCivilian: {
      id: ['Serangga cantik hinggap di bunga', 'Sayap tipis penuh corak warna', 'Mengalami perubahan dari kepompong', 'Terbang santai dan tidak menyengat', 'Suka menghisap nektar manis'],
      en: ['Delicate visitor to garden blooms', 'Thin wings painted in bright patterns', 'Emerges transformed from a chrysalis', 'Flutters calmly without stinging', 'Sips sweet nectar with a curled tongue'],
    },
    cluesUndercover: {
      id: ['Serangga pekerja hidup berkoloni', 'Berperan besar membantu penyerbukan', 'Menghasilkan cairan emas manis alami', 'Punya senjata pertahanan di ekor', 'Suara dengung khas saat mendekat'],
      en: ['Hardworking colony insect', 'Crucial helper for pollinating plants', 'Produces golden natural sweetness', 'Carries a sharp defense when scared', 'Distinctive humming buzz in flight'],
    },
  },
  {
    id: 'kuda-zebra',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Kuda', en: 'Horse' },
    undercover: { id: 'Zebra', en: 'Zebra' },
    cluesCivilian: {
      id: ['Hewan cepat berkaki empat kuat', 'Sering dipakai olahraga balap', 'Tinggal di kandang atau peternakan', 'Punya rambut panjang di leher', 'Telinga tegak peka mendengar'],
      en: ['Fast four-legged runner', 'Often trained for riding sports', 'Commonly kept in cozy stables', 'Long flowing mane on its neck', 'Alert ears twitching at sounds'],
    },
    cluesUndercover: {
      id: ['Satwa liar penghuni padang Afrika', 'Corak tubuh kontras hitam putih', 'Pola garis tiap individu berbeda', 'Berjalan bergerombol demi keamanan', 'Mirip kerabat dekat di peternakan'],
      en: ['Wild grazer of African plains', 'Bold black and white pattern', 'Every individual has unique markings', 'Travels in herds to confuse hunters', 'Resembles a striped ranch cousin'],
    },
  },
  {
    id: 'buaya-komodo',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Buaya', en: 'Crocodile' },
    undercover: { id: 'Komodo', en: 'Komodo Dragon' },
    cluesCivilian: {
      id: ['Reptil besar penguasa perairan', 'Kulit keras bersisik tebal', 'Diam menunggu di permukaan sungai', 'Rahang punya gigitan sangat kuat', 'Ekor pipih membantu saat berenang'],
      en: ['Heavy armored river reptile', 'Tough bumpy scaly hide', 'Floats quietly just beneath water', 'Extraordinary crushing jaw force', 'Flat muscular tail built for swimming'],
    },
    cluesUndercover: {
      id: ['Kadal raksasa kebanggaan Nusantara', 'Lidah bercabang aktif mencium bau', 'Hidup di pulau beriklim kering panas', 'Berjalan santai dengan tubuh rendah', 'Cakar tajam dan air liur berbahaya'],
      en: ['Giant island lizard of Indonesia', 'Forked tongue constantly tasting air', 'Roams warm dry rocky islands', 'Heavy swaying walk close to ground', 'Sharp claws and toxic bite'],
    },
  },
  {
    id: 'penguin-beruang-kutub',
    category: { id: 'Hewan', en: 'Animal' },
    civilian: { id: 'Penguin', en: 'Penguin' },
    undercover: { id: 'Beruang Kutub', en: 'Polar Bear' },
    cluesCivilian: {
      id: ['Penghuni daerah dingin penuh es', 'Tidak bisa terbang namun mahir menyelam', 'Jalan goyang lucu di salju', 'Tampilan kontras seperti memakai jas', 'Suka berkumpul rapat menghangatkan diri'],
      en: ['Thrives in freezing icy regions', 'Flightless yet graceful underwater', 'Waddles adorably across snow', 'Dressed in neat tuxedo colors', 'Huddles tightly together for warmth'],
    },
    cluesUndercover: {
      id: ['Predator raksasa penjelajah es', 'Bulu putih tebal menyamar di salju', 'Telapak besar anti selip dingin', 'Mampu berenang jauh antar bongkahan', 'Hidup menyendiri di belahan utara'],
      en: ['Massive hunter of icy north', 'Thick pale coat blends with snow', 'Wide furry paws grip slippery ice', 'Swims miles between floating floes', 'Solitary wanderer of the Arctic'],
    },
  },

  // ===== TEMPAT / PLACE (8) =====
  {
    id: 'pantai-gunung',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Pantai', en: 'Beach' },
    undercover: { id: 'Gunung', en: 'Mountain' },
    cluesCivilian: {
      id: ['Tujuan liburan favorit akhir pekan', 'Cocok berburu cahaya senja indah', 'Bawa tabir surya dan kacamata', 'Suara deburan ombak bikin rileks', 'Alas kaki sering penuh pasir halus'],
      en: ['Classic weekend getaway spot', 'Unforgettable sunset views', 'Pack sunscreen and sunglasses', 'Sound of waves calms your mind', 'Tiny grains always get in your shoes'],
    },
    cluesUndercover: {
      id: ['Spot keren menyambut matahari terbit', 'Udara sejuk cenderung dingin sekali', 'Butuh jaket tebal dan sepatu kuat', 'Jalur menanjak menguras banyak tenaga', 'Pemandangan awan berada di bawah'],
      en: ['Famous viewpoint for golden sunrise', 'Crisp cool air gets chilly fast', 'Requires warm jacket and sturdy boots', 'Steep winding trail tests stamina', 'Clouds drift right beneath your feet'],
    },
  },
  {
    id: 'bioskop-teater',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Bioskop', en: 'Cinema' },
    undercover: { id: 'Teater', en: 'Theater' },
    cluesCivilian: {
      id: ['Ruangan gelap berpendingin udara', 'Kursi empuk menghadap layar besar', 'Identik dengan bau jagung manis', 'Ponsel harus diatur mode hening', 'Jadwal tayang dibagi beberapa jam'],
      en: ['Dark chilly auditorium', 'Plush seats facing a giant screen', 'Smells strongly of buttered popcorn', 'Phones must stay completely silent', 'Shows run on strict ticket times'],
    },
    cluesUndercover: {
      id: ['Panggung besar dengan tirai merah', 'Penonton menonton aksi secara langsung', 'Aktor berdialog tanpa ulang adegan', 'Tata lampu dramatis menyorot pemain', 'Suara tepuk tangan bergema di akhir'],
      en: ['Wide stage behind heavy curtains', 'Live performance right before you', 'Actors perform without second takes', 'Dramatic spotlights follow movement', 'Thunderous applause closes the act'],
    },
  },
  {
    id: 'perpustakaan-toko-buku',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Perpustakaan', en: 'Library' },
    undercover: { id: 'Toko Buku', en: 'Bookstore' },
    cluesCivilian: {
      id: ['Penuh deretan rak bacaan tinggi', 'Suasana tenang dilarang berisik', 'Wajib pakai kartu khusus untuk pinjam', 'Cocok untuk belajar fokus gratis', 'Barang harus dikembalikan tepat waktu'],
      en: ['Endless tall shelves of reading', 'Quiet calm atmosphere expected', 'Borrowing requires a member card', 'Great free spot to study quietly', 'Everything must return before due date'],
    },
    cluesUndercover: {
      id: ['Wangi kertas baru sangat menggoda', 'Bisa langsung bayar di kasir', 'Pajangan rilisan terbaru dekat pintu', 'Sering ada diskon akhir bulan', 'Menjual juga alat tulis dan stiker'],
      en: ['Inviting scent of crisp new paper', 'Checkout counter waits near exit', 'New releases stacked right up front', 'Frequent seasonal promo discounts', 'Also sells notebooks and cute pens'],
    },
  },
  {
    id: 'kafe-restoran',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Kafe', en: 'Cafe' },
    undercover: { id: 'Restoran', en: 'Restaurant' },
    cluesCivilian: {
      id: ['Favorit untuk nongkrong santai lama', 'Colokan listrik jadi rebutan pengunjung', 'Lagu santai mengalun di ruangan', 'Sering memesan minuman dingin manis', 'Banyak orang membuka laptop kerja'],
      en: ['Cozy spot for lingering hangouts', 'Wall outlets are prized treasure', 'Chill acoustic playlist overhead', 'Quick pastry and iced drink orders', 'Filled with remote workers typing'],
    },
    cluesUndercover: {
      id: ['Tempat makan besar bersama keluarga', 'Pelayan membawa buku menu tebal', 'Ada hidangan pembuka sampai penutup', 'Perlu reservasi saat akhir pekan', 'Meja ditata rapi sebelum tamu duduk'],
      en: ['Sit-down dining for full families', 'Servers hand out full thick menus', 'Starters, mains, and desserts served', 'Weekend tables often need booking', 'Neatly set tables await each party'],
    },
  },
  {
    id: 'bandara-stasiun',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Bandara', en: 'Airport' },
    undercover: { id: 'Stasiun', en: 'Train Station' },
    cluesCivilian: {
      id: ['Selalu ramai koper dan penumpang', 'Wajib datang awal sebelum berangkat', 'Papan jadwal digital besar menyala', 'Pemeriksaan keamanan barang cukup ketat', 'Ada gerbang tunggu bernomor khusus'],
      en: ['Bustling with rolling luggage crowds', 'Better arrive well before departure', 'Huge glowing departure board', 'Strict security bag checkpoint', 'Assigned numbered boarding gates'],
    },
    cluesUndercover: {
      id: ['Titik naik transportasi jalur rel', 'Ada peron panjang di tepi lintasan', 'Suara peluit dan bel keberangkatan', 'Praktis untuk perjalanan antar kota', 'Sering berada di tengah pusat kota'],
      en: ['Hub for fast rail commuters', 'Long narrow platform beside tracks', 'Chimes announce incoming arrivals', 'Smooth trip between nearby cities', 'Usually sits right in downtown'],
    },
  },
  {
    id: 'kolam-renang-waterpark',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Kolam Renang', en: 'Swimming Pool' },
    undercover: { id: 'Waterpark', en: 'Waterpark' },
    cluesCivilian: {
      id: ['Air biru jernih berbau kaporit', 'Wajib ganti pakaian khusus basah', 'Ada pembatas jalur untuk olahraga', 'Cocok untuk latihan napas pagi', 'Sediakan handuk dan kacamata air'],
      en: ['Clear blue water with chlorine scent', 'Proper swimwear strictly required', 'Marked lanes great for lap workouts', 'Calm morning exercise spot', 'Bring a towel and goggles along'],
    },
    cluesUndercover: {
      id: ['Wahana seluncuran tinggi penuh teriakan', 'Seru dikunjungi bersama rombongan teman', 'Ada ember tumpah besar menyegarkan', 'Bisa bersantai di arus sungai buatan', 'Tiket masuk cukup ramai saat libur'],
      en: ['Twisting giant slides spark screams', 'Best visited with a lively group', 'Giant tipping bucket splashes crowds', 'Float along the lazy looping river', 'Packed with families on holidays'],
    },
  },
  {
    id: 'museum-galeri',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Museum', en: 'Museum' },
    undercover: { id: 'Galeri Seni', en: 'Art Gallery' },
    cluesCivilian: {
      id: ['Dilarang menyentuh koleksi yang dipajang', 'Banyak kisah sejarah dan benda kuno', 'Sering jadi lokasi kunjungan sekolah', 'Ada papan keterangan kecil di kaca', 'Gedung luas terasa sejuk tenang'],
      en: ['Hands off displayed artifacts please', 'Filled with historic relics and stories', 'Popular field trip destination', 'Small informative plaques beside glass', 'Cool quiet halls invite reflection'],
    },
    cluesUndercover: {
      id: ['Ruangan terang berdinding putih bersih', 'Dipenuhi kanvas penuh warna ekspresif', 'Banyak pengunjung berfoto estetik', 'Lampu sorot fokus ke setiap bingkai', 'Menampilkan karya terbaru seniman modern'],
      en: ['Minimalist bright white-walled rooms', 'Bold expressive framed works hung', 'Visitors pose thoughtfully for photos', 'Track lights spotlight each piece', 'Showcases fresh modern creators'],
    },
  },
  {
    id: 'pasar-mall',
    category: { id: 'Tempat', en: 'Place' },
    civilian: { id: 'Pasar', en: 'Market' },
    undercover: { id: 'Mall', en: 'Mall' },
    cluesCivilian: {
      id: ['Suasana ramai sejak pagi buta', 'Harga barang masih bisa ditawar', 'Aroma bahan segar di setiap lorong', 'Banyak penjual memanggil ramah pembeli', 'Pembayaran tunai masih paling umum'],
      en: ['Bustling lively from early morning', 'Friendly haggling is part of fun', 'Fresh produce fills tight aisles', 'Vendors call out deals warmly', 'Cash payments remain very common'],
    },
    cluesUndercover: {
      id: ['Gedung besar sejuk ber-AC nyaman', 'Ada eskalator menghubungkan tiap lantai', 'Lengkap dari baju sampai bioskop', 'Sering ramai sekadar cuci mata', 'Area makan berada di lantai atas'],
      en: ['Air-conditioned towering complex', 'Escalators glide between floors', 'Shops, snacks, and movies combined', 'Favorite spot for window shopping', 'Busy dining court sits upstairs'],
    },
  },

  // ===== OBJEK / OBJECT (8) =====
  {
    id: 'laptop-tablet',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Laptop', en: 'Laptop' },
    undercover: { id: 'Tablet', en: 'Tablet' },
    cluesCivilian: {
      id: ['Bisa dilipat rapi masuk tas', 'Teman setia ngetik tugas panjang', 'Punya papan ketik fisik bawaan', 'Kipas kecil berbunyi saat kerja berat', 'Sering dicolok charger di kafe'],
      en: ['Folds shut smoothly into bags', 'Essential tool for heavy typing', 'Comes with built-in physical keys', 'Quiet fan spins under big tasks', 'Lives plugged in at coffee shops'],
    },
    cluesUndercover: {
      id: ['Layar sentuh tipis ringan digenggam', 'Enak untuk menggambar pakai pena khusus', 'Praktis dibawa menonton di kasur', 'Bisa dipasang casing berdiri miring', 'Baterai awet dipakai baca komik'],
      en: ['Thin touchscreen easy to hold', 'Great for sketching with a stylus', 'Cozy screen for bed streaming', 'Props upright in a folding stand', 'Lasts long for reading digital comics'],
    },
  },
  {
    id: 'gitar-biola',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Gitar', en: 'Guitar' },
    undercover: { id: 'Biola', en: 'Violin' },
    cluesCivilian: {
      id: ['Alat musik kayu bersenar merdu', 'Enak mengiringi lagu saat nongkrong', 'Dimainkan dengan dipetik atau digenjreng', 'Bisa dicangklong pakai tali bahu', 'Banyak jadi instrumen pertama pemula'],
      en: ['Wooden stringed instrument', 'Instant campfire sing-along magic', 'Played by strumming or plucking', 'Rests across your lap or strap', 'Very popular first instrument'],
    },
    cluesUndercover: {
      id: ['Bentuk mungil elegan berkilau halus', 'Diletakkan dekat dagu saat dimainkan', 'Menghasilkan nada panjang syahdu', 'Dimainkan dengan tongkat gesek khusus', 'Sering tampil utama di orkestra klasik'],
      en: ['Compact glossy curved body', 'Tucked lightly beneath the chin', 'Draws out soaring emotional notes', 'Requires a separate wooden bow', 'Star voice in classical orchestras'],
    },
  },
  {
    id: 'kamera-teleskop',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Kamera', en: 'Camera' },
    undercover: { id: 'Teleskop', en: 'Telescope' },
    cluesCivilian: {
      id: ['Punya lensa jernih di depan', 'Wajib dibawa saat jalan wisata', 'Menyimpan kenangan momen penting', 'Ada tombol jepret bikin bunyi klik', 'Hasil bisa dicetak jadi bingkai'],
      en: ['Precision glass lens up front', 'Must-pack gear for vacations', 'Freezes precious memories forever', 'Shutter button gives a crisp click', 'Results look great framed on walls'],
    },
    cluesUndercover: {
      id: ['Alat tabung panjang berkaki tiga', 'Dipakai mengintip benda sangat jauh', 'Favorit pengamat langit malam cerah', 'Fokus diputar pelan sampai tajam', 'Membantu melihat kawah bulan jelas'],
      en: ['Long tube balanced on a tripod', 'Brings distant targets close', 'Stargazers love it on clear nights', 'Dial turns slowly to sharpen focus', 'Reveals craters clearly on the moon'],
    },
  },
  {
    id: 'payung-jas-hujan',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Payung', en: 'Umbrella' },
    undercover: { id: 'Jas Hujan', en: 'Raincoat' },
    cluesCivilian: {
      id: ['Penyelamat setia saat mendung gelap', 'Bisa dibuka dan dilipat cepat', 'Berfungsi juga menahan terik matahari', 'Rawan tertinggal di depan toko', 'Sering bikin tangan repot bawa barang'],
      en: ['Lifesaver when dark clouds gather', 'Pops open and folds right back', 'Doubles as shade on sunny days', 'Easy to forget at shop doors', 'Keeps one hand busy while walking'],
    },
    cluesUndercover: {
      id: ['Menutup badan penuh saat badai', 'Praktis disimpan di jok kendaraan', 'Bahan tahan air terasa agak bunyi', 'Tangan tetap bebas memegang setang', 'Punya penutup kepala bertali erat'],
      en: ['Full-body shield during downpours', 'Tucks neatly inside scooter storage', 'Crinkly waterproof outer material', 'Leaves both hands completely free', 'Includes a tight drawstring hood'],
    },
  },
  {
    id: 'sepeda-motor',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Sepeda', en: 'Bicycle' },
    undercover: { id: 'Motor', en: 'Motorcycle' },
    cluesCivilian: {
      id: ['Kendaraan beroda dua lincah', 'Ramah lingkungan tanpa asap knalpot', 'Bikin kaki sehat saat digowes', 'Ada bel kecil berbunyi nyaring', 'Populer untuk olahraga Minggu pagi'],
      en: ['Agile two-wheeled ride', 'Zero exhaust and eco-friendly', 'Gives legs a great workout', 'Cute handlebar bell goes ring', 'Weekend morning park favorite'],
    },
    cluesUndercover: {
      id: ['Andalan menembus macet jam kantor', 'Wajib pakai helm dan surat lengkap', 'Butuh mampir stasiun bahan bakar', 'Cepat sampai meski jarak jauh', 'Suara mesin khas di jalan raya'],
      en: ['Fast commuter through heavy traffic', 'Helmet and license required', 'Needs regular stops for fuel', 'Covers long miles effortlessly', 'Distinct engine hum in city lanes'],
    },
  },
  {
    id: 'bantal-guling',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Bantal', en: 'Pillow' },
    undercover: { id: 'Guling', en: 'Bolster' },
    cluesCivilian: {
      id: ['Teman empuk di atas kasur', 'Menopang kepala agar leher nyaman', 'Sarungnya sering dicuci rutin', 'Kadang dipakai perang kecil bercanda', 'Bentuk persegi lembut penuh kapas'],
      en: ['Cozy staple on every bed', 'Supports your head and neck', 'Fresh cover swapped every week', 'Star weapon in playful fights', 'Soft stuffed rectangular cushion'],
    },
    cluesUndercover: {
      id: ['Bentuk panjang bulat khas Indonesia', 'Sangat nyaman dipeluk saat tidur', 'Susah tidur nyenyak kalau ketinggalan', 'Punya tali pengikat di kedua ujung', 'Sering bikin ruang kasur hangat'],
      en: ['Long tube cushion beloved locally', 'Perfect to hug tight all night', 'Hard to sleep when it is missing', 'Tied neatly shut at both ends', 'Makes any bed feel extra snug'],
    },
  },
  {
    id: 'kacamata-helm',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Kacamata', en: 'Glasses' },
    undercover: { id: 'Helm', en: 'Helmet' },
    cluesCivilian: {
      id: ['Dipakai di area sekitar mata', 'Sering berembun saat keluar mobil dingin', 'Harus dilap lembut biar bersih', 'Bisa jadi pelengkap gaya penampilan', 'Ringan bertumpu di atas hidung'],
      en: ['Worn right over your face', 'Fogs up stepping into humid air', 'Needs soft cloth to stay spotless', 'Can upgrade your daily style', 'Rests lightly upon your nose'],
    },
    cluesUndercover: {
      id: ['Pelindung keras wajib di jalan', 'Punya tali pengunci di bawah dagu', 'Bagian visor depan bisa digeser', 'Agak bikin rambut jadi gepeng', 'Tetap dibawa meski agak berat'],
      en: ['Hard protective shell for roads', 'Straps securely beneath the chin', 'Clear front visor flips open', 'Guaranteed to flatten your hair', 'Bulky to carry yet essential'],
    },
  },
  {
    id: 'jam-tangan-gelang',
    category: { id: 'Objek', en: 'Object' },
    civilian: { id: 'Jam Tangan', en: 'Watch' },
    undercover: { id: 'Gelang', en: 'Bracelet' },
    cluesCivilian: {
      id: ['Melilit rapi di lengan dekat tangan', 'Membantu agar tidak terlambat janjian', 'Ada jarum berputar atau angka digital', 'Bisa berbunyi pengingat setiap pagi', 'Tali kulit atau logam terlihat elegan'],
      en: ['Fastens neatly around the wrist', 'Helps you stay right on schedule', 'Shows moving hands or crisp digits', 'Can vibrate with morning alarms', 'Leather or metal strap feels classic'],
    },
    cluesUndercover: {
      id: ['Aksesori pemanis gaya sehari-hari', 'Bisa dipakai bertumpuk beberapa buah', 'Sering jadi simbol kenangan persahabatan', 'Pilihan warna manik-manik sangat beragam', 'Tidak menunjukkan jadwal atau angka'],
      en: ['Simple stylish everyday accessory', 'Fun to stack several together', 'Classic token of close friendship', 'Comes in beads, cord, or silver', 'Pure style with zero numbers'],
    },
  },

  // ===== HOBI / HOBBY (8) =====
  {
    id: 'renang-menyelam',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Renang', en: 'Swimming' },
    undercover: { id: 'Menyelam', en: 'Diving' },
    cluesCivilian: {
      id: ['Olahraga seru bermain di air', 'Melatih kekuatan bahu dan napas', 'Tidak butuh peralatan berat rumit', 'Cocok dilakukan sore hari santai', 'Banyak variasi gaya gerakan tangan'],
      en: ['Refreshing full-body water sport', 'Builds stamina and lung power', 'Needs minimal gear to begin', 'Relaxing exercise after work', 'Multiple classic stroke styles'],
    },
    cluesUndercover: {
      id: ['Menjelajah keindahan terumbu bawah laut', 'Wajib latihan khusus dan sertifikat', 'Berkomunikasi lewat isyarat tangan saja', 'Melihat ikan berwarna dari dekat', 'Memakai tabung udara dan kaki katak'],
      en: ['Explores hidden coral reefs below', 'Requires careful safety training', 'Talk solely using hand signals', 'Gets face-to-face with colorful fish', 'Needs flippers and air gear'],
    },
  },
  {
    id: 'fotografi-melukis',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Fotografi', en: 'Photography' },
    undercover: { id: 'Melukis', en: 'Painting' },
    cluesCivilian: {
      id: ['Hobi kreatif berburu komposisi indah', 'Sangat bergantung pada arah cahaya', 'Hasil bisa diedit di komputer', 'Sering jalan pagi mencari sudut unik', 'Bisa langsung menangkap momen sekilas'],
      en: ['Creative chase for framing beauty', 'Relies heavily on natural lighting', 'Finished work often tuned digitally', 'Great excuse for sunrise city walks', 'Captures fleeting moments instantly'],
    },
    cluesUndercover: {
      id: ['Tangan sering kotor terkena warna', 'Butuh sabar berjam-jam di depan kanvas', 'Aroma kuas dan cat sangat khas', 'Bisa menciptakan dunia dari imajinasi', 'Sapuan lembut memberi tekstur nyata'],
      en: ['Fingers often stained with pigment', 'Takes slow patient hours on canvas', 'Distinct brush and studio scent', 'Builds scenes straight from imagination', 'Layered strokes add real depth'],
    },
  },
  {
    id: 'memasak-memanggang',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Memasak', en: 'Cooking' },
    undercover: { id: 'Memanggang', en: 'Baking' },
    cluesCivilian: {
      id: ['Berkreasi meracik bumbu di dapur', 'Takaran garam bisa disesuaikan selera', 'Wangi bawang tumis memenuhi rumah', 'Bisa dicicipi langsung saat proses', 'Cocok membuat menu makan malam'],
      en: ['Blending fresh herbs and spices', 'Easy to adjust flavor on the fly', 'Sizzling garlic fills the kitchen', 'Taste-test freely as you go', 'Perfect skill for weekday dinners'],
    },
    cluesUndercover: {
      id: ['Takaran bahan wajib sangat presisi', 'Dapur jadi hangat oleh oven menyala', 'Menunggu adonan mengembang butuh sabar', 'Aroma mentega manis bikin tetangga lapar', 'Hasil akhir biasa dibagi ke kerabat'],
      en: ['Exact measurements truly matter', 'Warm kitchen radiates from oven', 'Waiting for dough to rise takes patience', 'Sweet buttery scent fills the hall', 'Finished treats beg to be shared'],
    },
  },
  {
    id: 'sepak-bola-futsal',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Sepak Bola', en: 'Football' },
    undercover: { id: 'Futsal', en: 'Futsal' },
    cluesCivilian: {
      id: ['Olahraga tim mengandalkan umpan kaki', 'Lapangan rumput hijau sangat luas', 'Sorakan penonton penuh di stadion', 'Permainan penuh dua babak panjang', 'Wasit mengangkat kartu saat pelanggaran'],
      en: ['Fast team sport driven by footwork', 'Played on wide lush green grass', 'Crowd roars fill giant stadiums', 'Two long tactical halves per match', 'Referees raise cards for fouls'],
    },
    cluesUndercover: {
      id: ['Ritme permainan cepat tanpa henti', 'Sering disewa bareng teman kantor', 'Biasa main di dalam ruangan tertutup', 'Jumlah pemain satu tim lebih sedikit', 'Sepatu bersol datar anti selip'],
      en: ['Rapid nonstop action and turns', 'Easy weekly booking with coworkers', 'Usually played indoors on smooth floor', 'Smaller five-a-side squads', 'Requires flat non-marking sneakers'],
    },
  },
  {
    id: 'bulu-tangkis-tenis',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Bulu Tangkis', en: 'Badminton' },
    undercover: { id: 'Tenis', en: 'Tennis' },
    cluesCivilian: {
      id: ['Olahraga raket sangat populer di Asia', 'Dipukul melambung melewati net tinggi', 'Bola ringan mudah terbawa angin', 'Gerakan melompat dan refleks super cepat', 'Sering bikin baju basah keringat'],
      en: ['Beloved racket sport across Asia', 'Crisp smashes soar over a tall net', 'Feathered projectile drifts in wind', 'Explosive jumps and quick wrist flips', 'Intense indoor cardio workout'],
    },
    cluesUndercover: {
      id: ['Lapangan luas terbuka di luar ruangan', 'Pantulan bola kuning berbulu tipis', 'Aturan hitung poin terasa unik', 'Ayunan raket memakai tenaga pinggang', 'Sering ditonton dengan suasana tenang'],
      en: ['Wide outdoor court under sunlight', 'Bouncy fuzzy bright yellow sphere', 'Quirky traditional scoring numbers', 'Long sweeping baseline rallies', 'Spectators hush during every serve'],
    },
  },
  {
    id: 'berkemah-mendaki',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Berkemah', en: 'Camping' },
    undercover: { id: 'Mendaki', en: 'Hiking' },
    cluesCivilian: {
      id: ['Tidur santai di dalam tenda', 'Api unggun hangat jadi pusat cerita', 'Masak mie malam terasa jauh nikmat', 'Membawa matras dan kantong tidur', 'Bangun pagi disambut embun dingin'],
      en: ['Sleeping under canvas outdoors', 'Campfire glow hosts late stories', 'Simple noodles taste amazing outside', 'Pack sleeping bags and foam pads', 'Crisp morning dew greets you early'],
    },
    cluesUndercover: {
      id: ['Menaklukkan jalur alam berbatu menanjak', 'Tongkat jalan bantu jaga keseimbangan', 'Tas punggung diisi air dan camilan', 'Berhenti sejenak saat napas berat', 'Tujuan akhir selalu puncak tertinggi'],
      en: ['Tackling steep winding rocky trails', 'Trekking poles steady your balance', 'Daypack loaded with water and snacks', 'Short breathers along scenic ridges', 'Chasing that rewarding summit view'],
    },
  },
  {
    id: 'karaoke-konser',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Karaoke', en: 'Karaoke' },
    undercover: { id: 'Konser', en: 'Concert' },
    cluesCivilian: {
      id: ['Seru teriak nyanyi bareng teman', 'Lirik lagu tampil di layar depan', 'Ruang kecil kedap suara nyaman', 'Tidak masalah kalau nada sedikit fals', 'Gantian memegang mikrofon tiap giliran'],
      en: ['Singing hearts out with friends', 'Lyrics flash brightly on screen', 'Private soundproof booth vibes', 'Off-key notes just make it funnier', 'Passing the microphone each turn'],
    },
    cluesUndercover: {
      id: ['Ribuan penonton ikut bernyanyi serempak', 'Lampu senter ponsel menyala indah', 'Rebutan tiket online bikin deg-degan', 'Suara bass menggetarkan seluruh arena', 'Panggung megah dengan bintang tamu'],
      en: ['Thousands singing along as one', 'Glowing phone lights fill the dark', 'Ticket queues spark wild stress', 'Heavy bass thumps in your chest', 'Massive stage with live headliners'],
    },
  },
  {
    id: 'catur-monopoli',
    category: { id: 'Hobi', en: 'Hobby' },
    civilian: { id: 'Catur', en: 'Chess' },
    undercover: { id: 'Monopoli', en: 'Monopoly' },
    cluesCivilian: {
      id: ['Permainan papan butuh fokus tinggi', 'Dua pemain bergiliran dalam hening', 'Bidak bergerak di kotak hitam putih', 'Tanpa dadu jadi murni adu taktik', 'Sekali salah langkah langsung terpojok'],
      en: ['Quiet intense duel of strategy', 'Two minds thinking turns ahead', 'Pieces glide across checkered squares', 'Zero dice means pure calculation', 'One blunder can trap you fast'],
    },
    cluesUndercover: {
      id: ['Melempar dadu sambil berharap beruntung', 'Uang kertas mainan selalu bikin heboh', 'Bisa jadi sangat lama sebelum selesai', 'Negosiasi jual beli sering memicu tawa', 'Takut singgah di petak sewa mahal'],
      en: ['Rolling dice hoping for lucky numbers', 'Stacks of paper cash fuel drama', 'Can stretch pleasantly for hours', 'Wild trades spark friendly rivalries', 'Dreading landing on pricey spaces'],
    },
  },
];

export const GENERIC_MR_WHITE_CLUES: { id: string[]; en: string[] } = {
  id: [
    'Cukup sering ditemui sehari-hari',
    'Banyak orang menyukai hal ini',
    'Rasanya tergantung selera masing-masing',
    'Cocok dibahas bareng teman dekat',
    'Biasanya mudah dikenali langsung',
    'Punya ciri khas yang cukup unik',
    'Tidak selalu tersedia setiap waktu',
    'Sering muncul saat momen tertentu',
    'Ada banyak versi yang berbeda',
    'Biasanya cukup berkesan kalau dicoba',
    'Kadang bikin nostalgia masa lalu',
    'Tergantung tempat dan situasinya',
    'Cukup populer di berbagai kalangan',
    'Pasti hampir semua orang tahu',
    'Lebih seru kalau dinikmati bareng',
    'Sering jadi pilihan favorit banyak orang',
  ],
  en: [
    'Fairly common in everyday life',
    'Lots of people enjoy this',
    'Depends a lot on personal taste',
    'Easy topic to chat with friends',
    'Pretty easy to recognize quickly',
    'Has a pretty distinctive vibe',
    'Not always around all the time',
    'Often shows up on certain occasions',
    'Comes in quite a few variations',
    'Usually memorable when you try it',
    'Brings back some nostalgic vibes',
    'Depends on the setting and mood',
    'Popular across all kinds of crowds',
    'Pretty sure everyone knows this one',
    'Way better when shared together',
    'Often a go-to favorite for many',
  ],
};

export function normalizeWord(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findWordPairById(id: string): UndercoverWordPair | undefined {
  return WORD_PAIRS.find((p) => p.id === id);
}
