import { filmConfig } from '../config/filmConfig';

export type SeoRoute = 'home' | 'bilet' | 'admin' | 'nezaret';
export type SeoTicketMode = 'book' | 'lookup';

interface RouteSeoSpec {
  title: string;
  description: string;
  robots: string;
  canonicalPath: string;
  keywords: string;
}

const DEFAULT_KEYWORDS =
  'UÇURUM, Uçurum filmi, Uçurum 2027, Kənan Vəliyev, psixoloji dram, Azərbaycan filmi, Şirvan Şəhər Kinoteatrı, Şirvan Klub, Uçurum bilet al, Uçurum treyler, Cavid Murad Nigar';

export function getRouteSeoSpec(route: SeoRoute, ticketMode: SeoTicketMode = 'book'): RouteSeoSpec {
  if (route === 'bilet') {
    if (ticketMode === 'lookup') {
      return {
        title: 'Bilet Yoxla — UÇURUM (2027) | Şirvan Şəhər Kinoteatrı',
        description:
          'UCR və ya TKT bilet kodunuzla «UÇURUM» filmi üçün sifariş statusunu yoxlayın və poster QR biletinizi yükləyin.',
        robots: 'index, follow, max-image-preview:large',
        canonicalPath: '/bilet',
        keywords: `${DEFAULT_KEYWORDS}, bilet yoxla, QR bilet, sifariş statusu`,
      };
    }

    return {
      title: 'Bilet Al — UÇURUM (2027) | Şirvan Şəhər Kinoteatrı',
      description:
        'Şirvan Şəhər Kinoteatrında «UÇURUM» psixoloji dram filminin premyera seansları üçün zalda yer seçin və QR biletinizi alın.',
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      canonicalPath: '/bilet',
      keywords: `${DEFAULT_KEYWORDS}, onlayn bilet, zal yer seçimi, premyera biletləri`,
    };
  }

  if (route === 'admin') {
    return {
      title: 'Admin Panel — UÇURUM',
      description: 'UÇURUM bilet sifarişlərinin idarəetmə paneli.',
      robots: 'noindex, nofollow, noarchive',
      canonicalPath: '/admin',
      keywords: 'UÇURUM admin',
    };
  }

  if (route === 'nezaret') {
    return {
      title: 'Nəzarətçi Portalı — UÇURUM',
      description: 'UÇURUM zal girişi QR bilet yoxlama portalı.',
      robots: 'noindex, nofollow, noarchive',
      canonicalPath: '/nezaret',
      keywords: 'UÇURUM nəzarət',
    };
  }

  return {
    title: 'UÇURUM (2027) — Azərbaycan Filmi | Kənan Vəliyev',
    description:
      'Kənan Vəliyevin «UÇURUM» psixoloji dram Azərbaycan filmi (2027). Cavid və Muradın hekayəsi, rəsmi treyler və Şirvan Şəhər Kinoteatrına onlayn bilet al.',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    canonicalPath: '/',
    keywords:
      'UÇURUM, Uçurum filmi, Uçurum Azərbaycan filmi, Ucurum 2027, Ucurum kino, Kənan Vəliyev, Kenan Veliyev Ucurum, psixoloji dram, Şirvan Şəhər Kinoteatrı, Şirvan Klub, Uçurum bilet al, Uçurum treyler, Cavid Murad Nigar',
  };
}

