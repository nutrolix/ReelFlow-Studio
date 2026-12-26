export interface RichCategoryPack {
  name: string;
  angles: string[];
  hooks: string[];
  insights: string[];
  tips: string[];
  titleTopics: string[];
  hashtagPairs: [string, string][];
}

export interface RichBrandPack {
  categories: RichCategoryPack[];
  valueCtas: string[];
  brandCtas: string[];
  titlePatterns: string[];
}
