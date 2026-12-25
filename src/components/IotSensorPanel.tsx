import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Cpu,
  Droplets,
  KeyRound,
  RefreshCw,
  Send,
  ShieldOff,
  Thermometer,
} from 'lucide-react';
import { CommodityInfo, DistrictInfo } from '../data/masterData';
import { Lang } from '../data/i18n';
import {
  ApiAuthUser,
  IotDeviceCredentials,
  IotDeviceSummary,
  IotReading,
  fetchIotDevices,
  fetchIotReadings,
  getRoleSessionUser,
  postIotReading,
  registerIotDevice,
  revokeIotDevice,
  subscribeRoleSession,
} from '../lib/liveApi';

interface IotSensorPanelProps {
  lang: Lang;
  district: DistrictInfo;
  commodity: CommodityInfo;
  latestReading: IotReading | null;
  onNewReading: (reading: IotReading) => void;
}

export const IotSensorPanel: React.FC<IotSensorPanelProps> = ({
  lang,
  district,
  commodity,
  latestReading,
  onNewReading,
}) => {
  const [roleUser, setRoleUser] = useState<ApiAuthUser | null>(() => getRoleSessionUser());
  const [device, setDevice] = useState<IotDeviceCredentials | null>(null);
  const [savedDevices, setSavedDevices] = useState<IotDeviceSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [sending, setSending] = useState(false);
  const [readings, setReadings] = useState<IotReading[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSketch, setShowSketch] = useState(false);
  const [copiedSketch, setCopiedSketch] = useState(false);

  const [revoking, setRevoking] = useState(false);

  // Field node simulated reading inputs (strict physical bounds validated on server)
  const [moisture, setMoisture] = useState<number>(48);
  const [temp, setTemp] = useState<number>(31.4);
  const [humidity, setHumidity] = useState<number>(64);
  const [ph, setPh] = useState<number>(6.7);

  const syncPersistedIot = useCallback(async () => {
    const active = getRoleSessionUser();
    if (!active || (active.role !== 'farmer' && active.role !== 'admin')) {
      setSavedDevices([]);
      setReadings([]);
      return;
    }
    setLoadingSaved(true);
    try {
      const [devs, recs] = await Promise.all([fetchIotDevices(), fetchIotReadings()]);
      setSavedDevices(devs);
      setReadings(recs);
      if (recs[0]) {
        onNewReading(recs[0]);
      }
    } catch {
      // Keep current state if session expired
    } finally {
      setLoadingSaved(false);
    }
  }, [onNewReading]);

  useEffect(() => {
    void syncPersistedIot();
    return subscribeRoleSession((nextUser) => {
      setRoleUser(nextUser);
      void syncPersistedIot();
    });
  }, [syncPersistedIot]);

  const handleProvision = async () => {
    setProvisioning(true);
    setStatusMsg(null);
    try {
      const creds = await registerIotDevice(`ESP32-${district.name}-Field1`, district.name);
      setDevice(creds);
      setStatusMsg({
        ok: true,
        text: `Provisioned ESP32 node ${creds.deviceId.slice(0, 10)}… (scrypt device key hash persisted on server).`,
      });
      await syncPersistedIot();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Provisioning failed.';
      setStatusMsg({
        ok: false,
        text: rawMsg.includes('Sign in') || rawMsg.includes('Login') || rawMsg.includes('Forbidden')
          ? `${rawMsg} Open the Direct Sell & Marketplace tab to sign in as a Farmer or Admin first.`
          : rawMsg,
      });
    } finally {
      setProvisioning(false);
    }
  };

  const handleRevokeDevice = async (targetDeviceId?: string) => {
    const idToRevoke = targetDeviceId || device?.deviceId;
    if (!idToRevoke) return;
    setRevoking(true);
    setStatusMsg(null);
    try {
      await revokeIotDevice(idToRevoke);
      setStatusMsg({
        ok: true,
        text: `Device ${idToRevoke.slice(0, 10)}… revoked. Subsequent telemetry packets with its key will be rejected with HTTP 401.`,
      });
      await syncPersistedIot();
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Revocation failed.' });
    } finally {
      setRevoking(false);
    }
  };

  const handlePushReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device) return;
    setSending(true);
    setStatusMsg(null);
    try {
      const res = await postIotReading(device.deviceId, device.deviceKey, {
        moisture,
        temp,
        humidity,
        ph,
      });
      if (res.status === 201 && res.reading) {
        setReadings((prev) => [res.reading!, ...prev].slice(0, 8));
        onNewReading(res.reading);
        setStatusMsg({
          ok: true,
          text: `HTTP 201 · Signed reading stored (${res.reading.moisture}% moisture, ${res.reading.temp}°C, pH ${res.reading.ph ?? '—'}).`,
        });
      } else {
        setStatusMsg({ ok: false, text: `HTTP ${res.status} · ${res.error || 'Rejected by server.'}` });
      }
    } finally {
      setSending(false);
    }
  };

  const handleTestWrongKey = async () => {
    const idToUse = device?.deviceId || '000000000000000000000000';
    const res = await postIotReading(idToUse, 'invalid_forged_key_999', {
      moisture: 55,
      temp: 30,
      humidity: 60,
    });
    setStatusMsg({
      ok: res.status === 401,
      text: `Security Check (Test Case T8): Wrong device key returned HTTP ${res.status} (${res.error || 'Unauthorized'}).`,
    });
  };

  const esp32Sketch = `#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include "secrets.h" // SSID, PASS, URL, DEVICE_ID="${device?.deviceId || '<PROVISION_NODE>'}", DEVICE_KEY

DHT dht(4, DHT11);
const int SOIL_PIN = 34;
const int PH_PIN = 35;
const int DRY = 3000, WET = 1300; // Calibrate in dry/wet soil

float readPH() {
  long sum = 0;
  for (int i = 0; i < 20; i++) { sum += analogReadMilliVolts(PH_PIN); delay(20); }
  float v = sum / 20.0 / 1000.0;
  return 7.0 + (v - 2.50) * (4.0 - 7.0) / (3.00 - 2.50);
}

void loop() {
  int moisture = constrain(map(analogRead(SOIL_PIN), DRY, WET, 0, 100), 0, 100);
  float t = dht.readTemperature(), h = dht.readHumidity();
  if (!isnan(t) && !isnan(h) && WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(URL); // POST /api/iot/readings
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-id", DEVICE_ID);
    http.addHeader("x-device-key", DEVICE_KEY);
    String body = "{\\"moisture\\":" + String(moisture) + ",\\"temp\\":" + String(t)
                + ",\\"humidity\\":" + String(h) + ",\\"ph\\":" + String(readPH()) + "}";
    http.POST(body);
    http.end();
  }
  delay(15UL * 60UL * 1000UL); // Every 15 minutes
}`;

  const activeReading = latestReading || readings[0] || null;
  const moistureLow = activeReading ? activeReading.moisture < commodity.soilTargets.moistureMin : false;
  const moistureHigh = activeReading ? activeReading.moisture > commodity.soilTargets.moistureMax : false;
  const phOutOfBand =
    activeReading?.ph !== undefined
      ? activeReading.ph < commodity.soilTargets.phMin || activeReading.ph > commodity.soilTargets.phMax
      : false;

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold font-display text-stone-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#0F5132]" />
            {lang === 'te'
              ? 'ఐచ్ఛిక ESP32 ఫీల్డ్ IoT సెన్సార్ నోడ్ (తేమ, ఉష్ణోగ్రత, pH)'
              : 'Optional ESP32 Field IoT Telemetry Node (DHT11 + Soil Moisture + pH)'}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Authenticates sensor readings via scrypt-hashed device keys (`POST /api/iot/readings`) and combines live field moisture/pH with leaf &amp; soil diagnosis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSketch((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            {showSketch ? 'Hide ESP32 Code' : 'ESP32 Arduino Sketch'}
          </button>
          <button
            type="button"
            onClick={handleTestWrongKey}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Test Wrong Key (401)
          </button>
          <button
            type="button"
            disabled={provisioning}
            onClick={handleProvision}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Activity className="w-3.5 h-3.5" />
            {provisioning ? 'Provisioning…' : device ? 'Rotate Node Key' : 'Provision ESP32 Node'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            statusMsg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {device && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-xl bg-[#F6F8F6] border border-stone-200 p-4 space-y-2 text-xs">
            <div className="font-semibold text-stone-900 flex items-center justify-between">
              <span>Active Node: {device.label}</span>
              <span className="font-mono text-[10px] text-[#0F5132] font-bold">HMAC/SCRYPT AUTH</span>
            </div>
            <div className="font-mono text-[11px] text-stone-700 break-all">
              <div>
                <span className="text-stone-500">x-device-id:</span> {device.deviceId}
              </div>
              <div className="mt-1">
                <span className="text-stone-500">x-device-key:</span> {device.deviceKey}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="text-[10px] text-stone-500">
                Server validates physical limits (Moisture 0–100%, Temp −10..70°C, Humidity 0–100%, pH 0–14) and rejects spoofed or revoked keys with HTTP 401.
              </div>
              <button
                type="button"
                disabled={revoking}
                onClick={() => void handleRevokeDevice()}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-800 cursor-pointer disabled:opacity-50"
              >
                <ShieldOff className="w-3 h-3" />
                {revoking ? 'Revoking…' : 'Revoke Key'}
              </button>
            </div>
          </div>

          <form
            onSubmit={handlePushReading}
            className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end text-xs"
          >
            <label className="space-y-1">
              <span className="text-stone-500">Moisture (%)</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={moisture}
                onChange={(e) => setMoisture(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Air Temp (°C)</span>
              <input
                type="number"
                step="0.1"
                min={-10}
                max={70}
                value={temp}
                onChange={(e) => setTemp(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Humidity (%)</span>
              <input
                type="number"
                step="1"
                min={0}
                max={100}
                value={humidity}
                onChange={(e) => setHumidity(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-stone-500">Probe pH</span>
              <input
                type="number"
                step="0.1"
                min={0}
                max={14}
                value={ph}
                onChange={(e) => setPh(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={sending}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? '…' : 'Send Packet'}
            </button>
          </form>
        </div>
      )}

      {/* Live Telemetry & Automated Drip-Irrigation / Nutrient Advice */}
      {activeReading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-stone-100">
          <div className="lg:col-span-5 grid grid-cols-3 gap-2.5 font-mono tabular-nums text-xs">
            <div className="p-3 rounded-lg bg-[#F6F8F6] border border-stone-200/80">
              <div className="font-sans text-[10px] text-stone-500 flex items-center gap-1">
                <Droplets className="w-3 h-3 text-sky-700" /> Soil Moisture
              </div>
              <div className="text-base font-bold text-stone-900 mt-0.5">{activeReading.moisture}%</div>
              <div className="font-sans text-[10px] text-stone-500">
                Target {commodity.soilTargets.moistureMin}–{commodity.soilTargets.moistureMax}%
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F6F8F6] border border-stone-200/80">
              <div className="font-sans text-[10px] text-stone-500 flex items-center gap-1">
                <Thermometer className="w-3 h-3 text-amber-700" /> Air / RH
              </div>
              <div className="text-base font-bold text-stone-900 mt-0.5">{activeReading.temp}°C</div>
              <div className="font-sans text-[10px] text-stone-500">{activeReading.humidity}% RH</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F6F8F6] border border-stone-200/80">
              <div className="font-sans text-[10px] text-stone-500">Soil-Water pH</div>
              <div className="text-base font-bold text-stone-900 mt-0.5">{activeReading.ph ?? '—'}</div>
              <div className="font-sans text-[10px] text-stone-500">
                Target {commodity.soilTargets.phMin}–{commodity.soilTargets.phMax}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-3.5 rounded-xl bg-[#FAFBF9] border border-stone-200 text-xs space-y-1">
            <div className="font-semibold text-stone-900">
              Combined Live IoT Advisory for {commodity.name} ({new Date(activeReading.at).toLocaleTimeString()})
            </div>
            <p className="text-stone-700 leading-relaxed">
              {moistureLow
                ? `Water Stress Alert: Soil moisture (${activeReading.moisture}%) is below ${commodity.name} target (${commodity.soilTargets.moistureMin}%). Trigger drip irrigation cycle early morning.`
                : moistureHigh
                  ? `Excess Moisture Warning: Soil moisture (${activeReading.moisture}%) exceeds ${commodity.soilTargets.moistureMax}%. Pause irrigation and inspect drainage to prevent root rot/fungal blight.`
                  : `Optimal Root-Zone Moisture: ${activeReading.moisture}% is right inside the target band (${commodity.soilTargets.moistureMin}–${commodity.soilTargets.moistureMax}%).`}
              {phOutOfBand
                ? ` Soil pH (${activeReading.ph}) is outside ${commodity.soilTargets.phMin}–${commodity.soilTargets.phMax}, which can lock out N/P/K uptake even when fertilizer is applied.`
                : ''}
            </p>
          </div>
        </div>
      )}

      {/* Persisted IoT Devices for Signed-in Farmer/Admin */}
      {roleUser && (roleUser.role === 'farmer' || roleUser.role === 'admin') && (
        <div className="pt-3 border-t border-stone-100 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-stone-700">
              Persisted IoT Devices ({savedDevices.length}) &amp; Readings ({readings.length})
            </span>
            <button
              type="button"
              disabled={loadingSaved}
              onClick={() => void syncPersistedIot()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-700 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingSaved ? 'animate-spin' : ''}`} />
              Sync Devices
            </button>
          </div>
          {savedDevices.length > 0 && (
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg overflow-hidden">
              {savedDevices.slice(0, 5).map((dev) => (
                <div
                  key={dev.deviceId}
                  className="px-3 py-2 bg-[#FAFBF9] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div>
                    <span className="font-semibold text-stone-900">{dev.label}</span>{' '}
                    <span className="font-mono text-stone-500">({dev.deviceId.slice(0, 10)}…)</span> · {dev.district} ·{' '}
                    <span className={dev.revoked ? 'text-rose-700 font-semibold' : 'text-[#0F5132] font-semibold'}>
                      {dev.revoked ? 'REVOKED' : 'ACTIVE'}
                    </span>
                  </div>
                  {!dev.revoked && (
                    <button
                      type="button"
                      disabled={revoking}
                      onClick={() => void handleRevokeDevice(dev.deviceId)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 font-semibold cursor-pointer"
                    >
                      <ShieldOff className="w-3 h-3" />
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showSketch && (
        <div className="rounded-xl bg-stone-900 text-emerald-100 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-amber-300">
              iot/esp32_node/agrimarket_node.ino (ESP32 + DHT11 + Capacitive Soil + pH Probe)
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(esp32Sketch).catch(() => {});
                setCopiedSketch(true);
                window.setTimeout(() => setCopiedSketch(false), 1800);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-white text-[11px] cursor-pointer"
            >
              {copiedSketch ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedSketch ? 'Copied' : 'Copy Sketch'}
            </button>
          </div>
          <pre className="text-[11px] font-mono overflow-x-auto leading-relaxed text-stone-200 max-h-60">
            {esp32Sketch}
          </pre>
        </div>
      )}
    </div>
  );
};
