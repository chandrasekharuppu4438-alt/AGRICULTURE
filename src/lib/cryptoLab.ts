// Real Web Crypto API (crypto.subtle) + Classical Educational Ciphers + Security Analyzers

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

// --- 1. SYMMETRIC ENCRYPTION (AES-256-GCM, AES-256-CBC via PBKDF2-SHA256) ---
async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  alg: 'AES-GCM' | 'AES-CBC',
  iterations = 100000
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: alg, length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface SymmetricCipherOutput {
  algorithm: 'AES-256-GCM' | 'AES-256-CBC';
  saltHex: string;
  ivHex: string;
  ciphertextB64: string;
  elapsedMs: number;
}

export async function encryptSymmetric(
  plaintext: string,
  passphrase: string,
  algorithm: 'AES-256-GCM' | 'AES-256-CBC'
): Promise<SymmetricCipherOutput> {
  const t0 = performance.now();
  const algName = algorithm === 'AES-256-GCM' ? 'AES-GCM' : 'AES-CBC';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(algName === 'AES-GCM' ? 12 : 16));
  const key = await deriveAesKey(passphrase, salt, algName);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: algName, iv: toArrayBuffer(iv) },
    key,
    enc.encode(plaintext)
  );
  return {
    algorithm,
    saltHex: bytesToHex(salt),
    ivHex: bytesToHex(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}

export async function decryptSymmetric(
  ciphertextB64: string,
  passphrase: string,
  saltHex: string,
  ivHex: string,
  algorithm: 'AES-256-GCM' | 'AES-256-CBC'
): Promise<string> {
  const algName = algorithm === 'AES-256-GCM' ? 'AES-GCM' : 'AES-CBC';
  const salt = hexToBytes(saltHex);
  const iv = hexToBytes(ivHex);
  const cipherBytes = base64ToBytes(ciphertextB64);
  const key = await deriveAesKey(passphrase, salt, algName);
  const plainBuf = await crypto.subtle.decrypt(
    { name: algName, iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(cipherBytes)
  );
  return dec.decode(plainBuf);
}

// --- 2. ASYMMETRIC: RSA-OAEP-2048, ECDSA P-256, ECDH P-256 ---
export interface RsaSession {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicKeyPemPreview: string;
  privateKeyPemPreview: string;
  keygenMs: number;
}

export async function generateRsaOaepKeypair(): Promise<RsaSession> {
  const t0 = performance.now();
  const kp = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
  const pubB64 = bytesToBase64(spki);
  const privB64 = bytesToBase64(pkcs8);
  return {
    publicKey: kp.publicKey,
    privateKey: kp.privateKey,
    publicKeyPemPreview: `-----BEGIN PUBLIC KEY-----\n${pubB64.slice(0, 96)}...\n-----END PUBLIC KEY-----`,
    privateKeyPemPreview: `-----BEGIN PRIVATE KEY-----\n${privB64.slice(0, 96)}...\n-----END PRIVATE KEY-----`,
    keygenMs: Number((performance.now() - t0).toFixed(1)),
  };
}

export async function rsaEncrypt(publicKey: CryptoKey, plaintext: string): Promise<string> {
  const buf = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, enc.encode(plaintext.slice(0, 180)));
  return bytesToBase64(new Uint8Array(buf));
}

export async function rsaDecrypt(privateKey: CryptoKey, ciphertextB64: string): Promise<string> {
  const buf = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateKey,
    toArrayBuffer(base64ToBytes(ciphertextB64))
  );
  return dec.decode(buf);
}

export interface EcdsaSession {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicKeyHex: string;
}

export async function generateEcdsaKeypair(): Promise<EcdsaSession> {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  return {
    publicKey: kp.publicKey,
    privateKey: kp.privateKey,
    publicKeyHex: bytesToHex(rawPub),
  };
}

export async function ecdsaSign(privateKey: CryptoKey, message: string): Promise<string> {
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    enc.encode(message)
  );
  return bytesToBase64(new Uint8Array(sig));
}

export async function ecdsaVerify(
  publicKey: CryptoKey,
  message: string,
  signatureB64: string
): Promise<boolean> {
  try {
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      toArrayBuffer(base64ToBytes(signatureB64)),
      enc.encode(message)
    );
  } catch {
    return false;
  }
}

export interface EcdhDemoResult {
  alicePublicHex: string;
  bobPublicHex: string;
  aliceDerivedSecretHex: string;
  bobDerivedSecretHex: string;
  secretsMatch: boolean;
  elapsedMs: number;
}

