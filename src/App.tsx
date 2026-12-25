import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AnimatePresence, MotionConfig } from 'motion/react';
import {
  BarChart3,
  HeartPulse,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  PieChart,
  Printer,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
} from 'lucide-react';
import {
  COMMODITIES,
  STATES,
  StateName,
  TOTAL_MANDI_COUNT,
  getCommodityInfo,
  getDistrictInfo,
  getDistrictsByState,
} from './data/masterData';
import { Lang, t } from './data/i18n';
import { getCommodityImage } from './data/commodityImages';
import {
  AgmarknetOverlayRow,
  buildReferenceSeries,
  computeDataScienceLab,
  computeFiveYearAnalysis,
  computeShortTermForecast,
  computeStateMandiComparison,
  mergeOverlays,
  rankNextYearCrops,
} from './lib/analyticsEngine';
import { auth, googleProvider } from './lib/firebase';
import {
  InsuranceDraftDoc,
  MarketObservationDoc,
  PriceAlertDoc,
  ProduceListingDoc,
  SoilReportDoc,
  addInsuranceDraft,
  addMarketObservation,
  addPriceAlert,
  addProduceListing,
  addSoilReport,
  closeProduceListing,
  deleteUserDoc,
  dismissPriceAlert,
  ensureUserProfile,
  subscribeUserSubcollection,
  updateUserLang,
} from './lib/firestoreRepo';
import {
  AgmarknetSyncResponse,
  ApiAuthUser,
  ArchiveWeatherResponse,
  LiveWeatherResponse,
  ServerFarmerListing,
  ServerInsuranceDraft,
  ServerLeafDiagnosis,
  ServerSoilReport,
  apiCreateFarmerListing,
  apiCreateInsuranceDraft,
  apiCreateLeafDiagnosis,
  apiCreateSoilReport,
  apiUpdateFarmerListing,
  fetchAgmarknetSync,
  fetchArchiveWeather,
  fetchFarmerListings,
  fetchInsuranceDrafts,
  fetchLeafDiagnoses,
  fetchLiveWeather,
  fetchSoilReports,
  getRoleSessionUser,
  subscribeRoleSession,
} from './lib/liveApi';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewSection } from './components/OverviewSection';
import type { MarketSubMode } from './components/MarketSection';
import type { AiLabSubMode } from './components/AiLabSection';
import type { WorkspaceRole } from './components/BuyerMarketplacePanel';
import { SecurityLockdownOverlay } from './components/SecurityLockdownOverlay';
import { QuickCommandModal, QuickCommandTarget } from './components/QuickCommandModal';
import { GlobalAiChatbot } from './components/GlobalAiChatbot';
import type { BiExecutiveSummary } from './lib/biAnalytics';

const MarketSection = lazy(() =>
  import('./components/MarketSection').then((m) => ({ default: m.MarketSection }))
);
const AiLabSection = lazy(() =>
  import('./components/AiLabSection').then((m) => ({ default: m.AiLabSection }))
);
const HealthSection = lazy(() =>
  import('./components/HealthSection').then((m) => ({ default: m.HealthSection }))
);
const SellSection = lazy(() =>
  import('./components/SellSection').then((m) => ({ default: m.SellSection }))
);
const BiStudioSection = lazy(() =>
  import('./components/BiStudioSection').then((m) => ({ default: m.BiStudioSection }))
);
const SecurityLabSection = lazy(() =>
  import('./components/SecurityLabSection').then((m) => ({ default: m.SecurityLabSection }))
);
const ProcurementSection = lazy(() =>
  import('./components/ProcurementSection').then((m) => ({ default: m.ProcurementSection }))
);
import {
  BootAuditReport,
  ThreatIncident,
  inspectAndBuildIncident,
  runBootSecurityAudit,
} from './lib/cyberDefense';

type MainTab = 'overview' | 'market' | 'bistudio' | 'ailab' | 'health' | 'sell' | 'procurement' | 'security';