export function buildStructuredDataGraph(origin: string, route: SeoRoute): Record<string, unknown> {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const heroImageUrl = `${cleanOrigin}${filmConfig.media.heroImage}`;
  const trailerPosterUrl = `${cleanOrigin}${filmConfig.media.trailerPoster}`;
  const ticketUrl = `${cleanOrigin}/bilet`;

  const showtimeStartDates: Record<string, string> = {
    s1: '2027-04-02T19:00:00+04:00',
    s2: '2027-04-03T18:30:00+04:00',
    s3: '2027-04-04T20:00:00+04:00',
  };

  const screeningEvents = filmConfig.premiere.showtimes.map((s) => ({
    '@type': 'ScreeningEvent',
    name: `UÇURUM — ${s.tag} (${s.label})`,
    description: `Kənan Vəliyevin «UÇURUM» psixoloji dram filminin ${s.tag.toLowerCase()} nümayişi.`,
    startDate: showtimeStartDates[s.id] ?? filmConfig.premiere.targetIsoDate,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'MovieTheater',
      name: filmConfig.premiere.venue,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Şirvan',
        addressCountry: 'AZ',
      },
    },
    image: heroImageUrl,
    workPresented: {
      '@id': `${cleanOrigin}/#movie`,
    },
    offers: [
      {
        '@type': 'Offer',
        name: 'Əsas Zal (C–F sıralar)',
        price: '10',
        priceCurrency: 'AZN',
        availability: 'https://schema.org/InStock',
        url: ticketUrl,
        validFrom: '2026-12-01T00:00:00+04:00',
      },
      {
        '@type': 'Offer',
        name: 'Qala Gecəsi (A–B sıralar)',
        price: '15',
        priceCurrency: 'AZN',
        availability: 'https://schema.org/InStock',
        url: ticketUrl,
        validFrom: '2026-12-01T00:00:00+04:00',
      },
    ],
  }));

  const breadcrumbItems =
    route === 'bilet'
      ? [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'UÇURUM — Ana Səhifə',
            item: `${cleanOrigin}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Onlayn Bilet Al',
            item: ticketUrl,
          },
        ]
      : [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'UÇURUM — Rəsmi Film Saytı',
            item: `${cleanOrigin}/`,
          },
        ];

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${cleanOrigin}/#website`,
        url: `${cleanOrigin}/`,
        name: 'UÇURUM — Rəsmi Film Saytı',
        alternateName: ['UÇURUM', 'Ucurum Film', 'UÇURUM 2027'],
        description:
          'Kənan Vəliyevin «UÇURUM» psixoloji dram filmi (2027) üçün rəsmi veb-sayt və onlayn bilet satış portalı.',
        inLanguage: 'az',
      },
      {
        '@type': 'Movie',
        '@id': `${cleanOrigin}/#movie`,
        url: `${cleanOrigin}/`,
        name: 'UÇURUM',
        alternateName: [
          'Ucurum',
          'UÇURUM filmi',
          'UÇURUM Azərbaycan filmi',
          'Ucurum 2027',
          'Ucurum Kenan Veliyev',
        ],
        disambiguatingDescription:
          'Kənan Vəliyevin ssenarisi əsasında 2027-ci ildə çəkilmiş orijinal Azərbaycan psixoloji dram filmi.',
        description: `${filmConfig.story.headline} ${filmConfig.story.hookCopy}`,
        genre: ['Psixoloji dram', 'Dram'],
        inLanguage: 'az',
        datePublished: '2027-04-02',
        duration: 'PT65M',
        contentRating: filmConfig.meta.ageRating,
        countryOfOrigin: {
          '@type': 'Country',
          name: 'Azerbaijan',
        },
        director: {
          '@type': 'Person',
          name: 'Kənan Vəliyev',
        },
        author: {
          '@type': 'Person',
          name: 'Kənan Vəliyev',
        },
        character: filmConfig.cast
          .filter((c) => c.id !== 'kenan')
          .map((c) => ({
            '@type': 'Person',
            name: c.name,
            description: `${c.role} — ${c.characterName}`,
          })),
        image: [heroImageUrl, trailerPosterUrl],
        thumbnailUrl: trailerPosterUrl,
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${cleanOrigin}/#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
      ...screeningEvents,
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'UÇURUM filmi nə vaxt və harada nümayiş olunacaq?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '«UÇURUM» psixoloji dram filmi 02–04 Aprel 2027 tarixlərində Şirvan Şəhər Kinoteatrında (Şirvan Klub) nümayiş olunacaq.',
            },
          },
          {
            '@type': 'Question',
            name: 'UÇURUM filminin ssenaristi və müəllifi kimdir?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: '42 səhnəlik «UÇURUM» psixoloji dram filminin ssenari müəllifi Kənan Vəliyevdir.',
            },
          },
          {
            '@type': 'Question',
            name: 'UÇURUM filminə bilet qiymətləri neçədir və necə almaq olar?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Qala Gecəsi (A–B sıralar) 15 AZN, Əsas Zal (C–F sıralar) 10 AZN-dir. Saytdakı Bilet Al (/bilet) səhifəsindən yer seçib WhatsApp vasitəsilə ödəniş edərək QR kodlu poster bilet əldə edə bilərsiniz.',
            },
          },
        ],
      },
    ],
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string): void {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function syncDocumentSeo(route: SeoRoute, ticketMode: SeoTicketMode = 'book'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const spec = getRouteSeoSpec(route, ticketMode);
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${spec.canonicalPath}`;
  const ogImageUrl = `${origin}${filmConfig.media.heroImage}`;

  document.title = spec.title;
  upsertMeta('name', 'description', spec.description);
  upsertMeta('name', 'keywords', spec.keywords);
  upsertMeta('name', 'robots', spec.robots);
  upsertMeta('name', 'googlebot', spec.robots);

  upsertLink('canonical', canonicalUrl);
  upsertLink('alternate', canonicalUrl, 'az');
  upsertLink('alternate', canonicalUrl, 'x-default');

  upsertMeta('property', 'og:title', spec.title);
  upsertMeta('property', 'og:description', spec.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImageUrl);
  upsertMeta('property', 'og:image:secure_url', ogImageUrl);

  upsertMeta('name', 'twitter:title', spec.title);
  upsertMeta('name', 'twitter:description', spec.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);

  const scriptId = 'ucurum-structured-data';
  let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  if (route === 'admin' || route === 'nezaret') {
    scriptEl.textContent = '';
  } else {
    scriptEl.textContent = JSON.stringify(buildStructuredDataGraph(origin, route));
  }
}
