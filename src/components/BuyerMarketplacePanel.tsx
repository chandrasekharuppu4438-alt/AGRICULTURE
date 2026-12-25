import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Check,
  Handshake,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { CommodityInfo, DISTRICTS, DistrictInfo, StateName } from '../data/masterData';
import { Lang } from '../data/i18n';
import { ProduceListingDoc } from '../lib/firestoreRepo';
import {
  ApiAuthUser,
  ServerBuyerAccount,
  ServerBuyerRequirement,
  ServerMarketplaceOffer,
  apiAdminVerifyBuyer,
  apiClaimAdmin,
  apiCreateMarketplaceOffer,
  apiGetAdminStatus,
  apiLoginAdmin,
  apiLoginRoleUser,
  apiLogoutRoleUser,
  apiPostBuyerRequirement,
  apiRefreshRoleSession,
  apiRegisterBuyerCompany,
  apiRegisterRoleUser,
  apiUpdateMarketplaceOffer,
  fetchMarketplaceState,
  getRoleSessionUser,
  subscribeRoleSession,
} from '../lib/liveApi';

export type WorkspaceRole = 'farmer' | 'buyer' | 'admin';

interface BuyerMarketplacePanelProps {
  lang: Lang;
  role: WorkspaceRole;
  onRoleChange: (role: WorkspaceRole) => void;
  stateName: StateName;
  district: DistrictInfo;
  commodity: CommodityInfo;
  latestPrice: number;
  farmerListings: ProduceListingDoc[];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.22);
}