export async function runEcdhKeyExchange(): Promise<EcdhDemoResult> {
  const t0 = performance.now();
  const alice = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const bob = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const alicePub = bytesToHex(new Uint8Array(await crypto.subtle.exportKey('raw', alice.publicKey)));
  const bobPub = bytesToHex(new Uint8Array(await crypto.subtle.exportKey('raw', bob.publicKey)));

  const aliceBits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: bob.publicKey }, alice.privateKey, 256)
  );
  const bobBits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: alice.publicKey }, bob.privateKey, 256)
  );

  const aHex = bytesToHex(aliceBits);
  const bHex = bytesToHex(bobBits);
  return {
    alicePublicHex: alicePub,
    bobPublicHex: bobPub,
    aliceDerivedSecretHex: aHex,
    bobDerivedSecretHex: bHex,
    secretsMatch: aHex === bHex,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}

// --- 3. HASHING, HMAC-SHA256, PBKDF2, AVALANCHE & MERKLE TREE ---
export async function computeDigest(
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512',
  text: string
): Promise<string> {
  const buf = await crypto.subtle.digest(algorithm, enc.encode(text));
  return bytesToHex(new Uint8Array(buf));
}

export function computeBitDiffPct(hexA: string, hexB: string): number {
  const a = hexToBytes(hexA);
  const b = hexToBytes(hexB);
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let diffBits = 0;
  for (let i = 0; i < len; i++) {
    let x = a[i] ^ b[i];
    while (x) {
      diffBits += x & 1;
      x >>= 1;
    }
  }
  return Number(((diffBits / (len * 8)) * 100).toFixed(1));
}

export async function computeHmacSha256(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret || 'key'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function derivePbkdf2Hash(
  password: string,
  iterations: number
): Promise<{ saltHex: string; derivedKeyHex: string; elapsedMs: number }> {
  const t0 = performance.now();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    saltHex: bytesToHex(salt),
    derivedKeyHex: bytesToHex(new Uint8Array(bits)),
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}

export interface MerkleTreeResult {
  leaves: { label: string; hash: string }[];
  root: string;
}

export async function buildSha256MerkleTree(records: string[]): Promise<MerkleTreeResult> {
  const leafHashes = await Promise.all(records.map((r) => computeDigest('SHA-256', r)));
  const leaves = records.map((label, idx) => ({ label, hash: leafHashes[idx] }));
  let level = [...leafHashes];
  if (level.length === 0) return { leaves: [], root: '' };
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? level[i];
      next.push(await computeDigest('SHA-256', `${left}:${right}`));
    }
    level = next;
  }
  return { leaves, root: level[0] };
}

// --- 4. CLASSICAL & EDUCATIONAL CIPHERS ---
export function caesarTransform(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  return text.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch >= 'a' ? 97 : 65;
    return String.fromCharCode(((ch.charCodeAt(0) - base + s) % 26) + base);
  });
}

export function vigenereTransform(text: string, key: string, decrypt = false): string {
  const cleanKey = key.toUpperCase().replace(/[^A-Z]/g, '') || 'AGRI';
  let kIdx = 0;
  return text.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch >= 'a' ? 97 : 65;
    const shift = cleanKey.charCodeAt(kIdx % cleanKey.length) - 65;
    kIdx++;
    const delta = decrypt ? (26 - shift) % 26 : shift;
    return String.fromCharCode(((ch.charCodeAt(0) - base + delta) % 26) + base);
  });
}

export function railFenceEncrypt(text: string, rails: number): string {
  const r = Math.max(2, Math.min(8, rails));
  const rows: string[] = Array.from({ length: r }, () => '');
  let curr = 0;
  let dir = 1;
  for (const ch of text) {
    rows[curr] += ch;
    if (curr === 0) dir = 1;
    else if (curr === r - 1) dir = -1;
    curr += dir;
  }
  return rows.join('');
}

export function railFenceDecrypt(cipher: string, rails: number): string {
  const r = Math.max(2, Math.min(8, rails));
  const n = cipher.length;
  const pattern: number[] = [];
  let curr = 0;
  let dir = 1;
  for (let i = 0; i < n; i++) {
    pattern.push(curr);
    if (curr === 0) dir = 1;
    else if (curr === r - 1) dir = -1;
    curr += dir;
  }
  const counts = Array.from({ length: r }, (_, idx) => pattern.filter((p) => p === idx).length);
  const railsText: string[] = [];
  let offset = 0;
  for (let idx = 0; idx < r; idx++) {
    railsText.push(cipher.slice(offset, offset + counts[idx]));
    offset += counts[idx];
  }
  const ptr = new Array<number>(r).fill(0);
  let out = '';
  for (const railIdx of pattern) {
    out += railsText[railIdx][ptr[railIdx]++] || '';
  }
  return out;
}

