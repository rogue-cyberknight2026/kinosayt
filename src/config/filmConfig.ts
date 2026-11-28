export interface CastMember {
  id: string;
  name: string;
  role: string;
  characterName: string;
  image: string;
  hookLine: string;
}

export interface GalleryEntry {
  id: string;
  title: string;
  caption: string;
  image: string;
}

/**
 * MƏRKƏZİ FİLM KONFİQURASİYASI
 * Saytdakı bütün mətnləri, adları, treyler keçidini və premyera məlumatlarını
 * bu fayldan rahatlıqla yeniləyə bilərsiniz.
 */
export const filmConfig = {
  meta: {
    label: 'Tezliklə Ekranlarda · Orijinal Azərbaycan Filmi',
    title: 'SON İŞIQ',
    tagline: 'İyirmi il əvvəl sönən mayak… bu qış yenidən yandı.',
    subTagline: 'Bəzi hekayələr qaranlıqdan heç vaxt çıxmır.',
    directorCredit: 'Kənan Vəliyevin Filmi',
    imdbDisplay: 'IMDb 7.3',
    imdbUrl: 'https://www.imdb.com/title/tt7095054/',
    ageRating: '16+',
    runtimeShort: '114 dəq',
    genres: ['Sirr', 'Dram'],
    heroSynopsis:
      '2004-cü ilin qışında dənizə gedən üç nəfərdən yalnız ikisi qayıtdı. Köhnə sahil mayakında tapılan kinolent bütün şəhərin susduğu o gecəni yenidən oyadır.',
    releaseYear: '2027',
    productionCompany: 'Şirvan · Azərbaycan',
    contactEmail: 'press@sonishiqfilm.example',
    skipIntroLabel: 'GİRİŞİ KEÇ',
  },

  story: {
    sectionLabel: '01 · FİLM HAQQINDA',
    headline: '2004-cü ilin qışında dənizə gedən üç nəfərdən yalnız ikisi qayıtdı.',
    hookCopy:
      'İndi isə köhnə sahil mayakının altından tapılan bir kinolent bütün şəhərin illərdir susduğu o gecəni yenidən oyadır.',
    specsSummary: [
      { label: 'Janr', value: 'Sirr / Dram' },
      { label: 'Müddət', value: '114 Dəqiqə' },
      { label: 'Dil', value: 'Azərbaycan dili' },
      { label: 'Təqdimat', value: 'Payız 2027 (İlkin Tarix)' },
    ],
  },

  mysteryFrames: [
    {
      id: 'kadr-1',
      label: 'KADR I · SAHİL',
      title: 'Səssiz Şahid',
      whisper: '“O gecə mayakı kim söndürdü?”',
      image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
    },
    {
      id: 'kadr-2',
      label: 'KADR II · İÇƏRİŞƏHƏR',
      title: 'Bağlı Qapı',
      whisper: '“2004-dən bəri heç kim bu həyətə girməyib.”',
      image: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
    },
    {
      id: 'kadr-3',
      label: 'KADR III · ÇƏKİLİŞ',
      title: 'Dumanın İçində',
      whisper: '“Həqiqət qaranlıqda gizlənir.”',
      image: '/src/assets/images/bts_production_still_1795880500697.jpg',
    },
  ],

  media: {
    heroImage: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
    heroImageAlt: 'Xəzər sahilində uzaq mayak işığına baxan tənha siluet',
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
        intertitle: 'İçərişəhər · 02:14',
        subtitle: 'Hər sükutun bir səbəbi var.',
      },
      {
        timeStart: 14,
        timeEnd: 21,
        image: '/src/assets/images/bts_production_still_1795880500697.jpg',
        intertitle: 'Abşeron Sahili',
        subtitle: 'Orijinal Azərbaycan filmi.',
      },
      {
        timeStart: 21,
        timeEnd: 28,
        image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
        intertitle: 'SON İŞIQ',
        subtitle: 'Payız 2027 · Tezliklə Kinoteatrlarda',
      },
    ],
  },

  cast: [
    {
      id: 'farhad',
      name: 'Tural Məmmədov',
      role: 'Fərhad',
      characterName: 'Mayak Arxivçisi',
      image: '/src/assets/images/cast_lead_actor_1795880498888.jpg',
      hookLine: '“İyirmi ildir dənizə baxmağa cəsarət etmir.”',
    },
    {
      id: 'leyla',
      name: 'Nigar Həsənova',
      role: 'Leyla',
      characterName: 'Baş Qəhrəman',
      image: '/src/assets/images/cast_lead_actress_1795880498592.jpg',
      hookLine: '“O gecənin həqiqətini bilən tək insan.”',
    },
    {
      id: 'director',
      name: 'Kənan Vəliyev',
      role: 'Rejissor',
      characterName: 'Ssenari və Quruluş',
      image: '/src/assets/images/cast_director_portrait_1795880500040.jpg',
      hookLine: '“Sükut bəzən bütün sözlərdən daha yüksək səslənir.”',
    },
  ] satisfies CastMember[],

  gallery: [
    {
      id: 'bts-1',
      title: 'Abşeron Sahili · Gecə Çəkilişi',
      caption: 'Xəzər dumanı içində ilk səhnələrin lentə alınması.',
      image: '/src/assets/images/bts_production_still_1795880500697.jpg',
    },
    {
      id: 'bts-2',
      title: 'İçərişəhər · Daş Tağlar',
      caption: 'Filmin əsas sirr səhnələrindən biri.',
      image: '/src/assets/images/trailer_poster_frame_1795880497781.jpg',
    },
    {
      id: 'bts-3',
      title: 'Mayak Körpüsü',
      caption: 'Açılış kadrının çəkildiyi son gecə.',
      image: '/src/assets/images/hero_son_ishiq_1795880497706.jpg',
    },
  ] satisfies GalleryEntry[],

  premiere: {
    date: 'Payız 2027 (İlkin Tarix)',
    venue: 'Şirvan Şəhər Kinoteatrı (Şirvan Klub)',
    ctaLabel: 'BİLET AL',
    noticeTitle: 'Premyera Biletləri Tezliklə Satışa Çıxacaq',
    noticeBody:
      '«SON İŞIQ» filminin rəsmi premyera tarixi təsdiqlənən kimi bilet satışı aktivləşdiriləcək.',
  },
};
