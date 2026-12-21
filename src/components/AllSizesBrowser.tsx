import React, { useMemo, useState } from "react";
import { getEffectiveSizeText, isAgroItem, parseSizeParts, reclassifyMisclassifiedTruck } from "@/lib/tire-search";

interface AllSizesBrowserProps {
  products: Array<{
    size?: string | null;
    model?: string | null;
    brand?: string | null;
    category?: string | null;
    categories?: string[] | null;
  }>;
  onSelectSize: (size: string) => void;
  selectedSize?: string | null;
}

// Common standard Mercosur passenger/SUV/pickup tire sizes
const STANDARD_PASSENGER_SIZES: Record<string, string[]> = {
  "12": ["145/70 R12", "155/70 R12"],
  "13": ["165/65 R13", "165/70 R13", "165/80 R13", "175/70 R13", "175/75 R13", "185/70 R13"],
  "14": [
    "165/60 R14", "165/65 R14", "165/70 R14", "175/65 R14", "175/70 R14", "175/75 R14",
    "175/80 R14", "185 R14", "185/60 R14", "185/65 R14", "185/70 R14", "195 R14",
    "195/65 R14", "195/70 R14", "205/60 R14", "205/70 R14", "215/70 R14"
  ],
  "15": [
    "185/55 R15", "185/60 R15", "185/65 R15", "195/50 R15", "195/55 R15", "195/60 R15",
    "195/65 R15", "205/60 R15", "205/65 R15", "205/70 R15", "215/75 R15", "235/75 R15", "31X10.50 R15"
  ],
  "16": [
    "205/55 R16", "205/60 R16", "215/65 R16", "215/70 R16", "225/70 R16", "235/60 R16",
    "245/70 R16", "265/70 R16", "265/75 R16"
  ],
  "17": [
    "205/40 R17", "215/50 R17", "215/55 R17", "225/45 R17", "225/50 R17", "225/65 R17",
    "235/65 R17", "265/65 R17", "265/70 R17"
  ],
  "18": [
    "225/40 R18", "225/45 R18", "235/50 R18", "235/60 R18", "255/55 R18", "265/60 R18"
  ],
  "19": [
    "235/35 R19", "235/55 R19", "255/50 R19", "255/55 R19"
  ],
  "20": [
    "245/45 R20", "255/50 R20", "275/40 R20", "275/55 R20", "285/50 R20"
  ],
};

const STANDARD_TRUCK_SIZES: Record<string, string[]> = {
  "17.5": ["215/75 R17.5", "235/75 R17.5"],
  "19.5": ["265/70 R19.5", "285/70 R19.5"],
  "22.5": ["275/80 R22.5", "295/80 R22.5", "315/80 R22.5", "385/65 R22.5"],
};

