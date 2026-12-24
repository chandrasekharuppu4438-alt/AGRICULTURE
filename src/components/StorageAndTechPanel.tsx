import React, { useMemo, useState } from 'react';
import { ExternalLink, Globe2, MapPin, Phone, Snowflake } from 'lucide-react';
import { CommodityInfo, DistrictInfo, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';

interface StorageFacility {
  id: string;
  name: string;
  type: 'Cold Storage' | 'WDRA Warehouse' | 'Solar Cold Room';
  state: StateName;
  district: string;
  lat: number;
  lon: number;
  cropsSupported: string;
  directorySource: string;
}

const AP_TS_STORAGE_FACILITIES: StorageFacility[] = [
  {
    id: 'st_gnt_1',
    name: 'Guntur Mirchi Yard Cold Storage Cluster (Etukuru Rd)',
    type: 'Cold Storage',
    state: 'Andhra Pradesh',
    district: 'Guntur',
    lat: 16.292,
    lon: 80.448,
    cropsSupported: 'Dry Chilli, Turmeric, Pulses',
    directorySource: 'AP Horticulture & Cold Chain Public List',
  },
  {
    id: 'st_gnt_2',
    name: 'APSWC Guntur WDRA Registered Grain Warehouse',
    type: 'WDRA Warehouse',
    state: 'Andhra Pradesh',
    district: 'Guntur',
    lat: 16.314,
    lon: 80.422,
    cropsSupported: 'Paddy, Cotton, Bengal Gram, Red Gram',
    directorySource: 'WDRA / APSWC Public Registry',
  },
  {
    id: 'st_krs_1',
    name: 'Vijayawada Gollapudi Horticulture Cold Hub',
    type: 'Cold Storage',
    state: 'Andhra Pradesh',
    district: 'Krishna',
    lat: 16.548,
    lon: 80.585,
    cropsSupported: 'Mango, Tomato, Onion, Chillies',
    directorySource: 'AP Horticulture Dept Public List',
  },
  {
    id: 'st_ann_1',
    name: 'Madanapalle Solar-Powered Tomato Cooling Unit (FPO)',
    type: 'Solar Cold Room',
    state: 'Andhra Pradesh',
    district: 'Annamayya',
    lat: 13.553,
    lon: 78.508,
    cropsSupported: 'Tomato, Mango, Fresh Vegetables',
    directorySource: 'MIDH Solar Cold-Chain Public List',
  },
  {
    id: 'st_knl_1',
    name: 'Kurnool & Nandyal APSWC WDRA Godown Complex',
    type: 'WDRA Warehouse',
    state: 'Andhra Pradesh',
    district: 'Kurnool',
    lat: 15.822,
    lon: 78.046,
    cropsSupported: 'Onion, Groundnut, Bengal Gram, Cotton',
    directorySource: 'WDRA / APSWC Public Registry',
  },
  {
    id: 'st_eg_1',
    name: 'Rajahmundry & Kakinada Godavari Multi-Chamber Cold Store',
    type: 'Cold Storage',
    state: 'Andhra Pradesh',
    district: 'East Godavari',
    lat: 17.011,
    lon: 81.801,
    cropsSupported: 'Paddy Seed, Mango, Jaggery, Spices',
    directorySource: 'AP State Warehousing Public List',
  },
  {
    id: 'st_vsp_1',
    name: 'Anakapalle Jaggery & Agri-Produce WDRA Warehouse',
    type: 'WDRA Warehouse',
    state: 'Andhra Pradesh',
    district: 'Visakhapatnam',
    lat: 17.686,
    lon: 83.008,
    cropsSupported: 'Jaggery, Paddy, Green Gram, Black Gram',
    directorySource: 'APSWC Public Registry',
  },
  {
    id: 'st_wgl_1',
    name: 'Warangal Enumamula Chilli & Cotton Cold Storage Hub',
    type: 'Cold Storage',
    state: 'Telangana',
    district: 'Warangal',
    lat: 17.981,
    lon: 79.622,
    cropsSupported: 'Dry Chilli, Turmeric, Maize, Cotton',
    directorySource: 'TG Warehousing & Marketing Public List',
  },
  {
    id: 'st_nzb_1',
    name: 'Nizamabad Turmeric & Maize WDRA Warehouse',
    type: 'WDRA Warehouse',
    state: 'Telangana',
    district: 'Nizamabad',
    lat: 18.678,
    lon: 78.104,
    cropsSupported: 'Turmeric, Maize, Paddy, Red Gram',
    directorySource: 'WDRA / TGSWC Public Registry',
  },
  {
    id: 'st_khm_1',
    name: 'Khammam Mirchi Cold Storage Cluster',
    type: 'Cold Storage',
    state: 'Telangana',
    district: 'Khammam',
    lat: 17.252,
    lon: 80.156,
    cropsSupported: 'Dry Chilli, Cotton, Green Gram',
    directorySource: 'Telangana Horticulture Public List',
  },
  {
    id: 'st_rr_1',
    name: 'Bowenpally & Gaddiannaram Solar Packhouse & Cold Room',
    type: 'Solar Cold Room',
    state: 'Telangana',
    district: 'Rangareddy',
    lat: 17.468,
    lon: 78.478,
    cropsSupported: 'Tomato, Onion, Mango, Perishables',
    directorySource: 'TG Horticulture Solar Cold Hub List',
  },
  {
    id: 'st_nlg_1',
    name: 'Miryalaguda & Suryapet TGSWC Paddy Grain Godown',
    type: 'WDRA Warehouse',
    state: 'Telangana',
    district: 'Nalgonda',
    lat: 16.875,
    lon: 79.566,
    cropsSupported: 'Paddy, Groundnut, Red Gram, Cotton',
    directorySource: 'WDRA / TGSWC Public Registry',
  },
];

interface GlobalTechCard {
  name: string;
  region: string;
  howAppUsesIt: string;
  bestForCategories: string[];
}

const GLOBAL_AGRI_TECH: GlobalTechCard[] = [
  {
    name: 'Drip Irrigation & Fertigation',
    region: 'Israel',
    howAppUsesIt: 'Pairs soil moisture readings & crop target moisture to trigger low-water fertigation alerts.',
    bestForCategories: ['Vegetable', 'Spice', 'Fruit', 'Fiber'],
  },
  {
    name: 'Greenhouse Climate Control',
    region: 'Netherlands',
    howAppUsesIt: 'Optional ESP32 DHT11 + soil moisture monitoring demo tracks micro-climate stress.',
    bestForCategories: ['Vegetable', 'Fruit'],
  },
  {
    name: 'Precision Farming & Variable-Rate Inputs',
    region: 'USA',
    howAppUsesIt: 'Field-wise Soil Health Card OCR & N/P/K/pH target rule validation prevent excess urea/DAP spend.',
    bestForCategories: ['Cereal', 'Oilseed', 'Pulse', 'Fiber', 'Spice'],
  },
  {
    name: 'Solar-Powered Cold Rooms',
    region: 'Nigeria & Sub-Saharan Africa',
    howAppUsesIt: 'Listed in our Nearby Storage locator for off-grid rural cooling of Tomato, Mango & vegetables.',
    bestForCategories: ['Vegetable', 'Fruit'],
  },
  {
    name: 'Hermetic Storage Bags (PICS)',
    region: 'Africa & South Asia',
    howAppUsesIt: 'Recommended for Paddy, Maize, Red Gram & Bengal Gram to cut weevil spoilage without chemical fumigants.',
    bestForCategories: ['Cereal', 'Pulse', 'Oilseed'],
  },
  {
    name: 'Satellite Crop Monitoring (Sentinel-2 NDVI)',
    region: 'Europe',
    howAppUsesIt: 'Roadmap module for district-level canopy vigor & drought stress correlation.',
    bestForCategories: ['Cereal', 'Fiber', 'Oilseed'],
  },
  {
    name: 'Precision Spraying & Mapping Drones',
    region: 'China & Japan',
    howAppUsesIt: 'Future integration with DGCA-licensed AP/TS Kisan Drone operators after leaf disease confirmation.',
    bestForCategories: ['Cereal', 'Spice', 'Fiber'],
  },
];

function haversineRoadKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.22);
}

