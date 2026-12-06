/**
 * Genera localmente la clave privada (.key) y la solicitud de certificado (.csr)
 * para dar de alta Facturación Electrónica Web Service (WSFEv1) en ARCA (ex AFIP).
 *
 * Uso:
 *   node scripts/generar_csr_arca.mjs 20321033122 "Le Radial"
 *
 * Los archivos se guardan en ./arca-certs/ (ignorado por Git).
 */
import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";

const rawCuit = String(process.argv[2] || "20321033122").replace(/\D/g, "");
const orgName = String(process.argv[3] || "Le Radial").trim();

if (rawCuit.length !== 11) {
  console.error("Error: el CUIT debe tener 11 dígitos (ej: 20321033122).");
  process.exit(1);
}

console.log(`Generando par RSA 2048 + CSR oficial ARCA para CUIT ${rawCuit} (${orgName})...`);

const keys = forge.pki.rsa.generateKeyPair(2048);
const csr = forge.pki.createCertificationRequest();
csr.publicKey = keys.publicKey;
csr.setSubject([
  { name: "countryName", value: "AR" },
  { name: "organizationName", value: orgName },
  { name: "commonName", value: "leradialweb" },
  { type: "2.5.4.5", name: "serialNumber", value: `CUIT ${rawCuit}` },
]);
csr.sign(keys.privateKey, forge.md.sha256.create());

const outDir = path.resolve(process.cwd(), "arca-certs");
fs.mkdirSync(outDir, { recursive: true });

const keyPath = path.join(outDir, `arca-${rawCuit}.key`);
const csrPath = path.join(outDir, `arca-${rawCuit}.csr`);

fs.writeFileSync(keyPath, forge.pki.privateKeyToPem(keys.privateKey), "utf8");
fs.writeFileSync(csrPath, forge.pki.certificationRequestToPem(csr), "utf8");

console.log("\n¡Listo!");
console.log("  Clave privada (NO compartir, cargar en ARCA_KEY_PEM):", keyPath);
console.log("  Solicitud CSR (subir a ARCA -> Certificados Digitales):", csrPath);