export function AllSizesBrowser({ products, onSelectSize, selectedSize }: AllSizesBrowserProps) {
  const [activeGroup, setActiveGroup] = useState<"vehiculos" | "camiones" | "agricolas">("vehiculos");

  // Separar limpiamente medidas de Autos/SUV/Camionetas vs Camiones vs Agrícolas/Industriales
  const { vehicleRims, truckRims, agroRims } = useMemo(() => {
    const vehMap = new Map<string, Set<string>>();
    const truckMap = new Map<string, Set<string>>();
    const agroMap = new Map<string, Set<string>>();

    Object.entries(STANDARD_PASSENGER_SIZES).forEach(([rim, sizes]) => {
      if (!vehMap.has(rim)) vehMap.set(rim, new Set<string>());
      sizes.forEach((s) => vehMap.get(rim)!.add(s));
    });

    Object.entries(STANDARD_TRUCK_SIZES).forEach(([rim, sizes]) => {
      if (!truckMap.has(rim)) truckMap.set(rim, new Set<string>());
      sizes.forEach((s) => truckMap.get(rim)!.add(s));
    });

    (products || []).forEach((p) => {
      const s = getEffectiveSizeText(p);
      if (!s || /^est[aá]ndar$/i.test(s) || /R$/i.test(s)) return;
      const parts = parseSizeParts(s);
      if (!parts.r) return;
      const rim = parts.r;
      const rimNum = parseFloat(rim);
      if (Number.isNaN(rimNum) || rimNum < 8 || rimNum > 54) return;

      const fixedCat = reclassifyMisclassifiedTruck(p);
      const catStr = (fixedCat || String(p.category || "")).toLowerCase();
      const catsArr = fixedCat
        ? [fixedCat]
        : Array.isArray(p.categories)
          ? p.categories.map((c) => String(c).toLowerCase())
          : [];
      const isAgroOrInd =
        isAgroItem(p) ||
        catStr === "agricolas" ||
        catStr === "industriales" ||
        catsArr.includes("agricolas") ||
        catsArr.includes("industriales") ||
        (rimNum >= 26 && !/^\d{3}\/(?:25|30|35|40|45)/i.test(s));
      const isTruck =
        !isAgroOrInd &&
        (catStr === "camiones" ||
          catsArr.includes("camiones") ||
          /R(?:17\.5|19\.5|22\.5|24\.5)\b/i.test(s));

      const formatted = s.replace(/([0-9]+)\/([0-9]+)R([0-9]+(?:\.[0-9]+)?)/i, "$1/$2 R$3");
      const targetMap = isAgroOrInd ? agroMap : isTruck ? truckMap : vehMap;
      if (!targetMap.has(rim)) targetMap.set(rim, new Set<string>());
      targetMap.get(rim)!.add(formatted);
    });

    const sortMap = (map: Map<string, Set<string>>) =>
      Array.from(map.keys())
        .sort((a, b) => (parseFloat(a) || 999) - (parseFloat(b) || 999))
        .map((rim) => ({
          rim,
          sizes: Array.from(map.get(rim)!).sort((a, b) => {
            const na = parseFloat(a.replace(/^[A-Z]+/i, "")) || 9999;
            const nb = parseFloat(b.replace(/^[A-Z]+/i, "")) || 9999;
            return na !== nb ? na - nb : a.localeCompare(b, "es");
          }),
        }));

    return {
      vehicleRims: sortMap(vehMap),
      truckRims: sortMap(truckMap),
      agroRims: sortMap(agroMap),
    };
  }, [products]);

  const sizesByRim =
    activeGroup === "agricolas" ? agroRims : activeGroup === "camiones" ? truckRims : vehicleRims;
  const totalVehicleCount = useMemo(
    () => vehicleRims.reduce((acc, curr) => acc + curr.sizes.length, 0),
    [vehicleRims]
  );
  const totalTruckCount = useMemo(
    () => truckRims.reduce((acc, curr) => acc + curr.sizes.length, 0),
    [truckRims]
  );
  const totalAgroCount = useMemo(
    () => agroRims.reduce((acc, curr) => acc + curr.sizes.length, 0),
    [agroRims]
  );
  const totalSizesCount = totalVehicleCount + totalTruckCount + totalAgroCount;

  return (
    <section id="todas-las-medidas" className="w-full bg-neutral-50/70 py-16 text-neutral-900 border-t border-neutral-200/70">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="mb-8">
          <nav className="text-xs text-neutral-400 mb-2 flex items-center gap-1.5 font-medium">
            <span>Inicio</span>
            <span>›</span>
            <span>Neumáticos</span>
            <span>›</span>
            <span className="text-neutral-700">Todas las medidas</span>
          </nav>
          <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-neutral-900">
            Todas las medidas
          </h2>
          <p className="mt-2 text-sm text-neutral-500 max-w-2xl">
            Tenemos más de {totalSizesCount} medidas disponibles organizadas por segmento y rodado.
          </p>

          <div className="mt-5 inline-flex flex-wrap gap-2 rounded-2xl bg-neutral-200/70 p-1.5">
            <button
              type="button"
              onClick={() => setActiveGroup("vehiculos")}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold uppercase tracking-wide transition cursor-pointer ${
                activeGroup === "vehiculos"
                  ? "bg-neutral-900 text-white shadow-sm"
                  : "text-neutral-700 hover:text-neutral-950"
              }`}
            >
              Autos, SUV y Camionetas ({totalVehicleCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup("camiones")}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold uppercase tracking-wide transition cursor-pointer ${
                activeGroup === "camiones"
                  ? "bg-amber-700 text-white shadow-sm"
                  : "text-neutral-700 hover:text-neutral-950"
              }`}
            >
              Camiones ({totalTruckCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup("agricolas")}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold uppercase tracking-wide transition cursor-pointer ${
                activeGroup === "agricolas"
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-neutral-700 hover:text-neutral-950"
              }`}
            >
              Agrícolas y Viales ({totalAgroCount})
            </button>
          </div>
        </div>

        {/* Grupos por Aro */}
        <div className="space-y-10">
          {sizesByRim.map(({ rim, sizes }) => (
            <div key={rim} className="space-y-4">
              <h3 className="text-lg font-black uppercase tracking-tight text-neutral-900 flex items-center gap-2">
                <span>Aro {rim}</span>
                <span className="text-xs font-semibold text-neutral-400">({sizes.length})</span>
              </h3>

              <div className="flex flex-wrap gap-2.5">
                {sizes.map((size) => {
                  const isSelected = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onSelectSize(size)}
                      className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 shadow-sm ${
                        isSelected
                          ? "bg-neutral-900 text-white shadow-md scale-105"
                          : "bg-white text-neutral-700 border border-neutral-200 hover:border-neutral-900 hover:bg-neutral-900 hover:text-white hover:scale-[1.03]"
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