export const BuyerMarketplacePanel: React.FC<BuyerMarketplacePanelProps> = ({
  lang,
  role,
  onRoleChange,
  stateName,
  district,
  commodity,
  latestPrice,
  farmerListings,
}) => {
  // Server-backed marketplace state (starts EMPTY — zero fabricated verified companies)
  const [buyers, setBuyers] = useState<ServerBuyerAccount[]>([]);
  const [requirements, setRequirements] = useState<ServerBuyerRequirement[]>([]);
  const [offers, setOffers] = useState<ServerMarketplaceOffer[]>([]);
  const [auditLogs, setAuditLogs] = useState<string[]>([]);
  const [loadingState, setLoadingState] = useState(false);

  // In-memory Role Session (Token held in liveApi.ts memory only — never localStorage)
  const [sessionUser, setSessionUser] = useState<ApiAuthUser | null>(() => getRoleSessionUser());
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [adminStatus, setAdminStatus] = useState<{ adminConfigured: boolean; viaEnv: boolean }>({
    adminConfigured: false,
    viaEnv: false,
  });

  // Inline Auth form state
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConsent, setAuthConsent] = useState(true);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminName, setAdminName] = useState('Marketplace Admin');
  const [authBusy, setAuthBusy] = useState(false);

  // Buyer Company & Requirement form state
  const [newCompany, setNewCompany] = useState('');
  const [newGst, setNewGst] = useState('');
  const [newContact, setNewContact] = useState('');
  const [activeBuyerId, setActiveBuyerId] = useState<string>('');
  const [reqQty, setReqQty] = useState(40);
  const [reqPrice, setReqPrice] = useState(Math.round(latestPrice * 1.05));
  const [buyerActionMsg, setBuyerActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refreshMarketplace = useCallback(async () => {
    setLoadingState(true);
    try {
      const [mState, aStatus] = await Promise.all([fetchMarketplaceState(), apiGetAdminStatus()]);
      setBuyers(mState.buyers);
      setRequirements(mState.requirements);
      setOffers(mState.offers);
      setAuditLogs(mState.auditLogs);
      setAdminStatus(aStatus);
      setActiveBuyerId((prev) => {
        if (prev && mState.buyers.some((b) => b.id === prev)) return prev;
        return mState.buyers[0]?.id || '';
      });
    } catch {
      // Keep current state on transient error
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void refreshMarketplace();
  }, [refreshMarketplace]);

  useEffect(() => {
    return subscribeRoleSession((nextUser) => {
      setSessionUser(nextUser);
    });
  }, []);

  // Proactively rotate active Bearer token every 45 minutes before the 2-hour expiry
  useEffect(() => {
    if (!sessionUser) return;
    const timer = window.setInterval(() => {
      void apiRefreshRoleSession().catch(() => {
        // Session cleared automatically on 401
      });
    }, 45 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [sessionUser]);

  useEffect(() => {
    setReqPrice(Math.round(latestPrice * 1.05));
  }, [latestPrice]);

  const ownBuyers = useMemo(
    () => (sessionUser?.role === 'buyer' ? buyers.filter((b) => b.ownerUserId === sessionUser.id) : []),
    [buyers, sessionUser]
  );

  const activeBuyer = ownBuyers.find((b) => b.id === activeBuyerId) || ownBuyers[0] || null;
  const farmerLotQty = farmerListings[0]?.quantityQuintals ?? 40;

  // Ch 15.1 Weighted Match Score: 0.4*price + 0.3*distance + 0.2*quantityFit + 0.1*buyerHistory
  const rankedMatches = useMemo(() => {
    return requirements
      .map((req) => {
        const buyer = buyers.find((b) => b.id === req.buyerId);
        if (!buyer || !buyer.verified) return null;
        const bDist = DISTRICTS.find((d) => d.name === req.district) || district;
        const distKm = haversineKm(district.lat, district.lon, bDist.lat, bDist.lon);

        const priceRatio = Math.min(1, Math.max(0, (req.offeredPriceRsQ / Math.max(1, latestPrice) - 0.9) / 0.22));
        const distScore = Math.max(0, 1 - distKm / 550);
        const qtyFit = Math.min(1, farmerLotQty / Math.max(1, req.neededQtyQuintals));
        const historyScore = buyer.reliabilityScore;
        const matchScore = Math.round(
          (0.4 * priceRatio + 0.3 * distScore + 0.2 * qtyFit + 0.1 * historyScore) * 100
        );

        return { req, buyer, distKm, matchScore };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.matchScore - a.matchScore);
  }, [requirements, buyers, district, latestPrice, farmerLotQty]);

  const handleRoleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setBuyerActionMsg(null);
    try {
      if (role === 'admin') {
        const res = adminStatus.adminConfigured
          ? await apiLoginAdmin(adminPasscode)
          : await apiClaimAdmin({ name: adminName, passcode: adminPasscode });
        setSessionUser(res.user);
        setAdminPasscode('');
        setBuyerActionMsg({
          ok: true,
          text: adminStatus.adminConfigured
            ? `Signed in as Admin (${res.user.name}). Server-verified admin session active in memory.`
            : `First-run Admin claimed by ${res.user.name}. You can now verify registered industry buyers.`,
        });
      } else if (authMode === 'register') {
        const res = await apiRegisterRoleUser({
          name: authName,
          phone: authPhone,
          password: authPassword,
          role,
          consentAccepted: authConsent,
        });
        setSessionUser(res.user);
        setAuthPassword('');
        setBuyerActionMsg({
          ok: true,
          text: `Registered & signed in as ${res.user.role.toUpperCase()} (${res.user.name}, ${res.user.phone}).`,
        });
      } else {
        const res = await apiLoginRoleUser({ phone: authPhone, password: authPassword });
        setSessionUser(res.user);
        onRoleChange(res.user.role);
        setAuthPassword('');
        setBuyerActionMsg({
          ok: true,
          text: `Signed in as ${res.user.role.toUpperCase()} (${res.user.name}).`,
        });
      }
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await apiLogoutRoleUser();
    setSessionUser(null);
    setBuyerActionMsg({ ok: true, text: 'Signed out. In-memory session token revoked.' });
    await refreshMarketplace();
  };

  const handleRefreshSession = async () => {
    setRefreshingSession(true);
    setBuyerActionMsg(null);
    try {
      const res = await apiRefreshRoleSession();
      setSessionUser(res.user);
      setBuyerActionMsg({
        ok: true,
        text: `Session token rotated for ${res.user.name} (${res.user.role.toUpperCase()}); previous token jti revoked on server.`,
      });
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Session refresh failed. Please sign in again.',
      });
    } finally {
      setRefreshingSession(false);
    }
  };

  const handleRegisterBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyerActionMsg(null);
    try {
      const created = await apiRegisterBuyerCompany({
        companyName: newCompany,
        licenceOrGst: newGst,
        state: stateName,
        district: district.name,
        contactLabel: newContact,
      });
      setNewCompany('');
      setNewGst('');
      setNewContact('');
      setActiveBuyerId(created.id);
      setBuyerActionMsg({
        ok: true,
        text: `Registered "${created.companyName}" as UNVERIFIED. Switch to Admin Verify to approve GST/Licence before posting requirements.`,
      });
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Buyer registration failed.',
      });
    }
  };

  const handlePostRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyerActionMsg(null);
    if (!activeBuyer) {
      setBuyerActionMsg({ ok: false, text: 'Register your buyer company profile first.' });
      return;
    }
    try {
      const req = await apiPostBuyerRequirement({
        buyerId: activeBuyer.id,
        commodityId: commodity.id,
        neededQtyQuintals: Math.max(1, reqQty),
        offeredPriceRsQ: Math.max(100, reqPrice),
        grade: 'Grade A',
        validTill: '2027-02-01',
      });
      setBuyerActionMsg({
        ok: true,
        text: `Published verified requirement: ${req.neededQtyQuintals} q of ${commodity.name} @ ₹${req.offeredPriceRsQ.toLocaleString('en-IN')}/q.`,
      });
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Requirement rejected by server.',
      });
    }
  };

  const handleSendOffer = async (buyer: ServerBuyerAccount, offeredPriceRsQ: number, qty: number) => {
    setBuyerActionMsg(null);
    try {
      await apiCreateMarketplaceOffer({
        buyerId: buyer.id,
        listingLabel: `${commodity.name} · ${district.name} (${qty} q)`,
        offeredPriceRsQ,
        quantityQuintals: qty,
      });
      setBuyerActionMsg({
        ok: true,
        text: `Offer recorded with ${buyer.companyName} @ ₹${offeredPriceRsQ.toLocaleString('en-IN')}/q. Farmer must accept to unlock buyer contact details.`,
      });
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Offer submission failed (sign in as Farmer or Buyer first).',
      });
    }
  };

  const handleRespondOffer = async (
    offerId: string,
    payload: { status?: 'accepted' | 'declined'; deliveryStatus?: string; paymentStatus?: string }
  ) => {
    setBuyerActionMsg(null);
    try {
      const res = await apiUpdateMarketplaceOffer(offerId, payload);
      setBuyerActionMsg({
        ok: true,
        text:
          payload.status === 'accepted'
            ? `Offer accepted! Contact unlocked: ${res.unlockedContact || 'Verified buyer desk'}.`
            : payload.status === 'declined'
              ? 'Offer declined.'
              : `Updated transaction log (${res.offer.deliveryStatus} · ${res.offer.paymentStatus}).`,
      });
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to update offer.',
      });
    }
  };

  const handleAdminVerify = async (buyerId: string, approve: boolean) => {
    setBuyerActionMsg(null);
    try {
      await apiAdminVerifyBuyer(buyerId, approve);
      setBuyerActionMsg({
        ok: true,
        text: approve ? 'Buyer verified by Admin and audit-logged.' : 'Buyer verification revoked and audit-logged.',
      });
      await refreshMarketplace();
    } catch (err) {
      setBuyerActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Admin verification failed (requires Admin session).',
      });
    }
  };

  const needsRoleSession = !sessionUser || sessionUser.role !== role;

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
            <Handshake className="w-4 h-4 text-[#0F5132]" />
            {lang === 'te'
              ? 'ధృవీకరించబడిన పరిశ్రమ కొనుగోలుదారుల మార్కెట్ & ఆఫర్ ఫ్లో (రైతు · బయ్యర్ · అడ్మిన్)'
              : 'Verified Farmer-to-Industry Marketplace, Server RBAC & Admin Verification'}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Real Express RBAC: zero pre-seeded fake buyers. Register a buyer, verify GST/APMC licence as Admin, post requirements, and unlock contacts only after farmer acceptance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-stone-100 border border-stone-200 text-xs">
            {([
              { id: 'farmer', label: 'Farmer View' },
              { id: 'buyer', label: 'Industry Buyer' },
              { id: 'admin', label: 'Admin Verify' },
            ] as const).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onRoleChange(r.id)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                  role === r.id ? 'bg-white text-[#0F5132] shadow-xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void refreshMarketplace()}
            disabled={loadingState}
            className="p-2 rounded-lg border border-stone-200 hover:bg-stone-50 text-stone-600 cursor-pointer"
            title="Refresh marketplace state"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingState ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Inline Server-Side Role Session Bar (Token kept strictly in memory) */}
      <div className="rounded-xl border border-stone-200 bg-[#F6F8F6] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-stone-900">
            <KeyRound className="w-4 h-4 text-[#0F5132]" />
            {sessionUser ? (
              <span>
                Active Server Session: <strong className="text-[#0F5132]">{sessionUser.name}</strong> ({sessionUser.role.toUpperCase()}) · Token in memory only
              </span>
            ) : (
              <span>
                Marketplace Role Session Required ({role.toUpperCase()}) — Server enforces role permissions &amp; scrypt password hashing
              </span>
            )}
          </div>
          {sessionUser && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={refreshingSession}
                onClick={() => void handleRefreshSession()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-[#0F5132] font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingSession ? 'animate-spin' : ''}`} />
                {refreshingSession ? 'Rotating…' : 'Refresh Session'}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Switch / Sign Out
              </button>
            </div>
          )}
        </div>

        {needsRoleSession && (
          <form onSubmit={handleRoleAuthSubmit} className="space-y-2.5 pt-2 border-t border-stone-200/80">
            {role === 'admin' ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                {!adminStatus.adminConfigured && (
                  <label className="sm:col-span-4 space-y-1">
                    <span className="text-stone-600">First-Run Admin Name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
                    />
                  </label>
                )}
                <label className={`${adminStatus.adminConfigured ? 'sm:col-span-8' : 'sm:col-span-5'} space-y-1`}>
                  <span className="text-stone-600">
                    {adminStatus.adminConfigured
                      ? 'Admin Passcode (verified server-side)'
                      : 'Create First-Run Admin Passcode (min 8 chars)'}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Enter 8+ character admin passcode"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono"
                  />
                </label>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="sm:col-span-3 py-2 px-3 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {authBusy
                    ? 'Verifying…'
                    : adminStatus.adminConfigured
                      ? 'Sign In as Admin'
                      : 'Claim Admin Role'}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`font-semibold cursor-pointer ${authMode === 'register' ? 'text-[#0F5132] underline' : 'text-stone-500'}`}
                  >
                    New {role === 'farmer' ? 'Farmer' : 'Buyer'} Registration
                  </button>
                  <span className="text-stone-300">|</span>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`font-semibold cursor-pointer ${authMode === 'login' ? 'text-[#0F5132] underline' : 'text-stone-500'}`}
                  >
                    Existing Account Sign In
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  {authMode === 'register' && (
                    <label className="sm:col-span-3 space-y-1">
                      <span className="text-stone-600">Full Name</span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder={role === 'farmer' ? 'Rama Rao' : 'Procurement Lead'}
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
                      />
                    </label>
                  )}
                  <label className={`${authMode === 'register' ? 'sm:col-span-3' : 'sm:col-span-4'} space-y-1`}>
                    <span className="text-stone-600">Indian Mobile (10 digits)</span>
                    <input
                      type="tel"
                      required
                      pattern="[6-9][0-9]{9}"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="9848012345"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono"
                    />
                  </label>
                  <label className={`${authMode === 'register' ? 'sm:col-span-3' : 'sm:col-span-5'} space-y-1`}>
                    <span className="text-stone-600">Password (min 8 chars)</span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      maxLength={72}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="sm:col-span-3 py-2 px-3 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {authBusy
                      ? 'Working…'
                      : authMode === 'register'
                        ? `Register as ${role === 'farmer' ? 'Farmer' : 'Buyer'}`
                        : 'Sign In'}
                  </button>
                </div>

                {authMode === 'register' && (
                  <label className="flex items-center gap-2 text-[11px] text-stone-600">
                    <input
                      type="checkbox"
                      checked={authConsent}
                      onChange={(e) => setAuthConsent(e.target.checked)}
                      required
                    />
                    I consent under DPDP Act 2023 to store my name &amp; phone strictly for marketplace matching (no Aadhaar/bank details collected).
                  </label>
                )}
              </div>
            )}
          </form>
        )}
      </div>

      {buyerActionMsg && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            buyerActionMsg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {buyerActionMsg.text}
        </div>
      )}

      {/* FARMER VIEW: Ranked Verified Buyer Matches + Incoming Offers */}
      {role === 'farmer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-stone-700">
              Verified Industry Buyer Matches for {commodity.name} ({district.name})
            </div>
            {rankedMatches.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAFBF9] border border-stone-200 text-xs text-stone-600 space-y-1.5">
                <div className="font-semibold text-stone-900">No verified industry buyer requirements published yet.</div>
                <p>
                  To maintain strict marketplace authenticity, no fictional companies or contacts are pre-seeded. To test the live workflow:
                  (1) Switch to <strong>Industry Buyer</strong>, register your company, (2) switch to <strong>Admin Verify</strong> to verify the GST/APMC licence, and (3) publish a verified requirement.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {rankedMatches.map(({ req, buyer, distKm, matchScore }) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-stone-900">
                        <BadgeCheck className="w-4 h-4 text-[#0F5132] shrink-0" />
                        <span>{buyer.companyName}</span>
                      </div>
                      <div className="text-[11px] text-stone-600 font-mono">
                        Offer ₹{req.offeredPriceRsQ.toLocaleString('en-IN')}/q · Need {req.neededQtyQuintals} q · ~{distKm} km ({req.district})
                      </div>
                      <div className="text-[10px] text-stone-500">
                        Licence: {buyer.licenceOrGst} · Verified {buyer.verifiedAt} · {buyer.contactLabel}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-[10px] text-stone-500">Match Score</div>
                        <div className="text-base font-bold text-[#0F5132] tabular-nums">{matchScore}/100</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSendOffer(buyer, req.offeredPriceRsQ, Math.min(farmerLotQty, req.neededQtyQuintals))}
                        className="px-3 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold cursor-pointer"
                      >
                        Request Offer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-semibold text-stone-700">
              Active Offers &amp; Delivery/Payment Tracking
            </div>
            {offers.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F6F8F6] border border-stone-200 text-xs text-stone-500">
                No active offers yet. Once a verified buyer posts a requirement, request or receive an offer here. Contacts unlock only after you click Accept.
              </div>
            ) : (
              <div className="space-y-2.5">
                {offers.map((off) => {
                  const buyerObj = buyers.find((b) => b.id === off.buyerId);
                  return (
                    <div
                      key={off.id}
                      className="p-3.5 rounded-xl border border-stone-200 bg-[#FAFBF9] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-stone-900">{off.buyerCompany}</span>
                        <span className="font-mono font-bold text-[#0F5132]">
                          ₹{off.offeredPriceRsQ.toLocaleString('en-IN')}/q
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-600">
                        {off.listingLabel} · Status: <strong>{off.status.toUpperCase()}</strong>
                      </div>
                      {off.status === 'pending' ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleRespondOffer(off.id, { status: 'accepted' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept &amp; Unlock Contact
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespondOffer(off.id, { status: 'declined' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 font-semibold cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" /> Decline
                          </button>
                        </div>
                      ) : off.status === 'accepted' ? (
                        <div className="space-y-2">
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950">
                            <strong>Unlocked Contact:</strong> {buyerObj?.contactLabel} ({buyerObj?.licenceOrGst})
                            <div className="mt-1 font-mono text-[10px]">
                              Delivery: {off.deliveryStatus} · Payment: {off.paymentStatus}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRespondOffer(off.id, { deliveryStatus: 'Delivered to Buyer' })}
                              className="px-2.5 py-1 rounded border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Delivered
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRespondOffer(off.id, { paymentStatus: 'Paid & Settled' })}
                              className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 text-[#0F5132] text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Payment Received
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BUYER VIEW: Register Company + Post Crop Requirement / Send Offer */}
      {role === 'buyer' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <form onSubmit={handleRegisterBuyer} className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 space-y-3">
            <div className="font-bold text-stone-900 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#0F5132]" />
              1. Register Industry Buyer Profile (Starts Unverified)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                minLength={3}
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company / Mill / FPO Legal Name"
                className="rounded-lg border border-stone-300 bg-white px-3 py-2"
              />
              <input
                type="text"
                required
                minLength={5}
                value={newGst}
                onChange={(e) => setNewGst(e.target.value)}
                placeholder="GSTIN or APMC Licence No."
                className="rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono"
              />
              <input
                type="text"
                required
                minLength={5}
                value={newContact}
                onChange={(e) => setNewContact(e.target.value)}
                placeholder="Verified Desk Phone / Official Email (hidden until offer accepted)"
                className="sm:col-span-2 rounded-lg border border-stone-300 bg-white px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={sessionUser?.role !== 'buyer'}
              className="px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-45 text-white font-semibold cursor-pointer"
            >
              Submit Company for Admin Verification
            </button>
          </form>

          <form onSubmit={handlePostRequirement} className="rounded-xl border border-stone-200 bg-[#FAFBF9] p-4 space-y-3">
            <div className="font-bold text-stone-900 flex items-center justify-between gap-2">
              <span>2. Post Buyer Crop Requirement</span>
              <span
                className={`font-mono text-[10px] font-bold ${
                  activeBuyer?.verified ? 'text-[#0F5132]' : 'text-rose-700'
                }`}
              >
                {activeBuyer
                  ? activeBuyer.verified
                    ? 'VERIFIED BUYER'
                    : 'UNVERIFIED (SERVER BLOCKS POSTING)'
                  : 'NO COMPANY PROFILE YET'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="col-span-2 space-y-1">
                <span className="text-stone-500">Your Registered Buyer Profile</span>
                <select
                  value={activeBuyer?.id || ''}
                  onChange={(e) => setActiveBuyerId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-semibold"
                >
                  {ownBuyers.length === 0 ? (
                    <option value="">Sign in as Buyer &amp; register company on the left</option>
                  ) : (
                    ownBuyers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.companyName} — {b.verified ? 'Verified' : 'Unverified'}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-stone-500">Needed Qty (q)</span>
                <input
                  type="number"
                  min={1}
                  value={reqQty}
                  onChange={(e) => setReqQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-stone-500">Offer Price (₹/q)</span>
                <input
                  type="number"
                  min={100}
                  value={reqPrice}
                  onChange={(e) => setReqPrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-mono tabular-nums"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!activeBuyer || sessionUser?.role !== 'buyer'}
                className="px-4 py-2 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-45 text-white font-semibold cursor-pointer"
              >
                Publish Requirement for {commodity.name}
              </button>
              <button
                type="button"
                disabled={!activeBuyer || sessionUser?.role !== 'buyer'}
                onClick={() => activeBuyer && handleSendOffer(activeBuyer, reqPrice, reqQty)}
                className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-45 text-stone-800 font-semibold cursor-pointer"
              >
                Send Direct Offer to Farmer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADMIN VIEW: Buyer Verification Queue & Audit Trail (FR5) */}
      {role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-8 space-y-2.5">
            <div className="font-semibold text-stone-700 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#0F5132]" />
              Admin Buyer Verification Queue (Server Enforces Admin Role · HTTP 403 for Non-Admins)
            </div>
            {buyers.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAFBF9] border border-stone-200 text-stone-500">
                No buyer companies registered yet. Switch to <strong>Industry Buyer</strong> to register a company for verification.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                {buyers.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-stone-900 flex items-center gap-1.5">
                        {b.verified ? (
                          <ShieldCheck className="w-4 h-4 text-[#0F5132]" />
                        ) : (
                          <Lock className="w-4 h-4 text-amber-700" />
                        )}
                        {b.companyName}
                      </div>
                      <div className="text-[11px] text-stone-600 font-mono">
                        {b.licenceOrGst} · {b.district}, {b.state}
                      </div>
                      <div className="text-[10px] text-stone-500">
                        Contact: {b.contactLabel} · {b.verified ? `Verified on ${b.verifiedAt}` : 'Pending Admin Review — Blocked from posting'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!b.verified ? (
                        <button
                          type="button"
                          disabled={sessionUser?.role !== 'admin'}
                          onClick={() => handleAdminVerify(b.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-45 text-white font-semibold cursor-pointer"
                        >
                          Approve &amp; Verify
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={sessionUser?.role !== 'admin'}
                          onClick={() => handleAdminVerify(b.id, false)}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 disabled:opacity-45 font-semibold cursor-pointer"
                        >
                          Revoke Verification
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-2.5">
            <div className="font-semibold text-stone-700">Server Verification Audit Log</div>
            <div className="rounded-xl bg-[#F6F8F6] border border-stone-200 p-3.5 space-y-2 font-mono text-[11px] text-stone-700 max-h-56 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <div className="text-stone-500 font-sans">No verification actions logged yet.</div>
              ) : (
                auditLogs.map((entry, idx) => (
                  <div key={idx} className="pb-1.5 border-b border-stone-200/70 last:border-b-0">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