export function buildPlayfairMatrix(key: string): string[][] {
  const cleaned = `${key.toUpperCase()}ABCDEFGHIKLMNOPQRSTUVWXYZ`
    .replace(/J/g, 'I')
    .replace(/[^A-Z]/g, '');
  const seen = new Set<string>();
  const flat: string[] = [];
  for (const ch of cleaned) {
    if (!seen.has(ch)) {
      seen.add(ch);
      flat.push(ch);
    }
  }
  const grid: string[][] = [];
  for (let i = 0; i < 5; i++) {
    grid.push(flat.slice(i * 5, i * 5 + 5));
  }
  return grid;
}

export function playfairTransform(text: string, key: string, decrypt = false): string {
  const grid = buildPlayfairMatrix(key);
  const pos = new Map<string, [number, number]>();
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      pos.set(grid[r][c], [r, c]);
    }
  }
  const raw = text.toUpperCase().replace(/J/g, 'I').replace(/[^A-Z]/g, '');
  const pairs: [string, string][] = [];
  let i = 0;
  while (i < raw.length) {
    const a = raw[i];
    const b = raw[i + 1];
    if (!b || (!decrypt && a === b)) {
      pairs.push([a, 'X']);
      i += 1;
    } else {
      pairs.push([a, b]);
      i += 2;
    }
  }
  const step = decrypt ? 4 : 1;
  return pairs
    .map(([a, b]) => {
      const [r1, c1] = pos.get(a) || [0, 0];
      const [r2, c2] = pos.get(b) || [0, 0];
      if (r1 === r2) {
        return grid[r1][(c1 + step) % 5] + grid[r2][(c2 + step) % 5];
      }
      if (c1 === c2) {
        return grid[(r1 + step) % 5][c1] + grid[(r2 + step) % 5][c2];
      }
      return grid[r1][c2] + grid[r2][c1];
    })
    .join('');
}

// --- 5. PASSWORD ENTROPY & SIGNED HS256 JWT INSPECTOR ---
export interface PasswordAnalysis {
  length: number;
  poolSize: number;
  entropyBits: number;
  strength: 'Weak' | 'Moderate' | 'Strong' | 'Very Strong';
  crackTimeLabel: string;
  warnings: string[];
}

export function analyzePasswordStrength(pwd: string): PasswordAnalysis {
  const length = pwd.length;
  let pool = 0;
  const hasLower = /[a-z]/.test(pwd);
  const hasUpper = /[A-Z]/.test(pwd);
  const hasDigit = /\d/.test(pwd);
  const hasSymbol = /[^a-zA-Z0-9]/.test(pwd);

  if (hasLower) pool += 26;
  if (hasUpper) pool += 26;
  if (hasDigit) pool += 10;
  if (hasSymbol) pool += 33;

  const entropyBits = length > 0 && pool > 0 ? Number((length * Math.log2(pool)).toFixed(1)) : 0;

  // Offline fast GPU rig @ 10^11 guesses/sec (100B/s)
  const seconds = Math.pow(2, Math.min(120, entropyBits)) / 1e11;
  let crackTimeLabel = 'Instant';
  if (seconds >= 3.15e10) crackTimeLabel = '> 1,000 years';
  else if (seconds >= 3.15e7) crackTimeLabel = `${Math.round(seconds / 3.15e7)} years`;
  else if (seconds >= 86400) crackTimeLabel = `${Math.round(seconds / 86400)} days`;
  else if (seconds >= 3600) crackTimeLabel = `${Math.round(seconds / 3600)} hours`;
  else if (seconds >= 60) crackTimeLabel = `${Math.round(seconds / 60)} minutes`;
  else if (seconds >= 1) crackTimeLabel = `${Math.round(seconds)} seconds`;

  const warnings: string[] = [];
  if (length < 12) warnings.push('Use at least 12–16 characters.');
  if (!hasUpper || !hasLower) warnings.push('Mix uppercase and lowercase letters.');
  if (!hasDigit) warnings.push('Include numeric digits.');
  if (!hasSymbol) warnings.push('Add special punctuation symbols.');
  if (/1234|password|qwerty|admin/i.test(pwd)) warnings.push('Avoid common dictionary sequences.');

  const strength =
    entropyBits >= 80
      ? 'Very Strong'
      : entropyBits >= 60
      ? 'Strong'
      : entropyBits >= 40
      ? 'Moderate'
      : 'Weak';

  return { length, poolSize: pool, entropyBits, strength, crackTimeLabel, warnings };
}

