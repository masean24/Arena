export type TriviaCategory = 'indonesia' | 'science' | 'pop' | 'sports' | 'tech';

export type TriviaCategoryFilter = 'all' | TriviaCategory;

export interface TriviaQuestion {
  id: string;
  category: TriviaCategory;
  question: { id: string; en: string };
  options: {
    id: [string, string, string, string];
    en: [string, string, string, string];
  };
  correctIndex: 0 | 1 | 2 | 3;
}

export const TRIVIA_CATEGORIES: readonly TriviaCategory[] = [
  'indonesia',
  'science',
  'pop',
  'sports',
  'tech',
] as const;

export const TRIVIA_CATEGORY_LABELS: Record<TriviaCategory, { id: string; en: string }> = {
  indonesia: { id: 'Indonesia', en: 'Indonesia' },
  science: { id: 'Sains', en: 'Science' },
  pop: { id: 'Budaya Pop', en: 'Pop Culture' },
  sports: { id: 'Olahraga', en: 'Sports' },
  tech: { id: 'Teknologi', en: 'Tech' },
};

export const TRIVIA_QUESTIONS: readonly TriviaQuestion[] = [
  // =========================================================================
  // INDONESIA (20 questions: Budaya, Geografi, Sejarah, Kuliner Nusantara)
  // =========================================================================
  {
    id: 'id-01',
    category: 'indonesia',
    question: {
      id: 'Candi Borobudur terletak di provinsi mana?',
      en: 'In which province is Borobudur Temple located?',
    },
    options: {
      id: ['Jawa Tengah', 'Jawa Timur', 'Jawa Barat', 'Bali'],
      en: ['Central Java', 'East Java', 'West Java', 'Bali'],
    },
    correctIndex: 0,
  },
  {
    id: 'id-02',
    category: 'indonesia',
    question: {
      id: 'Apa judul lagu kebangsaan Republik Indonesia?',
      en: "What is the title of Indonesia's national anthem?",
    },
    options: {
      id: ['Maju Tak Gentar', 'Indonesia Raya', 'Padamu Negeri', 'Tanah Airku'],
      en: ['Maju Tak Gentar', 'Indonesia Raya', 'Padamu Negeri', 'Tanah Airku'],
    },
    correctIndex: 1,
  },
  {
    id: 'id-03',
    category: 'indonesia',
    question: {
      id: 'Rendang adalah masakan khas yang berasal dari provinsi mana?',
      en: 'Rendang is a traditional dish originating from which province?',
    },
    options: {
      id: ['Aceh', 'Sumatra Utara', 'Sumatra Barat', 'Sulawesi Selatan'],
      en: ['Aceh', 'North Sumatra', 'West Sumatra', 'South Sulawesi'],
    },
    correctIndex: 2,
  },
  {
    id: 'id-04',
    category: 'indonesia',
    question: {
      id: 'Pulau terluas yang seluruh wilayahnya berada di Indonesia adalah...',
      en: 'Which is the largest island located entirely within Indonesia?',
    },
    options: {
      id: ['Kalimantan', 'Papua', 'Jawa', 'Sumatra'],
      en: ['Borneo', 'New Guinea', 'Java', 'Sumatra'],
    },
    correctIndex: 3,
  },
  {
    id: 'id-05',
    category: 'indonesia',
    question: {
      id: "Tari Kecak yang terkenal dengan seruan 'cak' berasal dari?",
      en: "The Kecak dance famous for its 'cak' chant originates from?",
    },
    options: {
      id: ['Bali', 'Lombok', 'Yogyakarta', 'Makassar'],
      en: ['Bali', 'Lombok', 'Yogyakarta', 'Makassar'],
    },
    correctIndex: 0,
  },
  {
    id: 'id-06',
    category: 'indonesia',
    question: {
      id: 'Gunung tertinggi di Indonesia adalah...',
      en: 'What is the highest mountain peak in Indonesia?',
    },
    options: {
      id: ['Gunung Semeru', 'Puncak Jaya', 'Gunung Kerinci', 'Gunung Rinjani'],
      en: ['Mount Semeru', 'Puncak Jaya', 'Mount Kerinci', 'Mount Rinjani'],
    },
    correctIndex: 1,
  },
  {
    id: 'id-07',
    category: 'indonesia',
    question: {
      id: 'Danau vulkanik terbesar di Indonesia dan di dunia adalah...',
      en: 'What is the largest volcanic lake in Indonesia and the world?',
    },
    options: {
      id: ['Danau Singkarak', 'Danau Maninjau', 'Danau Toba', 'Danau Poso'],
      en: ['Lake Singkarak', 'Lake Maninjau', 'Lake Toba', 'Lake Poso'],
    },
    correctIndex: 2,
  },
  {
    id: 'id-08',
    category: 'indonesia',
    question: {
      id: 'Apa nama senjata tradisional khas masyarakat Jawa?',
      en: 'What is the name of the traditional asymmetrical dagger from Java?',
    },
    options: {
      id: ['Mandau', 'Rencong', 'Kujang', 'Keris'],
      en: ['Mandau', 'Rencong', 'Kujang', 'Kris (Keris)'],
    },
    correctIndex: 3,
  },
  {
    id: 'id-09',
    category: 'indonesia',
    question: {
      id: 'Kapan Proklamasi Kemerdekaan Indonesia dibacakan?',
      en: "When was Indonesia's Proclamation of Independence read?",
    },
    options: {
      id: ['17 Agustus 1945', '28 Oktober 1928', '1 Juni 1945', '10 November 1945'],
      en: ['August 17, 1945', 'October 28, 1928', 'June 1, 1945', 'November 10, 1945'],
    },
    correctIndex: 0,
  },
  {
    id: 'id-10',
    category: 'indonesia',
    question: {
      id: 'Siapakah pahlawan yang dijuluki Bapak Pendidikan Nasional Indonesia?',
      en: 'Which hero is known as the Father of Indonesian National Education?',
    },
    options: {
      id: ['Soekarno', 'Ki Hajar Dewantara', 'Mohammad Hatta', 'Jenderal Sudirman'],
      en: ['Sukarno', 'Ki Hajar Dewantara', 'Mohammad Hatta', 'General Sudirman'],
    },
    correctIndex: 1,
  },
  {
    id: 'id-11',
    category: 'indonesia',
    question: {
      id: 'Komodo hidup liar di habitat aslinya di provinsi...',
      en: 'Wild Komodo dragons live natively in which province?',
    },
    options: {
      id: ['Nusa Tenggara Barat', 'Maluku', 'Nusa Tenggara Timur', 'Sulawesi Tenggara'],
      en: ['West Nusa Tenggara', 'Maluku', 'East Nusa Tenggara', 'Southeast Sulawesi'],
    },
    correctIndex: 2,
  },
  {
    id: 'id-12',
    category: 'indonesia',
    question: {
      id: 'Alat musik tradisional Angklung dibuat dari bahan utama apa?',
      en: 'What main material is the traditional Angklung instrument made of?',
    },
    options: {
      id: ['Kayu jati', 'Tembaga', 'Rotan', 'Bambu'],
      en: ['Teak wood', 'Copper', 'Rattan', 'Bamboo'],
    },
    correctIndex: 3,
  },
  {
    id: 'id-13',
    category: 'indonesia',
    question: {
      id: "'Kota Gudeg' adalah julukan terkenal untuk kota mana?",
      en: "Which city is famously nicknamed the 'City of Gudeg'?",
    },
    options: {
      id: ['Yogyakarta', 'Solo', 'Semarang', 'Bandung'],
      en: ['Yogyakarta', 'Solo', 'Semarang', 'Bandung'],
    },
    correctIndex: 0,
  },
  {
    id: 'id-14',
    category: 'indonesia',
    question: {
      id: 'Kain bermotif yang dibuat dengan teknik malam panas dan diakui UNESCO adalah...',
      en: 'Which wax-resist dyed fabric from Indonesia is recognized by UNESCO?',
    },
    options: {
      id: ['Songket', 'Batik', 'Ulos', 'Tenun Ikat'],
      en: ['Songket', 'Batik', 'Ulos', 'Ikat'],
    },
    correctIndex: 1,
  },
  {
    id: 'id-15',
    category: 'indonesia',
    question: {
      id: 'Selat yang memisahkan Pulau Jawa dan Pulau Sumatra adalah...',
      en: 'Which strait separates the islands of Java and Sumatra?',
    },
    options: {
      id: ['Selat Bali', 'Selat Makassar', 'Selat Sunda', 'Selat Malaka'],
      en: ['Bali Strait', 'Makassar Strait', 'Sunda Strait', 'Malacca Strait'],
    },
    correctIndex: 2,
  },
  {
    id: 'id-16',
    category: 'indonesia',
    question: {
      id: 'Pempek merupakan kuliner ikonik yang berasal dari kota...',
      en: 'Pempek is an iconic savory fish cake from which city?',
    },
    options: {
      id: ['Padang', 'Pontianak', 'Pekanbaru', 'Palembang'],
      en: ['Padang', 'Pontianak', 'Pekanbaru', 'Palembang'],
    },
    correctIndex: 3,
  },
  {
    id: 'id-17',
    category: 'indonesia',
    question: {
      id: 'Hari Sumpah Pemuda diperingati setiap tanggal...',
      en: 'Youth Pledge Day (Sumpah Pemuda) is observed every year on...',
    },
    options: {
      id: ['28 Oktober', '2 Mei', '21 April', '10 November'],
      en: ['October 28', 'May 2', 'April 21', 'November 10'],
    },
    correctIndex: 0,
  },
  {
    id: 'id-18',
    category: 'indonesia',
    question: {
      id: 'Siapakah Wakil Presiden pertama Republik Indonesia?',
      en: 'Who was the first Vice President of Indonesia?',
    },
    options: {
      id: ['Sutan Sjahrir', 'Mohammad Hatta', 'Adam Malik', 'Hamengkubuwono IX'],
      en: ['Sutan Sjahrir', 'Mohammad Hatta', 'Adam Malik', 'Hamengkubuwono IX'],
    },
    correctIndex: 1,
  },
  {
    id: 'id-19',
    category: 'indonesia',
    question: {
      id: 'Rumah adat Tongkonan beratap melengkung seperti perahu berasal dari suku...',
      en: 'The boat-shaped Tongkonan traditional house belongs to which ethnic group?',
    },
    options: {
      id: ['Minangkabau', 'Batak', 'Toraja', 'Dayak'],
      en: ['Minangkabau', 'Batak', 'Toraja', 'Dayak'],
    },
    correctIndex: 2,
  },
  {
    id: 'id-20',
    category: 'indonesia',
    question: {
      id: 'Kota manakah yang menjadi tuan rumah Konferensi Asia-Afrika tahun 1955?',
      en: 'Which city hosted the historic 1955 Asian-African Conference?',
    },
    options: {
      id: ['Jakarta', 'Surabaya', 'Medan', 'Bandung'],
      en: ['Jakarta', 'Surabaya', 'Medan', 'Bandung'],
    },
    correctIndex: 3,
  },

  // =========================================================================
  // SCIENCE (20 questions: Fisika, Biologi, Astronomi, Kimia dasar)
  // =========================================================================
  {
    id: 'sci-01',
    category: 'science',
    question: {
      id: 'Planet manakah yang dijuluki sebagai Planet Merah?',
      en: 'Which planet is nicknamed the Red Planet?',
    },
    options: {
      id: ['Mars', 'Venus', 'Merkurius', 'Jupiter'],
      en: ['Mars', 'Venus', 'Mercury', 'Jupiter'],
    },
    correctIndex: 0,
  },
  {
    id: 'sci-02',
    category: 'science',
    question: {
      id: 'Apa simbol kimia untuk unsur emas pada tabel periodik?',
      en: 'What is the chemical symbol for gold on the periodic table?',
    },
    options: {
      id: ['Ag', 'Au', 'Fe', 'Gd'],
      en: ['Ag', 'Au', 'Fe', 'Gd'],
    },
    correctIndex: 1,
  },
  {
    id: 'sci-03',
    category: 'science',
    question: {
      id: 'Organ tubuh manusia yang memompa darah ke seluruh tubuh adalah...',
      en: 'Which human organ pumps blood throughout the body?',
    },
    options: {
      id: ['Paru-paru', 'Ginjal', 'Jantung', 'Hati'],
      en: ['Lungs', 'Kidneys', 'Heart', 'Liver'],
    },
    correctIndex: 2,
  },
  {
    id: 'sci-04',
    category: 'science',
    question: {
      id: 'Gas apa yang persentasenya paling besar di atmosfer Bumi?',
      en: "Which gas makes up the largest share of Earth's atmosphere?",
    },
    options: {
      id: ['Oksigen', 'Karbon dioksida', 'Argon', 'Nitrogen'],
      en: ['Oxygen', 'Carbon dioxide', 'Argon', 'Nitrogen'],
    },
    correctIndex: 3,
  },
  {
    id: 'sci-05',
    category: 'science',
    question: {
      id: "Organel sel yang dijuluki 'pembangkit tenaga' sel adalah...",
      en: 'Which organelle is known as the powerhouse of the cell?',
    },
    options: {
      id: ['Mitokondria', 'Ribosom', 'Nukleus', 'Lisosom'],
      en: ['Mitochondria', 'Ribosome', 'Nucleus', 'Lysosome'],
    },
    correctIndex: 0,
  },
  {
    id: 'sci-06',
    category: 'science',
    question: {
      id: 'Apa satuan SI untuk mengukur gaya?',
      en: 'What is the SI unit used to measure force?',
    },
    options: {
      id: ['Joule', 'Newton', 'Watt', 'Pascal'],
      en: ['Joule', 'Newton', 'Watt', 'Pascal'],
    },
    correctIndex: 1,
  },
  {
    id: 'sci-07',
    category: 'science',
    question: {
      id: 'Berapa jumlah tulang pada kerangka manusia dewasa?',
      en: 'How many bones make up an adult human skeleton?',
    },
    options: {
      id: ['196', '200', '206', '212'],
      en: ['196', '200', '206', '212'],
    },
    correctIndex: 2,
  },
  {
    id: 'sci-08',
    category: 'science',
    question: {
      id: 'Perubahan wujud zat dari cair menjadi gas disebut...',
      en: 'What is the phase change from liquid to gas called?',
    },
    options: {
      id: ['Pembekuan', 'Pengembunan', 'Penyubliman', 'Penguapan'],
      en: ['Freezing', 'Condensation', 'Sublimation', 'Evaporation'],
    },
    correctIndex: 3,
  },
  {
    id: 'sci-09',
    category: 'science',
    question: {
      id: 'Planet terbesar di Tata Surya kita adalah...',
      en: 'What is the largest planet in our Solar System?',
    },
    options: {
      id: ['Jupiter', 'Saturnus', 'Neptunus', 'Uranus'],
      en: ['Jupiter', 'Saturn', 'Neptune', 'Uranus'],
    },
    correctIndex: 0,
  },
  {
    id: 'sci-10',
    category: 'science',
    question: {
      id: 'Pada skala pH, berapakah nilai pH air murni pada suhu ruang?',
      en: 'On the pH scale, what is the pH of pure water at room temperature?',
    },
    options: {
      id: ['5', '7', '9', '14'],
      en: ['5', '7', '9', '14'],
    },
    correctIndex: 1,
  },
  {
    id: 'sci-11',
    category: 'science',
    question: {
      id: 'Siapakah fisikawan yang merumuskan teori relativitas umum?',
      en: 'Which physicist formulated the theory of general relativity?',
    },
    options: {
      id: ['Isaac Newton', 'Galileo Galilei', 'Albert Einstein', 'Niels Bohr'],
      en: ['Isaac Newton', 'Galileo Galilei', 'Albert Einstein', 'Niels Bohr'],
    },
    correctIndex: 2,
  },
  {
    id: 'sci-12',
    category: 'science',
    question: {
      id: 'Proses tumbuhan hijau membuat makanan dengan cahaya matahari disebut...',
      en: 'What process do green plants use to make food from sunlight?',
    },
    options: {
      id: ['Respirasi', 'Transpirasi', 'Fermentasi', 'Fotosintesis'],
      en: ['Respiration', 'Transpiration', 'Fermentation', 'Photosynthesis'],
    },
    correctIndex: 3,
  },
  {
    id: 'sci-13',
    category: 'science',
    question: {
      id: 'Mamalia terbesar yang pernah hidup di Bumi adalah...',
      en: 'What is the largest mammal ever known to have lived on Earth?',
    },
    options: {
      id: ['Paus biru', 'Gajah Afrika', 'Hiu paus', 'Jerapah'],
      en: ['Blue whale', 'African elephant', 'Whale shark', 'Giraffe'],
    },
    correctIndex: 0,
  },
  {
    id: 'sci-14',
    category: 'science',
    question: {
      id: 'Berapa kira-kira kecepatan cahaya di ruang hampa?',
      en: 'Approximately how fast is the speed of light in a vacuum?',
    },
    options: {
      id: ['30.000 km/detik', '300.000 km/detik', '3.000 km/detik', '150.000 km/detik'],
      en: ['30,000 km/s', '300,000 km/s', '3,000 km/s', '150,000 km/s'],
    },
    correctIndex: 1,
  },
  {
    id: 'sci-15',
    category: 'science',
    question: {
      id: 'Unsur kimia paling ringan dalam tabel periodik adalah...',
      en: 'What is the lightest chemical element on the periodic table?',
    },
    options: {
      id: ['Helium', 'Litium', 'Hidrogen', 'Oksigen'],
      en: ['Helium', 'Lithium', 'Hydrogen', 'Oxygen'],
    },
    correctIndex: 2,
  },
  {
    id: 'sci-16',
    category: 'science',
    question: {
      id: 'Planet manakah yang terkenal dengan sistem cincin es dan batu yang paling mencolok?',
      en: 'Which planet is famous for its prominent system of ice and rock rings?',
    },
    options: {
      id: ['Jupiter', 'Uranus', 'Neptunus', 'Saturnus'],
      en: ['Jupiter', 'Uranus', 'Neptune', 'Saturn'],
    },
    correctIndex: 3,
  },
  {
    id: 'sci-17',
    category: 'science',
    question: {
      id: 'Golongan darah manakah yang dikenal sebagai donor universal sel darah merah?',
      en: 'Which blood type is known as the universal red blood cell donor?',
    },
    options: {
      id: ['O negatif', 'AB positif', 'A positif', 'B negatif'],
      en: ['O negative', 'AB positive', 'A positive', 'B negative'],
    },
    correctIndex: 0,
  },
  {
    id: 'sci-18',
    category: 'science',
    question: {
      id: 'Logam manakah yang berwujud cair pada suhu ruang (25°C)?',
      en: 'Which metal is a liquid at room temperature (25°C)?',
    },
    options: {
      id: ['Aluminium', 'Raksa (Merkuri)', 'Natrium', 'Timah'],
      en: ['Aluminum', 'Mercury', 'Sodium', 'Tin'],
    },
    correctIndex: 1,
  },
  {
    id: 'sci-19',
    category: 'science',
    question: {
      id: 'Berapa jumlah planet utama yang diakui di Tata Surya saat ini?',
      en: 'How many major planets are officially recognized in our Solar System?',
    },
    options: {
      id: ['7', '9', '8', '10'],
      en: ['7', '9', '8', '10'],
    },
    correctIndex: 2,
  },
  {
    id: 'sci-20',
    category: 'science',
    question: {
      id: 'Alat apa yang digunakan untuk mengukur tekanan udara atmosfer?',
      en: 'Which instrument is used to measure atmospheric air pressure?',
    },
    options: {
      id: ['Termometer', 'Higrometer', 'Seismograf', 'Barometer'],
      en: ['Thermometer', 'Hygrometer', 'Seismograph', 'Barometer'],
    },
    correctIndex: 3,
  },

  // =========================================================================
  // POP CULTURE (20 questions: Film, Musik, Game, Budaya Pop dunia)
  // =========================================================================
  {
    id: 'pop-01',
    category: 'pop',
    question: {
      id: "Siapa nama tokoh singa muda utama dalam film animasi 'The Lion King'?",
      en: "Who is the young lion protagonist in Disney's 'The Lion King'?",
    },
    options: {
      id: ['Simba', 'Mufasa', 'Scar', 'Kovu'],
      en: ['Simba', 'Mufasa', 'Scar', 'Kovu'],
    },
    correctIndex: 0,
  },
  {
    id: 'pop-02',
    category: 'pop',
    question: {
      id: "Siapa sutradara film 'Spirited Away' sekaligus salah satu pendiri Studio Ghibli?",
      en: "Who directed 'Spirited Away' and co-founded Studio Ghibli?",
    },
    options: {
      id: ['Makoto Shinkai', 'Hayao Miyazaki', 'Mamoru Hosoda', 'Satoshi Kon'],
      en: ['Makoto Shinkai', 'Hayao Miyazaki', 'Mamoru Hosoda', 'Satoshi Kon'],
    },
    correctIndex: 1,
  },
  {
    id: 'pop-03',
    category: 'pop',
    question: {
      id: 'Karakter tukang ledeng ikonik bertopi merah dari Nintendo bernama...',
      en: "Who is Nintendo's iconic red-capped plumber?",
    },
    options: {
      id: ['Link', 'Kirby', 'Mario', 'Luigi'],
      en: ['Link', 'Kirby', 'Mario', 'Luigi'],
    },
    correctIndex: 2,
  },
  {
    id: 'pop-04',
    category: 'pop',
    question: {
      id: "Grup K-pop mana yang merilis lagu populer 'Dynamite' dan 'Butter'?",
      en: "Which K-pop group released the hit singles 'Dynamite' and 'Butter'?",
    },
    options: {
      id: ['EXO', 'Stray Kids', 'SEVENTEEN', 'BTS'],
      en: ['EXO', 'Stray Kids', 'SEVENTEEN', 'BTS'],
    },
    correctIndex: 3,
  },
  {
    id: 'pop-05',
    category: 'pop',
    question: {
      id: "Dalam seri 'Harry Potter', siapa nama burung hantu salju milik Harry?",
      en: "In 'Harry Potter', what is the name of Harry's snowy owl?",
    },
    options: {
      id: ['Hedwig', 'Errol', 'Pigwidgeon', 'Fawkes'],
      en: ['Hedwig', 'Errol', 'Pigwidgeon', 'Fawkes'],
    },
    correctIndex: 0,
  },
  {
    id: 'pop-06',
    category: 'pop',
    question: {
      id: 'Game sandbox terlaris sepanjang masa yang tersusun dari blok-blok adalah...',
      en: 'What is the best-selling block-building sandbox video game of all time?',
    },
    options: {
      id: ['Roblox', 'Minecraft', 'Terraria', 'Fortnite'],
      en: ['Roblox', 'Minecraft', 'Terraria', 'Fortnite'],
    },
    correctIndex: 1,
  },
  {
    id: 'pop-07',
    category: 'pop',
    question: {
      id: "Siapakah penyanyi pop dunia yang dijuluki 'King of Pop'?",
      en: "Which global superstar earned the nickname 'King of Pop'?",
    },
    options: {
      id: ['Elvis Presley', 'Prince', 'Michael Jackson', 'Freddie Mercury'],
      en: ['Elvis Presley', 'Prince', 'Michael Jackson', 'Freddie Mercury'],
    },
    correctIndex: 2,
  },
  {
    id: 'pop-08',
    category: 'pop',
    question: {
      id: "Siapa aktor pemeran Jack Dawson dalam film 'Titanic' (1997)?",
      en: "Who portrayed Jack Dawson in the 1997 film 'Titanic'?",
    },
    options: {
      id: ['Brad Pitt', 'Matt Damon', 'Tom Cruise', 'Leonardo DiCaprio'],
      en: ['Brad Pitt', 'Matt Damon', 'Tom Cruise', 'Leonardo DiCaprio'],
    },
    correctIndex: 3,
  },
  {
    id: 'pop-09',
    category: 'pop',
    question: {
      id: "Siapa kapten bajak laut bertopi jerami dalam anime 'One Piece'?",
      en: "Who is the straw-hatted pirate captain in 'One Piece'?",
    },
    options: {
      id: ['Monkey D. Luffy', 'Naruto Uzumaki', 'Son Goku', 'Ichigo Kurosaki'],
      en: ['Monkey D. Luffy', 'Naruto Uzumaki', 'Son Goku', 'Ichigo Kurosaki'],
    },
    correctIndex: 0,
  },
  {
    id: 'pop-10',
    category: 'pop',
    question: {
      id: "Album band Queen yang memuat lagu legendaris 'Bohemian Rhapsody' berjudul...",
      en: "Which Queen album features the legendary song 'Bohemian Rhapsody'?",
    },
    options: {
      id: ['News of the World', 'A Night at the Opera', 'The Game', 'Sheer Heart Attack'],
      en: ['News of the World', 'A Night at the Opera', 'The Game', 'Sheer Heart Attack'],
    },
    correctIndex: 1,
  },
  {
    id: 'pop-11',
    category: 'pop',
    question: {
      id: 'Siapa tokoh spons kuning kotak yang bekerja di restoran Krusty Krab?',
      en: 'Which cheerful yellow sea sponge works at the Krusty Krab?',
    },
    options: {
      id: ['Patrick Star', 'Minion', 'SpongeBob SquarePants', 'Pikachu'],
      en: ['Patrick Star', 'Minion', 'SpongeBob SquarePants', 'Pikachu'],
    },
    correctIndex: 2,
  },
  {
    id: 'pop-12',
    category: 'pop',
    question: {
      id: "Film Indonesia 'Laskar Pelangi' diadaptasi dari novel karya siapa?",
      en: "The Indonesian film 'Laskar Pelangi' was adapted from whose novel?",
    },
    options: {
      id: ['Tere Liye', 'Pramoedya A. Toer', 'Dee Lestari', 'Andrea Hirata'],
      en: ['Tere Liye', 'Pramoedya A. Toer', 'Dee Lestari', 'Andrea Hirata'],
    },
    correctIndex: 3,
  },
  {
    id: 'pop-13',
    category: 'pop',
    question: {
      id: 'Superhero Marvel manakah yang membawa perisai bundar dari Vibranium?',
      en: 'Which Marvel superhero carries a circular Vibranium shield?',
    },
    options: {
      id: ['Captain America', 'Thor', 'Iron Man', 'Hawkeye'],
      en: ['Captain America', 'Thor', 'Iron Man', 'Hawkeye'],
    },
    correctIndex: 0,
  },
  {
    id: 'pop-14',
    category: 'pop',
    question: {
      id: "Dalam seri game 'The Legend of Zelda', siapa nama sang pahlawan bertopi hijau?",
      en: "In 'The Legend of Zelda', what is the name of the green-clad hero?",
    },
    options: {
      id: ['Zelda', 'Link', 'Ganondorf', 'Epona'],
      en: ['Zelda', 'Link', 'Ganondorf', 'Epona'],
    },
    correctIndex: 1,
  },
  {
    id: 'pop-15',
    category: 'pop',
    question: {
      id: 'Band asal Liverpool beranggotakan John, Paul, George, dan Ringo adalah...',
      en: 'Which Liverpool band featured John, Paul, George, and Ringo?',
    },
    options: {
      id: ['The Rolling Stones', 'Led Zeppelin', 'The Beatles', 'Pink Floyd'],
      en: ['The Rolling Stones', 'Led Zeppelin', 'The Beatles', 'Pink Floyd'],
    },
    correctIndex: 2,
  },
  {
    id: 'pop-16',
    category: 'pop',
    question: {
      id: 'Apa nama kota fiksi yang dilindungi oleh Batman?',
      en: 'What is the fictional city protected by Batman?',
    },
    options: {
      id: ['Metropolis', 'Star City', 'Central City', 'Gotham City'],
      en: ['Metropolis', 'Star City', 'Central City', 'Gotham City'],
    },
    correctIndex: 3,
  },
  {
    id: 'pop-17',
    category: 'pop',
    question: {
      id: 'Serial survival Korea populer di Netflix yang menampilkan permainan masa kecil adalah...',
      en: 'Which hit Korean Netflix drama centers on deadly childhood games?',
    },
    options: {
      id: ['Squid Game', 'Alice in Borderland', 'Kingdom', 'All of Us Are Dead'],
      en: ['Squid Game', 'Alice in Borderland', 'Kingdom', 'All of Us Are Dead'],
    },
    correctIndex: 0,
  },
  {
    id: 'pop-18',
    category: 'pop',
    question: {
      id: 'Film animasi Pixar tentang robot pembersih sampah yang kesepian di Bumi adalah...',
      en: 'Which Pixar movie follows a lonely trash-compacting robot on Earth?',
    },
    options: {
      id: ['Up', 'WALL-E', 'Ratatouille', 'Inside Out'],
      en: ['Up', 'WALL-E', 'Ratatouille', 'Inside Out'],
    },
    correctIndex: 1,
  },
  {
    id: 'pop-19',
    category: 'pop',
    question: {
      id: 'Monster kuning bertipe listrik yang menjadi maskot utama Pokémon adalah...',
      en: 'Which electric-type yellow creature is the iconic mascot of Pokémon?',
    },
    options: {
      id: ['Charmander', 'Eevee', 'Pikachu', 'Bulbasaur'],
      en: ['Charmander', 'Eevee', 'Pikachu', 'Bulbasaur'],
    },
    correctIndex: 2,
  },
  {
    id: 'pop-20',
    category: 'pop',
    question: {
      id: 'Apa julukan patung emas bergengsi yang diberikan dalam ajang Academy Awards?',
      en: 'What is the famous nickname for the Academy Awards golden statuette?',
    },
    options: {
      id: ['Grammy', 'Emmy', 'Tony', 'Oscar'],
      en: ['Grammy', 'Emmy', 'Tony', 'Oscar'],
    },
    correctIndex: 3,
  },

  // =========================================================================
  // SPORTS (20 questions: Sepak bola, Badminton, Olimpiade, MotoGP/Basket)
  // =========================================================================
  {
    id: 'spt-01',
    category: 'sports',
    question: {
      id: 'Berapa lama waktu normal pertandingan sepak bola (tanpa injury time)?',
      en: 'How long is regulation time in a standard football (soccer) match?',
    },
    options: {
      id: ['90 menit', '60 menit', '80 menit', '100 menit'],
      en: ['90 minutes', '60 minutes', '80 minutes', '100 minutes'],
    },
    correctIndex: 0,
  },
  {
    id: 'spt-02',
    category: 'sports',
    question: {
      id: 'Negara mana yang paling banyak meraih gelar Piala Dunia FIFA putra?',
      en: "Which country has won the most men's FIFA World Cup titles?",
    },
    options: {
      id: ['Jerman', 'Brasil', 'Italia', 'Argentina'],
      en: ['Germany', 'Brazil', 'Italy', 'Argentina'],
    },
    correctIndex: 1,
  },
  {
    id: 'spt-03',
    category: 'sports',
    question: {
      id: 'Berapa poin untuk memenangkan satu gim standar dalam bulu tangkis?',
      en: 'How many points are required to win a standard badminton game?',
    },
    options: {
      id: ['15', '18', '21', '25'],
      en: ['15', '18', '21', '25'],
    },
    correctIndex: 2,
  },
  {
    id: 'spt-04',
    category: 'sports',
    question: {
      id: 'Dalam bola basket, berapa nilai poin tembakan masuk dari luar busur terjauh?',
      en: 'In basketball, how many points is a shot made beyond the arc worth?',
    },
    options: {
      id: ['1', '2', '4', '3'],
      en: ['1', '2', '4', '3'],
    },
    correctIndex: 3,
  },
  {
    id: 'spt-05',
    category: 'sports',
    question: {
      id: 'Berapa jumlah cincin yang saling bertautan pada logo Olimpiade?',
      en: 'How many interlocking rings appear on the Olympic flag?',
    },
    options: {
      id: ['5', '4', '6', '7'],
      en: ['5', '4', '6', '7'],
    },
    correctIndex: 0,
  },
  {
    id: 'spt-06',
    category: 'sports',
    question: {
      id: 'Pasangan ganda putri Indonesia peraih emas Olimpiade Tokyo 2020 adalah...',
      en: "Which Indonesian women's doubles pair won gold at Tokyo 2020?",
    },
    options: {
      id: [
        'Liliyana / Tontowi',
        'Greysia / Apriyani',
        'Susi / Mia',
        'Nitya / Greysia',
      ],
      en: [
        'Liliyana / Tontowi',
        'Greysia / Apriyani',
        'Susi / Mia',
        'Nitya / Greysia',
      ],
    },
    correctIndex: 1,
  },
  {
    id: 'spt-07',
    category: 'sports',
    question: {
      id: 'Berapa jumlah pemain satu tim sepak bola di lapangan saat kickoff?',
      en: 'How many players per football (soccer) team are on the pitch at kickoff?',
    },
    options: {
      id: ['9', '10', '11', '12'],
      en: ['9', '10', '11', '12'],
    },
    correctIndex: 2,
  },
  {
    id: 'spt-08',
    category: 'sports',
    question: {
      id: 'Di negara manakah Sirkuit Internasional MotoGP Mandalika berada?',
      en: 'In which country is the Mandalika MotoGP International Circuit located?',
    },
    options: {
      id: ['Malaysia', 'Thailand', 'Jepang', 'Indonesia'],
      en: ['Malaysia', 'Thailand', 'Japan', 'Indonesia'],
    },
    correctIndex: 3,
  },
  {
    id: 'spt-09',
    category: 'sports',
    question: {
      id: 'Apa istilah untuk satu pemain yang mencetak tiga gol dalam satu laga sepak bola?',
      en: 'What is the term for scoring three goals in a single football match?',
    },
    options: {
      id: ['Hat-trick', 'Brace', 'Clean sheet', 'Volley'],
      en: ['Hat-trick', 'Brace', 'Clean sheet', 'Volley'],
    },
    correctIndex: 0,
  },
  {
    id: 'spt-10',
    category: 'sports',
    question: {
      id: "Legenda Chicago Bulls bernomor 23 yang dijuluki 'Air' adalah...",
      en: "Which Chicago Bulls legend wore number 23 and was nicknamed 'Air'?",
    },
    options: {
      id: ['Kobe Bryant', 'Michael Jordan', 'LeBron James', "Shaquille O'Neal"],
      en: ['Kobe Bryant', 'Michael Jordan', 'LeBron James', "Shaquille O'Neal"],
    },
    correctIndex: 1,
  },
  {
    id: 'spt-11',
    category: 'sports',
    question: {
      id: 'Berapa jarak resmi satu perlombaan lari maraton penuh?',
      en: 'What is the official distance of a full marathon race?',
    },
    options: {
      id: ['21,1 km', '40 km', '42,195 km', '50 km'],
      en: ['21.1 km', '40 km', '42.195 km', '50 km'],
    },
    correctIndex: 2,
  },
  {
    id: 'spt-12',
    category: 'sports',
    question: {
      id: 'Apa sebutan untuk bola berbulu yang dipukul dalam permainan bulu tangkis?',
      en: 'What is the feathered projectile hit in badminton called?',
    },
    options: {
      id: ['Puck', 'Raket', 'Net', 'Kok (Shuttlecock)'],
      en: ['Puck', 'Racket', 'Net', 'Shuttlecock'],
    },
    correctIndex: 3,
  },
  {
    id: 'spt-13',
    category: 'sports',
    question: {
      id: 'Turnamen tenis Grand Slam manakah yang digelar di lapangan rumput?',
      en: 'Which Grand Slam tennis tournament is played on grass courts?',
    },
    options: {
      id: ['Wimbledon', 'Roland Garros', 'US Open', 'Australian Open'],
      en: ['Wimbledon', 'Roland Garros', 'US Open', 'Australian Open'],
    },
    correctIndex: 0,
  },
  {
    id: 'spt-14',
    category: 'sports',
    question: {
      id: 'Siapakah peraih medali emas Olimpiade pertama bagi Indonesia (tunggal putri, 1992)?',
      en: "Who won Indonesia's first-ever Olympic gold medal (women's singles, 1992)?",
    },
    options: {
      id: ['Alan Budikusuma', 'Susi Susanti', 'Taufik Hidayat', 'Rudy Hartono'],
      en: ['Alan Budikusuma', 'Susi Susanti', 'Taufik Hidayat', 'Rudy Hartono'],
    },
    correctIndex: 1,
  },
  {
    id: 'spt-15',
    category: 'sports',
    question: {
      id: 'Berapa jumlah pemain satu tim bola voli yang aktif di dalam lapangan?',
      en: 'How many players per volleyball team are on the court during play?',
    },
    options: {
      id: ['4', '5', '6', '7'],
      en: ['4', '5', '6', '7'],
    },
    correctIndex: 2,
  },
  {
    id: 'spt-16',
    category: 'sports',
    question: {
      id: 'Kejuaraan bulu tangkis beregu putra paling bergengsi memperebutkan piala...',
      en: "What trophy is awarded in the premier men's team badminton championship?",
    },
    options: {
      id: ['Piala Uber', 'Piala Sudirman', 'Piala Davis', 'Piala Thomas'],
      en: ['Uber Cup', 'Sudirman Cup', 'Davis Cup', 'Thomas Cup'],
    },
    correctIndex: 3,
  },
  {
    id: 'spt-17',
    category: 'sports',
    question: {
      id: 'Pebulu tangkis Indonesia peraih emas tunggal putra Olimpiade Athena 2004 adalah...',
      en: "Which Indonesian shuttler won men's singles gold at the 2004 Athens Olympics?",
    },
    options: {
      id: ['Taufik Hidayat', 'Hendra Setiawan', 'Sony Dwi Kuncoro', 'Anthony Ginting'],
      en: ['Taufik Hidayat', 'Hendra Setiawan', 'Sony Dwi Kuncoro', 'Anthony Ginting'],
    },
    correctIndex: 0,
  },
  {
    id: 'spt-18',
    category: 'sports',
    question: {
      id: "Pembalap legendaris MotoGP bernomor 46 yang dijuluki 'The Doctor' adalah...",
      en: "Which MotoGP legend raced number 46 and was nicknamed 'The Doctor'?",
    },
    options: {
      id: ['Marc Márquez', 'Valentino Rossi', 'Giacomo Agostini', 'Francesco Bagnaia'],
      en: ['Marc Márquez', 'Valentino Rossi', 'Giacomo Agostini', 'Francesco Bagnaia'],
    },
    correctIndex: 1,
  },
  {
    id: 'spt-19',
    category: 'sports',
    question: {
      id: 'Berapa jumlah pemain satu tim bola basket di lapangan dalam satu waktu?',
      en: 'How many players per basketball team are on the court at one time?',
    },
    options: {
      id: ['4', '6', '5', '7'],
      en: ['4', '6', '5', '7'],
    },
    correctIndex: 2,
  },
  {
    id: 'spt-20',
    category: 'sports',
    question: {
      id: 'Negara manakah yang menjadi tuan rumah Olimpiade Musim Panas 2024?',
      en: 'Which country hosted the 2024 Summer Olympic Games?',
    },
    options: {
      id: ['Jepang', 'Inggris', 'Amerika Serikat', 'Prancis'],
      en: ['Japan', 'United Kingdom', 'United States', 'France'],
    },
    correctIndex: 3,
  },

  // =========================================================================
  // TECH (20 questions: Internet, Komputer, AI, Gadget)
  // =========================================================================
  {
    id: 'tch-01',
    category: 'tech',
    question: {
      id: "Apa kepanjangan dari singkatan 'CPU' dalam ilmu komputer?",
      en: "What does the acronym 'CPU' stand for in computing?",
    },
    options: {
      id: [
        'Central Processing Unit',
        'Computer Power Utility',
        'Central Program Upload',
        'Control Peripheral Unit',
      ],
      en: [
        'Central Processing Unit',
        'Computer Power Utility',
        'Central Program Upload',
        'Control Peripheral Unit',
      ],
    },
    correctIndex: 0,
  },
  {
    id: 'tch-02',
    category: 'tech',
    question: {
      id: "Apa kepanjangan dari 'HTML' yang menyusun kerangka halaman web?",
      en: "What does 'HTML' stand for in web development?",
    },
    options: {
      id: [
        'HighText Machine Language',
        'HyperText Markup Language',
        'HyperTool Multi Link',
        'HomeText Modern Layout',
      ],
      en: [
        'HighText Machine Language',
        'HyperText Markup Language',
        'HyperTool Multi Link',
        'HomeText Modern Layout',
      ],
    },
    correctIndex: 1,
  },
  {
    id: 'tch-03',
    category: 'tech',
    question: {
      id: 'Sistem bilangan apa yang hanya menggunakan angka 0 dan 1?',
      en: 'Which number system uses only the digits 0 and 1?',
    },
    options: {
      id: ['Desimal', 'Oktal', 'Biner', 'Heksadesimal'],
      en: ['Decimal', 'Octal', 'Binary', 'Hexadecimal'],
    },
    correctIndex: 2,
  },
  {
    id: 'tch-04',
    category: 'tech',
    question: {
      id: 'Berapa jumlah bit yang terdapat dalam satu byte?',
      en: 'How many bits are in a single byte?',
    },
    options: {
      id: ['2', '4', '16', '8'],
      en: ['2', '4', '16', '8'],
    },
    correctIndex: 3,
  },
  {
    id: 'tch-05',
    category: 'tech',
    question: {
      id: 'Siapakah penemu World Wide Web (WWW) pada tahun 1989?',
      en: 'Who invented the World Wide Web (WWW) in 1989?',
    },
    options: {
      id: ['Tim Berners-Lee', 'Alan Turing', 'Linus Torvalds', 'Vint Cerf'],
      en: ['Tim Berners-Lee', 'Alan Turing', 'Linus Torvalds', 'Vint Cerf'],
    },
    correctIndex: 0,
  },
  {
    id: 'tch-06',
    category: 'tech',
    question: {
      id: "Apa kepanjangan dari istilah 'AI' dalam dunia teknologi modern?",
      en: "What does the acronym 'AI' stand for in technology?",
    },
    options: {
      id: [
        'Automated Input',
        'Artificial Intelligence',
        'Advanced Internet',
        'Algorithmic Index',
      ],
      en: [
        'Automated Input',
        'Artificial Intelligence',
        'Advanced Internet',
        'Algorithmic Index',
      ],
    },
    correctIndex: 1,
  },
  {
    id: 'tch-07',
    category: 'tech',
    question: {
      id: 'Protokol web terenkripsi yang ditandai ikon gembok di browser adalah...',
      en: 'Which encrypted protocol secures traffic between browser and website?',
    },
    options: {
      id: ['HTTP', 'FTP', 'HTTPS', 'SMTP'],
      en: ['HTTP', 'FTP', 'HTTPS', 'SMTP'],
    },
    correctIndex: 2,
  },
  {
    id: 'tch-08',
    category: 'tech',
    question: {
      id: 'Kernel sistem operasi sumber terbuka yang dibuat Linus Torvalds pada 1991 adalah...',
      en: 'Which open-source OS kernel was created by Linus Torvalds in 1991?',
    },
    options: {
      id: ['Windows', 'macOS', 'Solaris', 'Linux'],
      en: ['Windows', 'macOS', 'Solaris', 'Linux'],
    },
    correctIndex: 3,
  },
  {
    id: 'tch-09',
    category: 'tech',
    question: {
      id: 'Memori sementara berkecepatan tinggi yang datanya hilang saat daya mati adalah...',
      en: 'Which volatile computer memory loses its contents when powered off?',
    },
    options: {
      id: ['RAM', 'SSD', 'HDD', 'ROM'],
      en: ['RAM', 'SSD', 'HDD', 'ROM'],
    },
    correctIndex: 0,
  },
  {
    id: 'tch-10',
    category: 'tech',
    question: {
      id: 'Konektor kabel modern berbentuk oval simetris (bolak-balik) di ponsel masa kini adalah...',
      en: 'Which reversible oval connector is standard on modern phones and laptops?',
    },
    options: {
      id: ['Micro-USB', 'USB-C', 'VGA', 'PS/2'],
      en: ['Micro-USB', 'USB-C', 'VGA', 'PS/2'],
    },
    correctIndex: 1,
  },
  {
    id: 'tch-11',
    category: 'tech',
    question: {
      id: "Apa kegunaan utama 'GPU' pada komputer dan pelatihan AI?",
      en: "What is a 'GPU' primarily built to accelerate in PCs and AI?",
    },
    options: {
      id: [
        'Penyimpanan file',
        'Koneksi Wi-Fi',
        'Grafis & komputasi paralel',
        'Pendinginan mesin',
      ],
      en: [
        'File storage',
        'Wi-Fi networking',
        'Graphics & parallel compute',
        'Hardware cooling',
      ],
    },
    correctIndex: 2,
  },
  {
    id: 'tch-12',
    category: 'tech',
    question: {
      id: 'Bahasa pemrograman apa yang berjalan langsung di browser untuk web interaktif?',
      en: 'Which programming language runs natively in browsers for interactivity?',
    },
    options: {
      id: ['C++', 'Pascal', 'SQL', 'JavaScript'],
      en: ['C++', 'Pascal', 'SQL', 'JavaScript'],
    },
    correctIndex: 3,
  },
  {
    id: 'tch-13',
    category: 'tech',
    question: {
      id: 'Jaringan nirkabel lokal Wi-Fi dibangun berdasarkan keluarga standar...',
      en: 'Wi-Fi wireless local networking is based on which standard family?',
    },
    options: {
      id: ['IEEE 802.11', 'IEEE 802.3', 'Bluetooth 5', 'LTE'],
      en: ['IEEE 802.11', 'IEEE 802.3', 'Bluetooth 5', 'LTE'],
    },
    correctIndex: 0,
  },
  {
    id: 'tch-14',
    category: 'tech',
    question: {
      id: "Apa arti kode status HTTP '404' saat membuka halaman web?",
      en: "What does the HTTP status code '404' mean?",
    },
    options: {
      id: ['Akses ditolak', 'Halaman tidak ditemukan', 'Kesalahan server', 'Berhasil'],
      en: ['Forbidden', 'Not Found', 'Server Error', 'OK'],
    },
    correctIndex: 1,
  },
  {
    id: 'tch-15',
    category: 'tech',
    question: {
      id: 'Media penyimpanan berbasis flash yang jauh lebih cepat dari HDD mekanis adalah...',
      en: 'Which flash-based storage drive is much faster than a mechanical HDD?',
    },
    options: {
      id: ['DVD', 'Floppy disk', 'SSD', 'Pita magnetik'],
      en: ['DVD', 'Floppy disk', 'SSD', 'Magnetic tape'],
    },
    correctIndex: 2,
  },
  {
    id: 'tch-16',
    category: 'tech',
    question: {
      id: 'Bahasa apa yang mengatur warna, tipografi, dan tata letak halaman HTML?',
      en: 'Which language styles the colors, fonts, and layout of HTML pages?',
    },
    options: {
      id: ['SQL', 'JSON', 'XML', 'CSS'],
      en: ['SQL', 'JSON', 'XML', 'CSS'],
    },
    correctIndex: 3,
  },
  {
    id: 'tch-17',
    category: 'tech',
    question: {
      id: 'Sistem kontrol versi terdistribusi terpopuler bagi developer perangkat lunak adalah...',
      en: 'Which distributed version control system is most widely used by developers?',
    },
    options: {
      id: ['Git', 'BIOS', 'TCP', 'PDF'],
      en: ['Git', 'BIOS', 'TCP', 'PDF'],
    },
    correctIndex: 0,
  },
  {
    id: 'tch-18',
    category: 'tech',
    question: {
      id: 'Ponsel layar sentuh penuh revolusioner mana yang pertama kali dirilis Apple pada 2007?',
      en: 'Which revolutionary full-touch smartphone did Apple unveil in 2007?',
    },
    options: {
      id: ['iPad', 'iPhone', 'iPod Nano', 'MacBook Air'],
      en: ['iPad', 'iPhone', 'iPod Nano', 'MacBook Air'],
    },
    correctIndex: 1,
  },
  {
    id: 'tch-19',
    category: 'tech',
    question: {
      id: "Apa kepanjangan dari 'URL' pada alamat situs web?",
      en: "What does 'URL' stand for in a web address?",
    },
    options: {
      id: [
        'Universal Routing Link',
        'User Registry Line',
        'Uniform Resource Locator',
        'Unified Relay Layer',
      ],
      en: [
        'Universal Routing Link',
        'User Registry Line',
        'Uniform Resource Locator',
        'Unified Relay Layer',
      ],
    },
    correctIndex: 2,
  },
  {
    id: 'tch-20',
    category: 'tech',
    question: {
      id: 'Teknologi nirkabel jarak dekat yang dipakai untuk tap kartu e-money/ponsel adalah...',
      en: 'Which short-range wireless tech powers tap-to-pay cards and phones?',
    },
    options: {
      id: ['GPS', 'HDMI', 'Inframerah', 'NFC'],
      en: ['GPS', 'HDMI', 'Infrared', 'NFC'],
    },
    correctIndex: 3,
  },
];

const QUESTION_BY_ID = new Map<string, TriviaQuestion>(
  TRIVIA_QUESTIONS.map((q) => [q.id, q]),
);

export function findQuestionById(id: string): TriviaQuestion | undefined {
  return QUESTION_BY_ID.get(id);
}

export function getQuestionsByCategory(category: TriviaCategoryFilter): readonly TriviaQuestion[] {
  if (category === 'all') return TRIVIA_QUESTIONS;
  return TRIVIA_QUESTIONS.filter((q) => q.category === category);
}
