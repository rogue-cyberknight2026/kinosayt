export interface CastMember {
  id: string;
  name: string;
  role: string;
  characterName: string;
  image: string;
  hookLine: string;
  bio: string;
  keyScene: string;
}

export interface GalleryEntry {
  id: string;
  title: string;
  caption: string;
  image: string;
  technicalSpec: string;
  location: string;
}

export interface DossierEvent {
  time: string;
  title: string;
  detail: string;
}

/**
 * MƏRKƏZİ FİLM KONFİQURASİYASI
 * Saytdakı bütün mətnləri, adları, treyler keçidini və premyera məlumatlarını
 * bu fayldan rahatlıqla yeniləyə bilərsiniz.
 */
export const filmConfig = {
  meta: {
    label: 'Tezliklə Ekranlarda · Orijinal Azərbaycan Filmi',
    title: 'UÇURUM',
    tagline: 'Uçurumun kənarında dayanan hər kəs əslində öz içinə baxır.',
    subTagline: 'Bəzi sirlər uçurumun dibinə düşmədən üzə çıxmır.',
    directorCredit: 'Kənan Vəliyevin Filmi',
    imdbDisplay: 'IMDb 7.3',
    imdbUrl: 'https://www.imdb.com/title/tt7095054/',
    ageRating: '16+',
    runtimeShort: '114 dəq',
    genres: ['Sirr', 'Dram'],
    heroSynopsis:
      '2004-cü ilin qışında dumanlı uçurum yoluna çıxan üç nəfərdən yalnız ikisi geri döndü. İllər sonra qayalıqların ətəyindən tapılan kinolent bütün şəhərin susduğu o gecəni yenidən oyadır.',
    releaseYear: '2027',
    productionCompany: 'Şirvan · Azərbaycan',
    contactEmail: 'press@ucurumfilm.example',
    skipIntroLabel: 'GİRİŞİ KEÇ',
  },

  marqueeItems: [
    'UÇURUM',
    'ORİJİNAL AZƏRBAYCAN FİLMİ',
    'KƏNAN VƏLİYEVİN FİLMİ',
    '35MM ANAMORFİK NÜMAYİŞ',
    'QAYALIQ SAHİL · 2004 — 2027',
    'PAYIZ PREMYERASI',
  ],

  story: {
    sectionLabel: '01 · FİLM HAQQINDA',
    headline: '2004-cü ilin qışında uçurum yoluna çıxan üç nəfərdən yalnız ikisi geri qayıtdı.',
    hookCopy:
      'İndi isə sıldırım qayaların ətəyindən tapılan bir kinolent bütün şəhərin illərdir gizlətdiyi o gecəni yenidən üzə çıxarır.',
    directorNoteTitle: 'Rejissorun Qeydi',
    directorNote:
      '«Uçurum» qorxunun deyil, illərlə susdurulmuş bir vicdanın hekayəsidir. Sıldırım sahil qayaları, qış dumanı və 35mm-lik ləng kadrlarla tamaşaçını insanın öz qaranlığı ilə üzləşdiyi o son addıma gətiririk.',
    specsSummary: [
      { label: 'Janr', value: 'Sirr / Dram' },
      { label: 'Müddət', value: '114 Dəqiqə' },
      { label: 'Format', value: '35mm · 2.39:1' },
      { label: 'Təqdimat', value: 'Payız 2027' },
    ],
    dossierTimeline: [
      {
        time: '14 Noyabr 2004 · 23:40',
        title: 'Uçurum Yolu',
        detail: 'Üç yaxın dost qış fırtınasında köhnə dağ-sahil aşırımına doğru yola çıxır.',
      },
      {
        time: '15 Noyabr 2004 · 02:14',
        title: 'Qırılan Səssizlik',
        detail: 'Uçurumun kənarından yalnız iki nəfər geri qayıdır. Üçüncü sərnişinin izi dumanda itir.',
      },
      {
        time: 'Qış 2026 · Tapılan Lent',
        title: '35mm Kinolent',
        detail: 'Qayalıqların dibindəki tərk edilmiş gözətçi daxmasından yanmamış 11 dəqiqəlik lent tapılır.',
      },
    ] satisfies DossierEvent[],
  },

  mysteryFrames: [
    {
      id: 'kadr-1',
      label: 'KADR I · UÇURUM',
      coordinate: '40°28′N 50°19′E · 02:14',
      title: 'Qayalıq Kənarı',
      whisper: '“O gecə uçurumun kənarında kim dayandı?”',
      image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
    },
    {
      id: 'kadr-2',
      label: 'KADR II · İÇƏRİŞƏHƏR',
      coordinate: '40°21′N 49°50′E · 04:08',
      title: 'Bağlı Qapı',
      whisper: '“2004-dən bəri bu həyətin sirri açılmayıb.”',
      image: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
    },
    {
      id: 'kadr-3',
      label: 'KADR III · ÇƏKİLİŞ',
      coordinate: 'ABŞERON · LENT #04',
      title: 'Dumanın İçində',
      whisper: '“Hər uçurumun dibində bir həqiqət yatır.”',
      image: '/src/assets/images/bts_production_still_1795880500697.jpg',
    },
  ],

  media: {
    heroImage: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
    heroImageAlt: 'Uçurum kənarında qış dumanına baxan tənha siluet',
    trailerPoster: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
    trailerPosterAlt: 'İçərişəhərdə duman içində qalan qədim daş həyət',
    trailerVideoUrl: '' as string,
    trailerDurationLabel: '01:48',
    teaserChapters: [
      {
        timeStart: 0,
        timeEnd: 7,
        image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
        intertitle: 'Bakı · 2004',
        subtitle: 'Üç nəfər getdi. İkisi qayıtdı.',
      },
      {
        timeStart: 7,
        timeEnd: 14,
        image: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
        intertitle: 'Uçurum · 02:14',
        subtitle: 'Bir addım hər şeyi dəyişdi.',
      },
      {
        timeStart: 14,
        timeEnd: 21,
        image: '/src/assets/images/bts_production_still_1795880500697.jpg',
        intertitle: 'Sıldırım Sahil',
        subtitle: 'Orijinal Azərbaycan filmi.',
      },
      {
        timeStart: 21,
        timeEnd: 28,
        image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
        intertitle: 'UÇURUM',
        subtitle: 'Payız 2027 · Tezliklə Kinoteatrlarda',
      },
    ],
  },

  cast: [
    {
      id: 'farhad',
      name: 'Tural Məmmədov',
      role: 'Fərhad',
      characterName: 'Kino Arxivçisi',
      image: '/src/assets/images/cast_lead_actor_1795880498888.jpg',
      hookLine: '“İyirmi ildir o uçuruma tərəf baxmağa cəsarət etmir.”',
      bio: '2004-cü ilin qışından sağ qayıdan iki nəfərdən biri. Şəhər kinoarxivində köhnə lentləri bərpa edərkən uçurumun dibində qalan həqiqətlə üz-üzə gəlir.',
      keyScene: 'Arxiv otağı · Səhnə 18',
    },
    {
      id: 'leyla',
      name: 'Nigar Həsənova',
      role: 'Leyla',
      characterName: 'Baş Qəhrəman',
      image: '/src/assets/images/cast_lead_actress_1795880498592.jpg',
      hookLine: '“O gecə uçurumun kənarında nə baş verdiyini bilən tək insan.”',
      bio: 'Geri qayıtmayan üçüncü dostun bacısı. İyirmi illik sükutdan sonra İçərişəhərdəki bağlı həyətin sirrini açaraq Fərhadı yenidən qayalıqlara aparır.',
      keyScene: 'Uçurum aşırımı · Səhnə 34',
    },
    {
      id: 'director',
      name: 'Kənan Vəliyev',
      role: 'Rejissor',
      characterName: 'Ssenari və Quruluş',
      image: '/src/assets/images/cast_director_portrait_1795880500040.jpg',
      hookLine: '“Ən dərin uçurum iki insan arasındakı sükutdur.”',
      bio: 'Müasir Azərbaycan müstəqil kinosunun nümayəndəsi. «Uçurum» rejissorun yaddaş, günah və vicdan mövzularını araşdıran üçüncü bədii filmidir.',
      keyScene: 'Qış çəkilişləri',
    },
  ] satisfies CastMember[],

  gallery: [
    {
      id: 'bts-1',
      title: 'Abşeron Qayalıqları · Gecə Çəkilişi',
      caption: 'Sıldırım sahil dumanı içində ilk uçurum səhnələrinin lentə alınması.',
      image: '/src/assets/images/bts_production_still_1795880500697.jpg',
      technicalSpec: '35mm Kodak Vision3 500T · 40mm Anamorfik',
      location: 'Şüvəlan · Bakı',
    },
    {
      id: 'bts-2',
      title: 'İçərişəhər · Daş Tağlar',
      caption: 'Keçmişin izlərini açan səhər saat 04:00 səhnəsi.',
      image: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
      technicalSpec: '35mm Kodak Vision3 250D · T1.8',
      location: 'Qədim Şəhər · Bakı',
    },
    {
      id: 'bts-3',
      title: 'Uçurum Kənarı',
      caption: 'Filmin açılış kadrının çəkildiyi son qış gecəsi.',
      image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
      technicalSpec: '35mm Kodak Double-X · 65mm Geniş Kadr',
      location: 'Xəzər Sahili',
    },
  ] satisfies GalleryEntry[],

  premiere: {
    targetIsoDate: '2027-10-15T20:00:00+04:00',
    date: '15 Oktyabr 2027 (İlkin Tarix)',
    venue: 'Şirvan Şəhər Kinoteatrı (Şirvan Klub)',
    ctaLabel: 'İLKIN BİLET REZERVASİYASI',
    noticeTitle: 'Premyera Dəvətnaməsi və İlkin Rezervasiya',
    noticeBody:
      '«UÇURUM» filminin qala gecəsi üçün yerinizi öncədən qeydiyyatdan keçirin. Satış açılan anda şəxsi dəvət kodunuz göndəriləcək.',
    ticketTiers: [
      { id: 'qala', name: 'Qala Gecəsi', desc: 'Rejissor və aktyor heyəti ilə görüş + Sənədli buklet' },
      { id: 'balcony', name: 'VIP Balkon', desc: 'Mərkəzi akustik zona + Xatirə 35mm kadr nişanı' },
      { id: 'standard', name: 'Əsas Zal', desc: 'Premyera günü ilk nümayiş sessiyası' },
    ],
  },
};