export async function signHs256Jwt(
  payload: Record<string, unknown>,
  secret: string
): Promise<string> {
  const headerB64 = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const data = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret || 'secret'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
  return `${data}.${toBase64Url(sig)}`;
}

export async function verifyHs256Jwt(token: string, secret: string): Promise<boolean> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return false;
  const data = `${parts[0]}.${parts[1]}`;
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret || 'secret'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expected = toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))));
  return expected === parts[2];
}

export interface CryptoAlgorithmRef {
  name: string;
  family: 'Symmetric' | 'Asymmetric' | 'Hash / MAC' | 'KDF' | 'Post-Quantum' | 'Classical (Legacy)';
  keyOrDigest: string;
  status: 'Recommended' | 'Standard (Legacy Care)' | 'NIST PQC Standard' | 'Educational Only';
  quantumImpact: string;
  agriUseCase: string;
}

export const ALGORITHM_COMPARISON_MATRIX: CryptoAlgorithmRef[] = [
  {
    name: 'AES-256-GCM',
    family: 'Symmetric',
    keyOrDigest: '256-bit key · 96-bit IV · 128-bit tag',
    status: 'Recommended',
    quantumImpact: 'Grover halves to 128-bit (Safe)',
    agriUseCase: 'Encrypting farmer bank/passbook & direct contract payloads with tamper detection',
  },
  {
    name: 'ChaCha20-Poly1305',
    family: 'Symmetric',
    keyOrDigest: '256-bit key · 96-bit nonce',
    status: 'Recommended',
    quantumImpact: 'Grover halves to 128-bit (Safe)',
    agriUseCase: 'Fast authenticated TLS encryption on budget rural Android devices',
  },
  {
    name: 'RSA-OAEP (2048/3072)',
    family: 'Asymmetric',
    keyOrDigest: '2048–3072-bit modulus',
    status: 'Standard (Legacy Care)',
    quantumImpact: 'Broken by Shor (plan PQC hybrid)',
    agriUseCase: 'Wrapping session keys between AP/TS procurement portals & banks',
  },
  {
    name: 'ECDSA (P-256 / Ed25519)',
    family: 'Asymmetric',
    keyOrDigest: '256-bit elliptic curve',
    status: 'Recommended',
    quantumImpact: 'Broken by Shor (transition to ML-DSA)',
    agriUseCase: 'Digitally signing mandi weighment receipts & e-NAM auction confirmations',
  },
  {
    name: 'ECDH (P-256 / X25519)',
    family: 'Asymmetric',
    keyOrDigest: '256-bit ephemeral exchange',
    status: 'Recommended',
    quantumImpact: 'Broken by Shor (use X25519 + ML-KEM)',
    agriUseCase: 'Establishing Perfect Forward Secrecy session keys over HTTPS/TLS 1.3',
  },
  {
    name: 'SHA-256 / SHA-384 / SHA-512',
    family: 'Hash / MAC',
    keyOrDigest: '256–512-bit digest',
    status: 'Recommended',
    quantumImpact: 'SHA-256 retains 128-bit collision resistance',
    agriUseCase: 'Merkle-tree tamper-proof daily mandi price ledgers & file integrity checks',
  },
  {
    name: 'HMAC-SHA256',
    family: 'Hash / MAC',
    keyOrDigest: '256-bit keyed MAC',
    status: 'Recommended',
    quantumImpact: 'Grover-resistant with ≥256-bit key',
    agriUseCase: 'Authenticating webhooks, JWT tokens, and server-to-server AGMARKNET syncs',
  },
  {
    name: 'PBKDF2 / Argon2id',
    family: 'KDF',
    keyOrDigest: '100k–600k iterations + 128-bit salt',
    status: 'Recommended',
    quantumImpact: 'Resistant via memory/iteration hardness',
    agriUseCase: 'Deriving strong encryption keys & storing password hashes safely',
  },
  {
    name: 'ML-KEM (Kyber) & ML-DSA (Dilithium)',
    family: 'Post-Quantum',
    keyOrDigest: 'Lattice-based (FIPS 203 / 204)',
    status: 'NIST PQC Standard',
    quantumImpact: 'Quantum-resistant (NIST 2024+)',
    agriUseCase: 'Future-proofing long-lived land registry & crop insurance archives',
  },
  {
    name: 'Caesar / Vigenère / Playfair / Rail Fence',
    family: 'Classical (Legacy)',
    keyOrDigest: 'Substitution / Transposition',
    status: 'Educational Only',
    quantumImpact: 'Trivially broken in milliseconds',
    agriUseCase: 'Teaching cryptanalysis, frequency analysis & historical cipher foundations',
  },
];
