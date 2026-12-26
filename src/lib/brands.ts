import type { BrandAccount, MetaSettings } from '../types';

export const DEFAULT_META_SETTINGS: MetaSettings = {
  facebookPageId: '',
  instagramBusinessId: '',
  accessToken: '',
  publicVideoBaseUrl: '',
  cloudinaryCloudName: '',
  cloudinaryUploadPreset: '',
  cloudinaryApiKey: '',
  cloudinaryApiSecret: '',
  autoDeleteFromCloudinary: true,
  autoPublishEnabled: false,
  dailyPostTimeIst: '10:00',
  targetPlatforms: 'both',
};

export const DEFAULT_BRAND_ACCOUNTS: BrandAccount[] = [
  {
    id: 'taskbill',
    name: 'TaskBill',
    website: 'www.taskbill.in',
    description:
      'TaskBill™ is an All-in-One Business Management Software starting completely FREE (₹0/month) with Smart GST & Non-GST Billing, Service Task Management, Unlimited Staff & Technicians, Customer CRM, Inventory & Stock Tracking, Sales & Profit Reports, WhatsApp/Email Automation, Direct UPI Payment Buttons (Pro), Business Email Dashboard (Pro), Custom Branding (Pro), Multi-Device Cloud Sync, and Free Onboarding Assistance (Pro).',
    targetAudience:
      'Indian shop owners, service centers, repair businesses, wholesalers, contractors, clinics, and SME founders',
    keyPoints: [
      'Smart Billing & Invoicing (GST & Non-GST bills, quotations, POs, WhatsApp/Email PDF share)',
      'Service Task Management (bookings, complaints, technician assignment, live status)',
      'Unlimited Staff & Technicians with roles and work monitoring',
      'Customer CRM with billing, service history, and dues tracking',
      'Inventory & Stock Management with spare parts and low-stock alerts',
      'Sales & Profit Reports with daily/monthly collections and expenses',
      'WhatsApp & Email Automation for bills, receipts, and updates',
      'Direct UPI/QR Payment Buttons & Custom Links (Pro)',
      'Business Email Dashboard with up to 10 domain emails (Pro)',
      'Custom Business Branding without watermark (Pro)',
      'Multi-Device Cloud Sync & Backup (mobile + desktop)',
      'Free Setup Assistance via Google Meet or AnyDesk (Pro)',
    ],
    defaultHashtags: ['#TaskBill', '#BusinessGrowthIndia'],
    accentColor: '#2563EB',
    isDefault: true,
    createdAt: 1735000000000,
    metaSettings: { ...DEFAULT_META_SETTINGS },
  },
  {
    id: 'motionflyai',
    name: 'MotionFly Ai',
    website: 'www.motionflyai.com',
    description:
      'Create high-level Full HD Motion Videos in 1 minute starting at just ₹9/video (Limited-Time Offer). No complex editing needed—just upload your voice-over or type your script and your Full HD video is ready without any watermark. Ideal for brand owners, shop owners, service businesses, reel makers, informative creators, YouTubers, Instagram reel makers, and product/service promotion.',
    targetAudience:
      'Instagram reel makers, YouTubers, brand owners, shop owners, service businesses, coaches, and informative content creators',
    keyPoints: [
      'Create high-level Full HD Motion Videos in 1 minute',
      'Start today at just ₹9/video (Limited-Time Offer)',
      'Zero complex editing — upload voice-over or type script',
      'Convert raw videos into crisp Full HD motion videos',
      'Clean Full HD export with no watermark',
      'Built for brand promotion, product reels, and educational creators',
    ],
    defaultHashtags: ['#MotionFlyAi', '#ReelEditing'],
    accentColor: '#4F46E5',
    isDefault: true,
    createdAt: 1735000001000,
    metaSettings: { ...DEFAULT_META_SETTINGS },
  },
  {
    id: 'fixfly',
    name: 'Fixfly',
    website: 'www.fixfly.in',
    description:
      'Book Laptop & MacBook repair service at home from a trusted, brand-authorised service partner. Avoid local shops and crowded markets. Get authentic, reliable repair at reasonable prices with Free Home Visit, No Fix No Fees guarantee, 6 months to 1 year warranty, and multi-city warranty support.',
    targetAudience:
      'Working professionals, students, MacBook & laptop owners, freelancers, and office IT teams across metro cities in India',
    keyPoints: [
      'Doorstep Laptop & MacBook repair at home or office',
      'Trusted, brand-authorised service partner',
      'Avoid risky local shops and crowded repair markets',
      'Free Home Visit for inspection and diagnosis',
      'No Fix, No Fees guarantee',
      '6 months to 1 year warranty with multi-city warranty support',
    ],
    defaultHashtags: ['#Fixfly', '#MacBookRepair'],
    accentColor: '#0F766E',
    isDefault: true,
    createdAt: 1735000002000,
    metaSettings: { ...DEFAULT_META_SETTINGS },
  },
  {
    id: 'nutrolix',
    name: 'Nutrolix',
    website: 'nutrolix.in',
    description:
      'Nutrolix (@nutrolix.wellness) makes real, clean nutrition and a healthy lifestyle easy for everyday Indians — High Protein, Whole Grains, Superfoods, Zero Maida, Zero Palm Oil, Zero Added Sugar.',
    targetAudience:
      'Everyday Indians, fitness beginners, gym-goers, families, working professionals, and wellness creators seeking clean nutrition, fat loss, gut health, and glowing hair & skin',
    keyPoints: [
      'Diet & Khan-Paan (Indian meals, meal timing, portion control, gut health, digestion)',
      'Junk Food vs. Healthy Food (zero hidden sugar, zero maida, zero palm oil, smart swaps)',
      'Protein & Bodybuilding (plant vs. whey, daily protein intake, recovery, Indian sources)',
      'Gym & Daily Activity (pre/post-workout fuel, walking, stamina, fat loss vs. weight loss)',
      'Hair Growth & Skin Health (keratin, iron, biotin, omega-3, hydration, glow nutrition)',
      'Nutrition Facts & Food Myths (calories, carbs, good fats, vitamins, food labels)',
      'Body, Sharir & Lifestyle (sleep, stress, hydration, energy, metabolism, morning/night habits)',
    ],
    defaultHashtags: ['#Nutrolix', '#CleanNutritionIndia'],
    accentColor: '#15803D',
    isDefault: true,
    createdAt: 1735000003000,
    metaSettings: { ...DEFAULT_META_SETTINGS },
  },
];

export const ACCOUNT_ACCENT_OPTIONS = [
  '#2563EB',
  '#4F46E5',
  '#0F766E',
  '#0369A1',
  '#7C3AED',
  '#B45309',
  '#BE123C',
  '#15803D',
];
