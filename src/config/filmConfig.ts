export interface CastMember {
  id: string;
  name: string;
  role: string;
  ageLabel: string;
  characterName: string;
  image: string;
  hookLine: string;
  bio: string;
  keyScene: string;
}

export interface EnsembleCharacter {
  name: string;
  age: string;
  role: string;
  description: string;
}

export interface GalleryEntry {
  id: string;
  title: string;
  caption: string;
  image: string;
  technicalSpec: string;
  location: string;
}

export interface TeaserChapter {
  timeStart: number;
  timeEnd: number;
  image: string;
  sceneTag: string;
  intertitle: string;
  subtitle: string;
  dialogue: string;
}

/**
 * MƏRKƏZİ FİLM KONFİQURASİYASI — UÇURUM
 * Ssenarist: Kənan Vəliyev | Janr: Psixoloji dram | Müddət: 60+ dəqiqə
 */
export const filmConfig = {
  meta: {
    label: 'Psixoloji Dram · Orijinal Azərbaycan Filmi',
    title: 'UÇURUM',
    tagline: 'Bəzən insan özünü günahkar hesab edərək özünü uçuruma aparır.',
    subTagline:
      'Bəzən insan birini itirdikdən sonra onun yoxluğuna deyil, özünü bağışlaya bilməməsinə məğlub olur.',
    directorCredit: 'Kənan Vəliyevin filmi',
    imdbRating: '8.4',
    imdbUrl: 'https://www.imdb.com/title/tt4034228/',
    ageRating: '16+',
    runtimeShort: '60+ dəq',
    genres: ['Psixoloji dram'],
    releaseYear: '2027',
    productionCompany: 'Şirvan · Azərbaycan',
    contactEmail: 'press@ucurumfilm.example',
    skipIntroLabel: 'GİRİŞİ KEÇ',
  },

  marqueeItems: [
    'UÇURUM',
    'PSİXOLOJİ DRAM',
    'SSENARİST: KƏNAN VƏLİYEV',
    '60+ DƏQİQƏ · 12 ƏSAS OBRAZ',
    'QARDAŞIMI İTİRDİM, AMMA ONUNLA BİRLİKDƏ ÖZÜMÜ DƏ İTİRDİM',
    'BƏZƏN İNSAN ÖZÜNÜ GÜNAHKAR HESAB EDƏRƏK ÖZÜNÜ UÇURUMA APARIR',
  ],

  story: {
    sectionLabel: '01 · FİLM HAQQINDA',
    headline:
      'Qardaşı Muradın həyatını itirdiyi qəzadan sonra 19 yaşlı Cavid real həyatla keçmişi arasındakı sərhədi itirir.',
    hookCopy:
      'Qəzanın sükanı arxasında özünün olduğunu düşünən Cavid özünü bağışlaya bilmir. Ətrafındakılar onu anlamayıb «dəli» adlandırdıqda Nigar onu yaralanmış bir insan kimi görür. Amma Cavid keçmişdən qurtulmağı öyrəndiyi gün həyat onu ən ağır sınağı ilə qarşılaşdırır.',
    internalQuote: '“Qardaşımı itirdim, amma onunla birlikdə özümü də itirdim.”',
    leadFrame: {
      image: '/src/assets/images/ucurum_empty_building_still_1796138997666.jpg',
      coordinate: 'SƏHNƏ 20 · BOŞ TİKİLİ — SƏHƏR',
      title: 'Səndən Sonra',
      whisper: '“Mən səni yox, özümü bağışlaya bilmirəm.”',
    },
    specsSummary: [
      { label: 'Janr', value: 'Psixoloji dram' },
      { label: 'Müddət', value: '60+ Dəqiqə' },
      { label: 'Əsas Obrazlar', value: '12 Obraz' },
      { label: 'Ssenarist', value: 'Kənan Vəliyev' },
    ],
  },

  media: {
    heroImage: '/src/assets/images/ucurum_hero_night_road_1796138996601.jpg',
    heroImageAlt:
      'Gecə küçəsində dumanın içində yolun kənarında dayanan 19 yaşlı Cavid və uzaqda görünən maşın işıqları',
    trailerPoster: '/src/assets/images/ucurum_trailer_crash_frame_1796138997210.jpg',
    trailerPosterAlt: 'Yağışlı gecə döngəsində qırmızı əyləc işıqları və qaranlıqda itən avtomobil',
    trailerVideoUrl: '' as string,
    trailerDurationLabel: '00:36',
    teaserChapters: [
      {
        timeStart: 0,
        timeEnd: 6,
        image: '/src/assets/images/ucurum_trailer_crash_frame_1796138997210.jpg',
        sceneTag: 'SƏHNƏ 18 · DÖNGƏ',
        intertitle: 'Əyləc Tutmur',
        subtitle: 'Qəza gecəsi · Uçurumun başlanğıcı',
        dialogue: 'Murad: “Cavid, yavaş sür, qabaqda döngə var!”',
      },
      {
        timeStart: 6,
        timeEnd: 12,
        image: '/src/assets/images/ucurum_cast_cavid_1796138997815.jpg',
        sceneTag: 'SƏHNƏ 19 · QƏZADAN SONRA',
        intertitle: 'Mən Günahkaram',
        subtitle: 'Özünü bağışlaya bilməyən sükut',
        dialogue: 'Cavid: “Səni mən öldürdüm, Murad… Məni bağışla!”',
      },
      {
        timeStart: 12,
        timeEnd: 18,
        image: '/src/assets/images/ucurum_empty_building_still_1796138997666.jpg',
        sceneTag: 'SƏHNƏ 23 · BOŞ TİKİLİ',
        intertitle: 'Tənhalıq və Vicdan',
        subtitle: 'Köhnə döşək, səssiz divarlar və xəyallar',
        dialogue: 'Murad: “Mən sənin içindəyəm. Bəs nə vaxt yaşayacaqsan?”',
      },
      {
        timeStart: 18,
        timeEnd: 24,
        image: '/src/assets/images/ucurum_cast_nigar_1796139000092.jpg',
        sceneTag: 'SƏHNƏ 30 · PARK',
        intertitle: 'İndi Gül',
        subtitle: 'Onu «dəli» kimi yox, insan kimi görən tək baxış',
        dialogue: 'Nigar: “Keçdi, Cavid… Narahat olma, mən burdayam.”',
      },
      {
        timeStart: 24,
        timeEnd: 30,
        image: '/src/assets/images/ucurum_cast_murad_1796138998942.jpg',
        sceneTag: 'SƏHNƏ 32 · DÖNÜŞ NÖQTƏSİ',
        intertitle: 'Gizli Həqiqət',
        subtitle: 'Samirin etirafı hər şeyi dəyişir',
        dialogue: 'Samir: “Maşının tormoz sistemi nasaz idi. Qəza sənin ucbatından olmadı!”',
      },
      {
        timeStart: 30,
        timeEnd: 36,
        image: '/src/assets/images/ucurum_hero_night_road_1796138996601.jpg',
        sceneTag: 'SƏHNƏ 42 · SON YOL',
        intertitle: 'UÇURUM',
        subtitle: 'Kənan Vəliyevin Psixoloji Dram Filmi',
        dialogue: 'Murad: “Gəl yanıma, qardaş…”',
      },
    ] satisfies TeaserChapter[],
  },

  cast: [
    {
      id: 'cavid',
      name: 'Cavid',
      role: 'Baş Rol',
      ageLabel: '19 yaş',
      characterName: 'Qəzadan sağ çıxan qardaş',
      image: '/src/assets/images/ucurum_cast_cavid_1796138997815.jpg',
      hookLine: '“Qardaşımı itirdim, amma onunla birlikdə özümü də itirdim.”',
      bio: 'Filmin bütün hadisələrinin mərkəzində dayanır. Qardaşı Muradla keçirdiyi avtomobil qəzasından sağ çıxıb, amma günahı öz üzərinə götürərək insanlardan uzaqlaşıb boş tikililərdə yaşayır.',
      keyScene: 'Səhnə 19 & 34 · Qəzadan Sonra',
    },
    {
      id: 'murad',
      name: 'Murad',
      role: 'Vicdan və Keçmiş',
      ageLabel: '21 yaş',
      characterName: 'Cavidin ölmüş qardaşı',
      image: '/src/assets/images/ucurum_cast_murad_1796138998942.jpg',
      hookLine: '“Mən sənin içindəyəm. Bəs nə vaxt yaşayacaqsan?”',
      bio: 'Cavid onu görür, tamaşaçı da Muradı görür; amma onun həqiqətən ruh olub-olmadığı dəqiq bilinmir. Murad Cavidin vicdanını, keçmişini və qardaşına olan sarsılmaz bağlılığını təmsil edir.',
      keyScene: 'Səhnə 27 & 42 · Son Söhbət',
    },
    {
      id: 'nigar',
      name: 'Nigar',
      role: 'Həyat İşığı',
      ageLabel: '18 yaş',
      characterName: 'Cavidin həyatına daxil olan qız',
      image: '/src/assets/images/ucurum_cast_nigar_1796139000092.jpg',
      hookLine: '“Mən də onu insan kimi görməyə çalışıram.”',
      bio: 'Cavidi başqaları kimi «dəli» adlandırmır, ona gülmür və onu dəyişdirməyə çalışmır. Sadəcə onu dinləyir və yenidən həyata bağlanmasına səbəb olur.',
      keyScene: 'Səhnə 22 & 30 · Parkda Görüş',
    },
    {
      id: 'leyla',
      name: 'Leyla',
      role: 'Sadiq Rəfiqə',
      ageLabel: '18 yaş',
      characterName: 'Nigarın ən yaxın rəfiqəsi',
      image: '/src/assets/images/ucurum_cast_leyla_1796147515888.jpg',
      hookLine: '“Mən səni qorumağa çalışıram, Nigar…”',
      bio: 'Əvvəldən Cavidə qarşı mənfi münasibətdədir və Nigarı ondan uzaqlaşdırmağa çalışır. Sonradan Cavidin yaşadığı dərin əzabı görüb fikrini dəyişir.',
      keyScene: 'Səhnə 22 & 29 · Park və Küçə',
    },
    {
      id: 'samir',
      name: 'Samir',
      role: 'Keçmişin Şahidi',
      ageLabel: '21 yaş',
      characterName: 'Cavid və Muradın ortaq dostu',
      image: '/src/assets/images/ucurum_cast_samir_1796147516528.jpg',
      hookLine: '“Maşının tormoz sistemi nasaz idi — bu, sənin günahın deyildi.”',
      bio: 'Cavid və Muradı qəzadan əvvəl tanıyan yaxın dostları. Qəza gecəsi tormozun nasaz olduğunu və Muradın bunu bildiyini açıqlayaraq həqiqəti üzə çıxarır.',
      keyScene: 'Səhnə 32 · Gizli Etiraf',
    },
    {
      id: 'rauf',
      name: 'Rauf',
      role: 'Təhrikedən',
      ageLabel: '20 yaş',
      characterName: 'Qarşıdurmanın mərkəzi',
      image: '/src/assets/images/ucurum_cast_rauf_1796147515717.jpg',
      hookLine: '“İnsanlar anlamadıqları ağrını ya damğalayır, ya da məsxərəyə qoyur.”',
      bio: 'Cavidlə məzələnən əsas şəxs. Onu qəsdən təhrik edir, «dəli» deyə çağırır və Nigara görə Cavidlə qarşıdurmaya girir.',
      keyScene: 'Səhnə 25 & 31 · Məhəllə',
    },
    {
      id: 'elvin',
      name: 'Elvin',
      role: 'Peşman Dost',
      ageLabel: '20 yaş',
      characterName: 'Səssiz vicdan əzabı',
      image: '/src/assets/images/ucurum_cast_elvin_1796147517299.jpg',
      hookLine: '“Biz güləndə onun içində nələr qırıldığını görmədik.”',
      bio: 'Əvvəl Raufun yanında olub gülür, amma zaman keçdikcə Cavidin vəziyyətindən narahat olur və etdiklərinə görə peşmanlıq çəkir.',
      keyScene: 'Səhnə 26 & 35 · Vicdan',
    },
    {
      id: 'kamal',
      name: 'Kamal',
      role: 'Məhəllənin Mərhəməti',
      ageLabel: '40 yaş',
      characterName: 'Küçədəki səssiz dayaq',
      image: '/src/assets/images/cast_lead_actor_1795880498888.jpg',
      hookLine: '“Sən dəli deyilsən, sadəcə yükün ağırdır.”',
      bio: 'Küçədə yaşayan Cavidə yemək və dəstək verən, onu «dəli» kimi yox, güclü biri kimi görən azsaylı insanlardan biridir.',
      keyScene: 'Səhnə 21 & 33 · Səhər',
    },
    {
      id: 'gulay',
      name: 'Gülay',
      role: 'Yarımçıq Sevgi',
      ageLabel: '20 yaş',
      characterName: 'Muradın sevgilisi',
      image: '/src/assets/images/cast_lead_actress_1795880498592.jpg',
      hookLine: '“Bizim hələ yarımçıq qalmış arzularımız var idi…”',
      bio: 'Oxumaq və arzularını gerçəkləşdirmək istəyən gənc qız. Ailəsinin məcburi evlilik qərarı Muradı qəza gecəsi tələsik yola çıxmağa vadar edir.',
      keyScene: 'Səhnə 14 & 17 · Son Zəng',
    },
    {
      id: 'arif',
      name: 'Arif usta',
      role: 'Sex Ustası',
      ageLabel: '55 yaş',
      characterName: 'Yağdəyişmə sexinin ustası',
      image: '/src/assets/images/ucurum_cast_arif_1796147517426.jpg',
      hookLine: '“Bu əyləclə yola çıxmaq olmaz, sabah mütləq maşını gətir.”',
      bio: 'Qəzadan bir gün əvvəl maşının əyləc sisteminin zəiflədiyini görür və Murada xəbərdarlıq edir.',
      keyScene: 'Səhnə 12 · Avtoservis',
    },
    {
      id: 'dayi',
      name: 'Dayı',
      role: 'Məhəllə Ağsaqqalı',
      ageLabel: '65 yaş',
      characterName: 'Keçmişin səssiz şahidi',
      image: '/src/assets/images/ucurum_cast_dayi_1796147518959.jpg',
      hookLine: '“İki qardaş böyüdü gözümün qabağında — bir gecə ikisini də aldı.”',
      bio: 'İki qardaşın uşaqlıqdan böyüməsinə şahid olan, Cavidin travmasını dərindən başa düşən yaşlı məhəllə sakini.',
      keyScene: 'Səhnə 24 & 38 · Həyət',
    },
    {
      id: 'kenan',
      name: 'Kənan Vəliyev',
      role: 'Ssenarist və Quruluş',
      ageLabel: 'Müəllif',
      characterName: '«UÇURUM» filminin ssenaristi',
      image: '/src/assets/images/cast_director_portrait_1795880500040.jpg',
      hookLine: '“Bəzən insan özünü günahkar hesab edərək özünü uçuruma aparır.”',
      bio: '42 səhnəlik «Uçurum» psixoloji dramının müəllifi. Ssenari günahkarlıq hissi, qardaşlıq bağı, cəmiyyətin damğalaması və insanın özünü bağışlaya bilməməsi üzərində qurulub.',
      keyScene: 'Tam ssenari · 42 səhnə',
    },
  ] satisfies CastMember[],

  gallery: [
    {
      id: 'scene-42',
      title: 'Səhnə 42 · “Səndən Sonra”',
      caption: 'Gecə küçəsində dumanın içində Cavid yolun o biri başında Muradı görür.',
      image: '/src/assets/images/ucurum_hero_night_road_1796138996601.jpg',
      technicalSpec: 'XARİCİ · YOL — GECƏ · 35MM ANAMORFİK',
      location: 'Şəhər Küçəsi',
    },
    {
      id: 'scene-18',
      title: 'Səhnə 18 · “Qəza Döngəsi”',
      caption: 'Yağışlı gecədə tutmayan əyləclər və iki qardaşın həyatını dəyişən son döngə.',
      image: '/src/assets/images/ucurum_trailer_crash_frame_1796138997210.jpg',
      technicalSpec: 'XARİCİ · DÖNGƏ — GECƏ · T1.8',
      location: 'Gecə Yolu',
    },
    {
      id: 'scene-20',
      title: 'Səhnə 20 · “Boş Tikili”',
      caption: 'Köhnə döşək, cırıq çanta və Cavidin öz vicdanı ilə tək qaldığı səssiz sığınacaq.',
      image: '/src/assets/images/ucurum_empty_building_still_1796138997666.jpg',
      technicalSpec: 'DAXİLİ/XARİCİ · BOŞ TİKİLİ — SƏHƏR',
      location: 'Tərk Edilmiş Bina',
    },
  ] satisfies GalleryEntry[],

  premiere: {
    targetIsoDate: '2027-04-02T19:00:00+04:00',
    date: 'Aprel 2027',
    venue: 'Şirvan Şəhər Kinoteatrı (Şirvan Klub)',
    ctaLabel: 'BİLET AL VƏ YER SEÇ',
    noticeTitle: 'Bilet Rezervasiyası və Yer Seçimi',
    noticeBody:
      'Seansı və zalda istədiyiniz yerləri seçin. WhatsApp vasitəsilə ödəniş etdikdən sonra yerləriniz 20 dəqiqəlik müvəqqəti bron ediləcək və ödəniş təsdiqlənən kimi QR kodlu biletiniz yaradılacaq.',
    defaultWhatsappNumber: '994500000000',
    holdMinutes: 20,
    showtimes: [
      { id: 's1', label: '02 Aprel 2027 · 19:00', tag: 'Qala Gecəsi' },
      { id: 's2', label: '03 Aprel 2027 · 18:30', tag: 'Axşam Seansı' },
      { id: 's3', label: '04 Aprel 2027 · 20:00', tag: 'Əsas Nümayiş' },
    ],
    seatRows: [
      { row: 'A', tierId: 'qala', tierName: 'Qala Gecəsi', priceAzn: 15, seatsPerRow: 10 },
      { row: 'B', tierId: 'qala', tierName: 'Qala Gecəsi', priceAzn: 15, seatsPerRow: 10 },
      { row: 'C', tierId: 'standard', tierName: 'Əsas Zal', priceAzn: 10, seatsPerRow: 10 },
      { row: 'D', tierId: 'standard', tierName: 'Əsas Zal', priceAzn: 10, seatsPerRow: 10 },
      { row: 'E', tierId: 'standard', tierName: 'Əsas Zal', priceAzn: 10, seatsPerRow: 10 },
      { row: 'F', tierId: 'standard', tierName: 'Əsas Zal', priceAzn: 10, seatsPerRow: 10 },
    ],
    ticketTiers: [
      { id: 'qala', name: 'Qala Gecəsi', desc: 'A–B sıralar · 15 AZN / yer' },
      { id: 'standard', name: 'Əsas Zal', desc: 'C–F sıralar · 10 AZN / yer' },
    ],
  },
};
