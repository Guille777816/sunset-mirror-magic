import type { BrandGuide } from "./types";

export const BRANDS_EMERGING: BrandGuide[] = [
  {
    slug: "baic",
    name: "BAIC",
    origin: "China",
    category: "emergentes",
    coverImage: "/images/revista/baic.webp",
    coverCaption: "BAIC X55 II en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#b91c1c",
    accentTo: "#18181b",
    tagline: "X35, X55 II, X55 Plus, BJ30, BJ40 Plus, U5 Plus y EU5 Eléctrico",
    intro:
      "Una de las marcas chinas de mayor crecimiento en Argentina, con SUVs urbanos, híbridos y 4x4 de chasis robusto.",
    models: [
      {
        name: "BAIC X35, X55 II, BJ30, BJ40, U5 Plus y EU5",
        rows: [
          {
            generation: "X35 / X25 / U5 Plus / EU5",
            years: "2018–2026",
            versions: "Fashion, Luxury, Sedán y Eléctrico",
            rim: '16" / 17"',
            front: "205/60R16 · 215/50R17 · 215/55R17",
            recommended: "Michelin Primacy 4+ / e.Primacy",
          },
          {
            generation: "X55 II / X55 Plus / X7",
            years: "2022–2026",
            versions: "1.5 Turbo Luxury / Plus",
            rim: '18" / 19"',
            front: "225/60R18 · 225/55R19 · 235/55R19",
            recommended: "Primacy SUV+ / Pilot Sport 4 SUV",
          },
          {
            generation: "BJ30 Hybrid / BJ40 Plus / BJ60",
            years: "2022–2026",
            versions: "4x4 Off-Road y Híbrido",
            rim: '17" / 18" / 19"',
            front: "265/65R17 · 235/60R19 · 265/60R18",
            recommended: "Michelin LTX Force / Primacy SUV+",
          },
        ],
      },
    ],
  },
  {
    slug: "byd",
    name: "BYD",
    origin: "China",
    category: "electricos",
    featured: true,
    coverImage: "/images/revista/byd.webp",
    coverCaption: "BYD Yuan Pro en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#0f766e",
    accentTo: "#0f172a",
    tagline: "Dolphin Mini, Dolphin, Yuan Pro / Plus, Song Pro / Plus, Seal y Shark",
    intro:
      "Líder mundial en movilidad eléctrica e híbrida enchufable (DM-i). Los neumáticos Michelin e.Primacy y Pilot Sport EV maximizan autonomía y silencio en cabina.",
    models: [
      {
        name: "BYD Dolphin Mini, Yuan, Song, Seal, Tang y Shark",
        rows: [
          {
            generation: "Dolphin Mini (Seagull) / Dolphin",
            years: "2023–2026",
            versions: "Eléctrico Urbano",
            rim: '16"',
            front: "175/55R16 · 195/60R16",
            recommended: "Michelin e.Primacy / Energy XM2+",
          },
          {
            generation: "Yuan Pro / Yuan Plus / Song Pro & Plus DM-i",
            years: "2022–2026",
            versions: "SUV Eléctrico / Híbrido Enchufable",
            rim: '17" / 18" / 19"',
            front: "215/60R17 · 215/55R18 · 225/60R18 · 235/50R19",
            recommended: "Michelin e.Primacy / Primacy SUV+",
          },
          {
            generation: "BYD Seal / Han / Tang",
            years: "2023–2026",
            versions: "AWD Performance / Gran Turismo EV",
            rim: '19" / 20" / 21"',
            front: "235/45R19 · 245/45R19 · 265/45R21",
            recommended: "Michelin Pilot Sport EV / PS4",
            continentalOE: "EcoContact 6 Q / SportContact 7",
          },
          {
            generation: "BYD Shark (Pickup Híbrida)",
            years: "2025–2026",
            versions: "DMO 4x4",
            rim: '18"',
            front: "265/65R18",
            recommended: "Michelin LTX Trail / LTX Force",
          },
        ],
      },
    ],
  },
  {
    slug: "chery",
    name: "Chery",
    origin: "China",
    category: "emergentes",
    coverImage: "/images/revista/chery.webp",
    coverCaption: "Chery Tiggo 7 Pro en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#b91c1c",
    accentTo: "#1f2937",
    tagline: "Tiggo 2, Tiggo 4 Pro, Tiggo 7 Pro, Tiggo 8 Pro, Arrizo y QQ",
    intro:
      "Amplia trayectoria en Argentina con toda la familia de SUVs Tiggo y autos urbanos.",
    models: [
      {
        name: "Chery Tiggo 2, 3, 4 Pro, 7 Pro, 8 Pro y QQ",
        rows: [
          {
            generation: "Tiggo 2 / Tiggo 2 Pro / Tiggo 3 / Tiggo 4 Pro",
            years: "2016–2026",
            versions: "Comfort, Luxury, CVT",
            rim: '16" / 17"',
            front: "205/55R16 · 215/65R16 · 215/60R17",
            recommended: "Michelin Primacy 4+ / Primacy SUV+",
          },
          {
            generation: "Tiggo 7 Pro / Tiggo 8 Pro / Hybrid",
            years: "2021–2026",
            versions: "1.5T / 1.6T / Plug-In Hybrid",
            rim: '18" / 19"',
            front: "225/60R18 · 235/55R18 · 235/50R19",
            recommended: "Primacy SUV+ / Pilot Sport 4 SUV",
          },
          {
            generation: "QQ / Fulwin / Arrizo 5",
            years: "2010–2022",
            versions: "Light, Confort, Luxury",
            rim: '13" / 14" / 15" / 16"',
            front: "155/65R13 · 165/60R14 · 195/55R15 · 205/55R16",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "haval",
    name: "Haval",
    origin: "China",
    category: "emergentes",
    accentFrom: "#1e293b",
    accentTo: "#991b1b",
    coverImage: "/images/revista/haval.webp",
    coverCaption: "Haval H6 — Showroom Le Radial SRL",
    tagline: "Jolion, Jolion Pro HEV, H6, H6 GT, H6 HEV y H2",
    intro:
      "Especialista en SUVs modernos y versiones híbridas HEV del grupo GWM.",
    models: [
      {
        name: "Haval Jolion, H6, H6 GT y H2",
        rows: [
          {
            generation: "Jolion / Jolion Pro / HEV",
            years: "2021–2026",
            versions: "1.5T / Híbrido",
            rim: '17" / 18"',
            front: "215/60R17 · 225/55R18",
            recommended: "Michelin Primacy 4+ / Primacy SUV+",
          },
          {
            generation: "H6 (3ra Gen) / H6 HEV / H6 GT",
            years: "2018–2026",
            versions: "2.0T 4WD / Híbrido / GT Coupé",
            rim: '18" / 19"',
            front: "225/60R18 · 225/55R19 · 235/55R19",
            recommended: "Primacy SUV+ / Pilot Sport 4 SUV",
          },
        ],
      },
    ],
  },
  {
    slug: "gwm",
    name: "GWM",
    origin: "China",
    category: "emergentes",
    accentFrom: "#18181b",
    accentTo: "#334155",
    coverImage: "/images/revista/gwm.webp",
    coverCaption: "GWM Haval Jolion — Showroom Le Radial SRL",
    tagline: "Poer, Tank 300, Ora 03 Eléctrico y gama Haval",
    intro:
      "Great Wall Motors (GWM) integra pickups medianas Poer, el todoterreno Tank 300 y el eléctrico Ora 03.",
    models: [
      {
        name: "GWM Poer, Tank 300 y Ora 03",
        rows: [
          {
            generation: "GWM Poer (4x2 / 4x4)",
            years: "2022–2026",
            versions: "Elite / Super Luxury 2.0 TD",
            rim: '17" / 18"',
            front: "245/70R17 · 265/60R18",
            recommended: "Michelin LTX Force / LTX Trail",
          },
          {
            generation: "Tank 300 / Ora 03 EV",
            years: "2023–2026",
            versions: "Tank 300 4x4 · Ora 03 Eléctrico",
            rim: '17" / 18"',
            front: "265/65R17 · 215/50R18",
            recommended: "LTX Force / e.Primacy",
          },
        ],
      },
    ],
  },
  {
    slug: "great-wall",
    name: "Great Wall",
    origin: "China",
    category: "pickups",
    accentFrom: "#374151",
    accentTo: "#111827",
    coverImage: "/images/revista/great-wall.webp",
    coverCaption: "Great Wall Wingle 7 — Showroom Le Radial SRL",
    tagline: "Wingle 5, Wingle 7 y Poer — Pickups de trabajo y uso mixto",
    intro:
      "Pickups con chasis de largueros diseñadas para carga y caminos mixtos en todo el país.",
    models: [
      {
        name: "Great Wall Wingle 5, Wingle 7 y Poer",
        rows: [
          {
            generation: "Wingle 5 / Wingle 7",
            years: "2018–2026",
            versions: "2.0 TD 4x2 y 4x4 Cabina Simple/Doble",
            rim: '16"',
            front: "235/70R16",
            recommended: "Michelin LTX Force",
          },
          {
            generation: "Poer",
            years: "2022–2026",
            versions: "Elite / Luxury",
            rim: '17" / 18"',
            front: "245/70R17 · 265/60R18",
            recommended: "Michelin LTX Force / LTX Trail",
          },
        ],
      },
    ],
  },
  {
    slug: "jetour",
    name: "Jetour",
    origin: "China",
    category: "emergentes",
    accentFrom: "#1e3a8a",
    accentTo: "#0f172a",
    coverImage: "/images/revista/jetour.webp",
    coverCaption: "Jetour X70, X70 Plus, Dashing y T2 4x4 — Showroom Le Radial SRL",
    tagline: "X70, X70 Plus, Dashing y T2 4x4",
    intro:
      "SUVs familiares de 7 plazas y diseños modernos con rodados de 18\" a 20\".",
    models: [
      {
        name: "Jetour X70, X70 Plus, Dashing y T2",
        rows: [
          {
            generation: "X70 / X70 Plus",
            years: "2021–2026",
            versions: "1.5T / 1.6T 7 Asientos",
            rim: '18" / 20"',
            front: "235/60R18 · 255/45R20",
            recommended: "Primacy SUV+ / Pilot Sport 4 SUV",
          },
          {
            generation: "Dashing / T2",
            years: "2023–2026",
            versions: "1.6T / 2.0T 4x4",
            rim: '19" / 20"',
            front: "235/55R19 · 255/45R20 · 255/55R20",
            recommended: "Pilot Sport 4 SUV / LTX Trail",
          },
        ],
      },
    ],
  },
  {
    slug: "changan",
    name: "Changan",
    origin: "China",
    category: "emergentes",
    coverImage: "/images/revista/changan.webp",
    coverCaption: "Changan UNI-T en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#1d4ed8",
    accentTo: "#111827",
    tagline: "CS15, CS35 Plus, CS55 Plus, UNI-T y utilitarios MD201",
    intro:
      "SUVs urbanos, crossovers modernos y utilitarios livianos con medidas exactas Michelin.",
    models: [
      {
        name: "Changan CS15, CS35 Plus, CS55 Plus y MD201",
        rows: [
          {
            generation: "CS15 / CS35 Plus",
            years: "2018–2026",
            versions: "1.5 / 1.4T Luxury",
            rim: '16" / 17" / 18"',
            front: "205/55R16 · 215/55R17 · 225/45R18",
            recommended: "Michelin Primacy 4+",
          },
          {
            generation: "CS55 Plus / UNI-T / CS75",
            years: "2022–2026",
            versions: "1.5 Turbo",
            rim: '19" / 20"',
            front: "225/55R19 · 245/45R20",
            recommended: "Primacy SUV+ / Pilot Sport 4 SUV",
          },
          {
            generation: "MD201 Cargo / Pickup",
            years: "2018–2026",
            versions: "Utilitario liviano",
            rim: '14"',
            front: "175/70R14C · 185R14C",
            recommended: "Michelin Agilis 3",
          },
        ],
      },
    ],
  },
  {
    slug: "geely",
    name: "Geely",
    origin: "China",
    category: "emergentes",
    accentFrom: "#1e40af",
    accentTo: "#0f172a",
    coverImage: "/images/revista/geely.webp",
    coverCaption: "Geely Starray — Showroom Le Radial SRL",
    tagline: "Coolray, Emgrand, Emgrand X7 Sport, EX5 Eléctrico y Geometry",
    intro:
      "Ingeniería moderna compartida con el grupo Volvo/Geely en sedanes, SUVs y eléctricos.",
    models: [
      {
        name: "Geely Coolray, Emgrand, X7 Sport y EX5",
        rows: [
          {
            generation: "Emgrand 7 / GS / LC",
            years: "2017–2024",
            versions: "GL / GT",
            rim: '16" / 17" / 18"',
            front: "205/55R16 · 215/55R17 · 225/45R18",
            recommended: "Michelin Primacy 4+",
          },
          {
            generation: "Coolray / X7 Sport / EX5 EV",
            years: "2018–2026",
            versions: "1.5T / 2.4 / Eléctrico",
            rim: '18" / 19"',
            front: "215/55R18 · 225/60R18 · 235/50R19",
            recommended: "Primacy SUV+ / e.Primacy",
          },
        ],
      },
    ],
  },
  {
    slug: "mg",
    name: "MG",
    origin: "Reino Unido / China",
    category: "emergentes",
    accentFrom: "#991b1b",
    accentTo: "#18181b",
    coverImage: "/images/revista/mg.webp",
    coverCaption: "MG HS PHEV — Showroom Le Radial SRL",
    tagline: "MG ZS, MG3 Hybrid+, MG4 Electric, MG HS y Cyberster",
    intro:
      "Tradición británica renovada con fuerte foco en SUVs híbridos y 100% eléctricos.",
    models: [
      {
        name: "MG3, MG4 Electric, ZS, HS y Cyberster",
        rows: [
          {
            generation: "MG3 / MG ZS / ZS EV",
            years: "2018–2026",
            versions: "1.5 / Hybrid+ / Eléctrico",
            rim: '16" / 17"',
            front: "195/55R16 · 215/55R17",
            recommended: "Primacy 4+ / e.Primacy",
          },
          {
            generation: "MG4 Electric / MG HS",
            years: "2022–2026",
            versions: "EV / XPower / HS Hybrid",
            rim: '17" / 18" / 19"',
            front: "215/50R17 · 235/45R18 · 235/50R18 · 225/55R19",
            recommended: "e.Primacy / Pilot Sport 4",
          },
        ],
      },
    ],
  },
  {
    slug: "jac",
    name: "JAC",
    origin: "China",
    category: "emergentes",
    accentFrom: "#b91c1c",
    accentTo: "#111827",
    coverImage: "/images/revista/jac.webp",
    coverCaption: "JAC JS8 Pro — Showroom Le Radial SRL",
    tagline: "JS2, JS4, JS6, JS8 Pro, T6, T8 Pickup y camiones X200",
    intro:
      "Gama completa de SUVs familiares, pickups T6/T8 y utilitarios comerciales.",
    models: [
      {
        name: "JAC JS2, JS4, JS6, JS8, T6/T8 y X200",
        rows: [
          {
            generation: "S2 / JS2 / S3 / JS4",
            years: "2018–2026",
            versions: "Intelligent / Flagship",
            rim: '16" / 17"',
            front: "205/55R16 · 215/50R17",
            recommended: "Michelin Primacy 4+",
          },
          {
            generation: "JS6 / JS8 Pro",
            years: "2023–2026",
            versions: "1.5T / 7 Plazas",
            rim: '18" / 19"',
            front: "235/55R18 · 235/50R19",
            recommended: "Michelin Primacy SUV+",
          },
          {
            generation: "T6 / T8 Pickup y X200",
            years: "2018–2026",
            versions: "2.0 TD 4x2 / 4x4 · X200 Utilitario",
            rim: '15" / 17" / 18"',
            front: "195/70R15C · 245/65R17 · 265/60R18",
            recommended: "Michelin Agilis 3 / LTX Force",
          },
        ],
      },
    ],
  },
  {
    slug: "foton",
    name: "Foton",
    origin: "China",
    category: "pickups",
    accentFrom: "#1e3a8a",
    accentTo: "#111827",
    coverImage: "/images/revista/foton.webp?v=2",
    coverCaption: "Foton Aumark y Auman — Showroom Le Radial SRL",
    tagline: "Tunland G7, Tunland V9, TM1, Aumark y View",
    intro:
      "Pickups medianas y full-size junto con utilitarios y camiones livianos de alto rendimiento comercial.",
    models: [
      {
        name: "Foton Tunland, TM1, Aumark y View",
        rows: [
          {
            generation: "Tunland G7 / V7 / V9",
            years: "2018–2026",
            versions: "2.0 TD / 4x4 Mild-Hybrid",
            rim: '17" / 18"',
            front: "265/65R17 · 265/60R18 · 265/70R18",
            recommended: "Michelin LTX Force / LTX Trail",
          },
          {
            generation: "TM1 / Wonder / View / Aumark",
            years: "2018–2026",
            versions: "Utilitarios y camiones livianos",
            rim: '14" / 15" / 16" / 17.5"',
            front: "185R14C · 195R15C · 215/75R17.5",
            recommended: "Michelin Agilis 3 / X Multi Z",
          },
        ],
      },
    ],
  },
  {
    slug: "dfsk",
    name: "DFSK",
    origin: "China",
    category: "pickups",
    coverImage: "/images/revista/dfsk.webp",
    coverCaption: "DFSK C31 Cabina Simple en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#b91c1c",
    accentTo: "#18181b",
    tagline: "C31, C32, C35 Cargo, K01H y Glory 580 / 500",
    intro:
      "Utilitarios livianos de gran volumen de carga y SUVs familiares Glory.",
    models: [
      {
        name: "DFSK C31/C32/C35, K01H y Glory 580",
        rows: [
          {
            generation: "C31 / C32 / C35 / K01H",
            years: "2018–2026",
            versions: "Cabina Simple, Doble y Furgón",
            rim: '14"',
            front: "175/70R14C · 185R14C",
            recommended: "Michelin Agilis 3",
          },
          {
            generation: "Glory 500 / Glory 580",
            years: "2020–2026",
            versions: "1.5 / 1.5T 7 Asientos",
            rim: '17"',
            front: "215/60R17 · 225/60R17",
            recommended: "Michelin Primacy SUV+",
          },
        ],
      },
    ],
  },
  {
    slug: "jmc",
    name: "JMC",
    origin: "China",
    category: "pickups",
    accentFrom: "#1e3a8a",
    accentTo: "#1f2937",
    coverImage: "/images/revista/jmc.webp",
    coverCaption: "JMC Grand Avenue — Showroom Le Radial SRL",
    tagline: "Grand Avenue, Vigus, Boarding y N601 / N800 / N900",
    intro:
      "Pickups de trabajo y camiones urbanos livianos con cubiertas reforzadas de carga.",
    models: [
      {
        name: "JMC Grand Avenue, Vigus y Camiones Serie N",
        rows: [
          {
            generation: "Grand Avenue / Vigus",
            years: "2018–2026",
            versions: "2.3 TD / 2.4 TD 4x2 y 4x4",
            rim: '16" / 17"',
            front: "245/70R16 · 265/65R17",
            recommended: "Michelin LTX Force",
          },
          {
            generation: "N601 / N800 / N900",
            years: "2016–2026",
            versions: "Camión liviano",
            rim: '16" / 17.5"',
            front: "7.00R16 · 215/75R17.5",
            recommended: "Michelin X Multi Z",
          },
        ],
      },
    ],
  },
  {
    slug: "shineray",
    name: "Shineray",
    origin: "China",
    category: "pickups",
    accentFrom: "#b91c1c",
    accentTo: "#1f2937",
    tagline: "T30, T32, X30 Furgón y SWM G01 / G05",
    intro:
      "Utilitarios de reparto urbano y SUVs familiares con cubiertas de carga C y paseo.",
    models: [
      {
        name: "Shineray T30, T32, X30 y G01",
        rows: [
          {
            generation: "T30 / T32 / X30",
            years: "2018–2026",
            versions: "Cabina Simple, Doble y Furgón",
            rim: '14"',
            front: "175/70R14C · 185R14C",
            recommended: "Michelin Agilis 3",
          },
          {
            generation: "SWM G01 / G05",
            years: "2020–2026",
            versions: "SUV 1.5T",
            rim: '17" / 18"',
            front: "225/60R18 · 225/65R17",
            recommended: "Michelin Primacy SUV+",
          },
        ],
      },
    ],
  },
  {
    slug: "kyc",
    name: "KYC",
    origin: "China",
    category: "pickups",
    accentFrom: "#1e40af",
    accentTo: "#18181b",
    coverImage: "/images/revista/kyc.webp",
    coverCaption: "KYC Mamut Cabina Simple — Showroom Le Radial SRL",
    tagline: "Mamut T3 Cabina Simple/Doble y Furgón Box",
    intro:
      "Utilitarios livianos de reparto urbano diseñados para máxima durabilidad con cubiertas de carga.",
    models: [
      {
        name: "KYC Mamut (Cabina Simple, Doble y Box)",
        rows: [
          {
            generation: "Mamut 1.5",
            years: "2019–2026",
            versions: "Cabina Simple, Doble y Furgón",
            rim: '14"',
            front: "175/70R14C · 185R14C",
            recommended: "Michelin Agilis 3",
          },
        ],
      },
    ],
  },
  {
    slug: "lifan",
    name: "Lifan",
    origin: "China",
    category: "emergentes",
    accentFrom: "#1d4ed8",
    accentTo: "#18181b",
    coverImage: "/images/revista/lifan.webp",
    coverCaption: "Lifan Foison Truck — Showroom Le Radial SRL",
    tagline: "X60, X70, Myway y Foison Truck / Cargo",
    intro:
      "SUVs accesibles y utilitarios Foison con amplia presencia en Argentina.",
    models: [
      {
        name: "Lifan X60, X70, Myway y Foison",
        rows: [
          {
            generation: "X60 / X70 / Myway",
            years: "2016–2022",
            versions: "1.8 / 2.0 SUV 5 y 7 plazas",
            rim: '16" / 17" / 18"',
            front: "215/65R16 · 215/55R17 · 225/55R18",
            recommended: "Michelin Primacy SUV+",
          },
          {
            generation: "Foison Truck / Cargo / Box",
            years: "2016–2022",
            versions: "1.3 Utilitario",
            rim: '14"',
            front: "175/70R14C",
            recommended: "Michelin Agilis 3",
          },
        ],
      },
    ],
  },
  {
    slug: "faw",
    name: "FAW",
    origin: "China",
    category: "pickups",
    coverImage: "/images/revista/faw.webp",
    coverCaption: "FAW Bestune B70 en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#1e3a8a",
    accentTo: "#111827",
    tagline: "Bestune B70, X40, T77 y utilitarios Actis V80",
    intro:
      "Sedanes ejecutivos Bestune, SUVs compactos y utilitarios del gigante chino FAW.",
    models: [
      {
        name: "FAW Bestune B70, X40 / T77 y Actis V80",
        rows: [
          {
            generation: "Bestune B70",
            years: "2021–2026",
            versions: "1.5T / 2.0T Fastback Sedán",
            rim: '18" / 19"',
            front: "225/50R18 · 225/45R19",
            recommended: "Michelin Primacy 4+ / Pilot Sport 5",
          },
          {
            generation: "Actis V80 / T80",
            years: "2018–2025",
            versions: "Furgón / Cabina Simple",
            rim: '14"',
            front: "175/70R14C · 185R14C",
            recommended: "Michelin Agilis 3",
          },
          {
            generation: "X40 / T77",
            years: "2019–2025",
            versions: "SUV 1.6 / 1.5T",
            rim: '17" / 18"',
            front: "215/55R17 · 215/55R18",
            recommended: "Michelin Primacy 4+",
          },
        ],
      },
    ],
  },
  {
    slug: "gac",
    name: "GAC",
    origin: "China",
    category: "emergentes",
    accentFrom: "#334155",
    accentTo: "#0f172a",
    coverImage: "/images/revista/gac.webp",
    coverCaption: "GAC Emkoo — Showroom Le Radial SRL",
    tagline: "GS3 Emzoom, Emkoo, GS8 y Aion Eléctricos",
    intro:
      "Diseño futurista y SUVs de alta tecnología con rodados de 18\" a 20\".",
    models: [
      {
        name: "GAC GS3 Emzoom, Emkoo, GS8 y Aion",
        rows: [
          {
            generation: "GS3 Emzoom / Emkoo / Aion Y",
            years: "2023–2026",
            versions: "1.5T / Hybrid / EV",
            rim: '18" / 19"',
            front: "225/55R18 · 235/50R19 · 215/55R17",
            recommended: "Primacy 4+ / Primacy SUV+",
          },
          {
            generation: "GS8",
            years: "2023–2026",
            versions: "2.0T AWD 7 Plazas",
            rim: '20"',
            front: "255/50R20",
            recommended: "Michelin Pilot Sport 4 SUV",
          },
        ],
      },
    ],
  },
  {
    slug: "kaiyi",
    name: "Kaiyi",
    origin: "China",
    category: "emergentes",
    accentFrom: "#0f766e",
    accentTo: "#111827",
    coverImage: "/images/revista/kaiyi.webp",
    coverCaption: "Kaiyi X3, X3 Pro, X7 y E5 — Showroom Le Radial SRL",
    tagline: "Kaiyi X3, X3 Pro, X7 y E5",
    intro:
      "Crossovers urbanos y SUVs modernos con rodados de 17\" y 18\".",
    models: [
      {
        name: "Kaiyi X3, X3 Pro y X7",
        rows: [
          {
            generation: "X3 / X3 Pro / E5",
            years: "2023–2026",
            versions: "1.5 / 1.5 Turbo CVT",
            rim: '17" / 18"',
            front: "215/60R17 · 215/55R18 · 205/50R17",
            recommended: "Michelin Primacy 4+",
          },
        ],
      },
    ],
  },
  {
    slug: "maxus",
    name: "Maxus",
    origin: "China",
    category: "pickups",
    accentFrom: "#1e293b",
    accentTo: "#0f172a",
    coverImage: "/images/revista/maxus.webp",
    coverCaption: "Maxus T90 — Showroom Le Radial SRL",
    tagline: "T60, T90 EV, D90, eDeliver 3 / 9 y V80",
    intro:
      "Pickups medianas y vans comerciales eléctricas y diésel del grupo SAIC.",
    models: [
      {
        name: "Maxus T60, T90, D90 y eDeliver",
        rows: [
          {
            generation: "T60 / T90 / D90",
            years: "2020–2026",
            versions: "2.0 TD 4x4 / EV",
            rim: '17" / 18"',
            front: "245/65R17 · 255/60R18",
            recommended: "Michelin LTX Force / LTX Trail",
          },
          {
            generation: "eDeliver 3 / eDeliver 9 / V80",
            years: "2021–2026",
            versions: "Furgón Eléctrico / Diésel",
            rim: '15" / 16"',
            front: "185/65R15C · 215/75R16C",
            recommended: "Michelin Agilis 3",
          },
        ],
      },
    ],
  },
  {
    slug: "souest",
    name: "Soueast (Souest)",
    origin: "China",
    category: "emergentes",
    accentFrom: "#1e3a8a",
    accentTo: "#18181b",
    tagline: "DX3, DX7, S06, S07 y S09",
    intro:
      "SUVs de diseño estilizado con medidas modernas en 17\" a 19\".",
    models: [
      {
        name: "Soueast DX3, DX7, S06 y S07",
        rows: [
          {
            generation: "DX3 / DX7 / S06 / S07",
            years: "2019–2026",
            versions: "1.5T / 1.6T",
            rim: '17" / 18" / 19"',
            front: "215/60R17 · 235/60R18 · 235/55R19",
            recommended: "Michelin Primacy SUV+",
          },
        ],
      },
    ],
  },
  {
    slug: "ssangyong",
    name: "SsangYong (KGM)",
    origin: "Corea del Sur",
    category: "pickups",
    accentFrom: "#1e3a8a",
    accentTo: "#0f172a",
    tagline: "Tivoli, Korando, Torres, Rexton, Musso y Actyon",
    intro:
      "Especialista coreano en SUVs y pickups 4x4 robustas con medidas de 16\" a 20\".",
    models: [
      {
        name: "SsangYong Tivoli, Korando, Torres, Rexton y Musso",
        rows: [
          {
            generation: "Tivoli / Korando / Torres",
            years: "2016–2026",
            versions: "1.6 / 1.5T AWD",
            rim: '16" / 18" / 19"',
            front: "205/60R16 · 215/45R18 · 235/55R18 · 235/50R19",
            recommended: "Primacy 4+ / Primacy SUV+",
          },
          {
            generation: "Rexton / Musso / Actyon / Kyron",
            years: "2008–2026",
            versions: "2.2 TD 4x4 Pickup y SUV",
            rim: '17" / 18" / 20"',
            front: "235/70R17 · 255/60R18 · 255/50R20",
            recommended: "Michelin LTX Force / Pilot Sport 4 SUV",
          },
        ],
      },
    ],
  },
  {
    slug: "arcfox",
    name: "Arcfox",
    origin: "China",
    category: "electricos",
    coverImage: "/images/revista/arcfox.webp",
    coverCaption: "Arcfox Alpha S5 en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#0369a1",
    accentTo: "#0f172a",
    tagline: "Alpha S5, Alpha S, Alpha T y Alpha T5 — Gama eléctrica premium del grupo BAIC",
    intro:
      "Vehículos 100% eléctricos de alto desempeño desarrollados junto a Magna, equipados con neumáticos de baja resistencia y silencio acústico.",
    models: [
      {
        name: "Arcfox Alpha S5, Alpha S, Alpha T y Alpha T5",
        rows: [
          {
            generation: "Alpha S5 / Alpha S / Alpha T / Alpha T5",
            years: "2022–2026",
            versions: "EV RWD y AWD",
            rim: '19" / 20"',
            front: "235/50R19 · 245/45R19 · 245/45R20",
            recommended: "Michelin Pilot Sport EV / e.Primacy",
          },
        ],
      },
    ],
  },
  {
    slug: "jmev",
    name: "JMEV",
    origin: "China",
    category: "electricos",
    accentFrom: "#0f766e",
    accentTo: "#0f172a",
    coverImage: "/images/revista/jmev.webp",
    coverCaption: "JMEV EV3 — Showroom Le Radial SRL",
    tagline: "JMEV EV3 / Easy 3 y GSE — Movilidad urbana 100% eléctrica",
    intro:
      "Compactos y sedanes eléctricos pensados para eficiencia máxima en ciudad.",
    models: [
      {
        name: "JMEV Easy 3 (EV3) y GSE",
        rows: [
          {
            generation: "Easy 3 (EV3) / GSE",
            years: "2023–2026",
            versions: "100% Eléctrico",
            rim: '15" / 17"',
            front: "175/60R15 · 215/50R17",
            recommended: "Michelin Energy XM2+ / e.Primacy",
          },
        ],
      },
    ],
  },
  {
    slug: "sero-electric",
    name: "Sero Electric",
    origin: "Argentina",
    category: "electricos",
    accentFrom: "#047857",
    accentTo: "#0f172a",
    tagline: "Sedán, Cargo Alto y Cargo Bajo — Microvehículo eléctrico nacional",
    intro:
      "Vehículo eléctrico fabricado en Argentina para logística urbana, barrios privados y predios industriales.",
    models: [
      {
        name: "Sero Electric Sedán y Cargo",
        rows: [
          {
            generation: "Sedán / Cargo Alto / Cargo Bajo",
            years: "2019–2026",
            versions: "Eléctrico L6e",
            rim: '13"',
            front: "145/70R13 · 155/70R13",
            recommended: "Michelin Energy XM2+ (consultar equivalencia en 13\")",
          },
        ],
      },
    ],
  },
  {
    slug: "volt-motors",
    name: "Volt Motors",
    origin: "Argentina",
    category: "electricos",
    accentFrom: "#0284c7",
    accentTo: "#0f172a",
    tagline: "Volt e1, w1 y z1 — Movilidad eléctrica diseñada en Córdoba",
    intro:
      "Vehículos eléctricos livianos desarrollados en Argentina para traslados urbanos y utilitarios.",
    models: [
      {
        name: "Volt e1, w1 y z1",
        rows: [
          {
            generation: "e1 / w1 / z1",
            years: "2020–2026",
            versions: "Urbano / Utilitario Eléctrico",
            rim: '13" / 14"',
            front: "155/65R14 · 165/65R14",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "xev",
    name: "XEV",
    origin: "Italia",
    category: "electricos",
    accentFrom: "#0d9488",
    accentTo: "#18181b",
    tagline: "XEV Yoyo — Microauto eléctrico urbano con baterías intercambiables",
    intro:
      "Microvehículo eléctrico italiano de agilidad urbana con neumáticos livianos de baja resistencia.",
    models: [
      {
        name: "XEV Yoyo",
        rows: [
          {
            generation: "Yoyo / Yoyo Pro",
            years: "2022–2026",
            versions: "100% Eléctrico Urbano",
            rim: '14" / 15"',
            front: "155/65R14 · 155/60R15",
            recommended: "Michelin Energy Saver+ / Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "zoyte",
    name: "Zotye (Zoyte)",
    origin: "China",
    category: "emergentes",
    accentFrom: "#334155",
    accentTo: "#111827",
    tagline: "T600, T700, Nomad y Z100",
    intro:
      "SUVs y compactos con medidas habituales de 14\" a 18\".",
    models: [
      {
        name: "Zotye T600, Nomad y Z100",
        rows: [
          {
            generation: "T600 / T700 / Nomad",
            years: "2012–2021",
            versions: "1.5T / 2.0T",
            rim: '15" / 17" / 18"',
            front: "205/70R15 · 235/65R17 · 235/60R18",
            recommended: "Michelin Primacy SUV+ / LTX Force",
          },
        ],
      },
    ],
  },
  {
    slug: "gmc",
    name: "GMC",
    origin: "Estados Unidos",
    category: "pickups",
    accentFrom: "#991b1b",
    accentTo: "#111827",
    coverImage: "/images/revista/gmc.webp",
    coverCaption: "GMC Sierra 1500 AT4 — Showroom Le Radial SRL",
    tagline: "Sierra 1500/2500, Yukon, Acadia y Hummer EV",
    intro:
      "Pickups full-size y SUVs americanos de gran porte con neumáticos reforzados de alto índice de carga.",
    models: [
      {
        name: "GMC Sierra, Yukon y Acadia",
        rows: [
          {
            generation: "Sierra 1500 / Yukon / Denali",
            years: "2014–2026",
            versions: "5.3 / 6.2 V8",
            rim: '18" / 20" / 22"',
            front: "265/65R18 · 275/60R20 · 275/50R22",
            recommended: "Michelin LTX Force / Primacy LTX",
          },
        ],
      },
    ],
  },
  {
    slug: "daewoo",
    name: "Daewoo",
    origin: "Corea del Sur",
    category: "emergentes",
    coverImage: "/images/revista/daewoo.webp",
    coverCaption: "Daewoo Matiz en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#1e3a8a",
    accentTo: "#18181b",
    tagline: "Matiz, Tico, Lanos, Nubira, Leganza y Damas",
    intro:
      "Clásicos compactos coreanos con fuerte presencia en Argentina, equipables con Michelin Energy XM2+.",
    models: [
      {
        name: "Daewoo Matiz, Lanos, Nubira y Leganza",
        rows: [
          {
            generation: "Matiz / Lanos / Nubira / Leganza",
            years: "1996–2005",
            versions: "SE / SX / CDX",
            rim: '13" / 14" / 15"',
            front: "155/65R13 · 175/70R13 · 185/60R14 · 195/55R15",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "daihatsu",
    name: "Daihatsu",
    origin: "Japón",
    category: "emergentes",
    coverImage: "/images/revista/daihatsu.webp",
    coverCaption: "Daihatsu New Terios en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#991b1b",
    accentTo: "#18181b",
    tagline: "Terios, Charade, Sirion, Cuore y Feroza",
    intro:
      "Compactos japoneses y mini-SUVs 4x4 recordados por su fiabilidad mecánica.",
    models: [
      {
        name: "Daihatsu Terios, Sirion, Charade y Feroza",
        rows: [
          {
            generation: "Terios / Feroza",
            years: "1995–2012",
            versions: "1.3 / 1.5 / 1.6 4x4",
            rim: '15" / 16"',
            front: "205/70R15 · 215/65R16",
            recommended: "Michelin LTX Force",
          },
          {
            generation: "Cuore / Charade / Sirion / Move",
            years: "1994–2010",
            versions: "Urbanos",
            rim: '13" / 14"',
            front: "155/65R13 · 165/65R14 · 175/65R14",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "rover",
    name: "Rover",
    origin: "Reino Unido",
    category: "emergentes",
    accentFrom: "#7f1d1d",
    accentTo: "#1e293b",
    tagline: "Rover 25, 45, 75, 200, 400 y 600",
    intro:
      "Clásicos sedanes y hatchbacks británicos con rodados de 14\" a 16\".",
    models: [
      {
        name: "Rover 25, 45, 75, 200 y 400",
        rows: [
          {
            generation: "200 / 25 / 400 / 45 / 75",
            years: "1995–2005",
            versions: "1.4 / 1.6 / 2.0 / 2.5 V6",
            rim: '14" / 15" / 16"',
            front: "175/65R14 · 185/55R15 · 195/65R15 · 205/55R16",
            recommended: "Michelin Energy XM2+ / Primacy 4+",
          },
        ],
      },
    ],
  },
  {
    slug: "saab",
    name: "Saab",
    origin: "Suecia",
    category: "emergentes",
    accentFrom: "#1e3a8a",
    accentTo: "#18181b",
    tagline: "Saab 9-3, 9-5 y 900 Turbo / Aero",
    intro:
      "Íconos suecos turboalimentados con gran estabilidad en ruta.",
    models: [
      {
        name: "Saab 9-3, 9-5 y 900",
        rows: [
          {
            generation: "9-3 / 9-5 / Aero",
            years: "1998–2011",
            versions: "2.0T / 2.3T / 2.8 V6 Aero",
            rim: '16" / 17" / 18"',
            front: "205/55R16 · 215/55R16 · 225/45R17 · 235/45R17 · 225/45R18",
            recommended: "Michelin Primacy 4+ / Pilot Sport 5",
          },
        ],
      },
    ],
  },
  {
    slug: "lada",
    name: "Lada",
    origin: "Rusia",
    category: "emergentes",
    accentFrom: "#334155",
    accentTo: "#111827",
    coverImage: "/images/revista/lada.webp",
    coverCaption: "Lada Niva 4x4 y Lada Niva Sport Rally — Showroom Le Radial SRL",
    tagline: "Lada Niva 4x4, Samara y Laika",
    intro:
      "El legendario todoterreno Niva 4x4 y los clásicos compactos con medidas exactas disponibles.",
    models: [
      {
        name: "Lada Niva 4x4 y Clásicos",
        rows: [
          {
            generation: "Niva 4x4",
            years: "1990–2020",
            versions: "1.6 / 1.7 4x4",
            rim: '16"',
            front: "185/75R16 · 195/80R15 (llanta 15\")",
            recommended: "All-Terrain / LTX Force",
          },
          {
            generation: "Samara / Laika",
            years: "1991–2000",
            versions: "Sedán / Hatchback",
            rim: '13"',
            front: "165/70R13 · 175/70R13",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "tata",
    name: "Tata",
    origin: "India",
    category: "pickups",
    accentFrom: "#1d4ed8",
    accentTo: "#18181b",
    tagline: "Sumo, Telcoline, Safari y Xenon",
    intro:
      "Vehículos utilitarios y pickups de trabajo pesado con rodados de 15\" y 16\".",
    models: [
      {
        name: "Tata Sumo, Telcoline y Safari",
        rows: [
          {
            generation: "Sumo / Telcoline / Safari / Xenon",
            years: "1997–2015",
            versions: "1.9 / 2.2 Diésel 4x2 y 4x4",
            rim: '15" / 16"',
            front: "215/75R15 · 235/70R16",
            recommended: "Michelin LTX Force",
          },
        ],
      },
    ],
  },
  {
    slug: "proton",
    name: "Proton",
    origin: "Malasia",
    category: "emergentes",
    accentFrom: "#1e3a8a",
    accentTo: "#18181b",
    coverImage: "/images/revista/proton.webp",
    coverCaption: "Proton Wira — Showroom Le Radial SRL",
    tagline: "Persona, Wira, Satria y 400 Series",
    intro:
      "Sedanes y hatchbacks compactos con mecánica derivada de Mitsubishi.",
    models: [
      {
        name: "Proton Persona / 415 / 416 / 420",
        rows: [
          {
            generation: "Persona / Wira / Satria",
            years: "1995–2003",
            versions: "1.5 / 1.6 / 2.0D",
            rim: '14" / 15"',
            front: "175/70R14 · 185/65R14 · 195/55R15",
            recommended: "Michelin Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "asia",
    name: "Asia Motors",
    origin: "Corea del Sur",
    category: "pickups",
    coverImage: "/images/revista/asia.webp",
    coverCaption: "Asia Rocsta 4x4 en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#334155",
    accentTo: "#0f172a",
    tagline: "Rocsta 4x4, Towner y Topic — Clásico todoterreno y utilitarios",
    intro:
      "El clásico 4x4 Asia Rocsta junto con las minivans urbanas y utilitarios de reparto Towner y Topic.",
    models: [
      {
        name: "Asia Rocsta 4x4, Towner y Topic",
        rows: [
          {
            generation: "Rocsta 4x4",
            years: "1992–1999",
            versions: "1.8 Nafta / 2.2 Diésel 4x4",
            rim: '15"',
            front: "205/75R15 · 215/75R15 · 235/75R15",
            recommended: "Michelin LTX Force / BFGoodrich All-Terrain",
          },
          {
            generation: "Towner / Topic",
            years: "1993–2002",
            versions: "Furgón / Minibús",
            rim: '12" / 14"',
            front: "155R12C · 185R14C · 195R14C",
            recommended: "Michelin Agilis 3",
          },
        ],
      },
    ],
  },
  {
    slug: "autobianchi",
    name: "Autobianchi",
    origin: "Italia",
    category: "emergentes",
    coverImage: "/images/revista/autobianchi.webp",
    coverCaption: "Autobianchi Bianchina Trasformabile en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#991b1b",
    accentTo: "#18181b",
    tagline: "Bianchina, A112, A112 Abarth y Y10 — Clásicos italianos de colección",
    intro:
      "Pequeños deportivos y clásicos urbanos italianos de colección.",
    models: [
      {
        name: "Autobianchi Bianchina, A112 / Abarth y Y10",
        rows: [
          {
            generation: "Bianchina Trasformabile / Cabriolet",
            years: "1957–1969",
            versions: "Clásico de colección",
            rim: '12"',
            front: "125R12 · 135/80R12",
            recommended: "Michelin Classic / Colección",
          },
          {
            generation: "A112 / Y10",
            years: "1975–1995",
            versions: "Junior, Elite, Abarth 70HP",
            rim: '13"',
            front: "145/70R13 · 155/70R13 · 165/70R13",
            recommended: "Michelin Classic / Energy XM2+",
          },
        ],
      },
    ],
  },
  {
    slug: "borgward",
    name: "Borgward",
    origin: "Alemania / Argentina",
    category: "emergentes",
    coverImage: "/images/revista/borgward.webp",
    coverCaption: "Borgward BX7 TS en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#7f1d1d",
    accentTo: "#18181b",
    tagline: "Isabella Clásico y modernos SUVs BX5 / BX7",
    intro:
      "Marca histórica con fuerte vínculo industrial con Argentina y su línea moderna de SUVs.",
    models: [
      {
        name: "Borgward Isabella y SUVs BX5 / BX7",
        rows: [
          {
            generation: "Isabella (Clásico) / BX5 / BX7",
            years: "1955–2020",
            versions: "Clásico 13\"/14\" y SUVs modernos 18\"",
            rim: '14" / 18"',
            front: "175/80R14 · 225/60R18 · 235/60R18",
            recommended: "Michelin Primacy SUV+ / Classic",
          },
        ],
      },
    ],
  },
  {
    slug: "dacia",
    name: "Dacia",
    origin: "Rumania / Europa",
    category: "populares",
    coverImage: "/images/revista/dacia.webp",
    coverCaption: "Dacia Sandero Stepway en el showroom de Le Radial SRL — Ultra High Performance.",
    accentFrom: "#3f6212",
    accentTo: "#18181b",
    tagline: "Duster, Sandero, Stepway, Jogger y Spring Electric — Equipo Original Continental",
    intro:
      "Gama europea hermana de Renault con amplia homologación de fábrica Continental EcoContact 6 y CrossContact.",
    models: [
      {
        name: "Dacia Sandero, Stepway, Duster, Jogger y Spring",
        rows: [
          {
            generation: "Sandero / Stepway / Jogger",
            years: "2014–2026",
            versions: "Essential, Expression, Extreme",
            rim: '15" / 16"',
            front: "185/65R15 · 205/60R16",
            recommended: "Michelin Energy XM2+ / Primacy 4+",
            continentalOE: "EcoContact 6 / UltraContact",
          },
          {
            generation: "Duster (2da y 3ra Gen)",
            years: "2018–2026",
            versions: "4x2 / 4x4 / Hybrid 140",
            rim: '16" / 17" / 18"',
            front: "215/65R16 · 215/60R17 · 215/60R18",
            recommended: "Michelin LTX Force / Primacy SUV+",
            continentalOE: "EcoContact 6 / CrossContact LX2",
          },
          {
            generation: "Spring Electric",
            years: "2021–2026",
            versions: "100% Eléctrico Urbano",
            rim: '14" / 15"',
            front: "165/70R14 · 165/65R15",
            recommended: "Michelin Energy XM2+",
            continentalOE: "EcoContact 6",
          },
        ],
      },
    ],
  },
  {
    slug: "opel",
    name: "Opel",
    origin: "Alemania",
    category: "populares",
    accentFrom: "#ca8a04",
    accentTo: "#18181b",
    coverImage: "/images/revista/opel.webp",
    coverCaption: "Opel Grandland GSe — Showroom Le Radial SRL",
    tagline: "Corsa, Astra, Mokka, Crossland, Grandland y Combo — Equipo Original Continental",
    intro:
      "Ingeniería alemana de Stellantis equipada de origen con Continental EcoContact 6, PremiumContact 7 y Michelin Primacy.",
    models: [
      {
        name: "Opel Corsa, Astra, Mokka, Crossland y Grandland",
        rows: [
          {
            generation: "Corsa / Corsa-e",
            years: "2015–2026",
            versions: "Edition, GS, Electric",
            rim: '16" / 17"',
            front: "195/55R16 · 205/45R17",
            recommended: "Michelin Primacy 4+ / Pilot Sport 5",
            continentalOE: "EcoContact 6 / EcoContact 6 Q",
          },
          {
            generation: "Astra / Mokka / Crossland",
            years: "2016–2026",
            versions: "Turbo / Hybrid / Electric",
            rim: '16" / 17" / 18"',
            front: "205/55R16 · 215/60R17 · 215/55R18 · 225/45R17",
            recommended: "Michelin Primacy 4+ / e.Primacy",
            continentalOE: "EcoContact 6 / PremiumContact 7",
          },
          {
            generation: "Grandland / Combo / Vivaro",
            years: "2018–2026",
            versions: "SUV Hybrid / Utilitarios",
            rim: '16" / 18" / 19"',
            front: "225/55R18 · 235/50R19 · 215/65R16C",
            recommended: "Primacy 4+ / Pilot Sport 4 SUV / Agilis 3",
            continentalOE: "EcoContact 6 Q / VanContact Ultra",
          },
        ],
      },
    ],
  },
  {
    slug: "skoda",
    name: "Škoda",
    origin: "República Checa",
    category: "populares",
    accentFrom: "#15803d",
    accentTo: "#0f172a",
    tagline: "Fabia, Scala, Octavia, Kamiq, Karoq, Kodiaq y Enyaq — Equipo Original Continental",
    intro:
      "Toda la gama del Grupo Volkswagen/Škoda sale equipada de fábrica con neumáticos Continental EcoContact 6, PremiumContact 7 y SportContact 7.",
    models: [
      {
        name: "Škoda Fabia, Octavia, Kamiq, Karoq, Kodiaq y Enyaq",
        rows: [
          {
            generation: "Fabia / Scala / Kamiq",
            years: "2018–2026",
            versions: "1.0 / 1.5 TSI Monte Carlo",
            rim: '16" / 17" / 18"',
            front: "195/55R16 · 205/55R17 · 215/45R18",
            recommended: "Michelin Primacy 4+ / Pilot Sport 5",
            continentalOE: "EcoContact 6 / PremiumContact 7",
          },
          {
            generation: "Octavia / Octavia RS / Superb",
            years: "2017–2026",
            versions: "TSI / TDI / RS 2.0 TSI",
            rim: '17" / 18" / 19"',
            front: "205/55R17 · 225/45R18 · 225/40R19",
            recommended: "Primacy 4+ / Pilot Sport 5 / PS4 S",
            continentalOE: "EcoContact 6 Q / SportContact 7",
          },
          {
            generation: "Karoq / Kodiaq / Enyaq iV",
            years: "2018–2026",
            versions: "SUV 4x4 y Eléctrico",
            rim: '18" / 19" / 20"',
            front: "215/50R18 · 235/55R18 · 235/50R19 · 235/50R20",
            rear: "215/50R18 · 235/55R18 · 235/50R19 · 255/45R20",
            recommended: "Primacy SUV+ / Pilot Sport EV",
            continentalOE: "EcoContact 6 Q / CrossContact LX Sport",
          },
        ],
      },
    ],
  },
];
