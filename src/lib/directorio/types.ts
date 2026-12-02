export type DirectorioAgentId =
  | "ceo"
  | "catalogo"
  | "estratega"
  | "copywriter"
  | "etiquetas"
  | "arte"
  | "video"
  | "publicador";

export interface DirectorioAgentProfile {
  id: DirectorioAgentId;
  name: string;
  role: string;
  shortDesc: string;
  accent: string;
}

export type PostFormat = "feed" | "carrusel" | "historia" | "reel";
export type PostStatus = "draft" | "approved" | "published" | "error";
export type PosterTheme = "showroom" | "vehiculo" | "oferta" | "doc";

export interface DirectorioCatalogItem {
  id: string;
  slug: string;
  brand: string;
  model: string;
  size: string;
  category: string;
  priceArs: number;
  transferPriceArs: number;
  installment6Ars: number;
  stock: number;
  featured: boolean;
  freeShipping: boolean;
  imageUrl: string;
  vehicleImageUrl: string;
  vehicleLabel: string;
}

export interface DirectorioPost {
  id: string;
  weekStart: string;
  dayIndex: number;
  dayName: string;
  scheduledDate: string;
  scheduledTime: string;
  format: PostFormat;
  pillar: string;
  productId: string | null;
  productBrand: string;
  productModel: string;
  productSize: string;
  productName: string;
  productSlug: string | null;
  productPriceArs: number | null;
  productImageUrl: string | null;
  vehicleImageUrl: string | null;
  vehicleLabel: string | null;
  posterImageUrl: string | null;
  posterTheme: PosterTheme;
  headline: string;
  subheadline: string;
  badgeText: string;
  caption: string;
  hashtags: string[];
  tags: string[];
  altText: string;
  reelScript?: string | null;
  agentNotes?: string | null;
  status: PostStatus;
  publishedAt?: string | null;
  instagramPostId?: string | null;
  facebookPostId?: string | null;
  errorMessage?: string | null;
  updatedAt: string;
}

export interface DirectorioMessage {
  id: string;
  role: "user" | "assistant";
  agentId?: DirectorioAgentId;
  agentName?: string;
  content: string;
  createdAt: string;
  channel: "web" | "telegram";
  updatedPostIds?: string[];
}

export interface DirectorioSettings {
  autopilotEnabled: boolean;
  autoApproveOnSunday: boolean;
  publishTime: string;
  brandVoice: string;
  cityFocus: string;
  defaultCta: string;
  allowedTelegramChatIds: string[];
  lastWeeklyRunAt?: string | null;
}

export interface DirectorioState {
  version: 1;
  company: "leradial";
  updatedAt: string;
  settings: DirectorioSettings;
  posts: DirectorioPost[];
  messages: DirectorioMessage[];
}

export interface DirectorioEnvStatus {
  hasGeminiKey: boolean;
  hasTelegramToken: boolean;
  hasMetaConfig: boolean;
  hasCronSecret: boolean;
  hasAccessPin: boolean;
}
