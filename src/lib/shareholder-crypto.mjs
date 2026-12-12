export function createShareholderCrypto(unavailable = () => new Error("A separate 64-hex-character SHAREHOLDER_DATA_KEY is required.")) {

const encoder = new TextEncoder();

async function dataKey(purpose) {
  const secret = process.env.SHAREHOLDER_DATA_KEY;
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret) || secret === process.env.SESSION_SIGNING_SECRET?.trim() || secret === process.env.ADMIN_SECRET?.trim()) {
    throw unavailable();
  }
  const raw = Uint8Array.from(secret.match(/../g), (x) => parseInt(x, 16));
  const material = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: encoder.encode("hydro-shareholders-v1"), info: encoder.encode(purpose) },
    material,
    purpose === "encrypt" ? { name: "AES-GCM", length: 256 } : { name: "HMAC", hash: "SHA-256", length: 256 },
    false, purpose === "encrypt" ? ["encrypt", "decrypt"] : ["sign"],
  );
}

async function shareholderFingerprint(value) {
  const signature = await crypto.subtle.sign("HMAC", await dataKey("fingerprint"), encoder.encode(value));
  return Array.from(new Uint8Array(signature), (x) => x.toString(16).padStart(2, "0")).join("");
}

async function sealShareholderDetails(id, details) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(id) }, await dataKey("encrypt"), encoder.encode(JSON.stringify(details)));
  return `v1.${btoa(String.fromCharCode(...iv))}.${btoa(String.fromCharCode(...new Uint8Array(ciphertext)))}`;
}

async function openShareholderDetails(id, sealed) {
  const [version, iv, ciphertext] = sealed.split(".");
  if (version !== "v1" || !iv || !ciphertext) throw new Error("Invalid shareholder ciphertext");
  const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv), additionalData: encoder.encode(id) }, await dataKey("encrypt"), decode(ciphertext));
  return JSON.parse(new TextDecoder().decode(bytes));
}

return { shareholderFingerprint, sealShareholderDetails, openShareholderDetails };
}