interface StorageAndTechPanelProps {
  lang: Lang;
  district: DistrictInfo;
  commodity: CommodityInfo;
}

export const StorageAndTechPanel: React.FC<StorageAndTechPanelProps> = ({
  lang,
  district,
  commodity,
}) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'Cold Storage' | 'WDRA Warehouse' | 'Solar Cold Room'>('ALL');

  const nearbyFacilities = useMemo(() => {
    return AP_TS_STORAGE_FACILITIES.filter((f) => typeFilter === 'ALL' || f.type === typeFilter)
      .map((f) => ({
        ...f,
        distanceKm: haversineRoadKm(district.lat, district.lon, f.lat, f.lon),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 6);
  }, [district.lat, district.lon, typeFilter]);

  return (
    <div className="space-y-6">
      {/* Nearby Warehouses & Cold Storage Locator (Ch 14.3) */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
              <Snowflake className="w-4 h-4 text-sky-700" />
              {lang === 'te'
                ? `${district.teluguName} సమీపంలోని కోల్డ్ స్టోరేజ్ & WDRA గిడ్డంగులు`
                : `Nearby Cold Storage, Solar Cold Rooms & WDRA Warehouses (from ${district.name})`}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Ranked by road distance from {district.name}. Confirm available chamber capacity directly with the facility or RBK before dispatch.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['ALL', 'Cold Storage', 'WDRA Warehouse', 'Solar Cold Room'] as const).map((tOpt) => (
              <button
                key={tOpt}
                type="button"
                onClick={() => setTypeFilter(tOpt)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer border transition-colors ${
                  typeFilter === tOpt
                    ? 'bg-[#0F5132] text-white border-[#0F5132]'
                    : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {tOpt}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {nearbyFacilities.map((f) => (
            <div
              key={f.id}
              className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 flex flex-col justify-between gap-3 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-[#0F5132] uppercase">
                    {f.type}
                  </span>
                  <span className="font-mono font-bold text-stone-900 tabular-nums">
                    ~{f.distanceKm} km
                  </span>
                </div>
                <div className="font-semibold text-stone-900 leading-snug">{f.name}</div>
                <div className="text-[11px] text-stone-600">
                  {f.district}, {f.state} · <span className="text-amber-800 font-medium">Live space: Confirm via facility / RBK</span>
                </div>
                <div className="text-[11px] text-stone-500">Crops: {f.cropsSupported}</div>
                <div className="text-[10px] text-stone-500 font-mono">
                  Ref. rent est. ({commodity.name}): ~₹{commodity.storageCostPerQPerMonth}/q/mo (verify locally)
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-stone-500 truncate">{f.directorySource}</span>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${f.lat}&mlon=${f.lon}#map=12/${f.lat}/${f.lon}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0F5132] hover:underline shrink-0"
                >
                  <MapPin className="w-3 h-3" />
                  Map
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-stone-500 flex items-center gap-1.5">
          <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
          Directory records are sourced from APSWC / TGSWC / WDRA / Horticulture public lists. Verify real-time chamber space and rent directly before loading.
        </div>
      </div>

      {/* Global Agricultural Technologies Applied to Your Crop (Ch 13) */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#0F5132]" />
              {lang === 'te'
                ? `ప్రపంచ స్మార్ట్ వ్యవసాయ సాంకేతికతలు (${commodity.teluguName} కోసం)`
                : `Global Smart-Farming Technologies Mapped to ${commodity.name}`}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Proven global farming practices adapted for smallholders in Andhra Pradesh &amp; Telangana (highlighted items fit {commodity.name} best).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {GLOBAL_AGRI_TECH.map((tech) => {
            const fitsCrop = tech.bestForCategories.includes(commodity.category);
            return (
              <div
                key={tech.name}
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  fitsCrop
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-[#FAFBF9] border-stone-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold text-stone-500">
                    {tech.region}
                  </span>
                  {fitsCrop && (
                    <span className="font-mono text-[10px] font-bold text-[#0F5132]">
                      FITS {commodity.name.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="font-bold text-stone-900">{tech.name}</div>
                <p className="text-[11px] text-stone-600 leading-relaxed">{tech.howAppUsesIt}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