function AgriMarketApp() {
  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [marketMode, setMarketMode] = useState<MarketSubMode>('forecast');
  const [aiLabMode, setAiLabMode] = useState<AiLabSubMode>('ml');
  const [pendingGeminiPrompt, setPendingGeminiPrompt] = useState<string | null>(null);
  const [chatbotOpen, setChatbotOpen] = useState(false);
  const [chatbotQueuedPrompt, setChatbotQueuedPrompt] = useState<string | null>(null);
  const [chatbotBiContext, setChatbotBiContext] = useState<Record<string, unknown> | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [workspaceRole, setWorkspaceRole] = useState<WorkspaceRole>('farmer');
  const [dpdpConsentAt, setDpdpConsentAt] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('agrimarket_dpdp_consent_v1');
    } catch {
      return null;
    }
  });

  const handleAcceptDpdp = () => {
    const stamp = new Date().toISOString();
    setDpdpConsentAt(stamp);
    try {
      window.localStorage.setItem('agrimarket_dpdp_consent_v1', stamp);
    } catch {
      // Ignore storage quota errors
    }
  };

  // Strict AP / Telangana Scope State
  const [stateName, setStateName] = useState<StateName>('Andhra Pradesh');
  const [districtName, setDistrictName] = useState<string>('Guntur');
  const [mandi, setMandi] = useState<string>('Guntur Mirchi Yard');
  const [commodityId, setCommodityId] = useState<string>('dry_chilli');

  // Firebase Auth & Firestore User State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [observations, setObservations] = useState<MarketObservationDoc[]>([]);
  const [listings, setListings] = useState<ProduceListingDoc[]>([]);
  const [soilReports, setSoilReports] = useState<SoilReportDoc[]>([]);
  const [insuranceDrafts, setInsuranceDrafts] = useState<InsuranceDraftDoc[]>([]);
  const [alerts, setAlerts] = useState<PriceAlertDoc[]>([]);

  // Backend Cloud Firestore Role Session State (Farmer / Buyer / Admin API persistence)
  const [roleSessionUser, setRoleSessionUser] = useState<ApiAuthUser | null>(() => getRoleSessionUser());
  const [serverListings, setServerListings] = useState<ServerFarmerListing[]>([]);
  const [serverSoilReports, setServerSoilReports] = useState<ServerSoilReport[]>([]);
  const [serverLeafDiagnoses, setServerLeafDiagnoses] = useState<ServerLeafDiagnosis[]>([]);
  const [serverInsuranceDrafts, setServerInsuranceDrafts] = useState<ServerInsuranceDraft[]>([]);

  // Live APIs State (Open-Meteo + AGMARKNET)
  const [archiveWeather, setArchiveWeather] = useState<ArchiveWeatherResponse | null>(null);
  const [archiveWeatherLoading, setArchiveWeatherLoading] = useState(false);
  const [liveWeather, setLiveWeather] = useState<LiveWeatherResponse | null>(null);
  const [liveWeatherLoading, setLiveWeatherLoading] = useState(false);
  const [agmarknetSync, setAgmarknetSync] = useState<AgmarknetSyncResponse | null>(null);
  const [agmarknetLoading, setAgmarknetLoading] = useState(false);
  const [agmarknetOverlay, setAgmarknetOverlay] = useState<AgmarknetOverlayRow[]>([]);

  // Background Cyber Defense Shield & Full-App Lockdown State
  const [autoLockEnabled, setAutoLockEnabled] = useState(true);
  const [bootAudit, setBootAudit] = useState<BootAuditReport | null>(null);
  const [bootScanning, setBootScanning] = useState(false);
  const [activeLockIncident, setActiveLockIncident] = useState<ThreatIncident | null>(null);
  const [incidentHistory, setIncidentHistory] = useState<ThreatIncident[]>([]);

  const districtsInState = useMemo(() => getDistrictsByState(stateName), [stateName]);
  const activeDistrict = useMemo(() => getDistrictInfo(districtName), [districtName]);
  const activeCommodity = useMemo(() => getCommodityInfo(commodityId), [commodityId]);

  // Cascade selectors cleanly when State or District changes
  const handleStateChange = (newState: StateName) => {
    setStateName(newState);
    const list = getDistrictsByState(newState);
    const firstDist = list[0];
    setDistrictName(firstDist.name);
    setMandi(firstDist.mandis[0]);
    setAgmarknetOverlay([]);
    setAgmarknetSync(null);
  };

  const handleDistrictChange = (newDistrict: string) => {
    setDistrictName(newDistrict);
    const d = getDistrictInfo(newDistrict);
    setMandi(d.mandis[0]);
    setAgmarknetOverlay([]);
  };

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          await ensureUserProfile(u, lang);
        } catch (err) {
          console.error('ensureUserProfile failed:', err);
        }
      } else {
        setObservations([]);
        setListings([]);
        setSoilReports([]);
        setInsuranceDrafts([]);
        setAlerts([]);
      }
      setAuthReady(true);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to all 5 user-scoped Firestore subcollections ONLY when authReady && user?.uid
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubs = [
      subscribeUserSubcollection<MarketObservationDoc>(uid, 'marketObservations', setObservations),
      subscribeUserSubcollection<ProduceListingDoc>(uid, 'listings', setListings),
      subscribeUserSubcollection<SoilReportDoc>(uid, 'soilReports', setSoilReports),
      subscribeUserSubcollection<InsuranceDraftDoc>(uid, 'insuranceDrafts', setInsuranceDrafts),
      subscribeUserSubcollection<PriceAlertDoc>(uid, 'alerts', setAlerts),
    ];
    return () => {
      for (const u of unsubs) u();
    };
  }, [authReady, uid]);

  // Subscribe to backend role session & hydrate persistent farmer records from Cloud Firestore API
  useEffect(() => {
    return subscribeRoleSession((nextUser) => {
      setRoleSessionUser(nextUser);
    });
  }, []);

  const canUseBackendFarmerPersistence =
    roleSessionUser !== null && (roleSessionUser.role === 'farmer' || roleSessionUser.role === 'admin');

  useEffect(() => {
    if (!canUseBackendFarmerPersistence) {
      setServerListings([]);
      setServerSoilReports([]);
      setServerLeafDiagnoses([]);
      setServerInsuranceDrafts([]);
      return;
    }
    let cancelled = false;
    Promise.all([
      fetchFarmerListings(true).catch(() => [] as ServerFarmerListing[]),
      fetchSoilReports().catch(() => [] as ServerSoilReport[]),
      fetchLeafDiagnoses().catch(() => [] as ServerLeafDiagnosis[]),
      fetchInsuranceDrafts().catch(() => [] as ServerInsuranceDraft[]),
    ]).then(([lRes, sRes, dRes, iRes]) => {
      if (cancelled) return;
      setServerListings(lRes);
      setServerSoilReports(sRes);
      setServerLeafDiagnoses(dRes);
      setServerInsuranceDrafts(iRes);
    });
    return () => {
      cancelled = true;
    };
  }, [canUseBackendFarmerPersistence, roleSessionUser?.id]);

  // Unified views merging client Firebase Firestore + backend Cloud Firestore API records
  const mergedListings = useMemo<ProduceListingDoc[]>(() => {
    const mappedServer: ProduceListingDoc[] = serverListings.map((item) => ({
      id: `srv_${item.id}`,
      ownerId: item.ownerUserId,
      state: stateName,
      district: item.district,
      mandi: item.mandi,
      commodityId: item.commodityId,
      quantityQuintals: item.quantityQuintals,
      askingPriceRsQ: item.expectedPriceRsQ,
      grade:
        item.variety === 'FAQ' ||
        item.variety === 'Grade A' ||
        item.variety === 'Superfine' ||
        item.variety === 'Organic'
          ? item.variety
          : 'Grade A',
      contactPhone: '',
      notes: '',
      status: item.status === 'sold' ? 'sold' : item.status === 'closed' ? 'closed' : 'active',
    }));
    return [...mappedServer, ...listings];
  }, [serverListings, listings, stateName]);

  const mergedSoilReports = useMemo<SoilReportDoc[]>(() => {
    const mappedServer: SoilReportDoc[] = serverSoilReports.map((item) => ({
      id: `srv_${item.id}`,
      ownerId: item.ownerUserId,
      district: item.district,
      commodityId: item.commodityId,
      testDate: item.testDate,
      nitrogen: item.nitrogen,
      phosphorus: item.phosphorus,
      potassium: item.potassium,
      ph: item.ph,
      ec: item.ec,
      moisture: item.moisture,
      summaryNote:
        item.summaryNote ||
        (item.retestRecommended
          ? 'Backend Cloud Firestore record · Retest Recommended (>2 yrs)'
          : 'Backend Cloud Firestore record'),
    }));
    return [...mappedServer, ...soilReports];
  }, [serverSoilReports, soilReports]);

  const mergedInsuranceDrafts = useMemo<InsuranceDraftDoc[]>(() => {
    const mappedServer: InsuranceDraftDoc[] = serverInsuranceDrafts.map((item) => ({
      id: `srv_${item.id}`,
      ownerId: item.ownerUserId,
      farmerName: item.farmerName,
      state: item.state === 'Telangana' ? 'Telangana' : 'Andhra Pradesh',
      district: item.district,
      commodityId: item.cropName,
      season:
        item.season === 'Rabi'
          ? 'Rabi'
          : item.season === 'Kharif'
            ? 'Kharif'
            : 'Horticultural',
      areaAcres: Math.round((item.areaHectares / 0.404686) * 100) / 100,
      sumInsuredRs: item.sumInsuredRs,
      farmerPremiumRs: item.farmerPremiumRs,
      status: 'prepared',
    }));
    return [...mappedServer, ...insuranceDrafts];
  }, [serverInsuranceDrafts, insuranceDrafts]);

  // Fetch Real Open-Meteo Archive & Live Weather whenever district changes
  useEffect(() => {
    let cancelled = false;
    setArchiveWeatherLoading(true);
    setLiveWeatherLoading(true);

    fetchArchiveWeather(activeDistrict.name)
      .then((res) => {
        if (!cancelled) setArchiveWeather(res);
      })
      .catch(() => {
        if (!cancelled) setArchiveWeather(null);
      })
      .finally(() => {
        if (!cancelled) setArchiveWeatherLoading(false);
      });

    fetchLiveWeather(activeDistrict.name)
      .then((res) => {
        if (!cancelled) setLiveWeather(res);
      })
      .catch(() => {
        if (!cancelled) setLiveWeather(null);
      })
      .finally(() => {
        if (!cancelled) setLiveWeatherLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeDistrict.name]);

  // Core Deterministic 5Y Series + Strict Provenance Overlays
  const baselineSeries = useMemo(
    () => buildReferenceSeries(stateName, activeDistrict.name, mandi, commodityId),
    [stateName, activeDistrict.name, mandi, commodityId]
  );

  const matchingManualObs = useMemo(
    () => observations.filter((o) => o.mandi === mandi && o.commodityId === commodityId),
    [observations, mandi, commodityId]
  );

  const mergedRows = useMemo(() => {
    const todayLive = liveWeather
      ? {
          date: new Date().toISOString().slice(0, 10),
          tempC: liveWeather.current.tempC,
          rainfallMm: liveWeather.current.precipitationMm,
        }
      : null;
    return mergeOverlays(
      baselineSeries,
      archiveWeather?.points || null,
      todayLive,
      agmarknetOverlay,
      matchingManualObs
    );
  }, [baselineSeries, archiveWeather, liveWeather, agmarknetOverlay, matchingManualObs]);

  const fiveYear = useMemo(() => computeFiveYearAnalysis(mergedRows), [mergedRows]);
  const forecast15d = useMemo(() => computeShortTermForecast(mergedRows, 15), [mergedRows]);
  const dataLab = useMemo(() => computeDataScienceLab(mergedRows), [mergedRows]);
  const stateQuotes = useMemo(
    () => computeStateMandiComparison(stateName, commodityId),
    [stateName, commodityId]
  );
  const topNextYearCrops = useMemo(
    () => rankNextYearCrops(stateName, activeDistrict.name, mandi, 'ALL'),
    [stateName, activeDistrict.name, mandi]
  );

  // Run Background Boot Security Audit on App Open + Periodic Integrity Check
  const triggerBootAudit = async () => {
    setBootScanning(true);
    try {
      const report = await runBootSecurityAudit(mergedRows);
      setBootAudit(report);
      if (report.urlThreatDetected && autoLockEnabled) {
        setActiveLockIncident(report.urlThreatDetected);
      }
    } finally {
      setBootScanning(false);
    }
  };

  useEffect(() => {
    triggerBootAudit();
    const timer = window.setInterval(() => {
      runBootSecurityAudit(mergedRows)
        .then((report) => {
          setBootAudit(report);
          if (report.urlThreatDetected && autoLockEnabled) {
            setActiveLockIncident((prev) => prev || report.urlThreatDetected);
          }
        })
        .catch(() => {});
    }, 45000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mandi, commodityId]);

  // Real-Time Background Intrusion Detection Guard (monitors inputs, pastes & URL hash changes)
  useEffect(() => {
    if (!autoLockEnabled || activeLockIncident) return;

    const inspectTextEvent = async (rawValue: string, sourceChannel: string) => {
      if (!rawValue || rawValue.length < 4) return;
      const incident = await inspectAndBuildIncident(rawValue, sourceChannel);
      if (incident) {
        setActiveLockIncident((prev) => prev || incident);
      }
    };

    const handleGlobalInput = (e: Event) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        if (target.dataset.cyberSandbox === 'true') return;
        inspectTextEvent(target.value, 'Background Input Guard');
      }
    };

    const handleGlobalPaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        target.dataset.cyberSandbox === 'true'
      ) {
        return;
      }
      const pasted = e.clipboardData?.getData('text') || '';
      if (pasted) {
        inspectTextEvent(pasted, 'Background Clipboard IDS');
      }
    };

    const handleUrlChange = () => {
      const rawUrl = `${decodeURIComponent(window.location.search || '')} ${decodeURIComponent(window.location.hash || '')}`.trim();
      if (rawUrl) {
        inspectTextEvent(rawUrl, 'Background URL Monitor');
      }
    };

    document.addEventListener('input', handleGlobalInput, true);
    document.addEventListener('paste', handleGlobalPaste, true);
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      document.removeEventListener('input', handleGlobalInput, true);
      document.removeEventListener('paste', handleGlobalPaste, true);
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, [autoLockEnabled, activeLockIncident]);

  // Global Ctrl+K / Cmd+K Quick Command Palette Shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleQuickCommand = (target: QuickCommandTarget) => {
    if (target.type === 'print') {
      window.setTimeout(() => window.print(), 120);
      return;
    }
    if (target.type === 'commodity' && target.commodityId) {
      setCommodityId(target.commodityId);
      return;
    }
    if (target.type === 'yard' && target.state && target.district && target.mandi) {
      setStateName(target.state);
      setDistrictName(target.district);
      setMandi(target.mandi);
      setAgmarknetOverlay([]);
      return;
    }
    if (target.type === 'feature' && target.tab) {
      setActiveTab(target.tab);
      if (target.tab === 'market' && target.subMode) {
        setMarketMode(target.subMode as MarketSubMode);
      }
      if (target.tab === 'ailab' && target.subMode) {
        setAiLabMode(target.subMode as AiLabSubMode);
      }
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleLangToggle = (nextLang: Lang) => {
    setLang(nextLang);
    if (uid) {
      updateUserLang(uid, nextLang).catch(() => {});
    }
  };

  const handleSyncAgmarknet = async () => {
    setAgmarknetLoading(true);
    try {
      const res = await fetchAgmarknetSync(stateName, activeDistrict.name, activeCommodity.name);
      setAgmarknetSync(res);
      if (res.matchedRecords && res.matchedRecords.length > 0) {
        setAgmarknetOverlay(res.matchedRecords);
      }
    } catch (err) {
      setAgmarknetSync({
        configured: false,
        source: 'DATA_GOV_AGMARKNET',
        error: err instanceof Error ? err.message : 'AGMARKNET sync failed.',
      });
    } finally {
      setAgmarknetLoading(false);
    }
  };

  const navItems: {
    id: MainTab;
    label: string;
    mobileLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: t(lang, 'navOverview'), icon: LayoutDashboard },
    { id: 'market', label: t(lang, 'navMarket'), icon: BarChart3 },
    { id: 'bistudio', label: t(lang, 'navBiStudio'), icon: PieChart },
    { id: 'ailab', label: t(lang, 'navAiLab'), icon: Sparkles },
    { id: 'health', label: t(lang, 'navHealth'), icon: HeartPulse },
    { id: 'sell', label: t(lang, 'navSell'), icon: ShoppingBag },
    {
      id: 'procurement',
      label: t(lang, 'navProcurement'),
      mobileLabel: t(lang, 'navProcurementShort'),
      icon: Landmark,
    },
    { id: 'security', label: t(lang, 'navSecurity'), icon: Shield },
  ];

  const latestPrice = mergedRows[mergedRows.length - 1]?.modalPrice ?? fiveYear.latestPrice;

  const globalCopilotContext = useMemo(
    () => ({
      activeSection: activeTab,
      state: stateName,
      district: activeDistrict.name,
      mandi,
      commodity: `${activeCommodity.name} (${activeCommodity.teluguName})`,
      latestModalPriceRsQ: latestPrice,
      latestPriceSource: mergedRows[mergedRows.length - 1]?.priceSource || 'REFERENCE_5Y_SERIES',
      forecast15dRsQ: forecast15d.endForecastPrice,
      forecast15dChangePct: forecast15d.pctChange,
      fiveYearCagrPct: fiveYear.cagr5yPct,
      bestSellingMonth: fiveYear.bestSellingMonth.label,
      lowestSellingMonth: fiveYear.lowestSellingMonth.label,
      holdoutSmapePct: fiveYear.holdout.smape,
      supplyDemandRegime: dataLab.supplyDemand.labelEn,
      top3NextYearCrops: topNextYearCrops.slice(0, 3).map((c) => ({
        crop: c.commodity.name,
        score: c.totalScore,
        cagrPct: c.cagrPct,
        nextYrAvgRsQ: c.projectedNextYearAvg,
      })),
      liveWeather: liveWeather?.current || 'Unavailable',
      biStudioSnapshot: chatbotBiContext,
    }),
    [
      activeTab,
      stateName,
      activeDistrict.name,
      mandi,
      activeCommodity.name,
      activeCommodity.teluguName,
      latestPrice,
      mergedRows,
      forecast15d.endForecastPrice,
      forecast15d.pctChange,
      fiveYear.cagr5yPct,
      fiveYear.bestSellingMonth.label,
      fiveYear.lowestSellingMonth.label,
      fiveYear.holdout.smape,
      dataLab.supplyDemand.labelEn,
      topNextYearCrops,
      liveWeather,
      chatbotBiContext,
    ]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F6F8F6] text-[#111C17] flex flex-col lg:flex-row">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#0F5132] focus:text-white focus:text-xs focus:font-semibold"
        >
          Skip to main content
        </a>
        {/* Desktop Sidebar (260px) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 bg-white border-r border-stone-200 z-30">
          <div className="p-6 border-b border-stone-200">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0F5132] text-white flex items-center justify-center shrink-0">
                <Sprout className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-base tracking-tight text-stone-900 truncate">
                  {t(lang, 'brand')}
                </div>
                <div className="text-[11px] text-stone-500 truncate">{t(lang, 'regionTag')}</div>
              </div>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0F5132] text-white'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Role Switcher, Language Switcher + Account Box */}
          <div className="p-4 border-t border-stone-200 space-y-3">
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                {lang === 'te' ? 'పాత్ర (Role)' : 'Workspace Role (FR1)'}
              </div>
              <div className="grid grid-cols-3 p-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px]">
                {(['farmer', 'buyer', 'admin'] as WorkspaceRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setWorkspaceRole(r)}
                    className={`py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      workspaceRole === r ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    {r === 'farmer'
                      ? lang === 'te'
                        ? 'రైతు'
                        : 'Farmer'
                      : r === 'buyer'
                        ? lang === 'te'
                          ? 'కొనుగోలు'
                          : 'Buyer'
                        : lang === 'te'
                          ? 'అడ్మిన్'
                          : 'Admin'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-lg bg-stone-100 border border-stone-200 text-xs">
              <button
                type="button"
                onClick={() => handleLangToggle('en')}
                className={`py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  lang === 'en' ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleLangToggle('te')}
                className={`py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  lang === 'te' ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600'
                }`}
              >
                తెలుగు
              </button>
            </div>

            {user ? (
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F6F8F6] border border-stone-200">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-stone-900 truncate">{user.displayName || 'Farmer'}</div>
                  <div className="text-[10px] text-stone-500 truncate">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t(lang, 'signIn')}
              </button>
            )}
            <div className="text-[10px] text-stone-400 text-center">
              2 States · 22 Districts · {TOTAL_MANDI_COUNT} Yards · 14 Crops
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0 pb-20 lg:pb-8">
          {/* Compact Mobile Header (keeps sticky footprint well under 15%) */}
          <header className="lg:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Sprout className="w-5 h-5 text-[#0F5132] shrink-0" />
              <span className="font-display font-bold text-sm text-stone-900 truncate">{t(lang, 'brand')}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleLangToggle(lang === 'en' ? 'te' : 'en')}
                className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700"
              >
                {lang === 'en' ? 'తెలుగు' : 'EN'}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-1.5 rounded-lg border border-stone-300 text-stone-700"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-2.5 py-1 rounded-lg bg-[#0F5132] text-white text-xs font-semibold whitespace-nowrap"
                >
                  Sign In
                </button>
              )}
            </div>
          </header>

          {/* Global AP/Telangana Scope Selector Bar */}
          <div className="bg-white border-b border-stone-200 px-4 sm:px-6 lg:px-8 py-3.5 print:hidden">
            <div className="max-w-[1320px] mx-auto space-y-2.5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-500">{t(lang, 'state')}</span>
                  <select
                    value={stateName}
                    onChange={(e) => handleStateChange(e.target.value as StateName)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-900 focus:outline-none focus:border-[#0F5132]"
                  >
                    {STATES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {lang === 'te' ? `${s.labelTe} (${s.labelEn})` : s.labelEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-500">{t(lang, 'district')}</span>
                  <select
                    value={activeDistrict.name}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-900 focus:outline-none focus:border-[#0F5132]"
                  >
                    {districtsInState.map((d) => (
                      <option key={d.name} value={d.name}>
                        {lang === 'te' ? `${d.teluguName} (${d.name})` : d.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-500">{t(lang, 'mandi')}</span>
                  <select
                    value={mandi}
                    onChange={(e) => setMandi(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-900 focus:outline-none focus:border-[#0F5132]"
                  >
                    {activeDistrict.mandis.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-stone-500">{t(lang, 'commodity')}</span>
                  <div className="flex items-center gap-2">
                    <img
                      src={getCommodityImage(commodityId)}
                      alt={activeCommodity.name}
                      className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0 bg-stone-100"
                    />
                    <select
                      value={commodityId}
                      onChange={(e) => setCommodityId(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-semibold text-stone-900 focus:outline-none focus:border-[#0F5132]"
                    >
                      {COMMODITIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'te' ? `${c.teluguName} (${c.name})` : `${c.name} · ${c.teluguName}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F6F8F6] hover:bg-stone-100 border border-stone-200 text-stone-600 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-[#0F5132]" />
                  <span>
                    {lang === 'te'
                      ? 'యార్డులు, పంటలు, ML & టూల్స్ త్వరిత శోధన...'
                      : 'Quick Jump: 49 Yards, 14 Crops, ML & Arbitrage Map…'}
                  </span>
                  <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-white border border-stone-300 font-mono text-[10px] text-stone-500">
                    Ctrl K
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#0F5132]" />
                  {lang === 'te' ? 'PDF / ప్రింట్ రిపోర్ట్' : 'Print / Save PDF'}
                </button>
              </div>
            </div>
            {authError && (
              <div className="max-w-[1320px] mx-auto mt-2 text-xs text-rose-700">{authError}</div>
            )}
          </div>

          {/* Main Section Canvas */}
          <main id="main-content" className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-[1320px] mx-auto space-y-6">
              {/* Bilingual DPDP Act 2023 Data Privacy & Consent Notice */}
              {!dpdpConsentAt && (
                <div className="rounded-2xl bg-white border border-emerald-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" />
                    <div className="text-xs text-stone-700 leading-relaxed">
                      <span className="font-bold text-stone-900">
                        {lang === 'te'
                          ? 'DPDP చట్టం 2023 గోప్యతా సమ్మతి: '
                          : 'DPDP Act 2023 Data Privacy Consent: '}
                      </span>
                      {lang === 'te'
                        ? 'ఈ ప్లాట్‌ఫారమ్ అవసరమైన పంట, మండి మరియు మట్టి వివరాలను మాత్రమే సేకరిస్తుంది. ఆధార్ లేదా బ్యాంకు వివరాలు సేకరించబడవు. మీరు మీ సేవ్ చేసిన రికార్డులను ఎప్పుడైనా తొలగించవచ్చు.'
                        : 'We collect only essential crop, market, and soil advisory details. No Aadhaar or bank account details are collected, and you can delete your saved records at any time.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAcceptDpdp}
                    className="px-4 py-2 rounded-xl bg-[#0F5132] hover:bg-[#0B3D25] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {lang === 'te' ? 'సమ్మతించు (Accept)' : 'Accept & Continue'}
                  </button>
                </div>
              )}

              <Suspense
                fallback={
                  <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-xs text-stone-500">
                    Loading workspace module…
                  </div>
                }
              >
                <AnimatePresence mode="wait">
                {activeTab === 'overview' && (
                  <OverviewSection
                    key="overview"
                    lang={lang}
                    stateName={stateName}
                    district={activeDistrict}
                    mandi={mandi}
                    commodity={activeCommodity}
                    mergedRows={mergedRows}
                    fiveYear={fiveYear}
                    forecast15d={forecast15d}
                    dataLab={dataLab}
                    stateQuotes={stateQuotes}
                    liveWeather={liveWeather}
                    weatherLoading={liveWeatherLoading}
                    alerts={alerts}
                    isSignedIn={Boolean(user)}
                    onSignIn={handleSignIn}
                    onAddAlert={async (direction, targetPriceRsQ) => {
                      if (!uid) return;
                      await addPriceAlert(uid, {
                        state: stateName,
                        district: activeDistrict.name,
                        mandi,
                        commodityId,
                        direction,
                        targetPriceRsQ,
                      });
                    }}
                    onDismissAlert={async (id) => {
                      if (!uid) return;
                      await dismissPriceAlert(uid, id);
                    }}
                    onDeleteAlert={async (id) => {
                      if (!uid) return;
                      await deleteUserDoc(uid, 'alerts', id);
                    }}
                    onNavigateTab={(tab, mode) => {
                      setActiveTab(tab);
                      if (tab === 'market' && mode) setMarketMode(mode as MarketSubMode);
                      if (tab === 'ailab' && mode) setAiLabMode(mode as AiLabSubMode);
                    }}
                  />
                )}

                {activeTab === 'market' && (
                  <MarketSection
                    key="market"
                    lang={lang}
                    mode={marketMode}
                    onModeChange={setMarketMode}
                    stateName={stateName}
                    district={activeDistrict}
                    mandi={mandi}
                    commodity={activeCommodity}
                    mergedRows={mergedRows}
                    fiveYear={fiveYear}
                    stateQuotes={stateQuotes}
                    archiveWeather={archiveWeather}
                    archiveWeatherLoading={archiveWeatherLoading}
                    agmarknetSync={agmarknetSync}
                    agmarknetLoading={agmarknetLoading}
                    onSyncAgmarknet={handleSyncAgmarknet}
                    observations={observations}
                    isSignedIn={Boolean(user)}
                    onSignIn={handleSignIn}
                    onLogObservation={async (payload) => {
                      if (!uid) return;
                      await addMarketObservation(uid, {
                        ...payload,
                        state: stateName,
                        district: activeDistrict.name,
                        mandi,
                        commodityId,
                      });
                    }}
                    onDeleteObservation={async (id) => {
                      if (!uid) return;
                      await deleteUserDoc(uid, 'marketObservations', id);
                    }}
                    onAskGeminiWhy={(prompt) => {
                      setPendingGeminiPrompt(prompt);
                      setAiLabMode('chat');
                      setActiveTab('ailab');
                    }}
                    onSwitchYard={(st, dist, yard) => {
                      setStateName(st);
                      setDistrictName(dist);
                      setMandi(yard);
                      setAgmarknetOverlay([]);
                      setMarketMode('forecast');
                    }}
                  />
                )}

                {activeTab === 'bistudio' && (
                  <BiStudioSection
                    key="bistudio"
                    lang={lang}
                    onAskCopilot={(prompt: string, biSummary: BiExecutiveSummary) => {
                      setChatbotBiContext({
                        dailyTurnoverCrores: biSummary.totalTurnoverCrores,
                        weightedIndexRsQ: biSummary.weightedIndexPrice,
                        totalArrivalsTonnes: biSummary.totalArrivalsTonnes,
                        avgCagrPct: biSummary.avgCagrPct,
                        avgCvPct: biSummary.avgCvPct,
                        filteredYards: biSummary.totalFilteredYards,
                        topArbitrage: biSummary.topArbitrage,
                      });
                      setChatbotQueuedPrompt(prompt);
                      setChatbotOpen(true);
                    }}
                    onDrillToMandi={(st, dist, yard, commId) => {
                      setStateName(st);
                      setDistrictName(dist);
                      setMandi(yard);
                      setCommodityId(commId);
                      setMarketMode('forecast');
                      setActiveTab('market');
                    }}
                  />
                )}

                {activeTab === 'ailab' && (
                  <AiLabSection
                    key="ailab"
                    lang={lang}
                    mode={aiLabMode}
                    onModeChange={setAiLabMode}
                    stateName={stateName}
                    district={activeDistrict}
                    mandi={mandi}
                    commodity={activeCommodity}
                    mergedRows={mergedRows}
                    fiveYear={fiveYear}
                    dataLab={dataLab}
                    topCrops={topNextYearCrops}
                    liveWeather={liveWeather}
                    pendingPrompt={pendingGeminiPrompt}
                    onClearPendingPrompt={() => setPendingGeminiPrompt(null)}
                  />
                )}

                {activeTab === 'health' && (
                  <HealthSection
                    key="health"
                    lang={lang}
                    stateName={stateName}
                    district={activeDistrict}
                    commodity={activeCommodity}
                    soilReports={mergedSoilReports}
                    leafDiagnoses={serverLeafDiagnoses}
                    isSignedIn={Boolean(user) || canUseBackendFarmerPersistence}
                    onSignIn={handleSignIn}
                    onSaveSoilReport={async (report) => {
                      if (canUseBackendFarmerPersistence) {
                        const created = await apiCreateSoilReport({
                          district: report.district,
                          commodityId: report.commodityId,
                          nitrogen: report.nitrogen,
                          phosphorus: report.phosphorus,
                          potassium: report.potassium,
                          ph: report.ph,
                          ec: report.ec,
                          moisture: report.moisture,
                          organicCarbonPct: report.organicCarbonPct,
                          zincPpm: report.zincPpm,
                          ironPpm: report.ironPpm,
                          sulphurPpm: report.sulphurPpm,
                          testDate: report.testDate,
                          lastFertilizerNote: report.lastFertilizerNote,
                          irrigationPattern: report.irrigationPattern,
                          summaryNote: report.summaryNote,
                        });
                        setServerSoilReports((prev) => [created, ...prev]);
                      }
                      if (uid) {
                        await addSoilReport(uid, {
                          district: report.district,
                          commodityId: report.commodityId,
                          testDate: report.testDate,
                          nitrogen: report.nitrogen,
                          phosphorus: report.phosphorus,
                          potassium: report.potassium,
                          ph: report.ph,
                          ec: report.ec,
                          moisture: report.moisture,
                          summaryNote: report.summaryNote,
                        });
                      }
                    }}
                    onDeleteSoilReport={async (id) => {
                      if (id.startsWith('srv_')) return;
                      if (!uid) return;
                      await deleteUserDoc(uid, 'soilReports', id);
                    }}
                    onSaveLeafDiagnosis={async (diag) => {
                      if (!canUseBackendFarmerPersistence) return;
                      const created = await apiCreateLeafDiagnosis(diag);
                      setServerLeafDiagnoses((prev) => [created, ...prev]);
                    }}
                  />
                )}

                {activeTab === 'sell' && (
                  <SellSection
                    key="sell"
                    lang={lang}
                    role={workspaceRole}
                    onRoleChange={setWorkspaceRole}
                    stateName={stateName}
                    district={activeDistrict}
                    mandi={mandi}
                    commodity={activeCommodity}
                    latestPrice={latestPrice}
                    fiveYear={fiveYear}
                    listings={mergedListings}
                    insuranceDrafts={mergedInsuranceDrafts}
                    isSignedIn={Boolean(user) || canUseBackendFarmerPersistence}
                    onSignIn={handleSignIn}
                    onCreateListing={async (input) => {
                      if (canUseBackendFarmerPersistence) {
                        const created = await apiCreateFarmerListing({
                          commodityId: input.commodityId,
                          variety: input.grade,
                          district: input.district,
                          mandi: input.mandi,
                          quantityQuintals: input.quantityQuintals,
                          expectedPriceRsQ: input.askingPriceRsQ,
                        });
                        setServerListings((prev) => [created, ...prev]);
                      }
                      if (uid) {
                        await addProduceListing(uid, input);
                      }
                    }}
                    onCloseListing={async (id, status) => {
                      if (id.startsWith('srv_') && canUseBackendFarmerPersistence) {
                        const rawId = id.slice(4);
                        const updated = await apiUpdateFarmerListing(rawId, { status });
                        setServerListings((prev) =>
                          prev.map((item) => (item.id === rawId ? updated : item))
                        );
                        return;
                      }
                      if (!uid) return;
                      await closeProduceListing(uid, id, status);
                    }}
                    onDeleteListing={async (id) => {
                      if (id.startsWith('srv_') && canUseBackendFarmerPersistence) {
                        const rawId = id.slice(4);
                        const updated = await apiUpdateFarmerListing(rawId, { status: 'closed' });
                        setServerListings((prev) =>
                          prev.map((item) => (item.id === rawId ? updated : item))
                        );
                        return;
                      }
                      if (!uid) return;
                      await deleteUserDoc(uid, 'listings', id);
                    }}
                    onCreateInsuranceDraft={async (input) => {
                      if (canUseBackendFarmerPersistence) {
                        const areaHectares = Math.max(0.05, Number((input.areaAcres * 0.404686).toFixed(3)));
                        const sumInsuredPerHa = Math.round(input.sumInsuredRs / areaHectares);
                        const season =
                          input.season === 'Rabi'
                            ? 'Rabi'
                            : input.season === 'Kharif'
                              ? 'Kharif'
                              : 'Commercial/Horticultural';
                        const res = await apiCreateInsuranceDraft({
                          farmerName: input.farmerName || roleSessionUser?.name || 'Farmer',
                          state: input.state,
                          district: input.district,
                          cropName: input.commodityId,
                          season,
                          areaHectares,
                          sumInsuredPerHa,
                        });
                        setServerInsuranceDrafts((prev) => [res.draft, ...prev]);
                      }
                      if (uid) {
                        await addInsuranceDraft(uid, input);
                      }
                    }}
                    onDeleteInsuranceDraft={async (id) => {
                      if (id.startsWith('srv_')) return;
                      if (!uid) return;
                      await deleteUserDoc(uid, 'insuranceDrafts', id);
                    }}
                  />
                )}

                {activeTab === 'procurement' && (
                  <ProcurementSection
                    key="procurement"
                    lang={lang}
                    workspaceRole={workspaceRole}
                    onAskAiPrompt={(prompt) => {
                      setChatbotQueuedPrompt(prompt);
                      setChatbotOpen(true);
                    }}
                  />
                )}

                {activeTab === 'security' && (
                  <SecurityLabSection
                    key="security"
                    lang={lang}
                    stateName={stateName}
                    district={activeDistrict}
                    mandi={mandi}
                    commodity={activeCommodity}
                    mergedRows={mergedRows}
                    autoLockEnabled={autoLockEnabled}
                    onToggleAutoLock={setAutoLockEnabled}
                    bootAudit={bootAudit}
                    bootScanning={bootScanning}
                    onRunBootScan={triggerBootAudit}
                    onTriggerLockdown={(incident) => setActiveLockIncident(incident)}
                    incidentHistory={incidentHistory}
                  />
                )}
                </AnimatePresence>
              </Suspense>

              {/* Quiet Honest Disclaimer Footer */}
              <footer className="pt-4 border-t border-stone-200 text-[11px] text-stone-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>{t(lang, 'honestDisclaimer')}</span>
                <span className="shrink-0 font-mono">Andhra Pradesh &amp; Telangana · AgriMarket AI</span>
              </footer>
            </div>
          </main>
        </div>

        {/* Mobile Bottom Navigation (8 Tabs, Compact Scrollable Height) */}
        <nav aria-label="Mobile navigation" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 flex items-center overflow-x-auto px-1 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 min-w-[60px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-lg text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#0F5132]' : 'text-stone-500'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{item.mobileLabel || item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Global Always-On Streaming Bilingual AI Chatbot Drawer */}
        <GlobalAiChatbot
          lang={lang}
          isOpen={chatbotOpen}
          onToggleOpen={setChatbotOpen}
          contextSummaryLabel={`${mandi} · ${activeCommodity.name} · ₹${latestPrice.toLocaleString('en-IN')}/q`}
          marketContext={globalCopilotContext}
          queuedPrompt={chatbotQueuedPrompt}
          onClearQueuedPrompt={() => setChatbotQueuedPrompt(null)}
        />

        {/* Quick Command Palette Modal (Ctrl+K) */}
        <QuickCommandModal
          open={commandOpen}
          lang={lang}
          onClose={() => setCommandOpen(false)}
          onExecute={handleQuickCommand}
        />

        {/* Full-App Containment Lockdown Gate (triggers on detected cyber attack, unlocks after resolution) */}
        {activeLockIncident && (
          <SecurityLockdownOverlay
            lang={lang}
            incident={activeLockIncident}
            mergedRows={mergedRows}
            onResolvedUnlock={(resolved) => {
              setIncidentHistory((prev) => [resolved, ...prev].slice(0, 25));
              setActiveLockIncident(null);
              triggerBootAudit();
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AgriMarketApp />
    </ErrorBoundary>
  );
}
