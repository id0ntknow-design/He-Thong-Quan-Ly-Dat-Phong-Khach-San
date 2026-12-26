/**
 * Separate demo media adapter for Hotel Search cards.
 * Only maps known seeded demo `hotelCode` values so real/custom hotels never
 * receive random imagery. Falls back to the bundled local image on unknown
 * codes or image load errors.
 */

export const HERO_BACKGROUND_IMAGE =
  'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1800&q=85';
export const HERO_FALLBACK_IMAGE = '/search-lake.webp';
export const FALLBACK_HOTEL_IMAGE = '/search-lake.webp';

const DEMO_HOTEL_IMAGES: Readonly<Record<string, { src: string; alt: string }>> = {
  'HTL-HN-01': {
    src: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
    alt: 'Khách sạn sang trọng tại trung tâm Hà Nội',
  },
  'HTL-HN-02': {
    src: 'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=800&q=80',
    alt: 'Khách sạn hiện đại khu vực Hồ Tây Hà Nội',
  },
  'HTL-DN-01': {
    src: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=800&q=80',
    alt: 'Khu nghỉ dưỡng ven biển Đà Nẵng',
  },
  'HTL-DN-02': {
    src: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=800&q=80',
    alt: 'Khách sạn boutique view sông Hàn Đà Nẵng',
  },
  'HTL-HCM-01': {
    src: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=800&q=80',
    alt: 'Khách sạn cao cấp trung tâm TP. Hồ Chí Minh',
  },
  'HTL-PQ-01': {
    src: 'https://images.unsplash.com/photo-1571003123894-1f0594d2b5d9?auto=format&fit=crop&w=800&q=80',
    alt: 'Resort nghỉ dưỡng bãi biển Phú Quốc',
  },
};

export interface HotelThumbnail {
  src: string;
  fallbackSrc: string;
  alt: string;
}

export function getHotelThumbnail(hotelCode: string, hotelName: string): HotelThumbnail {
  const demo = DEMO_HOTEL_IMAGES[hotelCode];
  if (demo) {
    return {
      src: demo.src,
      fallbackSrc: FALLBACK_HOTEL_IMAGE,
      alt: `${hotelName} — ${demo.alt}`,
    };
  }
  return {
    src: FALLBACK_HOTEL_IMAGE,
    fallbackSrc: FALLBACK_HOTEL_IMAGE,
    alt: `Ảnh minh họa ${hotelName}`,
  };
}
